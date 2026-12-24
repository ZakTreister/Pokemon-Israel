import {useLayoutEffect,useRef,useState,type ReactNode,type Ref} from 'react';
import {useLocation} from 'react-router-dom';
import Button from '../../components/ui/Button';
import {useAppSelector} from '../../hooks/redux';
import {ANALYTICS_ENABLED,browserAnalytics,candidate,pageFor,readConsent,writeConsent,type Consent} from './analytics';

export default function AnalyticsControls({available,children}:{available:boolean;children:(privacyControl:ReactNode,banner:ReactNode)=>ReactNode}){
  // This component is not mounted when the build flag is off.
  const location=useLocation();
  const auth=useAppSelector(state=>state.auth);
  const [consent,setConsent]=useState<Consent>(readConsent);
  const [settingsOpen,setSettingsOpen]=useState(false);
  const settingsButton=useRef<HTMLButtonElement>(null);
  const bannerRef=useRef<HTMLElement>(null);
  const eligible=available&&!auth.isLoading&&!auth.isAuthenticated&&candidate(location.pathname,location.hash);
  useLayoutEffect(()=>{
    const analytics=browserAnalytics();
    if(!eligible||consent!=='accepted'){analytics.suspend();return;}
    const main=document.getElementById('main-content');
    if(!main){analytics.suspend();return;}
    let end:Element|null=null;
    let observer:IntersectionObserver|undefined;
    const refresh=()=>{
      const marker=main.querySelector<HTMLElement>('[data-analytics-kind][data-analytics-id]');
      const page=pageFor(location.pathname,location.hash,marker?{kind:marker.dataset.analyticsKind,id:marker.dataset.analyticsId}:undefined);
      if(!page){analytics.suspend();return;}
      analytics.view(page,location.key);
      const next=page.contentId?main.querySelector('[data-analytics-end]'):null;
      if(next!==end){
        observer?.disconnect();
        end=next;
        if(end&&typeof IntersectionObserver!=='undefined'){
          observer=new IntersectionObserver(entries=>{if(entries.some(entry=>entry.isIntersecting))analytics.end();},{threshold:1});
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
      analytics.click(anchor.textContent||anchor.getAttribute('aria-label')||'',anchor.href,anchor.dataset.analyticsCta);
    };
    document.addEventListener('click',click,true);
    return()=>{mutations.disconnect();observer?.disconnect();document.removeEventListener('click',click,true);analytics.suspend();};
  },[eligible,consent,location.pathname,location.hash,location.key]);
  // Opening settings alone does not change consent. A refusal stops collection immediately.
  const choose=(value:Consent)=>{
    if(value!=='accepted')browserAnalytics().revoke();
    setConsent(value);writeConsent(value);setSettingsOpen(false);
    if(settingsOpen)settingsButton.current?.focus({preventScroll:true});
  };
  const enabled=ANALYTICS_ENABLED&&eligible;
  const showBanner=enabled&&(consent==='unknown'||settingsOpen);
  useLayoutEffect(()=>{
    if(settingsOpen&&showBanner)bannerRef.current?.focus({preventScroll:true});
  },[settingsOpen,showBanner]);
  const privacyControl=enabled?<button ref={settingsButton} type="button" aria-expanded={showBanner}
    aria-controls={showBanner?'analytics-consent-banner':undefined}
    className="text-white underline underline-offset-4 hover:text-gold focus-visible:outline focus-visible:outline-2 focus-visible:outline-gold"
    onClick={()=>setSettingsOpen(true)}>הגדרות פרטיות ומדידה</button>:null;
  const banner=showBanner?<AnalyticsConsentBanner bannerRef={bannerRef} onChoose={choose}/>:null;
  return <>{children(privacyControl,banner)}</>;
}

export function AnalyticsConsentBanner({bannerRef,onChoose}:{bannerRef?:Ref<HTMLElement>;onChoose:(value:Consent)=>void}){
  const choiceClass="h-auto min-h-11 flex-1 whitespace-normal";
  return <section id="analytics-consent-banner" ref={bannerRef} tabIndex={-1} dir="rtl" role="region" aria-label="הסכמה למדידת שימוש"
    className="pointer-events-auto mx-auto w-full max-w-2xl max-h-[60dvh] overflow-y-auto rounded-xl border-2 border-navy-500 bg-white p-4 text-navy-700 shadow-lg space-y-3">
      <h2 className="font-bold">מדידת שימוש באתר</h2>
      <p className="text-sm">אפשר לבחור לאפשר ל־Google Analytics למדוד שימוש בעמודי תוכן ציבוריים כדי לשפר את האתר. המדידה אינה חובה, אינה מיועדת לפרסום ואינה כוללת פרטי רישום ושחקנים. הבחירה ניתנת לשינוי בכל עת במהלך הגלישה.</p>
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" className={choiceClass} onClick={()=>onChoose('declined')}>לא לאפשר מדידה</Button>
        <Button type="button" variant="outline" className={choiceClass} onClick={()=>onChoose('accepted')}>אני בגיר/ה או הורה/אפוטרופוס ומאשר/ת מדידה</Button>
      </div>
  </section>;
}
