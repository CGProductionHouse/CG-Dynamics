import assert from 'node:assert/strict'
import { createServer } from 'vite'
import react from '@vitejs/plugin-react'
import { pathToFileURL } from 'node:url'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
const { chromium } = await import(pathToFileURL(process.env.CG_PLAYWRIGHT_MODULE).href)
const fixture = {
  name: 'studio-bookings-fixture', enforce: 'pre',
  resolveId(id) { if (id.startsWith('virtual:studio-')) return '\0' + id },
  transform(code, id) {
    if (id.endsWith('/pages/admin/StudioBookingsPanel.tsx')) return code.replace("from '../../lib/supabase'", "from 'virtual:studio-rpc'")
  },
  load(id) {
    if (id === '\0virtual:studio-entry') return `import React from 'react';import{ createRoot } from 'react-dom/client';import{ BrowserRouter } from 'react-router-dom';import{ StudioBookingsPanel } from '/src/pages/admin/StudioBookingsPanel.tsx';import '/src/index.css';createRoot(document.getElementById('root')).render(React.createElement(BrowserRouter,null,React.createElement(StudioBookingsPanel,{canManage:!location.search.includes('staff')})));`
    if (id === '\0virtual:studio-rpc') return `
      let hours = {opens_at:'09:00:00',closes_at:'17:00:00'};
      let booking = null;
      export const supabase = {rpc: async (fn, args) => {
        if(fn==='read_studio_booking_day') {
          const row=location.search.includes('staff')?{starts_at:args.p_day+'T10:00:00+02:00',ends_at:args.p_day+'T11:00:00+02:00',service:'rental'}:booking;
          return {data:{hours,seasonal:false,seasonal_windows:[],bookings:row?[row]:[]},error:null};
        }
        if(fn==='create_internal_studio_booking'){
          booking={id:args.p_id,starts_at:args.p_day+'T10:00:00+02:00',ends_at:args.p_day+'T11:00:00+02:00',service:args.p_service,customer_name:args.p_name,customer_phone:args.p_phone};
          return {data:args.p_id,error:null};
        }
        if(fn==='cancel_internal_studio_booking'){booking=null;return {data:args.p_id,error:null};}
        if(fn==='set_studio_booking_hours'){hours=args.p_opens_at?{opens_at:args.p_opens_at,closes_at:args.p_closes_at}:null;return {data:null,error:null};}
        throw Error('Unexpected fixture RPC');
      }};`
  },
  configureServer(server) { server.middlewares.use((req, res, next) => {
    if (!req.url?.startsWith('/__studio_booking')) return next()
    res.setHeader('Content-Type','text/html')
    res.end('<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"></head><body style="background:#080e0d"><div id="root"></div><script type="module" src="/@id/virtual:studio-entry"></script></body></html>')
  }) },
}
const server=await createServer({configFile:false,plugins:[fixture,react()],cacheDir:join(tmpdir(),'cg-studio-booking-vite-cache'),server:{host:'127.0.0.1',port:54044,strictPort:true,hmr:false}})
let browser
try {
  await server.listen()
  browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']})
  for (const width of [375,1440]) {
    const page=await browser.newPage({viewport:{width,height:900},timezoneId:'America/Los_Angeles'})
    const errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    await page.route('**/*',r=>new URL(r.request().url()).hostname==='127.0.0.1'?r.continue():r.abort())
    await page.goto('http://127.0.0.1:54044/__studio_booking')
    const day=new Date(Date.now()+3*86_400_000).toISOString().slice(0,10)
    await page.getByLabel('Studio date').fill(day)
    await page.getByRole('button',{name:'10:00',exact:true}).click()
    await page.getByLabel('Service').selectOption('lighting')
    assert.equal(await page.getByRole('button',{name:'Save studio booking'}).isEnabled(),false)
    await page.getByLabel('Customer name').fill('Fixture Booking')
    await page.getByLabel('Phone number').fill('+27 82 555 0100')
    await page.getByRole('checkbox',{name:/crew/}).check()
    await page.getByRole('button',{name:'Save studio booking'}).click()
    await page.getByText('Studio booking saved.',{exact:true}).waitFor({timeout:6000})
    await page.getByText(/Fixture Booking/).waitFor({timeout:6000})
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth), width+'px overflow')
    await page.screenshot({path:join(tmpdir(),'cg-studio-preview-'+width+'.png'),fullPage:true})
    await page.getByRole('button',{name:'Cancel booking',exact:true}).click()
    await page.getByRole('button',{name:'Confirm cancellation',exact:true}).click()
    await page.getByText('Studio booking cancelled.',{exact:true}).waitFor({timeout:6000})
    await page.goto('http://127.0.0.1:54044/__studio_booking?staff')
    await page.getByLabel('Studio date').fill(day)
    await page.getByText(/Studio only/).waitFor()
    assert.equal(await page.getByText(/Fixture Booking|555 0100/).count(),0)
    assert.equal(await page.getByText('Set weekly hours for this weekday').count(),0)
    assert.deepEqual(errors,[])
    await page.close()
  }
  console.log('PASS: local studio panel at 375 and 1440 px, creation/readback, cancellation, staff display without customer details')
} finally { await browser?.close(); await server.close() }
