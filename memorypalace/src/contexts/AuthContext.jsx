import { createContext, useContext, useEffect, useState } from 'react';
import { api } from '../services/api.mjs';
import { clearPhotos } from '../components/fragmentPhotos.mjs';
import { clearCategories } from '../services/categories.mjs';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [status, setStatus] = useState('loading');
  const [error, setError] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    api('/users/me', { signal: controller.signal }).then(account => {
      setUser(account);
      setStatus('authenticated');
    }).catch(failure => {
      if (failure.name === 'AbortError') return;
      if (failure.status !== 401) setError(failure.message);
      setStatus('anonymous');
    });
    return () => controller.abort();
  }, []);

  async function signIn({ email, password, displayName, register }) {
    if (register) await api('/auth/register', { method: 'POST', body: { email, password, displayName } });
    const account = await api('/auth/login', { method: 'POST', body: { email, password } });
    clearPhotos();
    clearCategories();
    setUser(account);
    setError('');
    setStatus('authenticated');
  }
  async function signOut() {
    try {
      await api('/auth/logout', { method: 'POST' });
    } catch (failure) {
      if (failure.status !== 401) { setError(failure.message); return false; }
    }
    clearPhotos();
    clearCategories();
    setUser(null);
    setError('');
    setStatus('anonymous');
    return true;
  }
  return <AuthContext.Provider value={{ user, status, error, signIn, signOut }}>{children}</AuthContext.Provider>;
}

// The provider and its hook intentionally share a module.
// eslint-disable-next-line react-refresh/only-export-components
export const useAuth = () => useContext(AuthContext);
