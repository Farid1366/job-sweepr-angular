import { empty, type Filters } from './models';
export interface Profile { roles:string[]; skills:string[]; excluded:string[] }
export interface Suggestion { filters:Filters; label:string; total:number; sample:string }
export const emptyProfile=():Profile=>({roles:[],skills:[],excluded:[]});

// Only known job vocabulary can become automatic suggestions.
const skills=[
  '.NET|dotnet|asp.net|aspnet|دات نت','C#|c sharp|csharp|سی شارپ','Angular|angularjs|انگولار',
  'React|reactjs|react.js|ری اکت','Python|پایتون','Node.js|nodejs|node js','Java|جاوا',
  'JavaScript|جاوا اسکریپت|جاوااسکریپت','TypeScript','C++','PHP','Laravel','Vue.js|vuejs|vue','Next.js|nextjs',
  'SQL Server|sqlserver|mssql','PostgreSQL','MySQL','MongoDB','Redis','Docker','Kubernetes|k8s',
  'Linux','Android','Kotlin','Swift','Flutter','Rust','Django','Spring','WordPress','Git','AWS','Azure','Kafka',
  'RabbitMQ','HTML','CSS','SQL','Power BI','Excel|اکسل','Tableau','Pandas','TensorFlow','PyTorch',
  'Machine Learning','NLP','Figma','Photoshop','Illustrator','AutoCAD','Revit','SolidWorks','MATLAB',
  'Scrum','Agile','Jira','Selenium','Cypress','Postman','Playwright','Cisco','CCNA','VMware',
  'CRM','ERP','SEO|سئو','Google Ads','Google Analytics','SAP','IFRS','حسابداری','سپیدار','راهکاران',
  'کنترل کیفیت','تولید محتوا','فروش','بازاریابی','آموزش','مذاکره','تحلیل داده','طراحی گرافیک'
];
const roles=[
  'backend|back-end|back end|بک اند','frontend|front-end|front end|فرانت اند',
  'full stack|full-stack|fullstack|فول استک','software engineer|software developer|مهندس نرم افزار|برنامه نویس',
  'developer|توسعه دهنده','devops|dev ops','SRE|site reliability','QA|quality assurance|تست نرم افزار',
  'network engineer|کارشناس شبکه','security engineer|امنیت شبکه','IT support|پشتیبانی فنی',
  'data analyst|تحلیلگر داده','data scientist|دانشمند داده','data engineer|مهندس داده',
  'machine learning engineer','product manager|مدیر محصول','product owner|مالک محصول','project manager|مدیر پروژه',
  'business analyst|تحلیلگر کسب و کار','product designer|طراح محصول','UX|تجربه کاربری','UI|رابط کاربری',
  'graphic designer|طراح گرافیک','accountant|حسابدار','financial analyst|تحلیلگر مالی','auditor|حسابرس',
  'sales manager|مدیر فروش','sales specialist|کارشناس فروش','digital marketing|دیجیتال مارکتینگ',
  'content writer|نویسنده محتوا','social media|شبکه های اجتماعی','customer support|پشتیبانی مشتریان',
  'customer service|خدمات مشتریان','human resources|منابع انسانی','recruiter|جذب و استخدام',
  'civil engineer|مهندس عمران','mechanical engineer|مهندس مکانیک','electrical engineer|مهندس برق',
  'architect|معمار','procurement|تدارکات','logistics|لجستیک','teacher|مدرس','translator|مترجم',
  'office manager|مسئول دفتر','administrative assistant|کارمند اداری','nurse|پرستار','pharmacist|داروساز'
];
function clean(s:string){
  return s.normalize('NFKC').toLowerCase().replace(/[يى]/g,'ی').replace(/ك/g,'ک')
    .replace(/[\u200e\u200f]/g,'').replace(/[\s\u200c]+/g,' ').trim();
}
function terms(s:string,dictionary:string[],asRole=false){
  const ranked:{label:string;rank:number}[]=[];
  for(const entry of dictionary){
    const variants=entry.split('|');
    for(const variant of variants){
      const value=clean(variant).replace(/[.+]/g,'\\$&');
      const pattern=new RegExp('(?:^|[^\\p{L}\\p{N}#+])'+value+'(?![\\p{L}\\p{N}#+])','gu');
      const first=pattern.exec(s);
      if(!first)continue;
      let count=1;
      while(count<5&&pattern.exec(s))count++;
      ranked.push({label:asRole?variant:variants[0],rank:(first.index<240?12:0)+count*2-first.index/Math.max(1,s.length)});
      break;
    }
  }
  return ranked.sort((a,b)=>b.rank-a.rank).map(x=>x.label);
}
export function detect(text:string):Profile{
  const safe=text.slice(0,100000).replace(/(?:https?:\/\/|www\.)\S+|\S+@\S+/gi,' ');
  const s=clean(safe);
  const found=terms(s,skills);
  if(/(?:^|\W)(?:Golang|Go language|Go developer|Go engineer)(?:$|\W)/i.test(safe))found.push('Go');
  const selected=[...new Set(found)].slice(0,20);
  return {skills:selected,roles:terms(s,roles,true).filter(x=>!selected.includes(x)).slice(0,6),excluded:[]};
}

