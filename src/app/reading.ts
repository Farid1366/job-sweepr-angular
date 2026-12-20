import { type Job } from './models';

function lines(text:string) {
  return text.replace(/([a-z]{3,}\.)(?=We |You |Our |This |The |Your )/g,'$1 ').replace(/[•●▪◦‣]/g,'\n• ').replace(/([.!?])(?=(?:Responsibilities|Requirements|Qualifications|Benefits|About us):)/gi,'$1\n')
    .split(/\r?\n/).map(x=>x.trim()).filter(Boolean)
    .map(value=>{
      const bullet=/^(?:[-–—*•✓✔]\s+|•)/.test(value);
      const heading=!bullet && value.length<70 && /[:：]$/.test(value);
      return {text:bullet?value.replace(/^[-–—*•✓✔]\s*/, ''):value,bullet,heading};
    }).filter(x=>x.text);
}
export function sections(job:Job,fa:boolean){
  const sections=[
    ['description','text-align-left','Job description','شرح شغل',job.description],
    ['requirements','list-checks','Requirements','شرایط احراز',job.requirements],
    ['skills','lightning','Skills','مهارت‌ها',job.skills],
    ['experience','briefcase','Experience','سابقه کار',job.experience],
    ['education','graduation-cap','Education','تحصیلات',job.education],
    ['benefits','gift','Benefits','مزایا',job.benefits],
    ['about','buildings','About the company','معرفی شرکت',job.about]
  ];
  const seen=new Set<string>();
  return sections.flatMap(([key,icon,en,persian,content])=>{
    if(!content?.trim()||seen.has(content.trim()))return [];
    seen.add(content.trim());
    let labels:string[]=[];
    if(key==='skills'||key==='benefits'){
      const list=content.split(/[,،\n•]/).map(x=>x.trim()).filter(Boolean);
      if(list.length>1 && list.every(x=>x.length<=48))labels=list;
    }
    return [{key,icon,title:fa?persian:en,labels,lines:labels.length?[]:lines(content)}];
  });
}
