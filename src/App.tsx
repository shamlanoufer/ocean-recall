/**
 * @fileoverview Root React application shell and route guard orchestrator.
 * Hydrates CSRF tokens, level rules, and the active Virtual Identity session on startup,
 * syncs route-level Web Audio soundscapes, and protects player/admin routes.
 */
import { useCallback, useEffect, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { api, ensureCsrfToken } from './api/client';
import { oceanAudio, type SoundscapeMode } from './audio/oceanAudio';
import { HelpModal } from './components/HelpModal';
import { TopBar } from './components/TopBar';
import { AdminDashboardPage } from './pages/AdminDashboardPage';
import { AuthPage } from './pages/AuthPage';
import { ExpeditionMapPage } from './pages/ExpeditionMapPage';
import { ExplorerLogPage } from './pages/ExplorerLogPage';
import { FinalePage } from './pages/FinalePage';
import { LeaderboardPage } from './pages/LeaderboardPage';
import { LevelIntroPage } from './pages/LevelIntroPage';
import { LoadingScreen } from './pages/LoadingScreen';
import { MemoryChallengePage } from './pages/MemoryChallengePage';
import { TitlePage } from './pages/TitlePage';
import type { AuthUser, LevelConfig, ProgressSnapshot } from './types/game';

/**
 * Listens to React Router navigation changes and triggers Web Audio cross-fades
 * between title, expedition map, and level briefing soundscapes.
 */
function RouteSoundscapeSync() {
  const { pathname } = useLocation();

  useEffect(() => {
    if (pathname === '/expedition') {
      oceanAudio.setSoundscape('expedition');
      return;
    }

    const levelMatch = pathname.match(/^\/level\/([1-5])$/);
    if (levelMatch) {
      oceanAudio.setSoundscape(`level-${levelMatch[1]}` as SoundscapeMode);
      return;
    }

    // /play/:levelId and /finale manage their own fine-grained state transitions
    if (pathname.startsWith('/play/') || pathname === '/finale') {
      return;
    }

    oceanAudio.setSoundscape('title');
  }, [pathname]);

  return null;
}

/** Top-level Ocean Recall SPA component managing session state, progress, and navigation. */
export default function App() {
  const [booting, setBooting] = useState(true);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [levels, setLevels] = useState<LevelConfig[]>([]);
  const [progress, setProgress] = useState<ProgressSnapshot | null>(null);
  const [muted, setMuted] = useState(() => oceanAudio.isMuted());
  const [helpOpen, setHelpOpen] = useState(false);

  const refreshProgress = useCallback(async () => {
    try {
      const snap = await api.getProgress();
      setProgress(snap);
    } catch {
      setProgress(null);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function bootstrap() {
      try {
        await ensureCsrfToken();
        const [levelsRes, meRes] = await Promise.all([
          api.getLevels(),
          api.getMe().catch(() => null),
        ]);
        if (cancelled) return;
        setLevels(levelsRes.levels);
        if (meRes?.user) {
          setUser(meRes.user);
          const snap = await api.getProgress().catch(() => null);
          if (!cancelled) setProgress(snap);
        }
      } finally {
        if (!cancelled) setBooting(false);
      }
    }
    void bootstrap();
    return () => {
      cancelled = true;
    };
  }, []);

  const handleAuthSuccess = useCallback(
    async (authedUser: AuthUser) => {
      setUser(authedUser);
      await refreshProgress();
    },
    [refreshProgress]
  );

  const handleLogout = useCallback(async () => {
    try {
      await api.logout();
    } catch {
      // Clear client session state even if request fails.
    }
    setUser(null);
    setProgress(null);
  }, []);

  const handleToggleMute = useCallback(() => {
    const nextMuted = oceanAudio.toggleMute();
    setMuted(nextMuted);
    if (!nextMuted) {
      oceanAudio.playClick();
    }
  }, []);

  if (booting) {
    return <LoadingScreen />;
  }

  return (
    <BrowserRouter>
      <RouteSoundscapeSync />
      <div className="min-h-screen flex flex-col">
        <TopBar
          user={user}
          muted={muted}
          onToggleMute={handleToggleMute}
          onOpenHelp={() => setHelpOpen(true)}
          onLogout={handleLogout}
        />

        <Routes>
          <Route path="/" element={<TitlePage user={user} />} />
          <Route
            path="/login"
            element={
              user ? (
                <Navigate to="/expedition" replace />
              ) : (
                <AuthPage mode="login" onAuthSuccess={handleAuthSuccess} />
              )
            }
          />
          <Route
            path="/register"
            element={
              user ? (
                <Navigate to="/expedition" replace />
              ) : (
                <AuthPage mode="register" onAuthSuccess={handleAuthSuccess} />
              )
            }
          />
          <Route
            path="/leaderboard"
            element={<LeaderboardPage user={user} levels={levels} />}
          />

          <Route
            path="/expedition"
            element={
              user ? (
                <ExpeditionMapPage
                  user={user}
                  levels={levels}
                  progress={progress}
                  onRefreshProgress={refreshProgress}
                />
              ) : (
                <Navigate to="/login" replace />
              )
            }
          />
          <Route
            path="/level/:levelId"
            element={
              user ? (
                <LevelIntroPage levels={levels} progress={progress} />
              ) : (
                <Navigate to="/login" replace />
              )
            }
          />
          <Route
            path="/play/:levelId"
            element={
              user ? (
                <MemoryChallengePage levels={levels} onProgressUpdated={refreshProgress} />
              ) : (
                <Navigate to="/login" replace />
              )
            }
          />
          <Route
            path="/log"
            element={user ? <ExplorerLogPage levels={levels} /> : <Navigate to="/login" replace />}
          />
          <Route
            path="/finale"
            element={
              user ? (
                <FinalePage
                  levels={levels}
                  progress={progress}
                  onRefreshProgress={refreshProgress}
                />
              ) : (
                <Navigate to="/login" replace />
              )
            }
          />
          <Route
            path="/admin"
            element={
              user?.role === 'admin' ? (
                <AdminDashboardPage currentUser={user} levels={levels} />
              ) : user ? (
                <Navigate to="/expedition" replace />
              ) : (
                <Navigate to="/login" replace />
              )
            }
          />

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>

        <HelpModal open={helpOpen} levels={levels} onClose={() => setHelpOpen(false)} />
      </div>
    </BrowserRouter>
  );
}
