import { ReactNode, useLayoutEffect, useRef } from 'react';
import {useLocation} from 'react-router-dom';
import SiteSettingsProvider,{useSiteSettings} from '../../features/siteSettings/SiteSettingsProvider';
import {pageActive} from '../../../shared/siteSettings';
import {staticContentLinkTarget} from '../../../shared/contentLinkTargets';
import NotFoundPage from '../../pages/NotFoundPage';
import RouteScroll from './RouteScroll';
import Header from './Header';
import Footer from './Footer';
import {StaticContentPageLinks} from '../content/ContentPageLinks';
import AnalyticsControls from '../../features/analytics/AnalyticsControls';
import {AGGREGATE_ENABLED} from '../../features/analytics/aggregateAnalytics';
import {ANALYTICS_ENABLED} from '../../features/analytics/analytics';
import FloatingTrialCTA from './FloatingTrialCTA';

interface LayoutProps {
  children: ReactNode;
}

export default function Layout({children}:LayoutProps){const {pathname}=useLocation();return <SiteSettingsProvider navigationKey={pathname}><LayoutContent>{children}</LayoutContent></SiteSettingsProvider>;}
function LayoutContent({ children }: LayoutProps) {
  const {pathname}=useLocation();
  const {settings,status}=useSiteSettings();
  const target=staticContentLinkTarget(pathname);
  const waiting=!!target&&target!=='/'&&status==='loading';
  const unavailable=!!target&&target!=='/'&&status==='error';
  const disabled=!pageActive(settings,pathname);
  const publicSite=!/^\/(?:manage|admin|dashboard)(?:\/|$)/.test(pathname);
  const stars=/^\/(?:all-stars|teams)(?:\/|$)/.test(pathname);
  const page=(privacyControl:ReactNode=null,banner:ReactNode=null)=><>
      <RouteScroll />
      <Header />
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:right-2 focus:z-50 focus:rounded focus:bg-white focus:p-3 focus:text-navy-700"
      >
        דילוג לתוכן
      </a>
      {banner&&<ConsentDock>{banner}</ConsentDock>}
      <main id="main-content" className="min-w-0 flex-1" tabIndex={-1}>
        {waiting?<p role="status" className="container py-8">טוען עמוד...</p>:unavailable?<p role="alert" className="container py-8">לא ניתן לטעון את הגדרות האתר. נסו לרענן את העמוד.</p>:disabled?<NotFoundPage/>:<>{children}<StaticContentPageLinks /></>}
      </main>
      <Footer privacyControl={privacyControl}/>
      {!banner&&!disabled&&!waiting&&!unavailable&&<FloatingTrialCTA/>}
    </>;
  return <div className={"flex min-h-screen flex-col"+(publicSite?" cs-public-site"+(stars?" cs-public-stars":""):"")}>
    {(ANALYTICS_ENABLED||AGGREGATE_ENABLED)?<AnalyticsControls available={!disabled&&!waiting&&!unavailable}>{page}</AnalyticsControls>:page()}
  </div>;
}

function ConsentDock({children}:{children:ReactNode}){
  const dock=useRef<HTMLDivElement>(null);
  useLayoutEffect(()=>{
    const element=dock.current;
    const header=document.querySelector('header');
    if(!element||!header)return;
    const root=document.documentElement;
    const sync=()=>{
      const fixed=getComputedStyle(element).position==='fixed';
      root.style.setProperty('--consent-dock-inset',fixed?`${Math.ceil(element.getBoundingClientRect().height)+24}px`:'0px');
      root.style.setProperty('--consent-header-inset',`${Math.ceil(header.getBoundingClientRect().height)+8}px`);
    };
    const resize=typeof ResizeObserver!=='undefined'?new ResizeObserver(sync):undefined;
    resize?.observe(element);resize?.observe(header);
    window.addEventListener('resize',sync);
    root.classList.add('cs-consent-dock-open');sync();
    const focus=(event:FocusEvent)=>{
      const target=event.target;
      if(!(target instanceof HTMLElement)||element.contains(target)||header.contains(target))return;
      const bounds=target.getBoundingClientRect();
      const top=header.getBoundingClientRect().bottom+4;
      const bottom=getComputedStyle(element).position==='fixed'?element.getBoundingClientRect().top-4:window.innerHeight;
      if(bounds.top<top||bounds.bottom>bottom)target.scrollIntoView({block:'center',inline:'nearest'});
    };
    document.addEventListener('focusin',focus);
    return()=>{resize?.disconnect();window.removeEventListener('resize',sync);document.removeEventListener('focusin',focus);root.classList.remove('cs-consent-dock-open');root.style.removeProperty('--consent-dock-inset');root.style.removeProperty('--consent-header-inset');};
  },[]);
  return <div ref={dock} dir="rtl" className="cs-consent-dock fixed inset-x-3 bottom-3 z-30 flex flex-col gap-2 pointer-events-none">
    <div className="cs-consent-trial flex justify-end"><FloatingTrialCTA stacked/></div>{children}
  </div>;
}
