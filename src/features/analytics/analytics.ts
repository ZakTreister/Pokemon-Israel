// Never pass application/user objects, DOM text, raw URLs, or arbitrary events to Google.
import {FIXED_ANALYTICS_PAGES as fixed,PUBLIC_CONTENT_ID as publicId,CTA_NAMES as explicit,type PageKind,type Cta} from '../../../shared/analyticsTaxonomy.js';
export type {PageKind,Cta} from '../../../shared/analyticsTaxonomy.js';
export type Page = {kind:PageKind; path:string; contentId?:string};
type Marker = {kind?:string; id?:string};
export function candidate(path:string, hash:string):boolean {
  return Object.prototype.hasOwnProperty.call(fixed,path) || /^\/(content|events)\/[a-f0-9]{24}$/i.test(path)
    || (path==='/news' && /^#update-[a-f0-9]{24}$/i.test(hash));
}
export function pageFor(path:string,hash:string,marker?:Marker):Page|null {
  if(path==='/news' && hash.startsWith('#update-')){
    const id=hash.slice(8);
    return publicId.test(id)&&marker?.kind==='news_article'&&marker.id===id
      ? {kind:'news_article',path:'/news/article/'+id,contentId:id}:null;
  }
  const match=path.match(/^\/(content|events)\/([a-f0-9]{24})$/i);
  if(match){
    const kind=match[1]==='content'?'guide':'event';
    return marker?.kind===kind&&marker.id===match[2]
      ? {kind,path:'/'+match[1]+'/'+match[2],contentId:match[2]}:null;
  }
  // Never emit a raw hash, query, title, private identifier or unrecognized path.
  if(!Object.prototype.hasOwnProperty.call(fixed,path))return null;
  return {kind:fixed[path],path:path==='/events'?'/tournaments':path};
}
const sources=['google','bing','facebook','instagram','whatsapp','youtube','tiktok','newsletter','cardschool'];
const mediums=['organic','social','paid_social','cpc','referral','email','qr','messaging'];
export function campaignFor(search:string):Record<string,string> {
  const params=new URLSearchParams(search);
  const source=(params.get('utm_source')||'').toLowerCase();
  const medium=(params.get('utm_medium')||'').toLowerCase();
  const name=(params.get('utm_campaign')||'').toLowerCase();
  if(!sources.includes(source)||!mediums.includes(medium))return {};
  // A closed taxonomy, not free-form strings that might contain names, contact info or IDs.
  return {campaign_source:source,campaign_medium:medium,
    ...(/^cs_(league|allstars|event|trial|training|home)_20\d{2}(0[1-9]|1[0-2])(?:_[0-9]{1,3})?$/.test(name)?{campaign_name:name}:{})};
}
export function safeReferrer(referrer:string):string {
  try{
    const url=new URL(referrer);
    if(url.protocol!=='https:'&&url.protocol!=='http:')return '';
    const host=url.hostname.toLowerCase();
    const known=['google.com','google.co.il','bing.com','facebook.com','instagram.com','whatsapp.com','wa.me','youtube.com','tiktok.com'];
    const base=known.find(domain=>host===domain||host.endsWith('.'+domain));
    return base?'https://'+base+'/':'';
  }catch{return '';}
}
export function classifyCta(label:string,destination:string,placement?:string,kind?:PageKind):Cta|null{
  if(placement&&explicit.includes(placement as Cta))return placement as Cta;
  // Inspect only to classify; never forward href (which may contain a WhatsApp message/phone or form token).
  try{
    const host=new URL(destination,'https://cardschool.co.il').hostname;
    if(['wa.me','api.whatsapp.com','www.whatsapp.com','chat.whatsapp.com','whatsapp.com'].includes(host))return 'whatsapp';
    if(host==='lp.cardschool.co.il')return 'find_club';
  }catch{/* no event */}
  const text=label.trim().replace(/\s+/g,' ');
  if(['לאתגר השבוע','אתגר השבוע'].includes(text))return 'weekly_challenge';
  if(['מצאו חוג','מצא חוג','להרשמה לחוג','הירשמו לשיעור ניסיון'].includes(text))return 'find_club';
  if(kind==='event'&&['הרשמה','להרשמה','הירשמו','לחצו להרשמה'].includes(text))return 'event_registration';
  if(['הרשמה לאירוע','להרשמה לאירוע','הירשמו לאירוע','להרשמה לטורניר','הרשמה לטורניר'].includes(text))return 'event_registration';
  if(['וואטסאפ','ווטסאפ','WhatsApp'].includes(text))return 'whatsapp';
  return null;
}
// Flush/disable the previous measurement before SPA history changes. Both
// adapters share the same validated page boundary.
export function guardNavigation(browser:Window,suspend:(reset:boolean)=>void,active:()=>Page|null){
  const history=browser.history,location=browser.location;
  for(const key of ['pushState','replaceState'] as const){
    const original=history[key];
    history[key]=function(data:unknown,unused:string,url?:string|URL|null){
      if(url!=null&&new URL(url,location.href).href!==location.href)suspend(true);
      return original.call(this,data,unused,url);
    };
  }
  browser.addEventListener('popstate',()=>suspend(true),true);
  browser.addEventListener('hashchange',()=>{
    const page=active(),loc=browser.location;
    if(page&&pageFor(loc.pathname,loc.hash,page.contentId?{kind:page.kind,id:page.contentId}:undefined)?.path!==page.path)suspend(true);
  },true);
}
export const MEASUREMENT_ID=(import.meta.env.VITE_GA_MEASUREMENT_ID||'').trim();
export const ANALYTICS_ENABLED=import.meta.env.VITE_GA_ENABLED==='true'&&/^G-[A-Z0-9]{6,20}$/.test(MEASUREMENT_ID);
type GoogleWindow=Window & {csAnalyticsDataLayer?:IArguments[]} & Record<string,unknown>;
type AnalyticsEvent='page_view'|'content_view'|'content_end'|'cta_click';
const consentKey='cardschool-analytics-consent-v1';
const privacy={ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied',analytics_storage:'granted'};
export type Consent='unknown'|'accepted'|'declined';
export function readConsent():Consent {
  try{const value=window.sessionStorage.getItem(consentKey);return value==='accepted'||value==='declined'?value:'unknown';}catch{return 'unknown';}
}
export function writeConsent(value:Consent) {
  try{window.sessionStorage.setItem(consentKey,value);}catch{/* session-only state in React */}
}
export class Analytics {
  private active:Page|null=null;
  private lastView='';
  private previousLocation='';
  private currentContext:Record<string,string>={};
  private opened=false;
  private endSent=false;
  private acquisition:ReturnType<typeof campaignFor>;
  private referrer:string;
  private guardInstalled=false;
  private authBlocked=false;
  constructor(private browser:Window,private doc:Document,private id:string,private enabled:boolean){
    this.acquisition=candidate(browser.location.pathname,browser.location.hash)?campaignFor(browser.location.search):{};
    this.referrer=safeReferrer(doc.referrer);
    // Avoid allowing arbitrary UTM source/medium from the browser location to
    // become implicit campaign values when a tag is malformed or absent.
    if(!('campaign_source' in this.acquisition)){
      const ref=this.referrer?new URL(this.referrer).hostname:'';
      this.acquisition={
        campaign_source:ref||'(direct)',
        campaign_medium:ref?(ref==='google.com'||ref==='google.co.il'||ref==='bing.com'?'organic':'referral'):'(none)'
      };
    }
    if(enabled)this.suspend();
  }
  private get globals(){return this.browser as unknown as GoogleWindow;}
  // Google documents ga-disable-ID as a per-property collection opt-out. Set it
  // synchronously BEFORE the router changes the browser URL, not in a late effect.
  suspend(reset=false){
    if(!this.enabled)return;
    this.globals['ga-disable-'+this.id]=true;
    this.active=null;
    if(reset){this.lastView='';this.endSent=false;}
  }
  setAuthBlocked(blocked:boolean){
    this.authBlocked=blocked;
    if(blocked)this.suspend();
  }
  installNavigationGuard(){
    if(!this.enabled||this.guardInstalled)return;
    this.guardInstalled=true;
    guardNavigation(this.browser,reset=>this.suspend(reset),()=>this.active);
  }
  private command(...args:unknown[]){
    // The Google tag consumes the Arguments object from its named data layer.
    if(!args.length)return;
    // eslint-disable-next-line prefer-rest-params -- gtag consumes the native Arguments object.
    this.globals.csAnalyticsDataLayer?.push(arguments);
  }
  private location(page:Page){return this.browser.location.origin+page.path;}
  private context(page:Page){
    return {page_location:this.location(page),page_title:page.kind,
      page_referrer:this.previousLocation||this.referrer,content_type:page.kind,
      content_id:page.contentId||''};
  }
  view(page:Page,viewKey:string){
    if(!this.enabled||this.authBlocked)return;
    // Only the validated current page can activate the tag.
    const actual=this.browser.location;
    if(pageFor(actual.pathname,actual.hash,page.contentId?{kind:page.kind,id:page.contentId}:undefined)?.path!==page.path){this.suspend();return;}
    const key=viewKey+'|'+page.path;
    if(this.active?.path===page.path&&key===this.lastView)return;
    const context=key===this.lastView?this.currentContext:this.context(page);
    this.currentContext=context;
    const wasOpened=this.opened;
    if(!this.opened){
      this.opened=true;
      this.globals.csAnalyticsDataLayer=[];
      this.command('consent','default',privacy);
      // Configure safe defaults before the Google tag's initialization event.
      // Some remotely configured Google tags auto-initialize on gtag('js').
      const config={...context,
        campaign_id:'(not set)',campaign_content:'(not set)',campaign_term:'(not set)',campaign_name:'(not set)',
        ...this.acquisition,send_page_view:false,
        allow_google_signals:false,allow_ad_personalization_signals:false,allow_enhanced_conversions:false,
        url_passthrough:false,ads_data_redaction:true,
        cookie_domain:'none',cookie_expires:86400*7,cookie_update:false};
      this.command('set',config);
      this.command('js',new Date());
      this.command('config',this.id,config);
      this.acquisition={};
      const script=this.doc.createElement('script');
      script.async=true;
      script.referrerPolicy='no-referrer';
      script.src='https://www.googletagmanager.com/gtag/js?id='+encodeURIComponent(this.id)+'&l=csAnalyticsDataLayer';
      this.doc.head.appendChild(script);
    }
    // Update the actual destination configuration as well as the global
    // context, so automatic engagement cannot retain the previous page.
    if(wasOpened)this.command('config',this.id,{...context,update:true,send_page_view:false});
    this.command('set',context);
    this.active=page;
    this.globals['ga-disable-'+this.id]=false;
    if(key===this.lastView)return;
    this.lastView=key;
    this.endSent=false;
    this.emit('page_view');
    if(page.contentId)this.emit('content_view');
    this.previousLocation=this.location(page);
  }
  private emit(event:AnalyticsEvent,extra:Record<string,string>={}){
    const page=this.active;
    if(!this.enabled||this.authBlocked||!page||this.globals['ga-disable-'+this.id]!==false)return;
    const actual=this.browser.location;
    if(pageFor(actual.pathname,actual.hash,page.contentId?{kind:page.kind,id:page.contentId}:undefined)?.path!==page.path)return;
    this.command('event',event,{...this.currentContext,...extra,send_to:this.id});
  }
  cta(name:Cta){if(explicit.includes(name))this.emit('cta_click',{cta_name:name});}
  click(label:string,destination:string,placement?:string){
    const cta=classifyCta(label,destination,placement,this.active?.kind);
    if(cta)this.cta(cta);
  }
  end(){
    if(!this.active?.contentId||this.endSent)return;
    this.endSent=true;
    this.emit('content_end');
  }
  revoke(){
    this.suspend();
    if(!this.enabled||!this.opened)return;
    clearLegacyGaCookies(this.doc,this.id);
  }
}
// Clear only cookies created by this integration; never read cookie values or
// touch login/session storage. Used on withdrawal and on the provider switch.
export function clearLegacyGaCookies(doc:Document,id:string){
  if(!/^G-[A-Z0-9]{6,20}$/.test(id))return;
  for(const name of ['_ga','_ga_'+id.slice(2)])doc.cookie=name+'=; Max-Age=0; Path=/; SameSite=Lax';
}
let singleton:Analytics|undefined;
export function browserAnalytics(){
  return singleton??=new Analytics(window,document,MEASUREMENT_ID,ANALYTICS_ENABLED);
}
export function installAnalyticsGuard(){if(ANALYTICS_ENABLED)browserAnalytics().installNavigationGuard();}
