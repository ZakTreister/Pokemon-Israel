import {useLayoutEffect,useState} from 'react';
import {useLocation} from 'react-router-dom';
import Button from '../../components/ui/Button';
import {useAppSelector} from '../../hooks/redux';
import {ANALYTICS_ENABLED,browserAnalytics,candidate,pageFor,readConsent,writeConsent,type Consent} from './analytics';

export default function AnalyticsControls({available}:{available:boolean}){
  // This component is not mounted when the build flag is off.
  const location=useLocation();
  const auth=useAppSelector(state=>state.auth);
  const [consent,setConsent]=useState<Consent>(readConsent);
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
  // A consent change in the same tab stops collection immediately; no writes to the tag before acceptance.
  const choose=(value:Consent)=>{
    if(value!=='accepted')browserAnalytics().revoke();
    setConsent(value);writeConsent(value);
  };
  if(!ANALYTICS_ENABLED||!eligible)return null;
  if(consent!=='unknown')return <div dir="rtl" className="container py-2 text-center">
    <Button variant="ghost" size="sm" onClick={()=>choose('unknown')}>הגדרות פרטיות ומדידה</Button>
  </div>;
  return <section dir="rtl" role="region" aria-label="הסכמה למדידת שימוש" className="container py-4">
    <div className="cs-public-card p-4 space-y-3">
      <h2 className="font-bold">מדידת שימוש באתר</h2>
      <p>אפשר לבחור לאפשר ל־Google Analytics למדוד שימוש בעמודי תוכן ציבוריים כדי לשפר את האתר. המדידה אינה חובה, אינה מיועדת לפרסום ואינה כוללת פרטי רישום ושחקנים. הבחירה ניתנת לשינוי בכל עת במהלך הגלישה.</p>
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" onClick={()=>choose('declined')}>לא לאפשר מדידה</Button>
        <Button className="whitespace-normal h-auto min-h-10" onClick={()=>choose('accepted')}>אני בגיר/ה או הורה/אפוטרופוס ומאשר/ת מדידה</Button>
      </div>
    </div>
  </section>;
}
