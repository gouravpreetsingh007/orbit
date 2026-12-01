import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api, getToken, setToken } from '../lib/api';
import { setCurrency } from '../lib/format';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(Boolean(getToken()));

  const applyUser = useCallback((u) => { setUser(u); if (u) setCurrency(u.currency); }, []);

  useEffect(() => {
    if (!getToken()) return;
    api('/auth/me').then((r) => applyUser(r.user)).catch(() => setToken(null)).finally(() => setLoading(false));
  }, [applyUser]);

  useEffect(() => {
    const onUnauthorized = () => { setToken(null); setUser(null); };
    window.addEventListener('orbit:unauthorized', onUnauthorized);
    return () => window.removeEventListener('orbit:unauthorized', onUnauthorized);
  }, []);

  const value = useMemo(() => ({
    user, loading,
    async login(email, password) { const r = await api('/auth/login', { method: 'POST', body: { email, password } }); setToken(r.token); applyUser(r.user); },
    async register(data) { const r = await api('/auth/register', { method: 'POST', body: data }); setToken(r.token); applyUser(r.user); },
    async update(data) { const r = await api('/auth/me', { method: 'PATCH', body: data }); applyUser(r.user); return r.user; },
    setUser: applyUser,
    logout() { setToken(null); setUser(null); },
  }), [user, loading, applyUser]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
