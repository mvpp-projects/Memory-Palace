import { lazy, Suspense, useEffect, useState } from 'react';
import { Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import Home from './components/Home';
import Login from './components/Login';
import Navbar from './components/Navbar';
import GlowCursor from './components/GlowCursor';
import CustomCursor from './components/CustomCursor';
import CursorLayer from './components/CursorLayer';
import './App.css';

const Palace = lazy(() => import('./Palace'));
const sessionKey = 'memory-palace-demo-user';
function readUser() {
  try {
    const user = JSON.parse(localStorage.getItem(sessionKey) || sessionStorage.getItem(sessionKey) || 'null');
    return typeof user?.email === 'string' ? user : null;
  } catch { return null; }
}
export default function App() {
  const [user, setUser] = useState(readUser);
  const navigate = useNavigate();
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
  }, [pathname]);
  const brainActive = pathname === '/brain';
  const [brainVisited, setBrainVisited] = useState(brainActive);
  if (brainActive && !brainVisited) setBrainVisited(true);
  const onNavigate = (page) => navigate(page === 'home' ? '/' : `/${page}`);
  function onLogin({ email, remember }) {
    const nextUser = { email };
    try {
      localStorage.removeItem(sessionKey);
      sessionStorage.removeItem(sessionKey);
      (remember ? localStorage : sessionStorage).setItem(sessionKey, JSON.stringify(nextUser));
    } catch { /* Demo access still works without browser storage. */ }
    setUser(nextUser);
    navigate('/brain', { replace: true });
  }
  
  function onLogout() {
    try {
      localStorage.removeItem(sessionKey);
      sessionStorage.removeItem(sessionKey);
    } catch { /* Storage may be unavailable. */ }
    setUser(null);
    navigate('/');
  }
  return <div className="app-shell">
    <CursorLayer>
      <CustomCursor />
      <GlowCursor color="#22d9ff" secondaryColor="#a78bfa" trailWidth={5} trailLength={32} maxDevicePixelRatio={1} />
    </CursorLayer>
    <Navbar user={user} onLogout={onLogout} />
    <Suspense fallback={<main className="route-loading" role="status">Opening the palace...</main>}>
      <Routes>
        <Route path="/" element={<Home onNavigate={onNavigate} user={user} />} />
        <Route path="/login" element={user ? <Navigate to="/brain" replace /> : <Login onLogin={onLogin} />} />
        <Route path="/brain" element={null} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      {/* Keep the animated scene alive across navigation, loading it on first visit. */}
      {brainVisited && <div hidden={!brainActive}>
        <Palace active={brainActive} />
      </div>}
    </Suspense>

  </div>;
}
