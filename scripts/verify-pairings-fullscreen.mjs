import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { createServer } from 'vite';

// Exercise both browser fullscreen and a no-fullscreen mobile fallback.
const listeners = new Map();
const documentMock = {
  body: { style: { overflow: '' } },
  fullscreenElement: null,
  documentElement: {
    async requestFullscreen() {
      documentMock.fullscreenElement = documentMock.documentElement;
      listeners.get('fullscreenchange')?.forEach((fn) => fn());
    },
  },
  addEventListener(name, fn) {
    const entries = listeners.get(name) ?? new Set();
    entries.add(fn);
    listeners.set(name, entries);
  },
  removeEventListener(name, fn) {
    listeners.get(name)?.delete(fn);
  },
  async exitFullscreen() {
    this.fullscreenElement = null;
    listeners.get('fullscreenchange')?.forEach((fn) => fn());
  },
};
globalThis.document = documentMock;
const vite = await createServer({
  server: { middlewareMode: true },
  appType: 'custom',
  logLevel: 'error',
});
const el = React.createElement;
const flush = () => new Promise((resolve) => setImmediate(resolve));
let renderer;
try {
  const { default: FullscreenPairings } = await vite.ssrLoadModule(
    '/src/components/tournaments/FullscreenPairings.tsx',
  );

  // An input or a pending result editor must not remount/lose its local draft
  // as the operator switches from normal view to fullscreen and back.
  function EditorFixture() {
    const [draft, setDraft] = React.useState('');
    React.useEffect(() => {
      globalThis.editorMounts = (globalThis.editorMounts ?? 0) + 1;
    }, []);
    return el('input', {
      'aria-label': 'תוצאת משחק',
      value: draft,
      onChange: (nextValue) => setDraft(nextValue),
    });
  }

  const mount = (enabled = true) => TestRenderer.create(
    el(FullscreenPairings, {
      title: 'ניהול טורניר',
      enabled,
      backAction: el('a', {'data-page-back':'true'}, 'חזרה'),
      children: el(EditorFixture),
    }),
  );
  const button = () => renderer.root.findAllByType('button')[0];
  const surface = () => renderer.root.findByProps({ 'aria-label': 'ניהול טורניר' });
  const input = () => renderer.root.findByProps({ 'aria-label': 'תוצאת משחק' });
  globalThis.editorMounts = 0;

  await act(async () => { renderer = mount(); });
  assert.equal(button().props['aria-label'], 'הגדל מסך ניהול טורניר');
  assert.equal(surface().props['data-fullscreen'], false);
  const header=renderer.root.findByProps({'data-page-back':'true'}).parent;
  assert.ok(header.findAllByType('button').includes(button()),'back and expand share a row');
  await act(async () => { input().props.onChange('2-1'); });
  assert.equal(input().props.value, '2-1');

  await act(async () => { button().props.onClick(); await flush(); });
  assert.equal(documentMock.fullscreenElement, documentMock.documentElement);
  assert.equal(button().props['aria-label'], 'צמצם מסך ניהול טורניר');
  assert.match(surface().props.className, /fixed inset-0/);
  assert.equal(surface().props['data-fullscreen'], true);
  assert.equal(input().props.value, '2-1');
  assert.equal(globalThis.editorMounts, 1);
  assert.equal(documentMock.body.style.overflow, 'hidden');

  await act(async () => { await documentMock.exitFullscreen(); });
  assert.equal(input().props.value, '2-1');
  assert.equal(globalThis.editorMounts, 1);
  assert.equal(surface().props['data-fullscreen'], false);
  assert.equal(documentMock.body.style.overflow, '');

  documentMock.documentElement.requestFullscreen = undefined;
  await act(async () => { button().props.onClick(); await flush(); });
  assert.equal(button().props['aria-label'], 'צמצם מסך ניהול טורניר');
  assert.equal(input().props.value, '2-1');
  assert.equal(documentMock.body.style.overflow, 'hidden');
  await act(async () => {
    listeners.get('keydown')?.forEach((fn) => fn({ key: 'Escape' }));
  });
  assert.equal(button().props['aria-label'], 'הגדל מסך ניהול טורניר');
  assert.equal(input().props.value, '2-1');
  assert.equal(documentMock.body.style.overflow, '');
  await act(async () => { renderer.unmount(); });

  await act(async () => { renderer = mount(false); });
  assert.equal(renderer.root.findAllByType('button').length, 0);
  assert.equal(renderer.root.findAllByType('input').length, 1);
  await act(async () => { renderer.unmount(); });

  const club = await readFile('src/pages/manage/InternalTournamentPage.tsx', 'utf8');
  const interTeam = await readFile('src/pages/manage/InterTeamManagePage.tsx', 'utf8');
  const matchEditor = await readFile('src/components/MatchEditor.tsx', 'utf8');

  assert.match(club, /<FullscreenPairings title=\{`ניהול טורניר/);
  assert.match(club, /readOnly=\{readOnly\}/);
  assert.match(club, /round\.matches\.map/);
  assert.match(club, /group-data-\[fullscreen=true\]:!grid-cols-\[repeat\(auto-fit,minmax\(min\(100%,20rem\),1fr\)\)\]/);
  assert.match(club, /subscribeTournament\(/);
  assert.match(club, /הגרל סיבוב נוסף/);
  assert.doesNotMatch(club, /readOnly=\{readOnly \|\| presenting\}/);
  assert.match(matchEditor, /שמור תוצאה/);

  assert.match(interTeam, /<FullscreenPairings title=\{`ניהול מפגש/);
  assert.match(interTeam, /readOnly=\{data\.phase==='completed'\}/);
  assert.match(interTeam, /subscribeTournament\(/);
  assert.match(interTeam, /ספסל/);
  assert.match(interTeam, /שמור צימודים/);
  assert.match(interTeam, /סיים מפגש/);
  assert.match(interTeam, /<InterTeamScoreboard sides=/);
  assert.match(interTeam, /group-data-\[fullscreen=true\]:!grid-cols-\[repeat\(auto-fit,minmax\(min\(100%,20rem\),1fr\)\)\]/);
  assert.doesNotMatch(interTeam, /!presenting/);
  // With a 20rem minimum card width and 3/4 gaps of 0.75rem, these
  // content widths should allow 2, 3 or 4 columns respectively.
  const columnsForWidth = (width) => Math.min(4, Math.floor((width + 12) / (320 + 12)));
  assert.equal(columnsForWidth(700), 2);
  assert.equal(columnsForWidth(1000), 3);
  assert.equal(columnsForWidth(1400), 4);
  globalThis.window={location:{origin:'http://localhost'},setInterval,clearInterval,setTimeout,clearTimeout};
  const {ProjectionStandingsCards,default:FinalResults}=await vite.ssrLoadModule('/src/features/tournaments/components/TournamentFinalResults.tsx');
  const rows=[{player:'b',playerName:'שני',position:2,points:6,roundsCounted:2},{player:'a',playerName:'ראשון',position:1,points:9,roundsCounted:3},{player:'c',playerName:'שוויון',position:1,points:9,roundsCounted:3},{player:'d',playerName:'ארד',position:3,points:3,roundsCounted:1},{player:'e',playerName:'רביעי',position:4,points:3,roundsCounted:1},{player:'f',playerName:'תשיעי',position:9,points:0,roundsCounted:0}].map(row=>({...row,omp:null,gwp:null,ogp:null}));
  await act(async()=>{renderer=TestRenderer.create(el(ProjectionStandingsCards,{rows}));});
  const cards=renderer.root.findAll(node=>node.type==='div'&&typeof node.props['aria-label']==='string'&&node.props['aria-label'].includes(' · מקום '));
  assert.deepEqual(cards.map(card=>card.props['aria-label']),['ראשון · מקום 1','שוויון · מקום 1','שני · מקום 2','ארד · מקום 3','רביעי · מקום 4','תשיעי · מקום 9']);
  assert.ok(cards[0].props.className.includes('bg-amber-100')&&cards[1].props.className.includes('bg-amber-100'));
  assert.ok(cards[2].props.className.includes('bg-slate-100')&&cards[3].props.className.includes('bg-orange-100'));
  assert.ok(JSON.stringify(cards[0].findAllByType('p').map(p=>p.children)).includes('סבבים: '));
  await act(async()=>{renderer.update(el(ProjectionStandingsCards,{rows:rows.map(row=>row.player==='a'?{...row,roundsCounted:4}:row)}));});
  assert.ok(JSON.stringify(renderer.toJSON()).includes('"4"'));
  await act(async()=>{renderer.update(el(FinalResults,{rows,compact:true}));});
  const result=JSON.stringify(renderer.toJSON());
  assert.ok(result.includes('ראשון')&&result.includes('רביעי'));
  assert.ok(!result.includes('תשיעי')&&!result.includes('דירוג מלא')&&!result.includes('גלגל המזל'));
  const projection=await readFile('src/pages/manage/ClubMainScreenPage.tsx','utf8');
  const raffle=await readFile('src/features/tournaments/components/PrizeRaffle.tsx','utf8');
  assert.match(projection,/ProjectionStandingsCards/);
  assert.match(projection,/round.number>=2/);
  assert.match(projection,/count=\{activeCount\}/);
  assert.doesNotMatch(projection,/PrizeRaffle|prize-raffle/);
  assert.doesNotMatch(raffle,/PrizeRaffleProjection|חזור לתוצאות במסך הראשי/);
  assert.doesNotMatch(raffle,/PrizeRaffleManager|services\/api|prize-raffle/);
  // Combined reporting renders editable current rounds only, independently per tournament.
  const {RoundReport,ReportSearch}=await vite.ssrLoadModule('/src/features/tournaments/components/RoundReport.tsx');
  const {default:MatchEditor}=await vite.ssrLoadModule('/src/components/MatchEditor.tsx');
  const {default:TournamentSelection}=await vite.ssrLoadModule('/src/features/tournaments/components/TournamentSelection.tsx');
  const saved=[];
  const first='507f1f77bcf86cd799439011',second='507f1f77bcf86cd799439012';
  const match=(table,id='m'+table)=>({_id:id,table,player1:'p1',player2:'p2',result:null,resultRevision:4});
  const snapshot=(title,number,matches)=>({title,revision:7,phase:'running',status:'upcoming',source:'live',playerParticipants:[{player:'p1',nameSnapshot:'אחד'},{player:'p2',nameSnapshot:'שניים'}],rounds:[{_id:'old',number:number-1,matches:[match(99)]},{_id:'current'+number,number,matches}]});
  const one=snapshot('ראשון',2,Array.from({length:25},(_,i)=>match(25-i)));
  const two=snapshot('שני',3,[match(1)]);
  const reports=(a,b)=>el(React.Fragment,null,...[a,b].map((data,i)=>el(RoundReport,{key:i,data,save:async(...args)=>{saved.push([i,...args]);return 'saved';},discard:async()=>{}})));
  await act(async()=>{renderer.update(reports(one,two));});
  const editors=()=>renderer.root.findAllByType(MatchEditor);
  assert.equal(editors().length,26);
  assert.equal(editors()[0].props.match.table,1);
  assert.equal(editors()[24].props.match.table,25);
  assert.ok(!editors().some(e=>e.props.match.table===99||e.props.readOnly));
  assert.equal(renderer.root.findAllByProps({'aria-label':'בחר סבב לדיווח'}).length,0);
  const roundLabels=renderer.root.findAllByType('p').map(node=>node.children.join(''));
  assert.ok(roundLabels.includes('סבב 2')&&roundLabels.includes('סבב 3'));
  const score={winner:'player1',score1:2,score2:0,drawnGames:0};
  await act(async()=>{await editors()[0].props.save(score,4);await editors()[25].props.save(score,4);});
  assert.deepEqual(saved.map(([i,n,m,,v])=>[i,n,m._id,v]),[[0,2,'m1',4],[1,3,'m1',4]]);
  await act(async()=>{renderer.update(reports({...one,rounds:[...one.rounds,{_id:'next',number:3,matches:[match(10)]}]},two));});
  assert.equal(editors().length,2);
  assert.equal(editors()[0].props.match.table,10);
  await act(async()=>{renderer.update(reports({...one,phase:'completed'},two));});
  assert.equal(editors().length,1);
  // A single live search applies to every selected tournament, without
  // unmounting hidden editors or losing an unsaved result.
  const alpha={...snapshot('א',2,[match(1),{...match(2),player1:'p3',player2:null}]),
    playerParticipants:[{player:'p1',nameSnapshot:'דני כהן'},{player:'p2',nameSnapshot:'נועה לוי'},{player:'p3',nameSnapshot:'יוסי ישראלי'}]};
  const beta={...snapshot('ב',3,[match(1)]),
    playerParticipants:[{player:'p1',nameSnapshot:'Alex Cohen'},{player:'p2',nameSnapshot:'דנה כהן'}]};
  function SearchFixture(){
    const [search,setSearch]=React.useState('');
    return el(React.Fragment,null,el(ReportSearch,{value:search,onSearch:setSearch}),
      ...[alpha,beta].map((data,i)=>el(RoundReport,{key:i,data,search,save:async()=> 'saved',discard:async()=>{}})));
  }
  await act(async()=>{renderer.update(el(SearchFixture));});
  const searchInput=()=>renderer.root.findByProps({'aria-label':'חיפוש לפי שם שחקן'});
  const visibleEditors=()=>editors().filter(e=>!e.parent.props.hidden);
  const typeSearch=async value=>{
    await act(async()=>{searchInput().props.onChange({target:{value}});});
  };
  const searchRegion=()=>renderer.root.findByProps({role:'search'});
  assert.equal(renderer.root.findAllByProps({role:'search'}).length,1);
  assert.equal(searchRegion().findAllByType('button').length,0);
  assert.equal(renderer.root.findAllByType('form').length,0);
  assert.equal(visibleEditors().length,3);
  const firstEditor=()=>editors()[0];
  const winnerButton=()=>firstEditor().findAllByType('button').find(b=>b.children.join('')==='דני כהן');
  await act(async()=>{winnerButton().props.onClick();});
  await act(async()=>{firstEditor().findByType('select').props.onChange({target:{value:'2-1'}});});
  await typeSearch('  COHEN  ');
  assert.equal(visibleEditors().length,1,'typing immediately filters all tournaments');
  assert.equal(searchRegion().findAllByType('button').length,1);
  assert.equal(searchRegion().findByType('button').props['aria-label'],'נקה חיפוש');
  assert.equal(visibleEditors()[0].props.name('p1'),'Alex Cohen');
  await typeSearch('  כהן  ');
  assert.equal(visibleEditors().length,2,'match either player across tournaments');
  assert.equal(firstEditor().findByType('select').props.value,'2-1','hidden draft survives');
  await typeSearch('לוי נוע');
  assert.equal(visibleEditors().length,1,'partial words match a single player regardless of order');
  await typeSearch('ישראלי');
  assert.equal(visibleEditors().length,1);
  assert.equal(visibleEditors()[0].props.match.player2,null,'BYE matches can be found');
  await typeSearch('לא קיים');
  assert.equal(visibleEditors().length,0);
  assert.equal(renderer.root.findAllByType('p').filter(p=>p.children.join('')==='לא נמצאו צימודים לפי החיפוש בטורניר זה.').length,2);
  await act(async()=>{searchRegion().findByType('button').props.onClick();});
  assert.equal(searchInput().props.value,'');
  assert.equal(searchRegion().findAllByType('button').length,0);
  assert.equal(visibleEditors().length,3);
  assert.equal(firstEditor().findByType('select').props.value,'2-1');
  await typeSearch('   ');
  assert.equal(visibleEditors().length,3);
  const picks=[];
  await act(async()=>{renderer.update(el(TournamentSelection,{available:[{id:first,title:'ראשון'},{id:second,title:'שני'}],selected:[first],loading:false,error:'',onChange:v=>picks.push(v)}));});
  await act(async()=>{renderer.root.findAllByType('input')[1].props.onChange({target:{checked:true}});});
  assert.deepEqual(picks,[[first,second]]);
  await act(async()=>{renderer.update(el(TournamentSelection,{available:[{id:second,title:'שני'}],selected:[second],loading:false,error:'',onChange:v=>picks.push(v)}));});
  assert.equal(renderer.root.findAllByType('input').length,1);
  assert.ok(!JSON.stringify(renderer.toJSON()).includes('ראשון'));
  assert.ok(JSON.stringify(renderer.toJSON()).includes('בחר טורנירים פעילים'));
  // A finished selection stays until the operator explicitly removes it.
  const beforeRemoval=picks.length;
  await act(async()=>{renderer.update(el(TournamentSelection,{available:[{id:second,title:'שני'}],selected:[first,second],loading:false,error:'',onChange:v=>picks.push(v)}));});
  assert.equal(picks.length,beforeRemoval);
  assert.equal(renderer.root.findByType('input').props.checked,true);
  const removeInactive=renderer.root.findAllByType('button').find(n=>n.children.join('')==='הסר טורניר שאינו פעיל');
  assert.ok(removeInactive);
  await act(async()=>{removeInactive.props.onClick();});
  assert.deepEqual(picks.at(-1),[second]);
  const {default:PrizeRaffleWizard}=await vite.ssrLoadModule('/src/features/tournaments/components/PrizeRaffleWizard.tsx');
  const groups=[{id:first,title:'ראשון',rows:[{player:'a',playerName:'א',position:1},{player:'b',playerName:'ב',position:9}]},{id:second,title:'שני',rows:[{player:'c',playerName:'ג',position:1}]}];
  const options=groups.map(t=>({id:t.id,title:t.title,type:'quarterly'}));
  const buttonByText=label=>renderer.root.findAllByType('button').find(n=>n.children.join('')===label);
  await act(async()=>{renderer.update(el(PrizeRaffleWizard,{options,load:async ids=>groups.filter(t=>ids.includes(t.id)),onClose:()=>{},pick:()=>0}));});
  assert.equal(buttonByText('הבא').props.disabled,true);
  await act(async()=>{for(const n of renderer.root.findAllByType('input'))n.props.onChange({target:{checked:true}});});
  assert.equal(buttonByText('הבא').props.disabled,false);
  await act(async()=>{await buttonByText('הבא').props.onClick();await flush();});
  assert.equal(renderer.root.findAllByProps({'aria-label':'גלגל המזל'}).length,0);
  const thresholds=renderer.root.findAllByType('input').filter(n=>n.props.type==='number');
  assert.equal(thresholds.length,2);
  assert.ok(thresholds.every(n=>n.props.value==='1'));
  const repeat=renderer.root.findAllByType('input').find(n=>n.props.type==='checkbox');
  assert.equal(repeat.props.checked,false);
  const threshold=()=>renderer.root.findAllByType('input').filter(n=>n.props.type==='number')[0];
  await act(async()=>{threshold().props.onChange({target:{value:''}});});
  assert.equal(threshold().props.value,'');
  assert.equal(threshold().props['aria-invalid'],true);
  assert.equal(buttonByText('הבא').props.disabled,true);
  await act(async()=>{buttonByText('הבא').props.onClick();});
  assert.equal(renderer.root.findAllByProps({'aria-label':'גלגל המזל'}).length,0);
  await act(async()=>{threshold().props.onChange({target:{value:'10'}});});
  assert.equal(buttonByText('הבא').props.disabled,true);
  await act(async()=>{threshold().props.onChange({target:{value:'1.5'}});});
  assert.equal(buttonByText('הבא').props.disabled,true);
  await act(async()=>{threshold().props.onChange({target:{value:'9'}});});
  assert.equal(threshold().props.value,'9');
  assert.equal(threshold().props['aria-invalid'],false);
  assert.equal(buttonByText('הבא').props.disabled,false);
  await act(async()=>{buttonByText('הבא').props.onClick();});
  assert.equal(renderer.root.findAllByProps({'aria-label':'גלגל המזל'}).length,1);
  assert.equal(renderer.root.findAllByType('input').length,0);
  await act(async()=>{buttonByText('משתתפים').props.onClick();});
  const checks=()=>renderer.root.findAllByType('input').filter(n=>n.props.type==='checkbox');
  assert.deepEqual(checks().map(n=>n.props.checked),[false,true,true]);
  await act(async()=>{checks()[0].props.onChange({target:{checked:true}});});
  assert.deepEqual(checks().map(n=>n.props.checked),[true,true,true]);
  await act(async()=>{buttonByText('סובב').props.onClick();});
  assert.equal(buttonByText('סובב').props.disabled,true);
  assert.deepEqual(checks().map(n=>n.props.checked),[false,true,true]);
  assert.ok(checks().every(n=>n.props.disabled));
  await act(async()=>{renderer.update(el('div'));});
  const combined=await readFile('src/features/tournaments/components/CombinedReport.tsx','utf8');
  assert.match(projection,/params.get\('mode'\)==='report'\?<CombinedReport/);
  assert.match(combined,/selected\.map/);
  assert.match(combined,/<ReportSearch value=\{search\} onSearch=\{setSearch\}\/>/);
  assert.match(combined,/<TournamentReport[^>]*search=\{search\}/);
  assert.match(combined,/<RoundReport[^>]*search=\{search\}/);
  assert.match(combined,/writeReportSelection/);
  assert.doesNotMatch(combined,/includeCompleted/);
  assert.match(combined,/\.filter\(t=>t.phase==='running'&&t.status!=='completed'\)/);
  assert.match(combined,/const selected=readMainScreenState\(params,\[id\]\)\.selected;/);
  assert.doesNotMatch(combined,/requested\.filter|selected\s*=.*available\.some/);
  assert.doesNotMatch(combined,/PrizeRaffle|גלגל המזל|הגרלת פרסים/);
  assert.doesNotMatch(club,/PrizeRaffle|afterPodium/);
  const localRaffle=await readFile('src/features/tournaments/components/PrizeRaffleWizard.tsx','utf8');
  const dashboard=await readFile('src/pages/manage/ManageDashboardPage.tsx','utf8');
  assert.doesNotMatch(dashboard,/<DashboardPrizeRaffle\s*\/>/);
  assert.match(dashboard,/<LiveClubTournaments\s*\/>/);
  const dashboardClub=await readFile('src/pages/manage/LiveClubTournaments.tsx','utf8');
  assert.match(dashboardClub,/<div className="flex flex-wrap items-center gap-2[^"]*"[^>]*>[\s\S]*?קליטת משתתפים[\s\S]*?<DashboardPrizeRaffle\s*\/>\s*<\/div>/);
  assert.doesNotMatch(dashboardClub,/if\(!rows.length&&!error\)return null/);
  assert.doesNotMatch(localRaffle,/services\/api|subscribeTournament|fetch\(|URLSearchParams|localStorage|sessionStorage/);
  assert.match(combined,/subscribeTournament\(/);
  assert.match(combined,/false, revision/);
  for(const path of ['src/pages/manage/InternalTournamentPage.tsx','src/pages/manage/InterTeamManagePage.tsx','src/pages/manage/ClubTournamentLaunchPage.tsx']){
    const source=await readFile(path,'utf8');
    assert.match(source,/מסך הקרנה[\s\S]*?mode=report[\s\S]*?דיווח משולב/);
  }
  delete globalThis.window;
  console.log('Interactive management fullscreen, adaptive grid and projection standings checks passed');
} finally {
  if (renderer) await act(async () => { renderer.unmount(); });
  await vite.close();
  delete globalThis.document;
}
