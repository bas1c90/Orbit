import { Shortcuts } from '@/features/shared/Shortcuts';
import { applyBranding } from '@/lib/brand';
import { useEffect, useState, lazy, Suspense } from 'react';
import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from '@/components/layout/AppShell';
import { FeedbackProvider } from '@/components/ui/feedback';
import { EditorProvider } from '@/features/editors/EditorContext';
import { HomePage } from '@/features/home/HomePage';
import { useSettings } from '@/lib/settings';
import { syncNotifications } from '@/lib/notifications';
import { localSnapshot } from '@/lib/backup';
import { requestPersistentStorage } from '@/db/db';
import { ErrorBoundary } from '@/components/layout/ErrorBoundary';
import { ScrollToTop } from '@/components/layout/ScrollToTop';

const GoalDetail = lazy(() => import('@/features/goals/GoalDetail').then((m) => ({ default: m.GoalDetail })));
const NewsPage = lazy(() => loaders.news().then((m) => ({ default: m.NewsPage })));
// Seiten erst bei Bedarf laden (kleineres Startpaket); nach dem Start im Leerlauf vorladen
const loaders = {
  capture: () => import('@/features/capture/CapturePage'),
  goals: () => import('@/features/goals/GoalsPage'),
  planning: () => import('@/features/planning/PlanningPage'),
  notifications: () => import('@/features/notifications/NotificationsPage'),
  news: () => import('@/features/news/NewsPage'),
  settings: () => import('@/features/settings/SettingsPage'),
};
const CapturePage = lazy(() => loaders.capture().then((m) => ({ default: m.CapturePage })));
const GoalsPage = lazy(() => loaders.goals().then((m) => ({ default: m.GoalsPage })));
const PlanningPage = lazy(() => loaders.planning().then((m) => ({ default: m.PlanningPage })));
const NotificationsPage = lazy(() => loaders.notifications().then((m) => ({ default: m.NotificationsPage })));
const Onboarding = lazy(() => import('@/features/settings/Onboarding').then((m) => ({ default: m.Onboarding })));
const SettingsPage = lazy(() => loaders.settings().then((m) => ({ default: m.SettingsPage })));
function useThemeEffect() {
  const s = useSettings();
  useEffect(() => {
    const root = document.documentElement;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const apply = () => {
      const dark = s.theme === 'dark' || (s.theme === 'auto' && mq.matches);
      root.classList.toggle('dark', dark);
      const surf = { black: '#000000', graphite: '#121214', midnight: '#070b18' }[s.surface] || '#000000';
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? surf : '#f2f2f7');
      root.classList.toggle('light', !dark);
      root.style.background = dark ? surf : '#f2f2f7';
    };
    apply();
    mq.addEventListener('change', apply);
    root.dataset.accent = s.accent;
    root.dataset.text = s.textSize;
    root.dataset.surface = s.surface;
    root.dataset.radius = s.radius;
    root.dataset.font = s.font;
    root.classList.toggle('reduce-motion', s.reduceMotion);
    root.classList.toggle('no-transparency', s.reduceTransparency);
    return () => mq.removeEventListener('change', apply);
  }, [s.theme, s.accent, s.textSize, s.reduceMotion, s.reduceTransparency, s.surface, s.radius, s.font]);
  useEffect(() => { applyBranding(s.appIcon, s.appName).catch(() => undefined); }, [s.appIcon, s.appName]);
}

function useBackgroundJobs() {
  useEffect(() => {
    const run = () => { syncNotifications().catch(console.error); };
    run();
    const i = setInterval(run, 60000);
    const onVis = () => document.visibilityState === 'visible' && run();
    document.addEventListener('visibilitychange', onVis);
    requestPersistentStorage();
    // Übrige Seiten im Leerlauf vorladen, damit der Wechsel sofort klappt
    const idle = (window as Window & { requestIdleCallback?: (cb: () => void) => number }).requestIdleCallback || ((cb: () => void) => window.setTimeout(cb, 1500));
    idle(() => Object.values(loaders).forEach((l) => { void l().catch(() => undefined); }));
    document.getElementById('boot')?.remove();
    // Täglicher lokaler Schnappschuss
    const last = localStorage.getItem('pcc.lastSnapshot');
    if (!last || last.slice(0, 10) !== new Date().toISOString().slice(0, 10)) setTimeout(() => localSnapshot().catch(() => undefined), 4000);
    return () => { clearInterval(i); document.removeEventListener('visibilitychange', onVis); };
  }, []);
}

export default function App() {
  useThemeEffect();
  useBackgroundJobs();
  const { onboarded } = useSettings();
  const [ready] = useState(true);
  return (
    <FeedbackProvider>
      <HashRouter>
        <EditorProvider>
          <ScrollToTop />
          <Shortcuts />
          <ErrorBoundary>
            <Suspense fallback={<div className="min-h-[60vh]" />}>
            <Routes>
              <Route element={<AppShell />}>
                <Route index element={<HomePage />} />
                <Route path="ziele" element={<GoalsPage />} />
                <Route path="ziele/:id" element={<GoalDetail />} />
                <Route path="planung" element={<PlanningPage />} />
                <Route path="planung/:section" element={<PlanningPage />} />
                <Route path="news" element={<NewsPage />} />
                <Route path="eingabe" element={<CapturePage />} />
                <Route path="benachrichtigungen" element={<NotificationsPage />} />
                <Route path="einstellungen" element={<SettingsPage />} />
                <Route path="einstellungen/:section" element={<SettingsPage />} />
                <Route path="*" element={<Navigate to="/" replace />} />
              </Route>
            </Routes>
            </Suspense>
          </ErrorBoundary>
          {ready && !onboarded && <Suspense fallback={null}><Onboarding /></Suspense>}
        </EditorProvider>
      </HashRouter>
    </FeedbackProvider>
  );
}
