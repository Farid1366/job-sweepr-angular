import { Component, ChangeDetectorRef, inject, HostListener } from '@angular/core';
import { sections } from './reading';
import { CvMatcher } from './cv-matcher';
import { levels, sectors } from './options';
import { InsightsPanel } from './insights';
import { emptyProfile, Suggestion, Profile, Match, score } from './cv-search';
import { CrawlerSettings } from './crawler-settings';
import { FormsModule } from '@angular/forms';
import { A11yModule } from '@angular/cdk/a11y';
import { api, empty, fresh, Filters, Job, Notice, Overview, Search, Site, Company, boards, Board, boardIcon } from './models';

@Component({selector:'app-root',imports:[FormsModule,A11yModule,CrawlerSettings,CvMatcher,InsightsPanel], templateUrl:'./app.html'})
export class App {
  cd=inject(ChangeDetectorRef);
  fa=localStorage.getItem('lang')==='fa';
  dark=localStorage.getItem('theme')==='dark';
  collapse=localStorage.getItem('collapse')==='yes';
  mobile=false; detailOpen=false; detailTab='description'; modal=''; error=''; toast='';
  busy=false; offline=false; loading=true; page=1; total=0; editing=0; selectedSearch=0;
  rows:Job[]=[]; job?:Job; filter=empty(); draft=empty(); info?:Overview;
  name=''; channels={inApp:true,desktop:false,telegram:false}; searchFilters=empty();
  tags=''; notes=''; editStatus=''; timers:Record<string,number>={}; sequence=0;
  fresh=fresh; Math=Math;
  statuses=['applied','interview','offered','rejected'];
  nav=[
    {icon:'squares-four',key:'',en:'All jobs',fa:'همه فرصت‌ها'},
    {icon:'lightning',key:'new',en:'Last 24 hours',fa:'۲۴ ساعت اخیر'},
    {icon:'envelope-simple',key:'unseen',en:'Unread',fa:'خوانده‌نشده'},
    {icon:'star',key:'watching',en:'Following',fa:'دنبال‌شده‌ها'},
    {icon:'bookmark-simple',key:'saved',en:'Saved jobs',fa:'ذخیره‌شده‌ها'},
    {icon:'briefcase',key:'tracking',en:'Applications',fa:'درخواست‌ها'},
    {icon:'eye-slash',key:'hidden',en:'Hidden jobs',fa:'مخفی‌شده‌ها'}
  ];
  profile=emptyProfile();
  levels=levels; sectors=sectors; boardIcon=boardIcon;
  scoring?:Profile;
  private grades=new WeakMap<Job,Match>();
  setProfile(p:Profile|null){this.scoring=p??undefined;this.grades=new WeakMap()}
  grade(j:Job){
    if(!this.scoring)return;
    let result=this.grades.get(j);
    if(!result){result=score(this.scoring,j);this.grades.set(j,result)}
    return result;
  }
  analytics=false; watchedOnly=false;
  grouped=localStorage.getItem('groupDuplicates')!=='no';
  toggleGrouping(){
    this.grouped=!this.grouped;
    localStorage.setItem('groupDuplicates',this.grouped?'yes':'no');
    this.load();
  }
  showAnalytics(){this.mobile=false;location.hash='/analytics'}
  explore(fields:Partial<Filters>){
    this.leaveDirectory();this.mobile=false;this.modal='';this.detailOpen=false;
    this.selectedSearch=0;this.filter={...empty(),...fields};return this.load();
  }
  navCount(key:string){
    const s=this.info;
    return s?({'':s.total,new:s.fresh,saved:s.saved,tracking:s.tracking,unseen:s.unseen,watching:s.watching}[key]??0):0;
  }
  private marking=new Set<number>();
  async mark(j:Job,read:boolean){
    if(this.marking.has(j.id))return;
    this.marking.add(j.id);
    try{
      const result=await api<{readAt:string|null}>('jobs/'+j.id+'/read','PUT',{read});
      for(const item of [j,...this.rows,this.job]){
        if(!item)continue;
        if(item.id===j.id)item.readAt=result.readAt;
        const copy=item.copies?.find(c=>c.id===j.id);
        if(copy)copy.read=read;
      }
      if(this.info&&!j.expired&&!j.hidden)this.info.unseen=Math.max(0,this.info.unseen+(read?-1:1));
    }catch{this.notify(this.t('Could not update read status','ثبت وضعیت مطالعه ناموفق بود'))}
    finally{this.marking.delete(j.id);this.cd.markForCheck()}
  }
  private changingWatch=new Set<number>();
  watchLabel(on:boolean){return on?this.t('Unfollow company','لغو دنبال کردن'):this.t('Follow company','دنبال کردن شرکت')}
  async watch(id:number|null,watched:boolean){
    if(!id||this.changingWatch.has(id))return;
    this.changingWatch.add(id);
    try{
      await this.act(async()=>{
        await api('companies/'+id+'/watch','PUT',{watched});
        for(const item of [...this.rows,this.job])if(item?.companyId===id)item.watched=watched;
        for(const c of this.employers)if(c.id===id)c.watched=watched;
        this.notify(watched?this.t('Following company · Alerts on for new jobs','شرکت دنبال شد · اعلان فرصت‌های جدید فعال شد'):this.t('Company unfollowed','دنبال کردن لغو شد'));
        if(this.directory&&this.watchedOnly)await this.fetchCompanies(false);
      });
    }finally{this.changingWatch.delete(id)}
  }
  isSelected(row:Job){return row.id===this.job?.id||row.copies?.some(c=>c.id===this.job?.id)}
  async viewCopy(from:Job,id:number){
    if(from.id===id)return;
    try{
      const next=this.rows.find(r=>r.id===id)??await api<Job>('jobs/'+id);
      if(this.job!==from||this.directory||this.analytics)return;
      next.copies=from.copies;this.select(next);this.cd.markForCheck();
    }catch{this.notify(this.t('Could not open this listing','باز کردن آگهی ناموفق بود'))}
  }
  get invalidRange(){return this.draft.minPay!=null&&this.draft.maxPay!=null&&this.draft.minPay>this.draft.maxPay}
  browseSuggestion(s:Suggestion){
    this.leaveDirectory();this.modal='';this.mobile=false;this.detailOpen=false;
    this.filter={...s.filters};this.selectedSearch=0;this.load();
  }
  saveSuggestion(s:Suggestion){
    this.saveDialog();
    this.name=s.label;
    this.searchFilters={...s.filters};
  }
  expandTech=false;
  get dialogTech(){
    const chosen=this.techList(this.draft);
    return this.expandTech ? this.technames : [...new Set([...this.technames.slice(0,9), ...chosen.filter(t=>this.technames.includes(t))])];
  }
  directory=location.hash==='#/companies'; companyQuery=''; companyPage=1; companySort='';
  employers:Company[]=[]; employerTotal=0; companySeq=0; companiesBusy=false; directoryError=false;
  technames=['.NET','Angular','React','Python','JavaScript','Java','Node.js','C#','TypeScript','SQL Server','PHP','Go','Vue.js','Docker','C++','Kotlin','Swift','Flutter','Rust','Next.js','Laravel','PostgreSQL','Android','WordPress'];
  icons=['dotnetcore','angular','react','python','javascript','java','nodejs','csharp','typescript','microsoftsqlserver','php','go','vuejs','docker','cplusplus','kotlin','swift','flutter','rust','nextjs','laravel','postgresql','android','wordpress'];
  techIcon(label:string){return 'tech/'+this.icons[this.technames.indexOf(label)]+'.svg'}
  techList(f:Filters){
    return [...new Set((f.technology||'').split(/[,،]/).map(x=>x.trim()).filter(Boolean).map(x=>this.technames.find(t=>t.toLowerCase()===x.toLowerCase())||x))];
  }
  pickTech(f:Filters,s:string){
    const all=this.techList(f);
    f.technology=(all.includes(s)?all.filter(x=>x!==s):[...all,s]).join(', ');
  }
  companyLabel(s:string){const parts=(s||'').split('|').map(x=>x.trim());return (this.fa?parts[0]:parts[1]||parts[0])||parts[0]}
  companyInitials(s:string){return this.initials(this.companyLabel(s))}
  siteCount(name:string){return this.info?.sites.find(s=>s.name===name)?.latest?.added||0}
  @HostListener('window:hashchange')
  route(){
    const browsing=this.analytics||this.directory||!!this.filter.source;
    this.directory=location.hash==='#/companies';this.mobile=false;this.detailOpen=false;this.modal='';
    this.analytics=location.hash==='#/analytics';
    if(this.analytics)return;
    if(this.directory)this.fetchCompanies(false);
    else if(location.hash.startsWith('#/') && Object.hasOwn(boards,location.hash.slice(2))){
      this.filter={...empty(),source:location.hash.slice(2)};this.selectedSearch=0;this.load();
    }else if(browsing)this.go('');
  }
  showDirectory(){
    this.mobile=false;
    if(location.hash!=='#/companies')location.hash='/companies';
    else this.fetchCompanies();
  }
  leaveDirectory(){
    this.directory=false;this.analytics=false;
    if(location.hash) history.replaceState(null,'',location.pathname);
  }
  companyJobs(name:string){
    this.leaveDirectory();this.mobile=false;this.detailOpen=false;this.selectedSearch=0;
    this.filter={...empty(),company:name,exactCompany:true};this.load();
  }
  companyInput(){clearTimeout(this.timers['company']);this.timers['company']=window.setTimeout(()=>this.fetchCompanies(),260)}
  async fetchCompanies(reset=true):Promise<void>{
    if(reset)this.companyPage=1;
    const id=++this.companySeq;
    this.companiesBusy=true;
    try{
      const result=await api<{items:Company[],total:number}>('companies?'+new URLSearchParams({q:this.companyQuery,page:String(this.companyPage),sort:this.companySort,watched:String(this.watchedOnly)}));
      if(id!==this.companySeq)return;
      if(!result.items.length&&this.companyPage>1){this.companyPage--;return await this.fetchCompanies(false)}
      this.directoryError=false;this.employers=result.items;this.employerTotal=result.total;
      document.querySelector('.directory-grid')?.scrollTo(0,0);
    }catch{this.directoryError=true}
    finally{this.companiesBusy=false;this.cd.markForCheck()}
  }
  chooseSite(s:string){
    this.leaveDirectory(); this.selectedSearch=0;this.mobile=false; this.detailOpen=false;
    location.hash='/'+s;
  }
  isOld(j:Job){return j.expired||!!(j.expires&&Date.parse(j.expires)<Date.now())}
  published(j:Job,full=false){
    if(j.dayOnly&&j.published){
      if(fresh(j)&&!full)return this.t('Today','امروز');
      return this.date(j.published+'T12:00:00Z');
    }
    return full?this.date(j.published,true):this.ago(j.published)
  }
  get label(){return this.analytics?this.t('Analytics','آمار'):this.directory?this.t('Companies','شرکت‌ها'):this.filter.exactCompany?this.companyLabel(this.filter.company):this.heading}
  track(){
    this.detailTab='notes';this.editStatus=this.editStatus||this.job?.status||'applied';
    requestAnimationFrame(()=>document.querySelector('.detail .tabs')?.scrollIntoView({block:'nearest'}));
  }
  logoUrl(id:number|null,original:string){return id?'/api/companies/'+id+'/logo':original}
  broken(event:Event,alternate?:string){
    const image=event.target as HTMLImageElement;
    if(alternate && image.getAttribute('src')!==alternate){image.src=alternate;return}
    image.style.display='none';
  }
  showLogo(event:Event){const image=event.target as HTMLImageElement;image.style.display='block';image.style.opacity='1'}

