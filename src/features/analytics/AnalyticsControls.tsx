import {useLayoutEffect,useRef,useState,type ReactNode,type Ref} from 'react';
import {Link,useLocation} from 'react-router-dom';
import Button from '../../components/ui/Button';
import {useAppSelector} from '../../hooks/redux';
import {AGGREGATE_ENABLED,aggregateAnalytics} from './aggregateAnalytics';
import {ANALYTICS_ENABLED,browserAnalytics,candidate,pageFor,readConsent,writeConsent,type Consent} from './analytics';

export default function AnalyticsControls({available,children}:{available:boolean;children:(privacyControl:ReactNode,banner:ReactNode)=>ReactNode}){
  // This component is not mounted when the build flag is off.
  const location=useLocation();
  const auth=useAppSelector(state=>state.auth);
  const [consent,setConsent]=useState<Consent>(()=>ANALYTICS_ENABLED?readConsent():'unknown');
  const [settingsOpen,setSettingsOpen]=useState(false);
  const settingsButton=useRef<HTMLButtonElement>(null);
  const bannerRef=useRef<HTMLElement>(null);
  const eligible=available&&!auth.isLoading&&!auth.isAuthenticated&&candidate(location.pathname,location.hash);
  useLayoutEffect(()=>{
    // One DOM observer/click listener, independent destination eligibility.
    const firstParty=AGGREGATE_ENABLED?aggregateAnalytics():null;
    const google=ANALYTICS_ENABLED?browserAnalytics():null;
    if(!eligible){firstParty?.suspend();google?.suspend();return;}
    if(consent!=='accepted')google?.suspend();
    const sinks=[firstParty,consent==='accepted'?google:null].filter(sink=>sink!==null);
    if(!sinks.length)return;
    const suspend=()=>sinks.forEach(sink=>sink.suspend());
    const main=document.getElementById('main-content');
    if(!main){suspend();return;}
    let end:Element|null=null;
    let observer:IntersectionObserver|undefined;
    const refresh=()=>{
      const marker=main.querySelector<HTMLElement>('[data-analytics-kind][data-analytics-id]');
      const page=pageFor(location.pathname,location.hash,marker?{kind:marker.dataset.analyticsKind,id:marker.dataset.analyticsId}:undefined);
      if(!page){suspend();return;}
      sinks.forEach(sink=>sink.view(page,location.key));
      const next=page.contentId?main.querySelector('[data-analytics-end]'):null;
      if(next!==end){
        observer?.disconnect();
        end=next;
        if(end&&typeof IntersectionObserver!=='undefined'){
          observer=new IntersectionObserver(entries=>{if(entries.some(entry=>entry.isIntersecting))sinks.forEach(sink=>sink.end());},{threshold:1});
          observer.observe(end);
        }
      }
    };
    refresh();
    const mutations=new MutationObserver(refresh);
    mutations.observe(main,{childList:true,subtree:true});
    const click=(event:MouseEvent)=>{
      if(!(event.target instanceof Element))return;
      const anchor=event.target.closest<HTMLAnchorElement>('a[href]');
      if(!anchor)return;
      sinks.forEach(sink=>sink.click(anchor.textContent||anchor.getAttribute('aria-label')||'',anchor.href,anchor.dataset.analyticsCta));
    };
    document.addEventListener('click',click,true);
    return()=>{mutations.disconnect();observer?.disconnect();document.removeEventListener('click',click,true);suspend();};
  },[eligible,consent,location.pathname,location.hash,location.key]);
  // Opening settings alone does not change consent. A refusal stops collection immediately.
  const choose=(value:Consent)=>{
    if(value!=='accepted')browserAnalytics().revoke();
    setConsent(value);writeConsent(value);setSettingsOpen(false);
    if(settingsOpen)settingsButton.current?.focus();
  };
  const enabled=ANALYTICS_ENABLED&&eligible;
  const showBanner=enabled&&(settingsOpen||(!AGGREGATE_ENABLED&&consent==='unknown'));
  useLayoutEffect(()=>{
    if(settingsOpen&&showBanner)bannerRef.current?.focus();
  },[settingsOpen,showBanner]);
  const privacyControl=enabled?<button ref={settingsButton} type="button" aria-expanded={showBanner}
    aria-controls={showBanner?'analytics-consent-banner':undefined}
    className="text-white underline underline-offset-4 hover:text-gold focus-visible:outline focus-visible:outline-2 focus-visible:outline-gold"
    onClick={()=>setSettingsOpen(true)}>{AGGREGATE_ENABLED?'הגדרות מדידה אופציונלית (Google Analytics)':'הגדרות פרטיות ומדידה'}</button>:null;
  const banner=showBanner?<AnalyticsConsentBanner bannerRef={bannerRef} onChoose={choose} aggregateActive={AGGREGATE_ENABLED} onClose={AGGREGATE_ENABLED?()=>{setSettingsOpen(false);settingsButton.current?.focus();}:undefined}/>:null;
  return <>{children(privacyControl,banner)}</>;
}

export function AnalyticsConsentBanner({bannerRef,onChoose,aggregateActive=false,onClose}:{bannerRef?:Ref<HTMLElement>;onChoose:(value:Consent)=>void;aggregateActive?:boolean;onClose?:()=>void}){
  const choiceClass="h-auto min-h-11 min-w-0 whitespace-normal break-words px-2";
  return <section id="analytics-consent-banner" ref={bannerRef} tabIndex={-1} dir="rtl" role="region" aria-label="הסכמה למדידת שימוש"
    className="pointer-events-auto mx-auto w-full max-w-2xl cs-consent-panel max-h-[60dvh] overflow-y-auto rounded-xl border-2 border-navy-500 bg-white p-4 text-navy-700 shadow-lg space-y-3">
      <div className="flex justify-between items-center gap-2"><h2 className="font-bold">{aggregateActive?'מדידה אופציונלית ב־Google Analytics':'מדידת שימוש באתר'}</h2>{onClose&&<Button type="button" size="sm" variant="ghost" onClick={onClose}>סגור</Button>}</div>
      {aggregateActive&&<p className="text-sm">המדידה העצמאית המצטברת אינה תלויה בבחירה זו. אפשר לבחור בנוסף אם לאפשר מדידה באמצעות Google Analytics.</p>}
      <p className="text-sm">אפשר לאפשר ל־Google Analytics למדוד שימוש בעמודי תוכן ציבוריים בעזרת עוגיות ומזהים טכניים, לצורך שיפור האתר בלבד. אין חובה להסכים, לא מועברים פרטי רישום ושחקנים, וילדים אינם מאשרים מדידה בעצמם. הבחירה ניתנת לשינוי במהלך הגלישה. <Link to="/privacy/analytics" className="underline font-medium focus-visible:outline focus-visible:outline-2">מידע על פרטיות ומדידה</Link>.</p>
      <div className="grid grid-cols-2 gap-2">
        <Button type="button" variant="outline" className={choiceClass} onClick={()=>onChoose('declined')}>{aggregateActive?'לא לאפשר Google Analytics':'לא לאפשר מדידה'}</Button>
        <Button type="button" variant="outline" className={choiceClass} onClick={()=>onChoose('accepted')}>{aggregateActive?'אני בגיר/ה או הורה/אפוטרופוס ומאשר/ת Google Analytics':'אני בגיר/ה או הורה/אפוטרופוס ומאשר/ת מדידה'}</Button>
      </div>
  </section>;
}
