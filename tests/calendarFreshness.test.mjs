import assert from 'node:assert/strict'
import test from 'node:test'
import { createVisibleReadRefresh } from '../src/lib/visibleReadRefresh.ts'

function fixture(read = async () => {}) {
  let visible=true,online=true,allowed=true,listener,now=0,nextId=1
  const timers=new Map()
  const loop=createVisibleReadRefresh(read,()=>allowed,{
    visible:()=>visible,online:()=>online,
    listen:handler=>{listener=handler;return()=>{listener=null}},
    later:(fn,delay)=>{const id=nextId++;timers.set(id,{fn,at:now+delay});return id},
    cancel:id=>timers.delete(id),
  })
  return {loop,timers,get listening(){return !!listener},event:()=>listener?.(),visible:value=>visible=value,online:value=>online=value,allowed:value=>allowed=value,
    async advance(ms){const end=now+ms;while(true){const first=[...timers].sort((a,b)=>a[1].at-b[1].at)[0];if(!first||first[1].at>end)break;now=first[1].at;timers.delete(first[0]);first[1].fn();await Promise.resolve();await Promise.resolve()}now=end},
  }
}

test('visible-read fallback coalesces lifecycle events and polls once per minute, never on mount',async()=>{
  let count=0;const f=fixture(async()=>{count++})
  assert.equal(count,0)
  f.event();f.event();f.event();await f.advance(249);assert.equal(count,0)
  await f.advance(1);assert.equal(count,1)
  await f.advance(60000);assert.equal(count,2)
  f.loop.dispose();assert.equal(f.listening,false);assert.equal(f.timers.size,0)
})

test('hidden/offline/editor work causes no reads and defers one until safe resume',async()=>{
  let count=0;const f=fixture(async()=>{count++})
  f.visible(false);f.event();await f.advance(120000);assert.equal(count,0)
  f.visible(true);f.online(false);f.event();await f.advance(500);assert.equal(count,0)
  f.online(true);f.allowed(false);f.event();await f.advance(500);assert.equal(count,0)
  f.allowed(true);f.loop.resume();await f.advance(250);assert.equal(count,1)
  f.loop.resume();await f.advance(250);assert.equal(count,1)
  f.loop.dispose()
})

test('slow reads remain single-flight with one trailing event refresh',async()=>{
  let count=0,finish;const f=fixture(()=>{count++;return new Promise(resolve=>finish=resolve)})
  f.event();await f.advance(250);assert.equal(count,1)
  f.event();f.event();await f.advance(1000);assert.equal(count,1)
  finish();await Promise.resolve();await f.advance(250);assert.equal(count,2)
  finish();await Promise.resolve();f.loop.dispose()
})

test('disposal discards pending reads/listeners and late completion cannot resurrect old scope',async()=>{
  let count=0,finish;const f=fixture(()=>{count++;return new Promise(resolve=>finish=resolve)})
  f.event();await f.advance(250);f.event();f.loop.dispose();finish();await Promise.resolve();await f.advance(180000)
  assert.equal(count,1);assert.equal(f.timers.size,0);assert.equal(f.listening,false)
  const queued=fixture(async()=>{count++});queued.event();queued.loop.dispose();await queued.advance(1000);assert.equal(count,1)
})

test('read rejection does not create a retry storm or unhandled rejection',async()=>{
  let count=0;const f=fixture(async()=>{count++;throw Error('Synthetic unavailable')})
  f.event();await f.advance(1000);assert.equal(count,1)
  await f.advance(60000);assert.equal(count,2);f.loop.dispose()
})
