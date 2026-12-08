import assert from 'node:assert/strict';
import React from 'react';
import TestRenderer, {act} from 'react-test-renderer';
import {MemoryRouter,Routes,Route} from 'react-router-dom';
import {createServer} from 'vite';
globalThis.localStorage={getItem:()=>null};
globalThis.window={location:{origin:'http://localhost'},setInterval,clearInterval};
let changed, connectionChanged, subscriptions=0, disconnected=0;
globalThis.__publicMeetingSubscribe=(_id,callback,onConnection)=>{
  subscriptions++;changed=callback;connectionChanged=onConnection;return ()=>{disconnected++;};
};
const vite=await createServer({server:{middlewareMode:true},appType:'custom',logLevel:'error',
  optimizeDeps:{noDiscovery:true,include:[]},plugins:[{
    name:'public-live-test',enforce:'pre',
    resolveId(source){if(source==='../services/tournamentLive')return '\0meeting-live';},
    load(id){if(id==='\0meeting-live')return 'export const subscribePublicTournament=(...args)=>globalThis.__publicMeetingSubscribe(...args);';},
  }]});
let renderer;
const el=React.createElement;
const flush=()=>new Promise(resolve=>setImmediate(resolve));
try {
  const {publicTournaments}=await vite.ssrLoadModule('/src/services/publicTournaments.ts');
  const {default:Page}=await vite.ssrLoadModule('/src/pages/TournamentDetailsPage.tsx');
  const {roundTimerApi}=await vite.ssrLoadModule('/src/services/roundTimer.ts');
  let timerRequests=0;
  roundTimerApi.get=async()=>{timerRequests++;throw new Error('Public timer must not use staff APIs');};
  roundTimerApi.update=async()=>{timerRequests++;throw new Error('Public timer must not write');};
  let data={id:'meeting',eventId:'event',title:'מפגש נבחרות',type:'inter_team',engineVersion:'swiss-v1',
    teamScore:[{name:'נבחרת א',logo:'/a.png',matchWins:0,matchDraws:0,gameWins:0},{name:'נבחרת ב',logo:'/b.png',matchWins:0,matchDraws:0,gameWins:0}],
    phase:'setup',lifecycle:'upcoming',date:'2026-11-29',currentParticipants:2,standings:[],rounds:[],teamPlayers:true};
  publicTournaments.get=async()=>data;
  const mount=async()=>act(async()=>{
    renderer=TestRenderer.create(el(MemoryRouter,{initialEntries:['/tournaments/meeting'],future:{v7_startTransition:true,v7_relativeSplatPath:true}},
      el(Routes,{},el(Route,{path:'/tournaments/:id',element:el(Page)}))));await flush();
  });
  await mount();assert.equal(subscriptions,0);
  const points=name=>renderer.root.findByProps({'aria-label':`נקודות ${name}`}).children[0];
  assert.equal(points('נבחרת א'),'0');assert.equal(points('נבחרת ב'),'0');
  assert.ok(renderer.root.findAllByType('a').some(a=>a.props.href==='/events/event'));
  act(()=>renderer.unmount());
  data={...data,phase:'running',lifecycle:'active',serverTime:new Date().toISOString(),rounds:[{number:1,timer:{durationSeconds:120,remainingSeconds:75,status:'paused',startedAt:null,version:1},bench:[{teamName:'נבחרת א',playerNames:['ספסל ראשון']}],matches:[{table:1,player1Name:'ראשון',player2Name:'שני',result:null}]}]};
  await mount();assert.equal(subscriptions,1);
  const clock=()=>renderer.root.findByProps({role:'timer'}).children.join('');
  assert.equal(clock(),'01:15');
  assert.equal(renderer.root.findAllByType('input').length,0,'public clock has no duration fields');
  assert.ok(!renderer.root.findAllByType('button').some(button=>['הפעל','עצור','איפוס','עדכן זמן'].includes(button.children.join(''))));
  assert.equal(timerRequests,0);
  data={...data,serverTime:new Date().toISOString(),rounds:[{...data.rounds[0],timer:{...data.rounds[0].timer,status:'running',startedAt:new Date().toISOString(),remainingSeconds:60,version:2}}]};
  await act(async()=>{changed();await flush();});
  assert.equal(clock(),'01:00');
  data={...data,serverTime:new Date().toISOString(),rounds:[{...data.rounds[0],timer:{...data.rounds[0].timer,status:'paused',startedAt:null,remainingSeconds:42,version:3}}]};
  await act(async()=>{changed();await flush();});
  assert.equal(clock(),'00:42');

  const liveStatus=()=>renderer.root.findByProps({'aria-label':'מצב עדכונים חיים'});
  assert.ok(liveStatus().children.join('').includes('מתחבר לעדכונים חיים'));
  assert.equal(renderer.root.findAllByProps({'aria-label':'LIVE'}).length,0);
  await act(async()=>{connectionChanged(true);});
  assert.ok(liveStatus().children.join('').includes('מתעדכן בזמן אמת'));
  const dot=renderer.root.findByProps({'aria-label':'LIVE'});
  assert.ok(dot.props.className.includes('bg-red-600'));
  assert.ok(dot.props.className.includes('motion-safe:animate-pulse'));
  await act(async()=>{connectionChanged(false);});
  assert.equal(renderer.root.findAllByProps({'aria-label':'LIVE'}).length,0);
  assert.ok(liveStatus().children.join('').includes('החיבור לעדכונים החיים נותק'));
  await act(async()=>{connectionChanged(true);});
  assert.equal(renderer.root.findAllByType('select').length,1);
  assert.equal(renderer.root.findAllByType('table').length,0);
  const viewButton = label => renderer.root.findAllByType('button').find(node=>node.children.join('')===label);
  const switchView = async label => act(async()=>{viewButton(label).props.onClick();await flush();});
  assert.equal(viewButton('סבבים').props['aria-pressed'],true);
  assert.ok(viewButton('סבבים').props.className.includes('sm:flex-none'));
  assert.ok(viewButton('טבלת ניקוד').props.className.includes('sm:flex-none'));
  await switchView('טבלת ניקוד');
  assert.ok(JSON.stringify(renderer.toJSON()).includes('הדירוג יוצג כאשר יהיו תוצאות זמינות'));
  assert.equal(renderer.root.findAllByProps({role:'timer'}).length,0);
  await switchView('סבבים');
  assert.equal(clock(),'00:42');
  const bench=number=>renderer.root.findByProps({'aria-label':`ספסל סבב ${number}`});
  assert.ok(bench(1).findAllByType('li').some(node=>node.children.join('')==='ספסל ראשון'));
  data={...data,rounds:[...data.rounds,{number:2,bench:[{teamName:'נבחרת ב',playerNames:['ספסל שני']}],matches:[]}]};
  await act(async()=>{changed();await flush();});
  assert.ok(bench(2).findAllByType('li').some(node=>node.children.join('')==='ספסל שני'));
  await act(async()=>{renderer.root.findByType('select').props.onChange({target:{value:'1'}});});
  assert.ok(bench(1).findAllByType('li').some(node=>node.children.join('')==='ספסל ראשון'));
  data={...data,rounds:data.rounds.map(round=>round.number===1?{...round,bench:[{teamName:'נבחרת א',playerNames:['ספסל מעודכן']}]}:round)};
  await act(async()=>{changed();await flush();});
  assert.ok(bench(1).findAllByType('li').some(node=>node.children.join('')==='ספסל מעודכן'));
  data={...data,teamScore:[{...data.teamScore[0],matchWins:1,matchDraws:1,gameWins:3},{...data.teamScore[1],matchDraws:1,gameWins:1}],standings:[{player:'one',playerName:'ראשון',position:1,points:3,matchesPlayed:1,roundsCounted:1,omp:null,gwp:1,ogp:0}]};
  await act(async()=>{changed();await flush();});
  assert.equal(renderer.root.findAllByType('table').length,0);
  await switchView('טבלת ניקוד');
  assert.equal(renderer.root.findAllByType('table').length,1);
  assert.equal(viewButton('טבלת ניקוד').props['aria-pressed'],true);
  const matchCountColumn=()=>renderer.root.findAllByType('th').findIndex(th=>th.findAllByType('button').some(b=>b.children.join('')==='סבבים'));
  const matchCount=()=>renderer.root.findAllByType('td')[matchCountColumn()].children.join('');
  assert.equal(matchCount(),'1');
  data={...data,standings:[{...data.standings[0],points:6,matchesPlayed:1,roundsCounted:2}]};
  await act(async()=>{changed();await flush();});
  assert.equal(viewButton('טבלת ניקוד').props['aria-pressed'],true,'Live refresh preserves selected view');
  assert.equal(matchCount(),'2','Credited rounds update independently of real match count');
  assert.equal(renderer.root.findAllByType('table').length,1);
  await switchView('סבבים');
  assert.ok(bench(1),'Returning to rounds preserves selected round');
  assert.equal(points('נבחרת א'),'4');assert.equal(points('נבחרת ב'),'1');
  assert.equal(renderer.root.findByProps({'aria-label':'מאזן בין הנבחרות'}).props.dir,'rtl');
  data={...data,lifecycle:'completed',phase:'completed'};
  await act(async()=>{changed();await flush();});
  assert.equal(disconnected,1);
  assert.equal(renderer.root.findAllByProps({role:'timer'}).length,0);
  assert.equal(timerRequests,0);
  assert.equal(points('נבחרת א'),'4');assert.equal(points('נבחרת ב'),'1');
  assert.equal(renderer.root.findAllByProps({'aria-label':'מצב עדכונים חיים'}).length,0);
  assert.ok(JSON.stringify(renderer.toJSON()).includes('דירוג סופי'));
  assert.equal(viewButton('טבלת ניקוד').props['aria-pressed'],true,'Completion defaults to final standings');
  assert.equal(matchCountColumn(),-1,'Match count column is only shown in the live table');
  await switchView('סבבים');
  assert.ok(bench(1));
  await act(async()=>{renderer.root.findByType('select').props.onChange({target:{value:'2'}});});
  assert.ok(bench(2));
  assert.equal(renderer.root.findAllByProps({role:'timer'}).length,0);
  await switchView('טבלת ניקוד');
  assert.ok(JSON.stringify(renderer.toJSON()).includes('דירוג סופי'));
  console.log('Public inter-team UI passed: setup, pairings, standings, live refresh, completion cleanup, event backlink.');
} finally {if(renderer)act(()=>renderer.unmount());await vite.close();delete globalThis.__publicMeetingSubscribe;}
