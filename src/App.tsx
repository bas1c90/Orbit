import { Shortcuts } from '@/features/shared/Shortcuts';
import { applyBranding } from '@/lib/brand';
import { useEffect, useState, lazy, Suspense } from 'react';
import { CapturePage } from '@/features/capture/CapturePage';
import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from '@/components/layout/AppShell';
import { FeedbackProvider } from '@/components/ui/feedback';
import { EditorProvider } from '@/features/editors/EditorContext';
import { HomePage } from '@/features/home/HomePage';
import { GoalsPage } from '@/features/goals/GoalsPage';
import { PlanningPage } from '@/features/planning/PlanningPage';
import { NotificationsPage } from '@/features/notifications/NotificationsPage';
import { Onboarding } from '@/features/settings/Onboarding';
import { useSettings } from '@/lib/settings';
import { syncNotifications } from '@/lib/notifications';
import { localSnapshot } from '@/lib/backup';
import { requestPersistentStorage } from '@/db/db';
import { ErrorBoundary } from '@/components/layout/ErrorBoundary';
import { ScrollToTop } from '@/components/layout/ScrollToTop';

const GoalDetail = lazy(() => import('@/features/goals/GoalDetail').then((m) => ({ default: m.GoalDetail })));
const NewsPage = lazy(() => import('@/features/news/NewsPage').then((m) => ({ default: m.NewsPage })));
const InsightsPage = lazy(() => import('@/features/insights/InsightsPage').then((m) => ({ default: m.InsightsPage })));
const SettingsPage = lazy(() => import('@/features/settings/SettingsPage').then((m) => ({ default: m.SettingsPage })));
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
            <Suspense fallback={<div className="py-24 text-center text-label3">Lade …</div>}>
            <Routes>
              <Route element={<AppShell />}>
                <Route index element={<HomePage />} />
                <Route path="ziele" element={<GoalsPage />} />
                <Route path="ziele/:id" element={<GoalDetail />} />
                <Route path="planung" element={<PlanningPage />} />
                <Route path="planung/:section" element={<PlanningPage />} />
                <Route path="news" element={<NewsPage />} />
                <Route path="insights" element={<InsightsPage />} />
                <Route path="eingabe" element={<CapturePage />} />
                <Route path="benachrichtigungen" element={<NotificationsPage />} />
                <Route path="einstellungen" element={<SettingsPage />} />
                <Route path="einstellungen/:section" element={<SettingsPage />} />
                <Route path="*" element={<Navigate to="/" replace />} />
              </Route>
            </Routes>
            </Suspense>
          </ErrorBoundary>
          {ready && !onboarded && <Onboarding />}
        </EditorProvider>
      </HashRouter>
    </FeedbackProvider>
  );
}
