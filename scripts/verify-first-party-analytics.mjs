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
const firstPartyVite=await createServer({server:{middlewareMode:true},appType:'custom',logLevel:'error'});
try{
  const {default:React}=await import('react');
  const {default:TestRenderer,act}=await import('react-test-renderer');
  const {MemoryRouter}=await import('react-router-dom');
  const {Provider}=await import('react-redux');
  const {AGGREGATE_ENABLED}=await firstPartyVite.ssrLoadModule('/src/features/analytics/aggregateAnalytics.ts');
  const {default:Controls}=await firstPartyVite.ssrLoadModule('/src/features/analytics/AnalyticsControls.tsx');
  assert.equal(AGGREGATE_ENABLED,true);
  let storageReads=0,storageWrites=0;
  globalThis.window={location:new URL('https://cardschool.co.il/'),navigator:{},sessionStorage:{
    getItem(){storageReads++;return null;},setItem(){storageWrites++;}
  }};
  globalThis.document={referrer:'',getElementById(){return null;}};
  const state={auth:{isAuthenticated:false,isLoading:false}};
  const el=React.createElement,store={getState:()=>state,subscribe:()=>()=>{},dispatch:()=>{}};
  let renderer;
  act(()=>{renderer=TestRenderer.create(el(Provider,{store},el(MemoryRouter,{future:{v7_startTransition:true,v7_relativeSplatPath:true}},
    el(Controls,{available:true},(control,banner)=>el('div',null,control,banner)))));});
  assert.equal(storageReads,0);assert.equal(storageWrites,0);
  assert.equal(renderer.root.findAllByType('button').length,0);
  act(()=>renderer.unmount());
  console.log('First-party consent UI: no GA banner or browser storage access');
}finally{delete process.env.VITE_FIRST_PARTY_ANALYTICS;await firstPartyVite.close();}
