import {Component, ChangeDetectorRef, EventEmitter, Input, Output, inject, OnDestroy, OnInit} from '@angular/core';
import {FormsModule} from '@angular/forms';
import {api, Job} from './models';
import {readResume} from './cv-reader';
import {Profile, Suggestion, choices, detect, emptyProfile} from './cv-search';

@Component({
  selector:'cv-matcher',
  imports:[FormsModule],
  templateUrl:'./cv-matcher.html',
  styleUrl:'./cv-matcher.css'
})
export class CvMatcher implements OnInit,OnDestroy {
  @Input() fa=false;
  @Input() profile:Profile=emptyProfile();
  @Output() approved=new EventEmitter<Profile|null>();
  @Output() dismiss=new EventEmitter<void>();
  @Output() browse=new EventEmitter<Suggestion>();
  @Output() save=new EventEmitter<Suggestion>();
  private cd=inject(ChangeDetectorRef);
  private closed=false;
  screen:'start'|'review'|'searches'='start';
  results:Suggestion[]=[];
  pending=false; dragging=false; paste=false;
  error=''; text=''; add=''; kind:'skills'|'roles'='skills';
  ngOnInit(){if(this.profile.skills.length||this.profile.roles.length)this.screen='review'}
  ngOnDestroy(){this.closed=true;this.text=''}
  t(en:string,fa:string){return this.fa?fa:en}
  number(n:number){return n.toLocaleString(this.fa?'fa-IR':'en-US')}
  get selected(){return this.profile.roles.length+this.profile.skills.length-this.profile.excluded.length}
  clear(){
    Object.assign(this.profile,emptyProfile());
    this.approved.emit(null);
    this.results=[];this.text='';this.error='';this.add='';this.paste=false;this.screen='start';
  }
  drop(e:DragEvent){
    e.preventDefault();this.dragging=false;
    this.read(e.dataTransfer?.files[0]);
  }
  async read(file?:File){
    if(this.pending||!file)return;
    this.pending=true;this.error='';
    try{
      const text=await readResume(file);
      if(!this.closed)this.review(text);
    }catch(err){
      const code=(err as Error).message;
      this.error=code==='size'?this.t('Choose a non-empty file up to 8 MB.','حجم فایل باید کمتر از ۸ مگابایت باشد.'):
        code==='type'?this.t('Choose a PDF, DOCX or TXT file.','فایل PDF، DOCX یا TXT انتخاب کنید.'):
        code==='pages'?this.t('Choose a PDF of 30 pages or fewer.','فایل PDF با حداکثر ۳۰ صفحه انتخاب کنید.'):
        this.t('Couldn’t read this file. Try an unlocked document or paste the text.','خواندن فایل ممکن نشد. از فایل بدون رمز استفاده کنید یا متن را وارد کنید.');
    }finally{this.pending=false;this.cd.markForCheck()}
  }
  review(text:string){
    this.error='';
    if(!text.trim()){
      this.error=this.t('No readable text found. If this is a scan, paste your CV text instead.','متنی یافت نشد. اگر رزومه اسکن شده است متن آن را وارد کنید.');return;
    }
    Object.assign(this.profile,detect(text));
    this.text='';this.screen='review';
  }
  toggle(term:string){
    const selected=this.profile.excluded;
    this.profile.excluded=selected.includes(term)?selected.filter(x=>x!==term):[...selected,term];
  }
  addTerm(){
    const label=this.add.trim();
    if(!label)return;
    const existing=[...this.profile.skills,...this.profile.roles].find(x=>x.toLowerCase()===label.toLowerCase());
    if(existing){
      this.profile.excluded=this.profile.excluded.filter(x=>x!==existing);
    }else{
      if(!/[\p{L}\p{N}]/u.test(label)||/[,،@]/.test(label)){
        this.error=this.t('Enter one role or skill at a time.','در هر بار یک عنوان شغلی یا مهارت وارد کنید.');return;
      }
      const items=this.profile[this.kind];
      if(items.length>=(this.kind==='skills'?20:6)){
        this.error=this.t('You can use up to 20 skills and 6 roles.','حداکثر ۲۰ مهارت و ۶ عنوان شغلی مجاز است.');return;
      }
      items.unshift(label);
    }
    this.error='';this.add='';
  }
  async find(){
    if(!this.selected||this.pending)return;
    this.pending=true;this.error='';this.results=[];
    this.approved.emit(structuredClone(this.profile));
    const candidates=choices(this.profile,this.fa);
    const rows:Suggestion[]=[];
    let failed=0;
    // These are the same requests made by Filters. Only reviewed search terms are sent.
    const worker=async()=>{
      while(candidates.length&&!this.closed){
        const candidate=candidates.shift()!;
        try{
          const data=await api<{items:Job[],total:number}>('jobs/query','POST',{filters:candidate.filters,page:1});
          const job=data.items[0];
          rows.push({...candidate,total:data.total,sample:job?.title||''});
        }catch{failed++}
      }
    };
    const order=candidates.map(c=>c.label);
    await Promise.all([worker(),worker()]);
    if(this.closed)return;
    this.pending=false;
    if(failed)this.error=this.t('Some searches could not load. Try again.','دریافت برخی جستجوها ناموفق بود. دوباره تلاش کنید.');
    if(rows.length){
      this.results=rows.sort((a,b)=>Number(!a.total)-Number(!b.total)||order.indexOf(a.label)-order.indexOf(b.label));
      this.screen='searches';
    }
    this.cd.markForCheck();
  }
}
