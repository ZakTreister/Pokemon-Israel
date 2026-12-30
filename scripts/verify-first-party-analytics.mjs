import assert from 'node:assert/strict';
import {createServer} from 'vite';
const vite=await createServer({server:{middlewareMode:true},appType:'custom',logLevel:'error'});
try{
  const {AggregateAnalytics,AGGREGATE_ENABLED,classifySource,sendAggregate}=await vite.ssrLoadModule('/src/features/analytics/aggregateAnalytics.ts');
  const {pageFor}=await vite.ssrLoadModule('/src/features/analytics/analytics.ts');
  const {reportCsv,readingMean,completion}=await vite.ssrLoadModule('/src/features/analytics/report.ts');
  assert.equal(AGGREGATE_ENABLED,false);
  assert.equal(classifySource('?utm_source=facebook&utm_medium=social&email=secret',''), 'facebook');
  assert.equal(classifySource('?utm_source=private@example.org&utm_medium=messaging','https://www.google.co.il/?q=secret'),'google');
  assert.equal(classifySource('?utm_source=cardschool&utm_medium=qr',''),'qr');
  assert.equal(classifySource('','https://private.example/secret'),'other');
  const id='a'.repeat(24),location=new URL('https://cardschool.co.il/content/'+id+'?email=private@example.org');
  const page=pageFor(location.pathname,'',{kind:'guide',id}),listeners={},docListeners={},packets=[],fetches=[];
  let time=0;
  const browser={location,navigator:{},history:{pushState(_a,_b,url){location.href=new URL(url,location.href).href;},replaceState(_a,_b,url){location.href=new URL(url,location.href).href;}},
    addEventListener(name,handler){listeners[name]=handler;},fetch(url,opts){fetches.push({url,...opts});return Promise.resolve({});}};
  const doc={referrer:'https://www.google.com/search?q=private',visibilityState:'visible',addEventListener(name,handler){docListeners[name]=handler;}};
  const off=new AggregateAnalytics(browser,doc,false,p=>packets.push(p),()=>time);
  off.view(page,'first');off.end();off.suspend(true);assert.equal(packets.length,0);
  const analytics=new AggregateAnalytics(browser,doc,true,p=>packets.push(p),()=>time);
  analytics.installNavigationGuard();
  analytics.view(page,'guide');analytics.view(page,'guide');
  assert.deepEqual(packets,[{event:'view',kind:'guide',contentId:id,source:'google'}]);
  time=10000;analytics.suspend();analytics.click('','https://wa.me/123?text=private');
  analytics.view(page,'guide');time=20000;
  doc.visibilityState='hidden';docListeners.visibilitychange();
  time=100000;doc.visibilityState='visible';docListeners.visibilitychange();
  time=105000;analytics.end();analytics.end();analytics.click('','https://wa.me/123?text=private');
  browser.history.pushState({},'', '/login?email=private@example.org');
  analytics.click('','https://wa.me/123');analytics.end();
  assert.equal(packets.length,3);
  assert.deepEqual(packets[1],{kind:'guide',contentId:id,event:'cta',cta:'whatsapp'});
  assert.deepEqual(packets[2],{kind:'guide',contentId:id,event:'reading',seconds:25,completed:true});
  // Back navigation, real user authorization and privacy signal boundaries.
  browser.location.href='https://cardschool.co.il/content/'+id;listeners.popstate();
  analytics.view(page,'back');analytics.setAuthBlocked(true);analytics.end();listeners.pagehide();
  assert.equal(packets.length,4);
  analytics.setAuthBlocked(false);browser.navigator.globalPrivacyControl=true;
  analytics.view(page,'private');assert.equal(packets.length,4);
  browser.navigator.globalPrivacyControl=false;browser.navigator.doNotTrack='1';
  analytics.view(page,'private');assert.equal(packets.length,4);
  browser.navigator.doNotTrack='0';
  browser.history.pushState({},'', '/');analytics.view(pageFor('/',''),'home');
  assert.deepEqual(packets.at(-1),{kind:'home',event:'view',source:'internal'});
  listeners.pagehide();listeners.pageshow({persisted:true});
  assert.deepEqual(packets.at(-1),{kind:'home',event:'view',source:'internal'});
  sendAggregate(browser,packets[0]);assert.equal(fetches.length,1);
  assert.equal(fetches[0].url,'/api/site-analytics/collect');
  assert.equal(fetches[0].credentials,'omit');assert.equal(fetches[0].referrerPolicy,'no-referrer');
  assert.equal(fetches[0].redirect,'error');assert.equal(fetches[0].keepalive,true);
  assert.ok(!JSON.stringify(packets).includes('private'));assert.ok(!JSON.stringify(fetches).includes('private'));
  const row={key:'guide|'+id,title:'=HYPERLINK("evil")',contentId:id,kind:'guide',views:3,readingSamples:2,readingSeconds:45,completedSamples:1,clicks:2,sources:{google:3},ctas:{whatsapp:2}};
  assert.equal(readingMean(row),23);assert.equal(completion(row),50);
  assert.equal(completion({...row,readingSamples:0}),null);
  assert.match(reportCsv({enabled:true,totals:row,pages:[row],days:[],sources:{google:3},ctas:{whatsapp:2}}),/"'=HYPERLINK\(""evil""\)"/);
  // Render the actual authorized report with synthetic aggregate data.
  const {default:React}=await import('react');
  const {default:TestRenderer,act}=await import('react-test-renderer');
  const {MemoryRouter,Routes,Route}=await import('react-router-dom');
  const {Provider}=await import('react-redux');
  const {default:Manage}=await vite.ssrLoadModule('/src/pages/manage/ManageSiteAnalytics.tsx');
  const {default:StaffRoute}=await vite.ssrLoadModule('/src/components/auth/StaffRoute.tsx');
  const {default:api}=await vite.ssrLoadModule('/src/services/api.ts');
  const data={enabled:false,totals:row,pages:[row],days:[{...row,day:'2026-12-29'}],sources:{google:3},ctas:{whatsapp:2}};
  api.get=async()=>({data});
  const el=React.createElement;
  const render=role=>{
    const state={auth:{isAuthenticated:true,isLoading:false,user:{role}}};
    const store={getState:()=>state,subscribe:()=>()=>{},dispatch:()=>{}};
    return el(Provider,{store},el(MemoryRouter,{initialEntries:['/manage/analytics'],future:{v7_startTransition:true,v7_relativeSplatPath:true}},
      el(Routes,null,el(Route,{element:el(StaffRoute)},el(Route,{path:'/manage/analytics',element:el(Manage)})),el(Route,{path:'/manage',element:el('div',null,'forbidden fallback')}))));
  };
  let renderer;
  await act(async()=>{renderer=TestRenderer.create(render('content_editor'));});
  const tree=()=>JSON.stringify(renderer.toJSON());
  assert.match(tree(),/סטטיסטיקות האתר/);assert.match(tree(),/איסוף עצמאי אינו מופעל כרגע/);
  assert.match(tree(),/50%/);assert.match(tree(),/0:23/);
  const select=renderer.root.findByProps({id:'stats-page'});
  act(()=>select.props.onChange({target:{value:row.key}}));
  assert.equal(renderer.root.findByProps({id:'stats-page'}).props.value,row.key);
  act(()=>renderer.unmount());
  console.log('First-party analytics: default-off, shared source/click vocabulary, visible reading time, dedupe, auth/route privacy, BFCache, no identifiers or credentials, CSV passed');
}finally{await vite.close();}

