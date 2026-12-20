export const empty = () => ({q:'', exclude:'', source:'', city:'', company:'', type:'', remote:false, salary:false,
  fresh:false, includeExpired:false, view:'', status:'', tag:'', sort:'', technology:'', exactCompany:false, titleOnly:false,seniority:'',industry:'',education:'',
  maxYears:null as number|null,minPay:null as number|null,maxPay:null as number|null});
export type Filters = ReturnType<typeof empty>;
export interface Copy {id:number;source:string;url:string;title:string;read:boolean}
export interface Job {
  readAt:string|null;watched:boolean;copies:Copy[];seniority:string;industry:string;yearsRequired:number|null;
  id:number; companyId:number|null; title:string; logo:string; alternateLogo:string; dayOnly:boolean; source:string; url:string; company:string; location:string; type:string; salary:string;
  category:string; description:string; benefits:string; about:string; skills:string; education:string; experience:string;
  requirements:string; published:string|null; expires:string|null; expired:boolean; remote:boolean;
  bookmark:boolean; hidden:boolean; tags:string; notes:string; status:string;
}
export interface Search { id:number; name:string; criteria:string; inApp:boolean; desktop:boolean; telegram:boolean }
export interface Run {source:string; started:string; ended:string; error:string; added:number; checked:number}
export interface Site {name:string; enabled:boolean; minutes:number; error:string; lastRun:string; nextRun:string; running:boolean; pending:number; latest?:Run}
export const boards = {
  linkedin: ['LinkedIn','in'], jobinja: ['Jobinja','Ji'], jobvision: ['Jobvision','Jv'], quera: ['Quera','Q'],
  irantalent: ['IranTalent','IT'], karboom: ['Karboom','K'], iranestekhdam: ['Iran Estekhdam','IE']
} as const;
export type Board = keyof typeof boards;
const icons:Record<Board,string>={
  jobinja:'jobinja.png',jobvision:'jobvision.ico',quera:'quera.ico',karboom:'karboom.jpg',
  irantalent:'irantalent.png',iranestekhdam:'iranestekhdam.png',linkedin:'linkedin.ico'
};
export function boardIcon(key:string){return 'boards/'+icons[key as Board]}
export type Company = {watched:boolean; id:number; name:string; city:string; logo:string; alternateLogo:string; total:number; fresh:number} & Record<Board,number>;
export interface Notice { id:number; jobId:number; label:string; title:string; seen:boolean; created:string }
export interface Overview {
  storage?:string; unseen:number; watching:number; total:number; fresh:number; saved:number; tracking:number; sites:Site[]; runs:Run[]; searches:Search[];
  alerts:Notice[]; desktop:Notice[]; telegramReady:boolean;
}
export function fresh(job:Job) {
  if(job.dayOnly)return job.published===new Date(Date.now()+210*60000).toISOString().slice(0,10);
  const elapsed = job.published ? Date.now()-Date.parse(job.published) : Infinity;
  return elapsed >= 0 && elapsed <= 86400000;
}
export async function api<T>(path:string,method='GET',body?:unknown):Promise<T> {
  const r = await fetch('/api/'+path, {method,headers:body?{'Content-Type':'application/json'}:{},
      body:body?JSON.stringify(body):undefined});
  if (!r.ok) throw Error(String(r.status));
  return r.status === 204 || r.status === 202 ? undefined as T : r.json();
}
