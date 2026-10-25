import { lazy, Suspense, useEffect, useState } from 'react';
import { Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import Home from './components/Home';
import Login from './components/Login';
import Navbar from './components/Navbar';
import GlowCursor from './components/GlowCursor';
import CustomCursor from './components/CustomCursor';
import CursorLayer from './components/CursorLayer';
import './App.css';
import { useAuth } from './contexts/AuthContext';

const Palace = lazy(() => import('./Palace'));
export default function App() {
  const { user, status, error, signIn, signOut } = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
  }, [pathname]);
  const brainActive = pathname === '/brain';
  const [brainVisited, setBrainVisited] = useState(brainActive);
  if (brainActive && !brainVisited) setBrainVisited(true);
  const onNavigate = (page) => navigate(page === 'home' ? '/' : `/${page}`);
  async function onLogin(credentials) {
    await signIn(credentials);
    navigate('/brain', { replace: true });
  }
  async function onLogout() {
    if (await signOut()) {
      setBrainVisited(false);
      navigate('/');
    }
  }
  return <div className="app-shell">
    <CursorLayer>
      <CustomCursor />
      <GlowCursor color="#22d9ff" secondaryColor="#a78bfa" trailWidth={5} trailLength={32} maxDevicePixelRatio={1} />
    </CursorLayer>
    <Navbar user={user} onLogout={onLogout} />
    {error && <p role="alert">{error}</p>}
    <Suspense fallback={<main className="route-loading" role="status">Opening the palace...</main>}>
      <Routes>
        <Route path="/" element={<Home onNavigate={onNavigate} user={user} />} />
        <Route path="/login" element={user ? <Navigate to="/brain" replace /> : <Login onLogin={onLogin} />} />
        <Route path="/brain" element={status === 'loading' ? <main className="route-loading" role="status">Checking your session...</main> : !user ? <Navigate to="/login" replace /> : null} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      {/* Keep the animated scene alive across navigation, loading it on first visit. */}
      {brainVisited && user && <div hidden={!brainActive}>
        <Palace active={brainActive} />
      </div>}
    </Suspense>

  </div>;
}
