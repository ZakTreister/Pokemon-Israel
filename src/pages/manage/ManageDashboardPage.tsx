import PageBackButton from '../../components/ui/PageBackButton';
import {tournamentListReturn} from '../../../shared/tournamentListState.js';
import ManageCheckInPage from './ManageCheckInPage';
import ManageRegistrationEmailTemplate from './ManageRegistrationEmailTemplate';
import ManageRegistrationIntegrationsList from './ManageRegistrationIntegrationsList';
import ManageRegistrationIntegrations from './ManageRegistrationIntegrations';
import TeacherTeams from './TeacherTeams';
import InterTeamManagePage from './InterTeamManagePage';
import LiveClubTournaments from './LiveClubTournaments';
import ActiveInterTeamMeetings from './ActiveInterTeamMeetings';
import LegacyTournamentManagementPage from '../LegacyTournamentManagementPage';
import { useState } from 'react';
import {
  Routes,
  Route,
  Link,
  Navigate,
  useLocation,
  useParams,
} from 'react-router-dom';
import { Menu, X } from 'lucide-react';
import { useAppSelector } from '../../hooks/redux';
import Button from '../../components/ui/Button';
import ManageTeams from './ManageTeams';
import ManageBadges from './ManageBadges';
import ManageTournaments from './ManageTournaments';
import ManageEvents from './ManageEvents';
import ManageEventCreatePage from './ManageEventCreatePage';
import ManageEventPage from './ManageEventPage';
import ManageGallery from './ManageGallery';
import ManageContentPages from './ManageContentPages';
import ManageContentPageEditor from './ManageContentPageEditor';
import ManageSiteSettings from './ManageSiteSettings';
import HomepageEditor from '../../features/home/components/HomepageEditor';
import ManageStaticPageTexts from './ManageStaticPageTexts';
import ManageSiteAnalytics from './ManageSiteAnalytics';
import ManageStaticPageTextEditor from './ManageStaticPageTextEditor';
import AdminTournaments from '../admin/AdminTournaments';
import AdminUsers from '../admin/AdminUsers';
import AdminOverview from '../admin/AdminOverview';
import AdminUpdates from '../admin/AdminUpdates';
import AdminDecks from '../admin/AdminDecks';
import AdminPlayers from '../admin/AdminPlayers';
import TeamPage from '../TeamPage';
import InternalTournamentPage from './InternalTournamentPage';
import ClubTournamentLaunchPage from './ClubTournamentLaunchPage';
import InternalTournamentsPage from './InternalTournamentsPage';
import HistoricalTournamentPage from './HistoricalTournamentPage';
export function LegacyAdminRedirect() {
  const location = useLocation();
  return (
    <Navigate
      replace
      to={`${location.pathname.replace(/^\/admin/, '/manage').replace('/seasons', '/badges')}${location.search}${location.hash}`}
    />
  );
}
function LegacyInternalRedirect() {
  const location = useLocation();
  const team = new URLSearchParams(location.search).get('teamId');
  return (
    <Navigate
      replace
      to={team ? `/manage/teams/${team}/history` : '/manage/tournaments'}
    />
  );
}
function LegacyTournamentRedirect() {
  const { id } = useParams();
  return <Navigate replace to={`/manage/tournaments/${id}`} />;
}
function LegacyHistoricalRedirect() {
  const location = useLocation();
  const team = new URLSearchParams(location.search).get('teamId');
  return (
    <Navigate
      replace
      to={team ? `/manage/teams/${team}/historical` : '/manage/teams'}
    />
  );
}
export default function ManageDashboardPage() {
  const { user } = useAppSelector((state) => state.auth);
  const admin = user?.role === 'admin';
  const editor = user?.role === 'content_editor';
  const content = admin || editor;
  const location = useLocation();
  const [openPath, setOpenPath] = useState<string | null>(null);
  const open = openPath === location.pathname;
  const links = [
    ['', 'סקירה כללית'],
    ...(!editor ? [['teams', 'נבחרות All-Stars'],['tournaments','טורנירים']] : []),
    ...(content ? [['events', 'אירועים'],['content-pages','עמודי תוכן'],['texts','תוכן האתר'],['gallery','גלריה'],['analytics','סטטיסטיקות האתר']] : []),
    ...(editor ? [['updates','עדכונים']] : []),
    ...(admin ? [['site-settings','הגדרות האתר']] : []),
    ...(admin
      ? [
          ['integrations', 'אינטגרציות'],
          ['players', 'שחקנים'],
          ['users', 'משתמשים'],
          ['updates', 'עדכונים'],
          ['decks', 'דקים'],
          ['badges', 'תגים'],
        ]
      : []),
  ];
  const teamParent = location.pathname
    .split('/')
    .filter(Boolean)
    .slice(0, 3)
    .join('/');
  const interTeamOperation = /^\/manage\/inter-team\/[^/]+\/?$/.test(location.pathname);
  // Individual tournament workspaces are not wrapped in the dashboard card:
  // their match cards need the available width, as in regular round management.
  const tournamentOperation =
    interTeamOperation ||
    /^\/manage\/tournaments\/(?!regular(?:\/|$))[^/]+\/?$/.test(
      location.pathname,
    );
  const nested = location.pathname.split('/').filter(Boolean).length > 2;
  const clubRoundsParent=location.pathname.match(/^(\/manage\/tournaments\/regular\/[^/]+)\/rounds\/?$/)?.[1];
  const listReturn=tournamentListReturn(location.search);
  const fromFilteredList=listReturn!=='/manage/tournaments';
  return (
    <div className="cs-workspace cs-management">
      <div className="container py-6">
        <div
          className={`flex items-center justify-between ${tournamentOperation ? 'mb-3' : 'mb-6'}`}
        >
          <h1
            className={
              tournamentOperation ? 'sr-only' : 'text-3xl font-extrabold'
            }
          >
            ניהול
          </h1>
          
          <Button
            contextual
            className="lg:hidden"
            variant="outline"
            size="icon"
            aria-label="פתח תפריט ניהול"
            aria-expanded={open}
            onClick={() => setOpenPath(open ? null : location.pathname)}
          >
            <Menu size={20} />
          </Button>
        </div>
        <div className="grid gap-4 lg:grid-cols-[220px_minmax(0,1fr)]">
          <nav
            aria-label="ניהול"
            className={`${open ? 'block' : 'hidden'} lg:block bg-card border rounded-lg p-3 h-fit shadow-panel`}
          >
            <div className="flex justify-between items-center border-b mb-2">
              <p className="font-bold p-3">
                {user?.name} · {admin ? 'מנהל' : editor ? 'עורך תוכן' : 'שופט'}
              </p>
              <Button
                className="lg:hidden"
                variant="ghost"
                size="icon"
                aria-label="סגור תפריט ניהול"
                onClick={() => setOpenPath(null)}
              >
                <X size={20} />
              </Button>
            </div>
            {links.map(([path, label]) => {
              const active = path
                ? location.pathname.startsWith(`/manage/${path}`)
                : /^\/manage\/?$/.test(location.pathname);
              return (
                <Link
                  key={path}
                  to={`/manage/${path}`}
                  onClick={() => setOpenPath(null)}
                  aria-current={active ? 'page' : undefined}
                  className={`block px-3 py-2 rounded-md font-bold ${active ? 'bg-navy-700 text-white border-s-4 border-gold' : 'hover:bg-muted'}`}
                >
                  {label}
                </Link>
              );
            })}
          </nav>
          <div
            className={
              tournamentOperation
                ? 'min-w-0'
                : 'min-w-0 bg-card border rounded-lg p-4 sm:p-6 shadow-panel'
            }
          >
            {nested && !tournamentOperation && !clubRoundsParent && (
              <PageBackButton className="mb-5"
                to={
                  clubRoundsParent ? clubRoundsParent+location.search :
                  location.pathname.startsWith('/manage/teams/')
                    ? location.pathname.split('/').filter(Boolean).length > 3
                      ? `/${teamParent}`
                      : '/manage/teams'
                    : location.pathname.startsWith('/manage/events/') ? '/manage/events' : location.pathname.startsWith('/manage/content-pages/') ? '/manage/content-pages' : location.pathname.startsWith('/manage/texts/') ? '/manage/texts' : location.pathname.startsWith('/manage/integrations/') ? '/manage/integrations' : listReturn
                }
                label={
                  clubRoundsParent ? 'חזרה לפרטי הטורניר' :
                  'חזרה ל'+(location.pathname.startsWith('/manage/teams/')
                    ? location.pathname.split('/').filter(Boolean).length > 3
                      ? 'נבחרת'
                      : 'נבחרות All-Stars'
                    : location.pathname.startsWith('/manage/events/') ? 'אירועים' : location.pathname.startsWith('/manage/content-pages/') ? 'עמודי תוכן' : location.pathname.startsWith('/manage/texts/') ? 'תוכן האתר' : location.pathname.startsWith('/manage/integrations/') ? 'אינטגרציות' : 'טורנירים')
                }
              />
            )}
            <Routes>
              <Route
                index
                element={
                  editor ? <div className="space-y-3"><h2 className="text-xl font-bold">ניהול תוכן</h2><p>בחר תחום לעריכת תוכן בתפריט.</p></div> : <>
                    <ActiveInterTeamMeetings />
                    <LiveClubTournaments />
                    {admin && <AdminOverview />}
                    <TeacherTeams />
                  </>
                }
              />
              <Route path="check-in" element={<ManageCheckInPage />} />
              <Route path="teams" element={<ManageTeams />} />
              <Route path="inter-team/:id" element={<InterTeamManagePage backAction={<PageBackButton to={fromFilteredList ? listReturn : '/manage'} label={fromFilteredList ? 'חזרה לטורנירים' : 'חזרה לדשבורד'}/>} />} />
              <Route path="teams/:id" element={<TeamPage />} />
              <Route
                path="teams/:teamId/history"
                element={<InternalTournamentsPage />}
              />
              <Route
                path="teams/:teamId/historical"
                element={
                  admin ? (
                    <HistoricalTournamentPage />
                  ) : (
                    <Navigate replace to="/manage/teams" />
                  )
                }
              />
              <Route path="tournaments" element={<ManageTournaments />} />
              {admin && <Route path="integrations" element={<ManageRegistrationIntegrationsList />} />}
              {admin && <Route path="integrations/email-template" element={<ManageRegistrationEmailTemplate />} />}
              {admin && <Route path="integrations/:id" element={<ManageRegistrationIntegrations />} />}
              {content && <Route path="events" element={<ManageEvents contentOnly={editor} />} />}
              {admin && <Route path="events/new" element={<ManageEventCreatePage />} />}
              {content && <Route path="gallery" element={<ManageGallery contentOnly={editor} />} />}
              {content && <Route path="content-pages" element={<ManageContentPages contentOnly={editor} />} />}
              {content && <Route path="content-pages/:id" element={<ManageContentPageEditor contentOnly={editor} />} />}
              {admin && <Route path="site-settings" element={<ManageSiteSettings />} />}
              {content && <Route path="analytics" element={<ManageSiteAnalytics />} />}
              {content && <Route path="texts" element={<ManageStaticPageTexts />} />}
              {content && <Route path="texts/home" element={<HomepageEditor />} />}
              {content && <Route path="texts/:id" element={<ManageStaticPageTextEditor />} />}
              {content && <Route path="events/:id" element={<ManageEventPage contentOnly={editor} />} />}
              <Route
                path="tournaments/:id"
                element={<InternalTournamentPage backAction={<PageBackButton to={listReturn} label="חזרה לטורנירים"/>} />}
              />
              <Route
                path="internal-tournaments"
                element={<LegacyInternalRedirect />}
              />
              <Route
                path="internal-tournaments/:id"
                element={<LegacyTournamentRedirect />}
              />
              <Route path="historical" element={<LegacyHistoricalRedirect />} />
              <Route
                path="seasons"
                element={<Navigate replace to="/manage/badges" />}
              />
              <Route path="tournaments/regular/:id/rounds" element={<InternalTournamentPage mode="club" backAction={<PageBackButton to={(clubRoundsParent ?? '/manage/tournaments')+location.search} label="חזרה לפרטי הטורניר"/>} />} />
              <Route path="tournaments/regular/:id" element={admin ? <LegacyTournamentManagementPage /> : <ClubTournamentLaunchPage />} />
              {content && <Route path="updates/*" element={<AdminUpdates contentOnly={editor} />} />}
              {admin && (
                <>
                  <Route
                    path="tournaments/regular/*"
                    element={<AdminTournaments embeddedCreate />}
                  />
                  <Route path="users/*" element={<AdminUsers />} />
                  <Route path="decks/*" element={<AdminDecks />} />
                  <Route path="players/*" element={<AdminPlayers />} />
                  <Route path="badges/*" element={<ManageBadges />} />
                </>
              )}
              <Route path="*" element={<Navigate replace to="/manage" />} />
            </Routes>
          </div>
        </div>
      </div>
    </div>
  );
}
