import {ANALYTICS_ENABLED,campaignFor,classifyCta,guardNavigation,pageFor,safeReferrer,candidate,type Page} from './analytics';
import {MAX_READING_SECONDS,READING_STEP_SECONDS,SOURCE_NAMES,type Source,type Cta} from '../../../shared/analyticsTaxonomy.js';

// Never run two analytics providers together. The server has a separate
// default-off switch; both must be enabled only after privacy/log review.
export const AGGREGATE_ENABLED=!ANALYTICS_ENABLED&&import.meta.env.VITE_FIRST_PARTY_ANALYTICS==='true';
type Payload={kind:Page['kind'];contentId?:string}&(
  {event:'view';source:Source}|{event:'cta';cta:Cta}|{event:'reading';seconds:number;completed:boolean}
);
type Send=(payload:Payload)=>void;
export function classifySource(search:string,referrer:string):Source{
  const campaign=campaignFor(search);
  if(campaign.campaign_medium==='qr')return 'qr';
  if(campaign.campaign_source&&SOURCE_NAMES.includes(campaign.campaign_source as Source))return campaign.campaign_source as Source;
  const safe=safeReferrer(referrer);
  if(safe){
    const host=new URL(safe).hostname;
    if(host==='google.co.il')return 'google';
    if(host==='wa.me')return 'whatsapp';
    const source=host.split('.')[0] as Source;
    if(SOURCE_NAMES.includes(source))return source;
  }
  return referrer?'other':'direct_unknown';
}
export function sendAggregate(browser:Window,payload:Payload){
  // No token, cookie, URL, referrer, identifier, retry or free text.
  void browser.fetch('/api/site-analytics/collect',{method:'POST',headers:{'Content-Type':'application/json'},
    credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',cache:'no-store',keepalive:true,
    body:JSON.stringify(payload)}).catch(()=>{/* best effort; never log payloads */});
}
type View={page:Page;key:string;viewKey:string;elapsed:number;started:number|null;completed:boolean};
export class AggregateAnalytics{
  private active:View|null=null;
  private blocked=false;
  private shown=false;
  private guardInstalled=false;
  private first=true;
  private initialSource:Source;
  private lastKey='';
  private cancelledKey='';
  private restorable:{page:Page;viewKey:string}|null=null;
  constructor(private browser:Window,private doc:Document,private enabled:boolean,
    private send:Send=payload=>sendAggregate(browser,payload),private now=()=>performance.now()){
    this.initialSource=candidate(browser.location.pathname,browser.location.hash)
      ?classifySource(browser.location.search,doc.referrer):'internal';
  }
  private allowed(){
    const nav=this.browser.navigator as Navigator & {globalPrivacyControl?:boolean};
    return this.enabled&&!this.blocked&&nav?.globalPrivacyControl!==true&&nav?.doNotTrack!=='1';
  }
  private current(page:Page){
    const {pathname,hash}=this.browser.location;
    return pageFor(pathname,hash,page.contentId?{kind:page.kind,id:page.contentId}:undefined)?.path===page.path;
  }
  private emit(page:Page,event:Omit<Extract<Payload,{event:'view'}>,'kind'|'contentId'>|Omit<Extract<Payload,{event:'cta'}>,'kind'|'contentId'>|Omit<Extract<Payload,{event:'reading'}>,'kind'|'contentId'>){
    if(!this.allowed())return;
    this.send({kind:page.kind,...(page.contentId?{contentId:page.contentId}:{}),...event});
  }
  private pause(){
    if(this.active?.started!=null){
      this.active.elapsed+=Math.max(0,this.now()-this.active.started);
      this.active.started=null;
    }
  }
  private resume(){
    if(this.active&&this.shown&&this.active.started===null&&this.doc.visibilityState==='visible'&&this.allowed()&&this.current(this.active.page)){
      this.active.started=this.now();
    }
  }
  private finish(){
    const view=this.active;
    if(!view)return;
    this.pause();this.active=null;this.shown=false;
    if(view.page.kind==='guide'){
      const seconds=Math.min(MAX_READING_SECONDS,Math.round(view.elapsed/1000/READING_STEP_SECONDS)*READING_STEP_SECONDS);
      this.emit(view.page,{event:'reading',seconds,completed:view.completed});
    }
  }
  suspend(reset=false){
    if(reset){this.finish();this.lastKey='';this.cancelledKey='';this.restorable=null;}
    else {this.shown=false;this.pause();} // StrictMode/mutation cleanup is not another view.
  }
  setAuthBlocked(blocked:boolean){
    this.blocked=blocked;
    if(blocked)this.restorable=null;
    // Authentication must never flush or resume a public visitor sample.
    if(blocked&&this.active){this.cancelledKey=this.active.key;this.active=null;this.shown=false;}
  }
  installNavigationGuard(){
    if(!this.enabled||this.guardInstalled)return;
    this.guardInstalled=true;
    guardNavigation(this.browser,reset=>this.suspend(reset),()=>this.active?.page??null);
    this.doc.addEventListener('visibilitychange',()=>{this.pause();this.resume();});
    this.browser.addEventListener('pagehide',()=>{
      const previous=this.active;this.suspend(true);
      if(previous)this.restorable={page:previous.page,viewKey:previous.viewKey};
    });
    this.browser.addEventListener('pageshow',event=>{
      const restore=this.restorable;this.restorable=null;
      if(event.persisted&&restore)this.view(restore.page,restore.viewKey);
    });
  }
  view(page:Page,viewKey:string){
    if(!this.allowed()||!this.current(page))return;
    const key=viewKey+'|'+page.path;
    if(key===this.cancelledKey)return;
    if(this.active?.key===key){this.shown=true;this.resume();return;}
    if(key===this.lastKey)return;
    this.finish();
    const tagged=classifySource(this.browser.location.search,'');
    const source=this.first?this.initialSource:tagged==='direct_unknown'?'internal':tagged;
    this.first=false;this.lastKey=key;
    this.active={page,key,viewKey,elapsed:0,started:null,completed:false};this.shown=true;
    this.emit(page,{event:'view',source});
    this.resume();
  }
  click(label:string,destination:string,placement?:string){
    const page=this.active?.page;
    if(!this.shown||!page||!this.current(page))return;
    const cta=classifyCta(label,destination,placement,page.kind);
    if(cta)this.emit(page,{event:'cta',cta});
  }
  end(){
    if(this.shown&&this.active?.page.kind==='guide'&&this.current(this.active.page))this.active.completed=true;
  }
}
let singleton:AggregateAnalytics|undefined;
export function aggregateAnalytics(){
  return singleton??=new AggregateAnalytics(window,document,AGGREGATE_ENABLED);
}
