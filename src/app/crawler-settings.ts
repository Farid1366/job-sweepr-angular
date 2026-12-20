import { Component, ElementRef, EventEmitter, Input, Output, ViewChild, ChangeDetectorRef, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { api, Board, boards, boardIcon, Overview, Run, Site } from './models';

@Component({
  selector: 'crawler-settings',
  imports: [FormsModule],
  templateUrl: './crawler-settings.html',
  styleUrl: './crawler-settings.css'
})
export class CrawlerSettings {
  @Input() info?: Overview;
  @Input() fa = false;
  @Input() offline = false;
  @Input() refreshing = false;
  @Output() dismiss = new EventEmitter<void>();
  @Output() browse = new EventEmitter<string>();
  @Output() reload = new EventEmitter<void>();
  @Output() notice = new EventEmitter<string>();
  @Output() saved = new EventEmitter<Site>();
  @ViewChild('scroller') scroller?: ElementRef<HTMLElement>;
  private cd = inject(ChangeDetectorRef);

  history = false;
  filter = '';
  expanded = '';
  custom = '';
  minutes: number | null = null;
  saving: Record<string, boolean> = {};
  errors: Record<string, string> = {};
  presets = [5, 10, 15, 30, 60, 120, 360, 720, 1440];
  get sources() { return this.info?.sites ?? []; }
  get running() { return this.sources.filter(s => s.running).length; }
  get enabled() { return this.sources.filter(s => s.enabled).length; }
  get runs() { return (this.info?.runs ?? []).filter(r => !this.filter || r.source === this.filter); }
  get valid() { return this.minutes !== null && Number.isInteger(this.minutes) && this.minutes >= 1 && this.minutes <= 10080; }
  get locale() { return this.fa ? 'fa-IR' : 'en-US'; }
  t(en: string, fa: string) { return this.fa ? fa : en; }
  n(value: number) { return value.toLocaleString(this.locale); }
  name(key: string) { return boards[key as Board]?.[0] ?? key; }
  icon=boardIcon;
  interval(m: number) {
    if (m === 1440) return this.t('1 day', '۱ روز');
    if (m % 60 === 0) return this.n(m / 60) + this.t(m === 60 ? ' hour' : ' hours', ' ساعت');
    return this.n(m) + this.t(' min', ' دقیقه');
  }
  date(value?: string | null, format: 'date'|'time'|'both' = 'both') {
    if (!value) return '—';
    return new Intl.DateTimeFormat(this.locale, {
      ...(format !== 'time' ? { month: 'short', day: 'numeric' } as const : {}),
      ...(format !== 'date' ? { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' } as const : {})
    }).format(new Date(value));
  }
  next(site: Site) {
    if (!site.enabled) return this.t('Paused', 'متوقف');
    if (!site.nextRun || Date.parse(site.nextRun) <= Date.now()) return this.t('Due now', 'اکنون');
    return this.date(site.nextRun,'time');
  }
  relative(value: string) {
    const minutes = (Date.parse(value) - Date.now()) / 60000;
    if (Math.abs(minutes) < 1) return minutes > 0 ? this.t('In <1 min','کمتر از ۱ دقیقه دیگر') : this.t('Just now','همین حالا');
    const unit = Math.abs(minutes) < 60 ? 'minute' : Math.abs(minutes) < 1440 ? 'hour' : 'day';
    const count = minutes / (unit === 'day' ? 1440 : unit === 'hour' ? 60 : 1);
    return new Intl.RelativeTimeFormat(this.locale, { style: 'short' }).format(Math.round(count),unit);
  }
  remaining(site: Site) {
    if (!site.enabled || !site.nextRun || Date.parse(site.nextRun) <= Date.now()) return '';
    return this.relative(site.nextRun);
  }
  runState(run: Run) {
    if (!run.ended) return this.t('Running','در حال اجرا');
    if (run.error === 'Interrupted') return this.t('Stopped','متوقف شد');
    if (run.error) return run.checked ? this.t('Warning','هشدار') : this.t('Failed','ناموفق');
    return this.t('Completed','تکمیل شد');
  }
  duration(run: Run) {
    const seconds = Math.max(0,Math.floor(((run.ended ? Date.parse(run.ended) : Date.now()) - Date.parse(run.started)) / 1000));
    const m = Math.floor(seconds / 60);
    return (m ? this.n(m) + this.t('m ', ' د ') : '') + this.n(seconds % 60) + this.t('s',' ث');
  }
  showHistory(display: boolean, source = '') {
    this.history = display;
    this.filter = source;
    this.scroller?.nativeElement.scrollTo(0,0);
  }
  chooseInterval(site: Site, select: HTMLSelectElement) {
    const choice = select.value;
    select.value = String(site.minutes);
    if (choice === 'custom') {
      this.custom = site.name;
      this.minutes = site.minutes;
      window.setTimeout(() => {
        const input = document.getElementById('custom-minutes') as HTMLInputElement | null;
        input?.focus();
        input?.select();
        input?.closest('form')?.scrollIntoView({block:'nearest'});
      });
    } else {
      this.custom = '';
      this.save(site,site.enabled,Number(choice));
    }
  }
  async save(site: Site, enabled: boolean, minutes: number) {
    if (this.saving[site.name] || !Number.isInteger(minutes) || minutes < 1 || minutes > 10080) return;
    const key = site.name;
    this.saving[key] = true;
    this.errors[key] = '';
    try {
      const updated = await api<Site>('sites/' + key, 'PUT', {enabled,minutes});
      if (this.custom === key) this.custom = '';
      this.saved.emit(updated);
      const text = !enabled && site.enabled ? this.t('Schedule paused','زمان‌بندی متوقف شد') :
        this.t('Every ','هر ') + this.interval(minutes);
      this.notice.emit(this.name(key) + ' · ' + text);
    } catch {
      this.errors[key] = this.t('Schedule could not be saved. Try again.', 'ذخیره زمان‌بندی ناموفق بود. دوباره تلاش کنید.');
    } finally {
      this.saving[key] = false;
      this.cd.markForCheck();
    }
  }
  async run(site: Site) {
    const key = site.name;
    if (site.running || this.saving[key]) return;
    this.saving[key] = true;
    this.errors[key] = '';
    try {
      await api('sites/' + key + '/run', 'POST');
      this.notice.emit(this.name(key) + ' · ' + this.t('Run requested','درخواست اجرا ثبت شد'));
      this.reload.emit();
    } catch {
      this.errors[key] = this.t('Could not start the crawler. Try again.', 'اجرای خزنده ناموفق بود. دوباره تلاش کنید.');
    } finally {
      this.saving[key] = false;
      this.cd.markForCheck();
    }
  }
}
