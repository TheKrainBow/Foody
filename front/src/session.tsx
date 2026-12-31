import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';

import { api, ApiError } from '@/api';

export type User = { id: string; email: string; username: string; displayName: string };

type State = { status: 'loading' } | { status: 'error'; error: unknown } | { status: 'ready'; user: User | null };
type Session = { state: State; reload: () => void; setUser: (user: User) => void; logout: () => Promise<void> };

const SessionContext = createContext<Session | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<State>({ status: 'loading' });

  const setUser = useCallback((user: User | null) => setState({ status: 'ready', user }), []);
  const reload = useCallback(() => {
    setState({ status: 'loading' });
    api<User>('GET', '/auth/me').then(setUser, (error) =>
      error instanceof ApiError && error.status === 401 ? setUser(null) : setState({ status: 'error', error }),
    );
  }, [setUser]);
  const logout = useCallback(async () => {
    await api('POST', '/auth/logout');
    setUser(null);
  }, [setUser]);

  useEffect(reload, [reload]);
  return <SessionContext value={{ state, reload, setUser, logout }}>{children}</SessionContext>;
}

export function useSession(): Session {
  const session = useContext(SessionContext);
  if (!session) throw new Error('useSession outside SessionProvider');
  return session;
}
