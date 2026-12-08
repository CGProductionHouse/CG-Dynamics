/* eslint-disable react-refresh/only-export-components -- Standalone offline test bundle; no Vite HMR or production imports. */
// Test-only sample data. Never imported by the application build.
import { useSyncExternalStore } from 'react'
// The recovered live workbook now reads agent receipts directly. This offline
// preview explicitly has no agent backend and refuses every read/write RPC.
export const supabase = { rpc: async () => ({ data: null, error: { message: 'Agent tracking is not connected in this offline sample.' } }) }
export const ADMIN = '00000000-0000-4000-8000-000000000001'
export const REVIEWER = '00000000-0000-4000-8000-000000000002'
export const TASK = '00000000-0000-4000-8000-000000000101'
const client = '00000000-0000-4000-8000-000000000201'
let actor = ADMIN
let mode = 'healthy'
const listeners = new Set<() => void>()
export function setActor(id: string) { actor=id; listeners.forEach(fn=>fn()) }
export function setMode(value: string) { mode=value }
export function useAuth() {
 const id=useSyncExternalStore(fn=>{listeners.add(fn);return()=>{listeners.delete(fn)}},()=>actor,()=>actor)
 return {user:{id},profile:{id,is_active:true,role:id===ADMIN?'admin':'manager'}}
}
const now = '2026-11-16T09:00:00Z'
export const sampleTasks = [
 ['101','Sample storyboard review','in_progress',ADMIN,'Production'],
 ['102','Sample campaign — ownership unresolved','blocked',null,'Once-off'],
 ['103','Sample delivery checklist','done',REVIEWER,'Production'],
 ['104','Sample revision notes','waiting_client',REVIEWER,'Production'],
].map(([n,title,status,owner,bucket])=>({id:`00000000-0000-4000-8000-000000000${n}`,native_id:`00000000-0000-4000-8000-000000000${n}`,data_origin:'planner_tasks',title,status,bucket,client_id:client,client_name:'Sample Studio · fictional',assigned_to_user_id:owner,assigned_to_name:owner===ADMIN?'Sample Administrator':owner?'Sample Reviewer':null,assignment_review_state:'ok',due_date:'2026-11-20',updated_at:now,notes:'SAMPLE ONLY. Review the recorded brief and next handoff. No real client work or delivery is represented.'}))
function read<T>(data: T[]) { if(mode==='unavailable') throw new Error('Simulated source outage — sample preview'); return {data:mode==='empty'?[]:structuredClone(data),error:null,migrationNeeded:false} }
export async function listTasks(){return read(sampleTasks)}
export async function listActiveClients(){return read([{id:client,name:'Sample Studio · fictional',active:true}])}
export const listClients=listActiveClients
export async function listStaffProfiles(){return read([{id:ADMIN,full_name:'Sample Administrator'},{id:REVIEWER,full_name:'Sample Reviewer'}])}
export function taskStatusDisplayLabel(t: {status:string}) {return ({in_progress:'In progress',blocked:'Blocked',done:'Done',waiting_client:'Waiting client'} as Record<string,string>)[t.status]??t.status}
export async function listPipelineVideos(){return read([{id:'00000000-0000-4000-8000-000000000301',title:'Sample launch film',canonical_name:'Sample launch film',client_name:'Sample Studio · fictional',editor_name:'Sample Reviewer',production_status:'in_edit',updated_at:now,production_status_updated_at:now,production_note:'SAMPLE ONLY. Final asset and approval evidence are intentionally missing.',deliverable_id:null,onedrive_footage_url:null,onedrive_internal_review_url:null,onedrive_client_approval_url:null,onedrive_final_url:null}])}
export const PRODUCTION_STATUS_LABELS={planned:'Planned',in_progress:'In progress'}
export async function listMonthlyDeliverablesByMonth(month:string){return read([{id:'00000000-0000-4000-8000-000000000401',title:'Sample monthly reel',client_id:client,code:'R1',month,production_status:'planned',assigned_to_name:'Sample Reviewer',notes:'SAMPLE ONLY. Scheduled does not mean posted.',due_date:month+'-20',scheduled_date:month+'-21',posted_at:null,internal_approved_at:null,sent_to_client_at:null,client_approved_at:null,updated_at:now}])}
export async function loadNolanPackageEvidence(){const result=read([{clientId:client,clientName:'Sample Studio · fictional',confirmed:false,fields:{reels:{proposedValue:2,state:'unverified',evidenceClass:'supporting_context',confidence:'low',note:'Fictional allowance for interaction review only.',sourceReferences:['SAMPLE briefing note — not a real contract']}},conflicts:['Sample brief and sample allowance have not been reconciled.'],unknownFields:['payment_status'],directSources:[],supportingSources:['SAMPLE briefing note']}]);return {...result,checkedAt:new Date().toISOString()}}
// No reporting API is included. Actual website component shows its unmatched state.
export function WebsitePerformancePanel(){return <p>Reporting is outside this offline sample preview.</p>}
export function cgManagedWebsiteForClient(){return null}

export async function listPlannerActivity(){throw new Error('Action history is outside the offline sample preview.')}

export async function getProfile(id:string){return {data:id===actor?{id,is_active:true,role:id===ADMIN?'admin':'manager'}:null,error:null}}

export async function loadVerifiedNolanPackageEvidence(){return loadNolanPackageEvidence()}
