


import ConstructionPage from './pages/ConstructionPage';
import { lazy, Suspense, useEffect } from 'react';
import { Routes, Route } from 'react-router-dom';
import { useAppDispatch } from './hooks/redux';
import { checkAuth } from './features/auth/authSlice';
import { ThemeProvider } from './components/ThemeProvider';
import Layout from './components/layout/Layout';
import HomePage from './pages/HomePage';











import NotFoundPage from './pages/NotFoundPage';
import ProtectedRoute from './components/auth/ProtectedRoute';
import AdminRoute from './components/auth/AdminRoute';
import StaffRoute from './components/auth/StaffRoute';
import { ToastProvider } from './components/ui/ToastProvider';
import { ConfirmProvider } from './components/ui/ConfirmProvider';

import { FullscreenProvider } from './components/ui/Fullscreen';


const PublicRegistrationTicket = lazy(() => import('./pages/PublicRegistrationTicket'));
const AllStarsPlayerPage = lazy(() => import('./pages/AllStarsPlayerPage'));
const NewsPage = lazy(() => import('./pages/NewsPage'));
const AnalyticsPrivacyPage = lazy(() => import('./pages/AnalyticsPrivacyPage'));
const TournamentsPage = lazy(() => import('./pages/TournamentsPage'));
const EventDetailsPage = lazy(() => import('./pages/EventDetailsPage'));
const GalleryPage = lazy(() => import('./pages/GalleryPage'));
const ContentPage = lazy(() => import('./pages/ContentPage'));
const TournamentDetailsPage = lazy(() => import('./pages/TournamentDetailsPage'));
const RankingsPage = lazy(() => import('./pages/RankingsPage'));
const LoginPage = lazy(() => import('./pages/LoginPage'));
const TeamPage = lazy(() => import('./pages/TeamPage'));
const AllStarsPage = lazy(() => import('./pages/AllStarsPage'));
const PlayerDashboardPage = lazy(() => import('./pages/player/PlayerDashboardPage'));
const ManageDashboardPage = lazy(() => import('./pages/manage/ManageDashboardPage'));
const ClubMainScreenPage = lazy(() => import('./pages/manage/ClubMainScreenPage'));
const LegacyAdminRedirect = lazy(() => import('./pages/manage/ManageDashboardPage').then(module => ({ default: module.LegacyAdminRedirect })));

function App() {
  const dispatch = useAppDispatch();

  useEffect(() => {
    dispatch(checkAuth());
  }, [dispatch]);

  return (
    <ThemeProvider defaultTheme="light" storageKey="pokemon-tournament-theme">
      <ToastProvider>
        <ConfirmProvider>
          <FullscreenProvider><Layout>
        <Suspense fallback={<p role="status" className="container py-8">טוען עמוד...</p>}>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/tournaments" element={<TournamentsPage />} />
          <Route path="/events" element={<TournamentsPage />} />
          <Route path="/events/:id" element={<EventDetailsPage />} />
          <Route path="/gallery" element={<GalleryPage />} />
          <Route path="/content/:id" element={<ContentPage />} />
          <Route path="/tournaments/:id" element={<TournamentDetailsPage />} />
          <Route path="/rankings" element={<RankingsPage />} />
          <Route path="/teams/:id" element={<TeamPage />} />
          <Route path="/all-stars/players/:playerId" element={<AllStarsPlayerPage />} />
          <Route path="/all-stars" element={<AllStarsPage />} />
          <Route path="/news" element={<NewsPage />} />
          <Route path="/privacy/analytics" element={<AnalyticsPrivacyPage />} />
          <Route path="/store" element={<ConstructionPage title="חנות" />} />
          <Route path="/birthday" element={<ConstructionPage title="הזמנת יום הולדת" />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/ticket" element={<PublicRegistrationTicket />} />
          
          <Route element={<ProtectedRoute />}>
            <Route path="/dashboard" element={<PlayerDashboardPage />} />
          </Route>
          
          <Route element={<AdminRoute />}>
            <Route path="/admin/*" element={<LegacyAdminRedirect />} />
          </Route>

          <Route element={<StaffRoute />}>
            <Route path="/manage/main-screen/:id" element={<ClubMainScreenPage />} />
            <Route path="/manage/*" element={<ManageDashboardPage />} />
          </Route>
          
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
        </Suspense>
      </Layout></FullscreenProvider>
        </ConfirmProvider>
      </ToastProvider>
    </ThemeProvider>
  );
}

export default App;