// When the first-party mode is explicitly selected, mounting its public
// controls must not read or write the GA consent-storage key or show a banner.
process.env.VITE_FIRST_PARTY_ANALYTICS='true';
process.env.VITE_GA_ENABLED='false';
process.env.VITE_GA_MEASUREMENT_ID='G-TESTONLY99';
const firstPartyVite=await createServer({server:{middlewareMode:true},appType:'custom',logLevel:'error'});
try{
  const {default:React}=await import('react');
  const {default:TestRenderer,act}=await import('react-test-renderer');
  const {MemoryRouter}=await import('react-router-dom');
  const {Provider}=await import('react-redux');
  const {AGGREGATE_ENABLED}=await firstPartyVite.ssrLoadModule('/src/features/analytics/aggregateAnalytics.ts');
  const {default:Controls}=await firstPartyVite.ssrLoadModule('/src/features/analytics/AnalyticsControls.tsx');
  assert.equal(AGGREGATE_ENABLED,true);
  const {default:Privacy}=await firstPartyVite.ssrLoadModule('/src/pages/AnalyticsPrivacyPage.tsx');
  const {ANALYTICS_ENABLED,clearLegacyGaCookies}=await firstPartyVite.ssrLoadModule('/src/features/analytics/analytics.ts');
  assert.equal(ANALYTICS_ENABLED,false,'legacy measurement ID does not enable GA');
  const cookieWrites=[];
  clearLegacyGaCookies({set cookie(value){cookieWrites.push(value);},get cookie(){throw new Error('must not read cookies');}},'G-TESTONLY99');
  assert.deepEqual(cookieWrites,['_ga=; Max-Age=0; Path=/; SameSite=Lax','_ga_TESTONLY99=; Max-Age=0; Path=/; SameSite=Lax']);
  clearLegacyGaCookies({set cookie(value){cookieWrites.push(value);}},'not-a-legacy-id');
  assert.equal(cookieWrites.length,2);
  const notice=TestRenderer.create(React.createElement(MemoryRouter,{future:{v7_startTransition:true,v7_relativeSplatPath:true}},React.createElement(Privacy)));
  const links=notice.root.findAllByType('a').map(x=>x.props.href);
  assert.ok(links.includes('https://render.com/privacy'));assert.ok(links.includes('https://www.cloudflare.com/privacypolicy/'));
  assert.ok(!links.some(href=>href?.includes('policies.google.com')));
  assert.match(JSON.stringify(notice.toJSON()),/אינה מקשרת אותם לדוחות המדידה/);
  notice.unmount();
  let storageReads=0,storageWrites=0;const requests=[],scripts=[];
  globalThis.window={location:new URL('https://cardschool.co.il/'),navigator:{},sessionStorage:{
    getItem(){storageReads++;return 'accepted';},setItem(){storageWrites++;}
  },fetch(url,options){requests.push({url,...options});return Promise.resolve({});}};
  const main={querySelector(){return null;}};
  globalThis.document={referrer:'',visibilityState:'visible',getElementById(){return main;},head:{appendChild(script){scripts.push(script);}},createElement(){return {};},addEventListener(){},removeEventListener(){}};
  globalThis.MutationObserver=class{observe(){}disconnect(){}};
  const state={auth:{isAuthenticated:false,isLoading:false}};
  const el=React.createElement,store={getState:()=>state,subscribe:()=>()=>{},dispatch:()=>{}};
  let renderer;
  act(()=>{renderer=TestRenderer.create(el(Provider,{store},el(MemoryRouter,{future:{v7_startTransition:true,v7_relativeSplatPath:true}},
    el(Controls,{available:true},(control,banner)=>el('div',null,control,banner)))));});
  assert.equal(storageReads,0);assert.equal(storageWrites,0);
  assert.equal(renderer.root.findAllByType('button').length,0);
  assert.equal(scripts.length,0,'GA never initializes even with a legacy accepted consent');
  assert.deepEqual(requests.map(request=>JSON.parse(request.body)),[{kind:'home',event:'view',source:'direct_unknown'}]);
  assert.equal(requests[0].url,'/api/site-analytics/collect');
  act(()=>renderer.unmount());
  console.log('First-party-only deployment: aggregate view, no GA tag, banner or browser storage access');
}finally{delete process.env.VITE_FIRST_PARTY_ANALYTICS;delete process.env.VITE_GA_ENABLED;delete process.env.VITE_GA_MEASUREMENT_ID;await firstPartyVite.close();}

