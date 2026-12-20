import { Component, EventEmitter, Input, Output, inject, ChangeDetectorRef } from '@angular/core';
import { api, Filters, Board, boards, boardIcon } from './models';
import { levels, sectors } from './options';

type Count={key:string;count:number};
type Metric='sources'|'skills'|'levels'|'sectors';
interface Report {
  total:number;remote:number;read:number;tracking:number;saved:number;paid:number;companies:number;
  days:{date:string;count:number}[];
  sources:(Count&{fresh:number})[];skills:Count[];levels:Count[];sectors:Count[];
}

@Component({selector:'app-insights',templateUrl:'./insights.html',styleUrl:'./insights.css'})
export class InsightsPanel {
  @Input() fa=false;
  @Output() explore=new EventEmitter<Partial<Filters>>();
  private cd=inject(ChangeDetectorRef);
  data?:Report; busy=false;failed=false;
  boardIcon=boardIcon;
  metrics:Metric[]=['sources','skills','levels','sectors'];
  titles:Record<Metric,[string,string]>={
    sources:['Job boards','منابع کاریابی'],skills:['Skills in demand','مهارت‌های پرتقاضا'],
    levels:['Seniority','سطح شغلی'],sectors:['Industries','صنایع']
  };
  t(en:string,fa:string){return this.fa?fa:en}
  get locale(){return this.fa?'fa-IR':'en-US'}
  n(n:number){return n.toLocaleString(this.locale)}
  date(day:string,full=false){return new Date(day+'T12:00:00Z').toLocaleDateString(this.locale,{day:'numeric',month:full?'short':undefined})}
  ngOnInit(){this.refresh()}
  peak=1;sum=0;
  async refresh(){
    this.busy=true;this.failed=false;
    try{
      const report=await api<Report>('analytics');
      this.peak=Math.max(1,...report.days.map(x=>x.count));
      this.sum=report.days.reduce((n,d)=>n+d.count,0);
      report.skills.sort((a,b)=>b.count-a.count);
      this.data=report;
    }catch{this.failed=true}
    finally{this.busy=false;this.cd.markForCheck()}
  }
  label(m:Metric,key:string){
    if(m==='sources')return boards[key as Board]?.[0]??key;
    if(m==='skills')return key;
    return (m==='levels'?levels:sectors).find(v=>v[0]===key)?.[this.fa?2:1]??key;
  }
  open(m:Metric,key:string){
    const field={sources:'source',skills:'technology',levels:'seniority',sectors:'industry'}[m];
    this.explore.emit({[field]:key});
  }
}