  t(en:string,fa:string){return this.fa?fa:en}
  get locale(){return this.fa?'fa-IR':'en-US'}
  n(n:number){return n.toLocaleString(this.locale)}
  get key(){return this.filter.view || (this.filter.fresh?'new':'')}
  get heading(){
    const saved=this.info?.searches.find(s=>s.id===this.selectedSearch);
    const nav=this.nav.find(n=>n.key===this.key)!;
    return saved?.name || this.t(nav.en,nav.fa);
  }
  get hasAlerts(){return this.info?.alerts.some(a=>!a.seen)}
  get filterCount(){return (this.filter.technology?1:0)+Object.entries(this.filter).filter(([k,v])=>!['q','sort','view','exactCompany','technology'].includes(k)&&(v||v===0)).length}
  get active(){return this.info?.sites.some(s=>s.running)}
  private content?:{job:Job;fa:boolean;value:ReturnType<typeof sections>};
  reading(job:Job){
    if(this.content?.job!==job||this.content?.fa!==this.fa)this.content={job,fa:this.fa,value:sections(job,this.fa)};
    return this.content.value;
  }
  async copyLink(job:Job){
    try{
      await navigator.clipboard.writeText(job.url);
      this.notify(this.t('Job link copied','پیوند آگهی کپی شد'));
    }catch{
      this.notify(this.t('Could not copy the link. Open the listing to copy its address.','کپی پیوند ممکن نشد. آگهی اصلی را باز کنید.'));
    }
  }
  get unread(){return this.info?.alerts.filter(a=>!a.seen).length||0}
  ngOnInit(){
    this.preferences();this.route();if(!this.directory&&!this.analytics&&!this.filter.source)this.load();this.update();
    this.timers['refresh']=window.setInterval(()=>this.update(),8000);
  }
  ngOnDestroy(){Object.values(this.timers).forEach(id=>clearInterval(id))}
  preferences(){
    document.documentElement.lang=this.fa?'fa':'en';
    document.documentElement.dir=this.fa?'rtl':'ltr';
    document.documentElement.classList.toggle('dark',this.dark);
    localStorage.setItem('lang',this.fa?'fa':'en');
    localStorage.setItem('theme',this.dark?'dark':'light');
    localStorage.setItem('collapse',this.collapse?'yes':'no');
  }
  date(value?:string|null,full=false){
    if(!value)return '—';
    return new Date(value).toLocaleString(this.locale,{month:'short',day:'numeric',...(full?{hour:'2-digit',minute:'2-digit'}:{})});
  }
  ago(value:string|null){
    if(!value)return '';
    const min=Math.max(0,Math.floor((Date.now()-Date.parse(value))/60000));
    if(min===0)return this.t('Just now','همین حالا');
    return min<60 ? this.t(min+'m ago',this.n(min)+' دقیقه پیش') : min<1440 ?
      this.t(Math.floor(min/60)+'h ago',this.n(Math.floor(min/60))+' ساعت پیش') : this.date(value);
  }
  type(s:string){return ({'full-time':this.t('Full-time','تمام‌وقت'),'part-time':this.t('Part-time','پاره‌وقت'),
    'internship':this.t('Internship','کارآموزی'),'contract':this.t('Contract','قراردادی')} as Record<string,string>)[s.toLowerCase().replace('_','-')]||s}
  status(s:string){return ({applied:this.t('Applied','ارسال شده'),interview:this.t('Interview','مصاحبه'),
    offered:this.t('Offered','پیشنهاد همکاری'),rejected:this.t('Rejected','رد شده')} as Record<string,string>)[s]||this.t('Not applied','اقدام نشده')}
  boardNames=Object.keys(boards) as Board[];
  site(s:string){return boards[s as Board]?.[0]??s}
  companyBoards(c:Company){return this.boardNames.filter(key=>c[key]>0).map(key=>this.site(key)).join(' · ')}
  initials(s:string){return (s||'•').split(/[ |]+/).slice(0,2).map(w=>w[0]).join(' ').toUpperCase()}
  color(s:string){return 'tone'+([...(s||'x')].reduce((n,v)=>n+v.charCodeAt(0),0)%6)}
  notify(s:string){
    this.toast=s;clearTimeout(this.timers['toast']);
    this.timers['toast']=window.setTimeout(()=>{this.toast='';this.cd.markForCheck()},3000);this.cd.markForCheck();
  }
  private refreshRequested=false;
  private scheduleRevision=0;
  async update(force=false){
    if(this.busy){this.refreshRequested ||= force;return}
    this.busy=true;
    const revision=this.scheduleRevision;
    try{
      const data=await api<Overview>('overview');
      // A schedule may have been saved while this overview was being read.
      if(revision!==this.scheduleRevision){this.refreshRequested=true;return}
      const refresh=this.offline || this.info && (this.info.total!==data.total || this.info.fresh!==data.fresh);
      this.info=data;this.offline=false;
      if(refresh && !this.loading&&!this.analytics&&!this.directory&&this.filter.view!=='unseen')this.load(false);
      if(data.desktop.length && 'Notification' in window && Notification.permission==='granted'){
        for(const a of data.desktop){
          const n=new Notification(a.label,{body:a.title,tag:'js-'+a.id,icon:'/mark.svg'});
          n.onclick=()=>{window.focus();this.openAlert(a)};
        }
        await api('alerts/desktop','POST',data.desktop.map(a=>a.id));
      }
    }catch{this.offline=true}
    finally{
      this.busy=false;
      if(this.refreshRequested){this.refreshRequested=false;this.update()}
      this.cd.markForCheck();
    }
  }
  async load(reset=true){
    if(reset)this.page=1;
    const seq=++this.sequence;
    this.loading=true;
    try{
      const data=await api<{items:Job[],total:number}>('jobs/query','POST',{filters:this.filter,page:this.page,groupDuplicates:this.grouped});
      if(seq!==this.sequence)return;
      this.rows=data.items;this.total=data.total;this.error='';
      if(this.page>1&&!data.items.length){this.page--;this.load(false);return}
      const previous=!reset && data.items.find(j=>j.id===this.job?.id);
      if(previous)this.job=previous;
      else if(!reset&&this.job&&this.detailOpen){
        const current=this.job;
        const group=data.items.find(r=>r.copies.some(c=>c.id===current.id));
        if(group)current.copies=group.copies;
      }
      else if(!this.detailOpen || reset)this.select(data.items[0],false);
      if(reset)document.querySelector('.results')?.scrollTo(0,0);
    }catch{this.error=this.t('Could not load jobs. Retry','دریافت اطلاعات ناموفق بود. تلاش مجدد')}
    finally{if(seq===this.sequence)this.loading=false;this.cd.markForCheck()}
  }
  go(key:string){
    this.leaveDirectory();
    this.mobile=false;this.selectedSearch=0;this.detailOpen=false;
    this.filter={...empty(),view:key==='new'?'':key,fresh:key==='new'};this.load();
  }
  input(){clearTimeout(this.timers['q']);this.timers['q']=window.setTimeout(()=>this.load(),300)}
  select(j?:Job,open=true){
    if(j&&open&&!j.readAt)this.mark(j,true);
    this.job=j;this.detailOpen=!!j&&open;this.detailTab='description';
    document.querySelector('.detail')?.scrollTo(0,0);
    this.notes=j?.notes||'';this.tags=j?.tags||'';this.editStatus=j?.status||'';
  }
  pageBy(n:number){this.page+=n;this.detailOpen=false;this.load(false);document.querySelector('.results')?.scrollTo(0,0)}
  async act(work:()=>Promise<void>){
    try{await work();await this.update()}catch{this.notify(this.t('Could not save changes. Please retry.','ذخیره نشد. دوباره تلاش کنید.'))}
    this.cd.markForCheck();
  }
  edit(j:Job,change:Partial<Job>){
    return this.act(async()=>{
      const value={...j,...change};
      const result=await api<Job>('jobs/'+j.id,'PUT',{id:j.id,bookmark:value.bookmark,hidden:value.hidden,status:value.status,notes:value.notes,tags:value.tags});
      result.copies=j.copies;Object.assign(j,result);
      if(this.job?.id===j.id)Object.assign(this.job,result);
      if('notes' in change)this.notify(this.t('Changes saved','تغییرات ذخیره شد'));
      if('hidden' in change || (this.filter.view && this.filter.view!=='unseen') || this.filter.tag || this.filter.status){this.detailOpen=false;await this.load(false)}
    });
  }
  open(modal:string){this.expandTech=false;this.modal=modal;this.mobile=false;this.draft={...this.filter}}
  clearDraft(){this.draft={...empty(),q:this.filter.q}}
  apply(){if(this.invalidRange)return;this.filter={...this.draft,technology:this.techList(this.draft).join(', '),exactCompany:this.draft.exactCompany&&this.draft.company===this.filter.company};this.selectedSearch=0;this.modal='';this.load()}
  saveDialog(s?:Search){
    this.editing=s?.id||0;this.name=s?.name||'';
    this.channels={inApp:s?.inApp??true,desktop:!!s?.desktop,telegram:!!s?.telegram};
    this.searchFilters=s?JSON.parse(s.criteria):{...this.filter};this.open('save');
  }
  saveSearch(){
    this.act(async()=>{
      if(this.channels.desktop && (!('Notification' in window)||await Notification.requestPermission()!=='granted')){
        this.notify(this.t('Allow desktop notifications in your browser first.','ابتدا اعلان‌های مرورگر را فعال کنید.'));return;
      }
      await api('searches','POST',{id:this.editing,name:this.name,filters:this.searchFilters,...this.channels});
      this.modal='';this.notify(this.t('Search saved','جستجو ذخیره شد'));
    });
  }
  removeSearch(){
    this.act(async()=>{await api('searches/'+this.editing,'DELETE');this.modal='';if(this.selectedSearch===this.editing)this.go('')});
  }
  use(s:Search){this.leaveDirectory();this.filter={...empty(),...JSON.parse(s.criteria)};this.selectedSearch=s.id;this.mobile=false;this.load()}
  siteSaved(saved:Site){
    this.scheduleRevision++;
    if(this.info)this.info={...this.info,sites:this.info.sites.map(s=>s.name===saved.name
      ? {...s,enabled:saved.enabled,minutes:saved.minutes,nextRun:saved.nextRun} : s)};
    this.cd.markForCheck();
    this.update(true);
  }
  async openAlert(a:Notice){this.act(async()=>{this.leaveDirectory();this.select(await api<Job>('jobs/'+a.jobId));this.modal='';this.cd.markForCheck()})}
  read(){this.act(async()=>{await api('alerts/read','POST')})}
  @HostListener('document:keydown',['$event'])
  keyDown(e:KeyboardEvent){
    if(e.key==='Escape'){if(this.modal)this.modal='';else this.mobile=this.detailOpen=false;return}
    if(this.modal||e.ctrlKey||e.metaKey||e.altKey||/INPUT|TEXTAREA|SELECT/.test((e.target as Element)?.tagName))return;
    if(e.key==='/'){e.preventDefault();document.getElementById('query')?.focus()}
    if(!this.analytics&&!this.directory && ['ArrowDown','ArrowUp'].includes(e.key)){
      const index=this.rows.findIndex(j=>this.isSelected(j))+(e.key==='ArrowDown'?1:-1);
      if(this.rows[index]){e.preventDefault();this.select(this.rows[index]);document.getElementById('row'+index)?.scrollIntoView({block:'nearest'})}
    }
  }
}