// Both flags on: shared observer counts one aggregate view, while Google waits
// for an explicit adult/guardian choice. Refusal stops only Google's sink.
process.env.VITE_FIRST_PARTY_ANALYTICS='true';
process.env.VITE_GA_ENABLED='true';
process.env.VITE_GA_MEASUREMENT_ID='G-TESTONLY99';
const dualVite=await createServer({server:{middlewareMode:true},appType:'custom',logLevel:'error'});
try{
  const {default:React}=await import('react');
  const {default:TestRenderer,act}=await import('react-test-renderer');
  const {MemoryRouter}=await import('react-router-dom');
  const {Provider}=await import('react-redux');
  const {ANALYTICS_ENABLED}=await dualVite.ssrLoadModule('/src/features/analytics/analytics.ts');
  const {AGGREGATE_ENABLED}=await dualVite.ssrLoadModule('/src/features/analytics/aggregateAnalytics.ts');
  const {default:Controls}=await dualVite.ssrLoadModule('/src/features/analytics/AnalyticsControls.tsx');
  const {default:Privacy}=await dualVite.ssrLoadModule('/src/pages/AnalyticsPrivacyPage.tsx');
  assert.equal(ANALYTICS_ENABLED,true);assert.equal(AGGREGATE_ENABLED,true);
  let consent=null;const requests=[],scripts=[],cookieWrites=[];
  globalThis.window={location:new URL('https://cardschool.co.il/?email=private@example.test'),navigator:{},
    sessionStorage:{getItem(){return consent;},setItem(_key,value){consent=value;}},
    fetch(url,options){requests.push({url,...options});return Promise.resolve({});}};
  const main={querySelector(){return null;}},listeners={};
  globalThis.document={referrer:'',visibilityState:'visible',getElementById(){return main;},head:{appendChild(script){scripts.push(script);}},
    createElement(){return {};},addEventListener(event,fn){listeners[event]=fn;},removeEventListener(event){delete listeners[event];},
    set cookie(value){cookieWrites.push(value);}};
  globalThis.MutationObserver=class{observe(){}disconnect(){}};
  globalThis.Element=class{};
  const el=React.createElement,state={auth:{isAuthenticated:false,isLoading:false}};
  const store={getState:()=>state,subscribe:()=>()=>{},dispatch:()=>{}};
  let renderer;
  act(()=>{renderer=TestRenderer.create(el(Provider,{store},el(MemoryRouter,{future:{v7_startTransition:true,v7_relativeSplatPath:true}},
    el(Controls,{available:true},(control,banner)=>el('div',null,el('footer',null,control),banner)))));});
  const footer=()=>renderer.root.findByType('footer').findByType('button');
  const banner=()=>renderer.root.findAllByProps({id:'analytics-consent-banner'}).find(n=>n.type==='section');
  const button=(label)=>banner().findAllByType('button').find(b=>b.children.join('').includes(label));
  const events=()=>window.csAnalyticsDataLayer?.filter(args=>args[0]==='event')??[];
  assert.ok(banner(),'initial GA prompt is automatic in dual mode');assert.equal(scripts.length,0);assert.equal(requests.length,1);
  assert.equal(renderer.root.findByType('footer').findAllByType('button').length,0,'no redundant footer opt-in before choosing');
  assert.equal(banner().findAllByType('button').length,2,'automatic prompt has only the two equally prominent choices');
  assert.equal(button('לא לאפשר Google Analytics').props.className,button('מאשר/ת Google Analytics').props.className);
  assert.deepEqual(JSON.parse(requests[0].body),{kind:'home',event:'view',source:'direct_unknown'});
  assert.equal(consent,null);
  act(()=>button('לא לאפשר Google Analytics').props.onClick());
  assert.equal(consent,'declined');assert.equal(scripts.length,0);assert.equal(requests.length,1);assert.equal(banner(),undefined);
  assert.equal(footer().children.join(''),'הגדרות פרטיות ומדידה');
  act(()=>footer().props.onClick());assert.ok(banner());
  act(()=>button('סגור').props.onClick());assert.equal(consent,'declined');assert.equal(banner(),undefined);
  act(()=>footer().props.onClick());
  act(()=>button('מאשר/ת Google Analytics').props.onClick());
  assert.equal(consent,'accepted');assert.equal(scripts.length,1);assert.equal(requests.length,1,'Google choice must not duplicate aggregate view');
  assert.equal(events().length,1);assert.equal(events()[0][1],'page_view');
  const anchor=new Element();Object.assign(anchor,{textContent:'WhatsApp',href:'https://wa.me/123456?text=private',dataset:{},closest(){return anchor;}});
  listeners.click({target:anchor});
  assert.equal(requests.length,2);assert.equal(events().length,2);
  act(()=>footer().props.onClick());
  act(()=>button('לא לאפשר Google Analytics').props.onClick());
  assert.equal(window['ga-disable-G-TESTONLY99'],true);assert.equal(cookieWrites.length,2);
  listeners.click({target:anchor});
  assert.equal(requests.length,3,'aggregate remains active after GA withdrawal');
  assert.equal(events().length,2,'GA remains stopped after withdrawal');
  assert.deepEqual(JSON.parse(requests[2].body),{kind:'home',event:'cta',cta:'whatsapp'});
  assert.ok(!JSON.stringify(requests).includes('private'));
  const notice=TestRenderer.create(el(MemoryRouter,{future:{v7_startTransition:true,v7_relativeSplatPath:true}},el(Privacy)));
  const links=notice.root.findAllByType('a').map(x=>x.props.href);
  assert.ok(links.includes('https://render.com/privacy'));assert.ok(links.includes('https://www.cloudflare.com/privacypolicy/'));
  assert.ok(links.some(href=>href?.includes('policies.google.com')));
  assert.match(JSON.stringify(notice.toJSON()),/הדוחות נפרדים ואינם מחברים/);
  notice.unmount();act(()=>renderer.unmount());
  console.log('Dual analytics: automatic GA prompt but no tag before consent, independent consent/revocation, no duplicate aggregate views, both disclosures');
}finally{
  delete process.env.VITE_FIRST_PARTY_ANALYTICS;delete process.env.VITE_GA_ENABLED;delete process.env.VITE_GA_MEASUREMENT_ID;
  await dualVite.close();
}
