import assert from 'node:assert/strict';
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { renderToStaticMarkup } from 'react-dom/server';
import { Provider } from 'react-redux';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { createServer } from 'vite';
const storage = { getItem: () => null, setItem() {}, removeItem() {} };
globalThis.localStorage = storage;
globalThis.window = {
  location: { origin: 'http://localhost:5173' },
  localStorage: storage,
};
// React Router warns about client layout effects during server rendering. The
// checks below intentionally render markup only, without a browser or screenshots.
const originalError = console.error;
console.error = (...args) => {
  if (!String(args[0]).includes('useLayoutEffect does nothing on the server'))
    originalError(...args);
};
const vite = await createServer({
  server: { middlewareMode: true },
  appType: 'custom',
  logLevel: 'error',
  optimizeDeps: { noDiscovery: true, include: [] },
});
const element = React.createElement;
try {
  const { store } = await vite.ssrLoadModule('/src/store/index.ts');
  const { ThemeProvider } = await vite.ssrLoadModule(
    '/src/components/ThemeProvider.tsx',
  );
  const { ConfirmProvider } = await vite.ssrLoadModule(
    '/src/components/ui/ConfirmProvider.tsx',
  );
  const { ToastProvider } = await vite.ssrLoadModule(
    '/src/components/ui/ToastProvider.tsx',
  );
  const load = async (file) =>
    (await vite.ssrLoadModule(`/src/${file}`)).default;
  const render = (
    Component,
    path = '/',
    role = null,
    overrides = {},
    props = {},
  ) => {
    const initial = store.getState();
    const state = {
      ...initial,
      ...overrides,
      auth: {
        ...initial.auth,
        isAuthenticated: !!role,
        isLoading: false,
        user: role
          ? { id: 'fixture-staff', name: 'Fixture staff', role }
          : null,
      },
    };
    const fixtureStore = {
      getState: () => state,
      subscribe: () => () => {},
      dispatch: (action) => action,
    };
    return renderToStaticMarkup(
      element(
        Provider,
        { store: fixtureStore },
        element(
          MemoryRouter,
          { initialEntries: [path] },
          element(
            ThemeProvider,
            {},
            element(
              ToastProvider,
              {},
              element(
                ConfirmProvider,
                {},
                element(
                  Routes,
                  {},
                  element(Route, {
                    path: path.startsWith('/manage') ? '/manage/*' : '*',
                    element: element(Component, props),
                  }),
                ),
              ),
            ),
          ),
        ),
      ),
    );
  };
  if(process.argv.includes('--interactive')) {
  const Header = await load('components/layout/Header.tsx');
  const Editor = await load('components/MatchEditor.tsx');
  const menuStore={getState:()=>store.getState(),subscribe:()=>()=>{},dispatch:action=>action};
  let headerRenderer;
  const Footer=await load('components/layout/Footer.tsx');
  const SiteSettingsProvider=await load('features/siteSettings/SiteSettingsProvider.tsx');
  const SettingsEditor=await load('pages/manage/ManageSiteSettings.tsx');
  const Layout=await load('components/layout/Layout.tsx');
  const {siteSettingsService}=await vite.ssrLoadModule('/src/services/siteSettings.ts');
  const {defaultSiteSettings,buildNavigation}=await vite.ssrLoadModule('/shared/siteSettings.js');
  let stored=defaultSiteSettings();
  const dynamicPath='/content/012345678901234567890123';
  stored.contentPages=[{path:dynamicPath,title:'עמוד תוכן לבדיקה',label:'עמוד תוכן',active:true,menu:true,footer:true,order:15}];
  stored.navigation=buildNavigation(stored);
  siteSettingsService.get=async()=>stored;
  siteSettingsService.manage=async()=>structuredClone(stored);
  let savedUploads;
  siteSettingsService.save=async (value,uploads)=>{savedUploads=uploads;stored=structuredClone(value);stored.navigation=buildNavigation(stored);return stored;};
  const wrap=(child,path)=>element(Provider,{store:menuStore},element(MemoryRouter,{initialEntries:[path],future:{v7_startTransition:true,v7_relativeSplatPath:true}},child));
  await act(async()=>{
   headerRenderer=TestRenderer.create(wrap(element(SiteSettingsProvider,{},element(Header),element(SettingsEditor),element(Footer)),'/manage/site-settings'));
   await new Promise(resolve=>setImmediate(resolve));
  });
  const checkbox=label=>headerRenderer.root.findAllByType('input').find(n=>n.props['aria-label']===label);
  const click=label=>headerRenderer.root.findAllByType('button').find(n=>n.children.join('')===label).props.onClick();
  const assertMenu=label=>{
   const links=headerRenderer.root.findByProps({'aria-label':label}).findAllByType('a').map(n=>n.props.href);
   assert.ok(links.indexOf(dynamicPath)>links.indexOf('/rankings')&&links.indexOf(dynamicPath)<links.indexOf('/all-stars'));
   assert.deepEqual(links.slice(-2),['/store','/birthday']);
  };
  assertMenu('ניווט ראשי');
  act(()=>headerRenderer.root.findAllByType('button').find(n=>n.props['aria-label']==='פתיחת תפריט').props.onClick());
  assertMenu('ניווט ראשי בנייד');
  act(()=>headerRenderer.root.findAllByType('button').find(n=>n.props['aria-label']==='סגירת תפריט').props.onClick());
  assert.equal(checkbox('דף הבית פעיל').props.disabled,true);
  assert.equal(checkbox('עמוד תוכן לבדיקה סדר בתפריט').props.value,15);
  act(()=>checkbox('עמוד תוכן לבדיקה סדר בתפריט').props.onChange({target:{value:'1'}}));
  assert.ok(headerRenderer.root.findByType('table').props.className.includes('cs-site-settings-table'));
  assert.ok(headerRenderer.root.findAllByType('th').some(n=>n.props.scope==='row'&&n.children.includes('הליגה הישראלית')));
  act(()=>checkbox('אירועים פעיל').props.onChange({target:{checked:false}}));
  act(()=>checkbox('גלריה בתפריט').props.onChange({target:{checked:true}}));
  act(()=>click('רשתות חברתיות'));
  const instagram=headerRenderer.root.findAllByType('label').find(n=>n.children.includes('Instagram'));
  act(()=>instagram.findByType('input').props.onChange({target:{checked:true}}));
  act(()=>checkbox('Instagram כתובת').props.onChange({target:{value:'https://www.instagram.com/cardschool/'}}));
  act(()=>click('לוגואים'));
  const ImageUpload=await load('components/ui/ImageUpload.tsx');
  const kids=headerRenderer.root.findAllByType(ImageUpload).find(n=>n.props.purpose==='league-kids-logo');
  const stars=headerRenderer.root.findAllByType(ImageUpload).find(n=>n.props.purpose==='league-all-stars-logo');
  assert.ok(kids&&stars);
  act(()=>kids.props.onChange({url:'https://example.com/kids.png',uploadId:'kids-upload'}));
  act(()=>stars.props.onChange({url:'https://example.com/stars.png',uploadId:'stars-upload'}));
  await act(async()=>{click('שמור הגדרות');await new Promise(resolve=>setImmediate(resolve));});
  assert.deepEqual(savedUploads,{kids:'kids-upload',allStars:'stars-upload'});
  assert.ok(headerRenderer.root.findByType('header').findAllByType('img').some(n=>n.props.src===stored.logos.kids));
  assert.deepEqual(headerRenderer.root.findByType('footer').findAllByType('img').map(n=>n.props.src),[stored.logos.kids,stored.logos.allStars]);
  const navLinks=headerRenderer.root.findByProps({'aria-label':'ניווט ראשי'}).findAllByType('a').map(n=>n.props.href);
  assert.equal(navLinks[0],dynamicPath);assert.ok(navLinks.includes('/gallery'));assert.ok(!navLinks.includes('/tournaments'));assert.deepEqual(navLinks.slice(-2),['/store','/birthday']);
  assert.ok(!headerRenderer.root.findByType('footer').findAllByType('a').some(n=>n.props.href==='/tournaments'));
  const social=headerRenderer.root.findByProps({'aria-label':'רשתות חברתיות'}).findByType('a');
  assert.equal(social.props.href,'https://www.instagram.com/cardschool/');assert.equal(social.props.rel,'noopener noreferrer');
  act(()=>headerRenderer.unmount());
  await act(async()=>{headerRenderer=TestRenderer.create(wrap(element(Layout,{},element('p',{'data-fixture':'disabled-page'},'Never render')),'/events'));await new Promise(resolve=>setImmediate(resolve));});
  assert.ok(!headerRenderer.root.findAllByProps({'data-fixture':'disabled-page'}).length);
  assert.ok(headerRenderer.root.findAllByType('h1').some(n=>n.children.join('')==='404'));
  act(()=>headerRenderer.unmount());
  let finish;
  let calls = 0;
  let sent;
  const fixture = {
    _id: 'match',
    table: 1,
    player1: 'a',
    player2: 'b',
    result: null,
  };
  let props = {
    match: fixture,
    revision: 3,
    name: (id) => (id === 'a' ? 'שחקן ראשון' : 'שחקן שני'),
    disabled: false,
    readOnly: false,
    discard: async () => {},
    save: (result, revision) => {
      calls++;
      sent = { result, revision };
      return new Promise((resolve) => {
        finish = resolve;
      });
    },
  };
  let editor;
  act(() => {
    editor = TestRenderer.create(element(Editor, props));
  });
  const buttons = () => editor.root.findAllByType('button');
  act(() => buttons()[0].props.onClick());
  act(() =>
    editor.root
      .findByType('select')
      .props.onChange({ target: { value: '1-0' } }),
  );
  let pending;
  const submit = buttons()[3].props.onClick;
  act(() => {
    pending = submit();
    void submit();
  });
  assert.equal(calls, 1, 'Rapid duplicate submission is prevented');
  assert.equal(sent.revision, 3);
  assert.equal(sent.result.score1, 1);
  assert.ok(buttons().every((button) => button.props.disabled));
  assert.match(JSON.stringify(editor.toJSON()), /שומר את התוצאה/);
  assert.ok(!JSON.stringify(editor.toJSON()).includes('טרם הוזנה תוצאה'));
  await act(async () => {
    finish('failed');
    await pending;
  });
  assert.equal(
    editor.root.findByType('select').props.value,
    '1-0',
    'Failure preserves the draft',
  );
  assert.match(JSON.stringify(editor.toJSON()), /השמירה לא אושרה/);
  props = {
    ...props,
    revision: 4,
    match: {
      ...fixture,
      result: { winner: 'player2', score1: 0, score2: 2, drawnGames: 0 },
    },
  };
  act(() => editor.update(element(Editor, props)));
  assert.equal(
    editor.root.findByType('select').props.value,
    '1-0',
    'Concurrent canonical update must not overwrite a draft',
  );
  await act(async () => {
    await buttons()[4].props.onClick();
  });
  assert.equal(
    editor.root.findByType('select').props.value,
    '0-2',
    'Discard adopts the canonical result',
  );
  act(() => buttons()[0].props.onClick());
  act(() =>
    editor.root
      .findByType('select')
      .props.onChange({ target: { value: '2-1' } }),
  );
  act(() => {
    pending = buttons()[3].props.onClick();
  });
  assert.equal(sent.revision, 4);
  await act(async () => {
    finish('cancelled');
    await pending;
  });
  assert.equal(
    editor.root.findByType('select').props.value,
    '2-1',
    'Cancelled confirmation preserves draft',
  );
  act(() => {
    pending = buttons()[3].props.onClick();
  });
  await act(async () => {
    props = {
      ...props,
      revision: 5,
      match: { ...fixture, result: sent.result },
    };
    editor.update(element(Editor, props));
    finish('saved');
    await pending;
  });
  assert.match(JSON.stringify(editor.toJSON()), /התוצאה נשמרה בשרת/);
  act(() => editor.unmount());

    console.log('Stage A interactive checks passed');
  } else {
  const Header = await load('components/layout/Header.tsx');
  const publicHeader = render(Header);
  const menu = [
    'הליגה הישראלית',
    'All Stars',
    'אירועים',
    'חדשות',
    'חנות',
    'הזמנת יום הולדת',
  ];
  let last = -1;
  for (const label of menu) {
    const index = publicHeader.indexOf(label);
    assert.ok(index > last, `Public menu order: ${label}`);
    last = index;
  }
  assert.ok(!publicHeader.includes('href="/manage"'));
  assert.ok(!publicHeader.includes('href="/about"'));
  assert.ok(!publicHeader.includes('על הליגה'));
  assert.equal((publicHeader.match(/בהקמה/g) || []).length, 2);
  assert.equal(
    (
      publicHeader.match(
        /absolute -top-1 left-0 whitespace-nowrap rounded-\[3px\] border border-blue-200/g,
      ) || []
    ).length,
    2,
  );
  assert.equal((publicHeader.match(/class="cs-nav-link"/g) || []).length, 6);
  assert.ok(
    !publicHeader.includes('shadow-button'),
    'Header controls use contextual styling',
  );
  assert.ok(render(Header, '/', 'judge').includes('href="/manage"'));
  const Footer=await load('components/layout/Footer.tsx');
  const footer=render(Footer);
  assert.ok(footer.indexOf('href="/login"')<footer.indexOf('href="/store"'));
  assert.ok(footer.indexOf('href="/store"')<footer.indexOf('href="/birthday"'));
  const Manage = await load('pages/manage/ManageDashboardPage.tsx');
  const editorMarkup = render(Manage, '/manage', 'content_editor');
  for (const section of ['events','updates','content-pages','texts','gallery','analytics'])
    assert.ok(editorMarkup.includes('href="/manage/'+section+'"'), section);
  for (const section of ['tournaments','teams','users','players','integrations','badges','site-settings'])
    assert.ok(!editorMarkup.includes('href="/manage/'+section+'"'), section);
  assert.ok(editorMarkup.includes('עורך תוכן'));

  for (const role of ['admin','content_editor']) {
    assert.ok(render(Manage, '/manage/analytics', role).includes('סטטיסטיקות האתר'));
    const siteContent = render(Manage, '/manage/texts', role);
    assert.ok(siteContent.includes('תוכן האתר'));
    for (const path of ['home','all-stars','rankings'])
      assert.ok(siteContent.includes('href="/manage/texts/'+path+'"'), path);
    const homepageEditor = render(Manage, '/manage/texts/home', role);
    assert.ok(homepageEditor.includes('טוען הגדרות דף הבית'));
    assert.ok(homepageEditor.includes('href="/manage/texts"'));
    const updates = render(Manage, '/manage/updates', role);
    assert.ok(updates.includes('עדכון חדש'));
    assert.ok(updates.includes('סינון לפי אירוע'));
    assert.ok(!updates.includes('ניהול דף הבית'));
  }
  assert.ok(!render(Manage, '/manage/analytics', 'judge').includes('צפיות לפי יום'));
  assert.ok(!render(Manage, '/manage/texts/home', 'judge').includes('טוען הגדרות דף הבית'));


  for (const role of ['admin', 'judge']) {
    const markup = render(Manage, '/manage', role);
    assert.ok(
      markup.indexOf('סקירה כללית') < markup.indexOf('נבחרות All-Stars'),
    );
    assert.ok(markup.indexOf('נבחרות All-Stars') < markup.indexOf('טורנירים'));
    assert.ok(!markup.includes('href="/manage/seasons"'));
    assert.ok(!markup.includes('href="/manage/internal-tournaments"'));
    assert.ok(!markup.includes('href="/manage/historical"'));
    assert.equal(markup.includes('href="/manage/badges"'), role === 'admin');
    assert.equal(markup.includes('href="/manage/site-settings"'), role === 'admin');
    assert.ok(markup.includes('סגור תפריט ניהול'));
  }
  const nested = render(
    Manage,
    '/manage/teams/012345678901234567890123/history',
    'judge',
  );
  assert.match(
    nested,
    /href="\/manage\/teams"[^>]*aria-current="page"|aria-current="page"[^>]*href="\/manage\/teams"/,
  );
  assert.ok(!nested.includes('הזנת טורניר היסטורי'));
  assert.ok(
    render(
      Manage,
      '/manage/teams/012345678901234567890123/history',
      'admin',
    ).includes('הזנת טורניר היסטורי'),
  );
  for (const role of ['admin', 'judge']) {
    const direct = render(
      Manage,
      '/manage/teams/012345678901234567890123/historical',
      role,
    );
    assert.equal(
      direct.includes('שמור טורניר היסטורי שהסתיים'),
      role === 'admin',
    );
  }
  assert.ok(nested.includes('נבחרת'));
  assert.equal((nested.match(/חזרה ל/g) || []).length, 1);
  // Exercise the actual editor while a save is pending and after a network
  // failure, including a concurrent server revision and a cancelled correction.
  const Button = await load('components/ui/Button.tsx');
  for (const variant of [
    'default',
    'secondary',
    'outline',
    'destructive',
    'ghost',
    'link',
    'success',
    'cta',
    'live',
  ]) {
    assert.match(
      render(
        Button,
        '/',
        null,
        {},
        { variant, contextual: false, children: 'פעולה' },
      ),
      /shadow-button/,
    );
  }
  for (const variant of ['default', 'outline', 'destructive', 'cta', 'live']) {
    assert.ok(
      !render(
        Button,
        '/',
        null,
        {},
        { variant, contextual: true, children: 'פעולה' },
      ).includes('shadow-button'),
    );
  }
  assert.ok(
    !render(Button, '/', null, {}, { size: 'icon', children: 'סגור' }).includes(
      'shadow-button',
    ),
  );
  const { requestError } = await vite.ssrLoadModule(
    '/src/utils/requestError.ts',
  );
  assert.ok(
    !requestError(new Error('Network Error')).includes('Network Error'),
  );
  assert.match(requestError(new Error('Network Error')), /חיבור/);
  const ManageTeams = await load('pages/manage/ManageTeams.tsx');
  const teamState = store.getState();
  const teamFixture = {
    teams: {
      ...teamState.teams,
      isLoading: false,
      teams: [
        {
          id: 'fixture-team',
          name: 'נבחרת בדיקה',
          isActive: true,
          playerCount: 1,
        },
      ],
      manageablePlayers: [
        {
          id: 'fixture-player',
          firstName: 'ילד',
          lastName: 'בדיקה',
          team: { id: 'fixture-team', name: 'נבחרת בדיקה' },
          type: 'team',
          isActive: true,
        },
      ],
    },
  };
  const teamRow = render(ManageTeams, '/', 'admin', teamFixture);
  const judgeTeamRow = render(ManageTeams, '/', 'judge', teamFixture);
  assert.ok(judgeTeamRow.includes('התחל אימון'));
  assert.ok(!teamRow.includes('התחל טורניר ללא ניקוד'));
  assert.ok(!judgeTeamRow.includes('ילד'), 'Team cards do not expand members');
  assert.ok(judgeTeamRow.includes('href="/manage/teams/fixture-team"'));
  assert.ok(!teamRow.includes('סגל וטורנירים'));
  for (const forbidden of [
    'נבחרת חדשה',
    'שם וסמל',
    'שייך שחקן',
    'השבת',
    'הסר מהנבחרת',
  ])
    assert.ok(!judgeTeamRow.includes(forbidden));
  const TournamentList = await load('pages/manage/ManageTournaments.tsx');
  assert.ok(!render(TournamentList, '/', 'judge').includes('Excel'));
  const adminTournaments = render(TournamentList, '/', 'admin');
  assert.ok(!adminTournaments.includes('Excel'), 'Historical import UI has been retired');
  assert.ok(adminTournaments.includes('צור טורניר חוגים'));
  assert.ok(!render(TournamentList, '/', 'judge').includes('צור טורניר חוגים'));
  for (const label of ['חברי נבחרת', 'התחל אימון']) {
    const labelIndex = teamRow.lastIndexOf(label);
    assert.ok(labelIndex >= 0, `Team row action: ${label}`);
    const actionStart = Math.max(
      teamRow.lastIndexOf('<button', labelIndex),
      teamRow.lastIndexOf('<a ', labelIndex),
    );
    assert.ok(
      teamRow.slice(actionStart, labelIndex).includes('shadow-button'),
      `Grouped action must have shadow: ${label}`,
    );
  }
  assert.ok(
    !teamRow.includes('aria-label="הסר מהנבחרת"'),
    'Removal lives on the team detail',
  );
  const Home = await load('pages/HomePage.tsx');
  const future = new Date(Date.now() + 86400000).toISOString();
  const state = store.getState();
  const home = render(Home, '/', null, {
    tournaments: {
      ...state.tournaments,
      isLoading: false,
      tournaments: [
        {
          id: 'internal',
          title: 'Must not feature internal',
          date: future,
          type: 'team_internal',
          status: 'upcoming',
        },
        {
          id: 'regular',
          title: 'Nearest club event',
          date: future,
          type: 'quarterly',
          status: 'upcoming',
          location: 'Club',
          currentParticipants: 2,
          maxParticipants: 16,
        },
      ],
    },
    updates: {
      ...state.updates,
      isLoading: false,
      updates: [
        {
          id: 'news-fixture',
          title: 'Latest fixture update',
          content: 'Safe text',
          date: future,
        },
      ],
    },
  });
  assert.ok(
    !home.includes('חדשות מהשטח'),
    'homepage no longer advertises the field-news carousel',
  );
  assert.ok(!home.includes('Must not feature internal'));
  assert.ok(home.includes('/news#update-news-fixture'));
  assert.ok(home.includes('דירוג השחקנים הארצי'));
  assert.ok(home.includes('מצטרפים לחוג הפוקימון'));
  assert.ok(!home.includes('הדקים המובילים'));
  const Construction = await load('pages/ConstructionPage.tsx');
  for (const title of ['חנות', 'הזמנת יום הולדת'])
    assert.ok(render(Construction, '/', null, {}, { title }).includes('בהקמה'));

    console.log('Stage A static UI checks passed');
  }
} finally {
  await vite.close();
  console.error = originalError;
}