export function choices(p:Profile,fa:boolean):Pick<Suggestion,'filters'|'label'>[]{
  const active=(values:string[])=>values.filter(x=>!p.excluded.includes(x));
  const roles=active(p.roles), skills=active(p.skills);
  const list:Pick<Suggestion,'filters'|'label'>[]=[];
  function add(label:string,q:string,technology:string){
    if(list.some(x=>x.filters.q===q && x.filters.technology===technology))return;
    list.push({label,filters:{...empty(),q,technology,titleOnly:!!q}});
  }
  const group=skills.join(', ');
  if(roles.length && skills.length)
    add(roles[0]+(fa?' با مهارت‌های من':' + my skills'),roles[0],group);
  if(skills.length>1) add(fa?'هرکدام از مهارت‌های من':'Any of my skills','',group);
  for(const role of roles) add(role,role,'');
  for(const skill of skills.slice(0,5)) add(skill,'',skill);
  return list;
}

export interface Match { percent:number; matched:string[]; missing:string[]; role:string; terms:number; checkedRoles:boolean }
export function score(profile:Profile, job:{title:string;description:string;requirements:string;skills:string;category:string}):Match {
  const text=[job.title,job.skills,job.requirements,job.description,job.category].join(' ');
  const words=' '+clean(text).replace(/[^\p{L}\p{N}#+.]+/gu,' ')+' ';
  const wanted=profile.skills.filter(s=>!profile.excluded.includes(s));
  const asked=new Set(detect(text).skills);
  for (const name of wanted) if(words.includes(' '+clean(name)+' '))asked.add(name);
  const matched=[...asked].filter(s=>wanted.some(w=>clean(w)===clean(s)));
  const missing=[...asked].filter(s=>!matched.includes(s));
  const selected=profile.roles.filter(r=>!profile.excluded.includes(r));
  const title=' '+clean(job.title).replace(/[^\p{L}\p{N}#+.]+/gu,' ')+' ';
  const hit=selected.find(r=>{
    const family=roles.find(group=>group.split('|').some(x=>clean(x)===clean(r)))??r;
    return family.split('|').some(alias=>title.includes(' '+clean(alias).replace(/-/g,' ')+' '));
  })??'';
  const ratio=asked.size?matched.length/asked.size:0;
  const weight=selected.length===0?0:(!wanted.length||!asked.size?1:.3);
  const percent=Math.round(100*((hit?weight:0)+(1-weight)*ratio));
  return {percent,matched,missing,role:hit,terms:asked.size,checkedRoles:selected.length>0};
}
