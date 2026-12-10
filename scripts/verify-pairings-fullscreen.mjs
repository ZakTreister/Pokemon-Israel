import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { createServer } from 'vite';
import { MemoryRouter, useLocation, useNavigate } from 'react-router-dom';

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
  globalThis.window={location:{origin:'http://localhost'},setInterval,clearInterval};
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
  assert.match(raffle,/סגור גלגל/);
  // Reporting reuses the read-only match cards, includes every table,
  // keeps the selected historical round on live refresh, and recovers from cancellation.
  const {RoundReport}=await vite.ssrLoadModule('/src/features/tournaments/components/RoundReport.tsx');
  const reportRounds=[{number:1,matches:Array.from({length:25},(_,i)=>({table:25-i,player1Name:'ישן '+(25-i),player2Name:'יריב',result:{winner:'player1',score1:2,score2:0,drawnGames:0}}))},{number:2,matches:[{table:1,player1Name:'חדש',player2Name:null,result:null}]}];
  let reportSearch, reportNavigate;
  function ReportFixture({rounds}) {
    reportSearch=useLocation().search;
    reportNavigate=useNavigate();
    return el(RoundReport,{title:'טורניר בדיקה',rounds});
  }
  const report=(rounds,initialSearch='?mode=report&kind=quarterly&from=rounds')=>el(MemoryRouter,{initialEntries:['/manage/main-screen/test'+initialSearch]},el(ReportFixture,{rounds}));
  await act(async()=>{renderer.update(report(reportRounds));});
  const roundSelect=()=>renderer.root.findByType('select');
  const articles=()=>renderer.root.findAllByType('article');
  assert.equal(roundSelect().props.value,2);
  assert.equal(articles().length,1);
  await act(async()=>{roundSelect().props.onChange({target:{value:'1'}});});
  assert.equal(articles().length,25);
  const savedSearch=reportSearch;
  assert.equal(new URLSearchParams(savedSearch).get('round'),'1');
  assert.equal(new URLSearchParams(savedSearch).get('mode'),'report');
  assert.equal(new URLSearchParams(savedSearch).get('kind'),'quarterly');
  assert.equal(new URLSearchParams(savedSearch).get('from'),'rounds');
  await act(async()=>{reportNavigate(-1);});
  assert.equal(roundSelect().props.value,2);
  await act(async()=>{reportNavigate(1);});
  assert.equal(roundSelect().props.value,1);
  await act(async()=>{renderer.unmount();renderer=TestRenderer.create(report(reportRounds,savedSearch));});
  assert.equal(roundSelect().props.value,1,'direct URL / refresh restores historical round');
  assert.equal(articles().length,25);
  assert.match(articles()[0].props['aria-label'],/שולחן 1:/);
  assert.match(articles()[24].props['aria-label'],/שולחן 25:/);
  assert.equal(renderer.root.findAllByType('button').length,0);
  assert.ok(JSON.stringify(renderer.toJSON()).includes('תוצאה סופית'));
  await act(async()=>{renderer.update(report([...reportRounds,{number:3,matches:[]} ]));});
  assert.equal(roundSelect().props.value,1);
  await act(async()=>{roundSelect().props.onChange({target:{value:'3'}});});
  await act(async()=>{renderer.update(report(reportRounds));});
  assert.equal(roundSelect().props.value,2);
  assert.equal(new URLSearchParams(reportSearch).has('round'),false,'cancelled selection is cleared');
  await act(async()=>{renderer.update(report([...reportRounds,{number:3,matches:[]} ]));});
  assert.equal(roundSelect().props.value,3,'without explicit selection follow latest round');
  await act(async()=>{renderer.update(report([]));});
  assert.equal(renderer.root.findAllByType('select').length,0);
  assert.ok(JSON.stringify(renderer.toJSON()).includes('טרם הוגרלו צימודים'));
  assert.match(projection,/if\(reporting\)\{/);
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
