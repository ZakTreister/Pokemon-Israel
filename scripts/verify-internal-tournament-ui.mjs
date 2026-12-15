import assert from 'node:assert/strict';
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { Provider } from 'react-redux';
import {
  MemoryRouter,
  Routes,
  Route,
  useLocation,
  useNavigate,
} from 'react-router-dom';
import { createServer } from 'vite';
const storage = { getItem: () => null, setItem() {}, removeItem() {} };
globalThis.localStorage = storage;
globalThis.window = {
  addEventListener() {}, removeEventListener() {}, dispatchEvent() { return true; },
  location: { origin: 'http://localhost:5173' },
  localStorage: storage,
  setInterval,
  clearInterval,
};
const vite = await createServer({
  server: { middlewareMode: true },
  appType: 'custom',
  logLevel: 'error',
  plugins: [
    {
      name: 'fixture-live-transport',
      enforce: 'pre',
      load(id) {
        if (id.endsWith('/src/services/tournamentLive.ts'))
          return `export function subscribeTournament(id, changed, connectionChanged) {
      globalThis.fixtureLive = { changed, connectionChanged }; connectionChanged(true);
      return () => { globalThis.fixtureLive = null; };
    }`;
      },
    },
  ],
});
const el = React.createElement;
const flush = () => new Promise((resolve) => setImmediate(resolve));
let renderer;
try {
  const load = async (path) => await vite.ssrLoadModule(`/src/${path}`);
  const { store } = await load('store/index.ts');
  const { default: Manage } = await load(
    'pages/manage/ManageDashboardPage.tsx',
  );
  const { ToastProvider } = await load('components/ui/ToastProvider.tsx');
  const { ConfirmProvider } = await load('components/ui/ConfirmProvider.tsx');
  const { internalTournaments: service } = await load(
    'services/internalTournaments.ts',
  );
  const { publicTournaments } = await load('services/publicTournaments.ts');
  publicTournaments.list = async () => [];
  const { roundTimerApi } = await load('services/roundTimer.ts');
  const { default: api } = await load('services/api.ts');
  const get = api.get.bind(api);
  api.get = async (url, config) => url === '/api/all-stars/overview' ? {data:{standings:[],fixtures:[],recentMeetings:[]}} : get(url,config);
  const { allStarsService } = await load('services/allStars.ts');
  allStarsService.overview = async () => ({ standings: [], fixtures: [], recentMeetings: [] });
  const { default: teams } = await load('features/teams/teamsService.ts');
  teams.getTeachers = async () => [];
  const id = '012345678901234567890123';
  const teamId = '012345678901234567890124';
  const players = [
    { id: 'p1', firstName: 'ילד', lastName: 'אחד' },
    { id: 'p2', firstName: 'ילד', lastName: 'שני' },
  ];
  const team = {
    id: teamId,
    name: 'נבחרת בדיקה',
    isActive: true,
    playerCount: 2,
    players,
  };
  let serverState = {
    id,
    team: teamId,
    title: 'טורניר בדיקה',
    teamNameSnapshot: team.name,
    date: '2026-10-07',
    currentParticipants: 2,
    phase: 'setup',
    status: 'upcoming',
    source: 'live',
    revision: 3,
    rounds: [],
    invalidatedRounds: [],
    standings: [],
    playerParticipants: players.map((p) => ({
      player: p.id,
      nameSnapshot: `${p.firstName} ${p.lastName}`,
    })),
  };
  // Keep real timer rendering but provide deterministic HTTP snapshots in this UI fixture.
  // Never allow a missing timer backend to introduce an unrelated alert.
  roundTimerApi.get = async (endpoint) => {
    const prefix = `/api/internal-tournaments/${id}/rounds/`;
    assert.ok(endpoint.startsWith(prefix) && endpoint.endsWith('/timer'), endpoint);
    const roundNumber = Number(endpoint.slice(prefix.length, -'/timer'.length));
    assert.ok(serverState.rounds.some(round => round.number === roundNumber));
    return {
      roundNumber,
      serverTime: new Date().toISOString(),
      timer: { durationSeconds: 3000, remainingSeconds: 3000, status: 'ready', startedAt: null, version: 0 },
    };
  };
  publicTournaments.get = async (requested) => {
    assert.equal(requested, id);
    return {
      id, title: serverState.title, type: 'team_internal',
      lifecycle: serverState.phase === 'completed' || serverState.status === 'completed' ? 'completed' : 'active',
      standings: structuredClone(serverState.standings), teamPlayers: true,
    };
  };
  teams.getTeam = async () => structuredClone(team);
  service.rankings = async () => ({ rankings: [] });
  service.get = async (requested) => {
    assert.equal(requested, id);
    return structuredClone(serverState);
  };
  let startCalls = 0,
    finishStart;
  service.create = (requested) => {
    assert.equal(requested, teamId);
    startCalls++;
    return new Promise((resolve) => {
      finishStart = resolve;
    });
  };
  service.pair = async (requested, revision) => {
    assert.equal(requested, id);
    assert.equal(revision, serverState.revision);
    serverState = {
      ...serverState,
      phase: 'running',
      revision: revision + 1,
      rounds: [
        {
          number: 1,
          matches: [
            {
              _id: 'match1',
              table: 1,
              player1: 'p1',
              player2: 'p2',
              result: null,
            },
          ],
        },
      ],
    };
    return structuredClone(serverState);
  };
  let navigate;
  function Location() {
    navigate = useNavigate();
    return el('output', { id: 'location' }, useLocation().pathname);
  }
  function mount(role) {
    const initial = store.getState();
    const fixture = {
      ...initial,
      teams: {
        ...initial.teams,
        isLoading: false,
        teams: [team],
        manageablePlayers: players.map((p) => ({
          ...p,
          team: { id: teamId },
          isActive: true,
        })),
      },
      auth: {
        ...initial.auth,
        isAuthenticated: true,
        isLoading: false,
        user: { id: 'staff', name: 'Staff', role },
      },
    };
    const fixtureStore = {
      getState: () => fixture,
      subscribe: () => () => {},
      dispatch: (action) => action,
    };
    return TestRenderer.create(
      el(
        Provider,
        { store: fixtureStore },
        el(
          MemoryRouter,
          {
            initialEntries: ['/manage/teams'],
            future: { v7_startTransition: true, v7_relativeSplatPath: true },
          },
          el(
            ToastProvider,
            {},
            el(
              ConfirmProvider,
              {},
              el(Location),
              el(
                Routes,
                {},
                el(Route, { path: '/manage/*', element: el(Manage) }),
              ),
            ),
          ),
        ),
      ),
    );
  }
  const text = (node) =>
    typeof node === 'string'
      ? node
      : Array.isArray(node)
        ? node.map(text).join('')
        : (node?.children || []).map(text).join('');
  const button = (label) =>
    renderer.root.findAllByType('button').find((node) => text(node) === label);
  // Admin and judge get the same operational start action; configuration remains distinct.
  for (const role of ['admin', 'judge']) {
    await act(async () => {
      renderer = mount(role);
      await flush();
    });
    assert.ok(button('התחל אימון'));
    assert.equal(!!button('נבחרת חדשה'), role === 'admin');
    const rosterLink = renderer.root
      .findAllByType('a')
      .find((node) => text(node) === 'חברי נבחרת');
    assert.equal(rosterLink.props.href, `/manage/teams/${teamId}`);
    await act(async () => {
      rosterLink.props.onClick({
        button: 0,
        defaultPrevented: false,
        preventDefault() {},
        metaKey: false,
        altKey: false,
        ctrlKey: false,
        shiftKey: false,
      });
      await flush();
    });
    assert.equal(startCalls, 0, 'Roster navigation never creates a tournament');
    assert.ok(text(renderer.toJSON()).includes('חברי נבחרת'));
    act(() => renderer.unmount());
  }
  await act(async () => {
    renderer = mount('judge');
    await flush();
  });
  const start = button('התחל אימון').props.onClick;
  act(() => {
    start();
    start();
  });
  assert.equal(startCalls, 1, 'Repeated start clicks create one tournament');
  assert.equal(button('פותח טורניר…').props.disabled, true);
  await act(async () => {
    finishStart(structuredClone(serverState));
    await flush();
  });
  assert.equal(
    text(renderer.root.findByProps({ id: 'location' })),
    `/manage/tournaments/${id}`,
  );
  assert.ok(text(renderer.toJSON()).includes('משתתפים לסיבוב 1'));
  await act(async () => {
    button('הגרל סיבוב 1').props.onClick();
    await flush();
  });
  const pageText = () => text(renderer.toJSON());
  assert.equal(text(renderer.root.findByProps({ role: 'timer' })), '50:00', 'Round timer loads from the fixture');
  assert.ok(
    pageText().indexOf('טבלה') < pageText().indexOf('שולחן 1'),
  );
  assert.ok(
    pageText().indexOf('שולחן 1') < pageText().indexOf('הגרל סיבוב נוסף'),
  );
  assert.ok(
    pageText().indexOf('הגרל סיבוב נוסף') <
      pageText().indexOf('מידע על שמירה וסנכרון'),
  );
  assert.equal(renderer.root.findAllByProps({ role: 'alert' }).length, 0);
  assert.equal((pageText().match(/חזרה לטורנירים/g) || []).length, 1);
  assert.ok(!JSON.stringify(renderer.toJSON()).includes('min-h-16'));
  const match = renderer.root.findByProps({ role: 'article' });
  for (let ancestor = match.parent; ancestor; ancestor = ancestor.parent) {
    if (typeof ancestor.type === 'string')
      assert.ok(
        !(
          ancestor.props.className?.includes('bg-card') &&
          ancestor.props.className?.includes('shadow-panel')
        ),
        'No redundant outer card around matches',
      );
  }
  assert.equal(button('הגרל סיבוב נוסף').props.disabled, true);
  const winner = match.findAllByType('button')[0];
  act(() => winner.props.onClick());
  act(() =>
    match.findByType('select').props.onChange({ target: { value: '1-0' } }),
  );
  service.result = async () => {
    throw new Error('Network Error');
  };
  await act(async () => {
    await button('שמור תוצאה').props.onClick();
  });
  assert.ok(pageText().includes('השמירה לא אושרה'));
  assert.ok(!pageText().includes('Network Error'));
  assert.equal(
    renderer.root.findByProps({ 'aria-label': 'סיבוב נוכחי' }).props.disabled,
    true,
  );
  assert.equal(match.findByType('select').props.value, '1-0');
  service.result = async (requested, revision, round, matchId, result) => {
    assert.equal(requested, id);
    assert.equal(revision, 4);
    assert.equal(round, 1);
    assert.equal(matchId, 'match1');
    serverState = {
      ...serverState,
      revision: 5,
      rounds: [
        {
          number: 1,
          matches: [{ ...serverState.rounds[0].matches[0], result }],
        },
      ],
    };
    return structuredClone(serverState);
  };
  await act(async () => {
    await button('נסה לשמור שוב').props.onClick();
  });
  assert.equal(renderer.root.findAllByProps({ role: 'alert' }).length, 0);
  assert.equal(button('הגרל סיבוב נוסף').props.disabled, false);
  let cancelCalls = 0;
  service.cancelRound = async (requested, revision, roundNumber) => {
    cancelCalls++;
    assert.equal(requested, id);
    assert.equal(revision, serverState.revision);
    assert.equal(roundNumber, 1);
    serverState = {
      ...serverState,
      revision: revision + 1,
      rounds: [],
      phase: 'running',
    };
    return structuredClone(serverState);
  };
  act(() => button('בטל סיבוב').props.onClick());
  assert.ok(pageText().includes('בחירת המשתתפים לסיבוב הבא תישמר'));
  await act(async () => {
    button('ביטול').props.onClick();
    await flush();
  });
  assert.equal(cancelCalls, 0);
  act(() => button('בטל סיבוב').props.onClick());
  await act(async () => {
    renderer.root
      .findAllByType('button')
      .filter((b) => text(b) === 'בטל סיבוב')
      .at(-1)
      .props.onClick();
    await flush();
  });
  assert.equal(cancelCalls, 1);
  assert.ok(!pageText().includes('משתתפים לסיבוב 1'));
  assert.ok(!button('שמור משתתפים'));
  assert.equal(button('הגרל סיבוב 1').props.disabled, false);
  assert.equal(button('סיים טורניר').props.disabled, true);
  await act(async () => {
    button('הגרל סיבוב 1').props.onClick();
    await flush();
  });
  serverState = { ...serverState, revision: serverState.revision + 1, rounds: [
    ...serverState.rounds,
    { number: 2, matches: [{ ...serverState.rounds[0].matches[0], _id: 'match2' }] },
  ] };
  await act(async () => { globalThis.fixtureLive.changed(); await flush(); });
  assert.ok(!button('בטל סיבוב'), 'An older selected round cannot be cancelled');
  await act(async () => renderer.root.findByProps({ 'aria-label': 'סיבוב נוכחי' }).props.onChange({ target: { value: '2' } }));
  assert.ok(button('בטל סיבוב'));
  act(() => globalThis.fixtureLive.connectionChanged(false));
  assert.ok(pageText().includes('עדכון חי מנותק'));
  act(() => globalThis.fixtureLive.connectionChanged(true));
  assert.ok(!pageText().includes('עדכון חי מנותק'));
  serverState = {
    ...serverState,
    revision: serverState.revision + 1,
    status: 'completed',
    phase: 'completed',
  };
  await act(async () => {
    globalThis.fixtureLive.changed();
    await flush();
  });
  assert.equal(globalThis.fixtureLive, null, 'Closure disconnects the live transport');
  assert.ok(pageText().includes('דירוג סופי'));
  assert.ok(!button('שמור תוצאה'));
  assert.ok(!button('הגרל סיבוב נוסף'));
  assert.ok(!button('סיים טורניר'));
  act(() => renderer.unmount());
  renderer = null;
  for (const state of [
    { source: null, phase: 'setup', status: 'upcoming' },
    { source: 'live', phase: null, status: 'upcoming' },
    { source: 'historical', phase: 'running', status: 'upcoming' },
    { source: 'live', phase: 'running', status: 'completed' },
    { source: 'live', phase: 'completed', status: 'upcoming' },
  ]) {
    serverState = { ...serverState, ...state };
    await act(async () => {
      renderer = mount('judge');
      await flush();
    });
    await act(async () => {
      navigate(`/manage/tournaments/${id}`);
      await flush();
    });
    assert.equal(globalThis.fixtureLive, null, 'Non-live management never connects');
    assert.ok(text(renderer.toJSON()).includes(serverState.title));
    for (const action of [
      'משתתפים',
      'שמור משתתפים',
      'הגרל סיבוב 1',
      'שמור תוצאה',
      'הגרל סיבוב נוסף',
      'סיים טורניר',
      'בטל סיבוב',
    ]) {
      assert.ok(
        !button(action),
        `Judge must not operate ${JSON.stringify(state)}: ${action}`,
      );
    }
    assert.equal(
      renderer.root
        .findAllByType('input')
        .filter((input) => input.props.type === 'checkbox').length,
      0,
    );
    act(() => renderer.unmount());
    renderer = null;
  }

  // Draft two matches before saving: sibling notifications cannot stale a draft.
  team.players = [...players, {id:'p3',firstName:'שלישי',lastName:'ילד'}, {id:'p4',firstName:'רביעי',lastName:'ילד'}, {id:'p5',firstName:'מצטרף',lastName:'מאוחר'}];
  serverState = { ...serverState, source: 'live', phase: 'running', status: 'upcoming', revision: 30,
    nextRoundParticipantIds: ['p1','p2','p3','p4'],
    playerParticipants: team.players.slice(0,4).map(p=>({player:p.id,nameSnapshot:`${p.firstName} ${p.lastName}`})),
    rounds: [{ number: 1, matches: [
      { _id: 'multi-a', table: 1, player1:'p1', player2:'p2', result:null, resultRevision:0 },
      { _id: 'multi-b', table: 2, player1:'p3', player2:'p4', result:null, resultRevision:0 },
    ] }] };
  await act(async () => { renderer = mount('judge'); await flush(); navigate(`/manage/tournaments/${id}`); await flush(); });
  const articles = () => renderer.root.findAllByProps({ role: 'article' });
  const draft = article => {
    article.findAllByType('button')[0].props.onClick();
    article.findByType('select').props.onChange({ target: { value: '1-0' } });
  };
  act(() => articles().forEach(draft));
  await act(async()=>{button('משתתפים').props.onClick();await flush();});
  const checkbox = name => renderer.root.findAllByType('label').find(label=>text(label).trim() === name)?.findByType('input');
  assert.ok(pageText().includes('משתתפים לסיבוב 2'));
  act(()=>checkbox('מצטרף מאוחר').props.onChange({target:{checked:true}}));
  act(()=>checkbox('ילד אחד').props.onChange({target:{checked:false}}));
  assert.equal(button('הגרל סיבוב נוסף').props.disabled,true);
  let planCalls=0;
  service.participants = async (requested,revision,selection) => {
    planCalls++;
    assert.equal(requested,id);
    assert.equal(revision,30);
    assert.deepEqual(selection,['p2','p3','p4','p5']);
    serverState={...serverState,revision:31,nextRoundParticipantIds:selection,playerParticipants:team.players.map(p=>({player:p.id,nameSnapshot:`${p.firstName} ${p.lastName}`}))};
    return structuredClone(serverState);
  };
  const unchangedMatches=structuredClone(serverState.rounds);
  await act(async()=>{await button('שמור משתתפים').props.onClick();await flush();});
  assert.equal(planCalls,1);
  assert.deepEqual(serverState.rounds,unchangedMatches);
  assert.ok(articles().every(article=>article.findByType('select').props.value==='1-0'),'participant save keeps all dirty match drafts');
  assert.equal(checkbox('ילד אחד').props.checked,false);
  assert.equal(checkbox('מצטרף מאוחר').props.checked,true);
  // A concurrent structural plan must not silently overwrite a local selection.
  act(()=>checkbox('ילד אחד').props.onChange({target:{checked:true}}));
  serverState={...serverState,revision:32,nextRoundParticipantIds:['p1','p2','p3','p4']};
  await act(async()=>{globalThis.fixtureLive.changed();await flush();});
  assert.equal(checkbox('מצטרף מאוחר').props.checked,true,'Socket updates preserve unsaved participant intent');
  let conflictVersion;
  service.participants=async(requested,revision)=>{conflictVersion=revision;throw {response:{status:409,data:{message:'הטורניר עודכן במקביל'}}};};
  await act(async()=>{await button('שמור משתתפים').props.onClick();await flush();});
  assert.equal(conflictVersion,31,'participant draft retains its original structural revision');
  assert.ok(pageText().includes('הטורניר עודכן במקביל'));
  assert.ok(articles().every(article=>article.findByType('select').props.value==='1-0'));
  act(()=>button('בטל שינויים במשתתפים').props.onClick());
  assert.equal(checkbox('מצטרף מאוחר').props.checked,false);
  await act(async()=>{await button('בדוק את המצב האחרון מהשרת לפני המשך').props.onClick();await flush();});
  // Matching canonical intent acknowledges the saved selection and resets its base.
  act(()=>checkbox('מצטרף מאוחר').props.onChange({target:{checked:true}}));
  serverState={...serverState,revision:33,nextRoundParticipantIds:['p1','p2','p3','p4','p5']};
  await act(async()=>{globalThis.fixtureLive.changed();await flush();});
  assert.equal(button('שמור משתתפים').props.disabled,true);
  act(()=>checkbox('ילד אחד').props.onChange({target:{checked:false}}));
  let resolvePlan,ownResponse;
  service.participants=(requested,revision,selection)=>{
    assert.equal(revision,33,'acknowledged selection starts a fresh draft');
    ownResponse={...serverState,revision:34,nextRoundParticipantIds:selection};
    return new Promise(resolve=>{resolvePlan=resolve;});
  };
  act(()=>button('שמור משתתפים').props.onClick());
  serverState={...ownResponse,revision:35,nextRoundParticipantIds:['p1','p2','p3','p5']};
  await act(async()=>{globalThis.fixtureLive.changed();await flush();resolvePlan(structuredClone(ownResponse));await flush();});
  assert.equal(checkbox('ילד אחד').props.checked,true,'an older HTTP save response cannot overwrite newer canonical participants');
  assert.equal(checkbox('רביעי ילד').props.checked,false);
  assert.ok(articles().every(article=>article.findByType('select').props.value==='1-0'));
  act(()=>button('משתתפים').props.onClick());
  const saveButton = article => article.findAllByType('button').find(b => text(b) === 'שמור תוצאה');
  const versions = [];
  service.result = async (requested, revision, round, matchId, result, invalidate, expectedResultRevision) => {
    versions.push(expectedResultRevision);
    const target = serverState.rounds[0].matches.find(m => m._id === matchId);
    assert.equal(expectedResultRevision, target.resultRevision);
    target.result = result;
    target.resultRevision++;
    serverState.revision++;
    return structuredClone(serverState);
  };
  await act(async () => { await saveButton(articles()[0]).props.onClick(); globalThis.fixtureLive.changed(); await flush(); });
  assert.equal(articles()[1].findByType('select').props.value, '1-0');
  assert.ok(text(articles()[1]).includes('יש שינויים שטרם נשמרו'));
  await act(async () => { await saveButton(articles()[1]).props.onClick(); });
  assert.deepEqual(versions, [0,0]);
  // Both independent saves may be in flight at once; structural controls wait.
  act(() => articles().forEach(draft));
  const pending = [];
  service.result = (...args) => new Promise(resolve => pending.push({ args, resolve }));
  let saves;
  act(() => { saves = articles().map(article => saveButton(article).props.onClick()); });
  assert.equal(pending.length, 2);
  assert.equal(button('סיים טורניר').props.disabled, true);
  assert.ok(pending.every(item => item.args[6] === 1));
  await act(async () => {
    for (const item of pending) {
      const target = serverState.rounds[0].matches.find(m => m._id === item.args[3]);
      target.result = item.args[4]; target.resultRevision++; serverState.revision++;
      item.resolve(structuredClone(serverState));
    }
    await Promise.all(saves);
  });
  assert.equal(button('סיים טורניר').props.disabled, false);
  await act(async () => { navigate('/manage/teams'); await flush(); });
  assert.equal(globalThis.fixtureLive, null, 'Leaving the operational route disconnects');
  act(() => renderer.unmount()); renderer = null;
  console.log(
    'Internal tournament UI checks passed: role-aware roster/start actions, single creation, direct match cards, operational order, retry protection, future participant editing/conflicts, retained match drafts and live reconciliation.',
  );
} finally {
  if (renderer) act(() => renderer.unmount());
  await vite.close();
}
