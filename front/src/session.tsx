import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';

import { api, ApiError } from '@/api';
import { forgetShopping, sendChanges } from '@/shoppingStore';
import { readStored, writeStored } from '@/storage';

export type User = { id: string; email: string | null; username: string; displayName: string };
export type Person = { id: string; displayName: string; avatarUrl: string | null };
/** A meal usually taken elsewhere, every week. 1 = Monday. */
export type AwayMeal = { weekday: number; slot: 'midi' | 'soir' };
export type Member = Person & { away: AwayMeal[] };
export type Invitation = { id: string; person: Person };
/** `members` is empty for someone without a household. */
export type Home = { members: Member[]; sent: Invitation[]; received: Invitation[] };

/** The last session, to open the app without network. */
const KEY = 'foody.session';
type Stored = { user: User; home: Home };

type State =
  | { status: 'loading' }
  | { status: 'error'; error: unknown }
  | { status: 'signedOut' }
  | { status: 'signedIn'; user: User; home: Home };
type Session = {
  state: State;
  /** Loads everything again: at start and after signing in. Shows the last session meanwhile, if any. */
  reload: () => void;
  /** Silent update, to see what the other members changed. */
  refresh: () => void;
  setHome: (home: Home) => void;
  logout: () => Promise<void>;
};

const SessionContext = createContext<Session | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<State>({ status: 'loading' });

  const reload = useCallback(() => {
    const stored = readStored<Stored>(KEY);
    setState(stored ? { status: 'signedIn', ...stored } : { status: 'loading' });
    Promise.all([api<User>('GET', '/auth/me'), api<Home>('GET', '/household')]).then(
      ([user, home]) => setState({ status: 'signedIn', user, home }),
      (error) => {
        if (isSignedOut(error)) setState({ status: 'signedOut' });
        else if (!stored) setState({ status: 'error', error });
      },
    );
  }, []);
  const setHome = useCallback(
    (home: Home) => setState((current) => (current.status === 'signedIn' ? { ...current, home } : current)),
    [],
  );
  const refresh = useCallback(() => {
    api<Home>('GET', '/household').then(setHome, (error) => {
      // Any other failure: keep showing what we have.
      if (isSignedOut(error)) setState({ status: 'signedOut' });
    });
  }, [setHome]);
  const logout = useCallback(async () => {
    await api('POST', '/auth/logout');
    setState({ status: 'signedOut' });
  }, []);

  useEffect(reload, [reload]);
  useEffect(() => {
    if (state.status === 'signedIn') writeStored(KEY, { user: state.user, home: state.home });
    if (state.status === 'signedOut') writeStored(KEY, null);
    // The lists belong to a household.
    if (state.status === 'signedOut' || (state.status === 'signedIn' && !state.home.members.length)) forgetShopping();
  }, [state]);
  const signedIn = state.status === 'signedIn';
  useEffect(() => {
    if (!signedIn) return;
    void sendChanges();
    const subscription = AppState.addEventListener('change', (next) => next === 'active' && refresh());
    return () => subscription.remove();
  }, [signedIn, refresh]);

  return <SessionContext value={{ state, reload, refresh, setHome, logout }}>{children}</SessionContext>;
}

const isSignedOut = (error: unknown) => error instanceof ApiError && error.status === 401;

export function useSession(): Session {
  const session = useContext(SessionContext);
  if (!session) throw new Error('useSession outside SessionProvider');
  return session;
}

/** For the screens shown only when signed in. During sign-out they render once more, with nobody. */
export function useHome(): { user: User | null; home: Home } {
  const { state } = useSession();
  return state.status === 'signedIn' ? state : { user: null, home: { members: [], sent: [], received: [] } };
}

/** Runs one household change at a time: which one is running, and the last error. */
export function useHomeAction() {
  const { setHome } = useSession();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);
  const run = async (key: string, action: () => Promise<Home>) => {
    if (busy) return;
    setBusy(key);
    setError(null);
    try {
      setHome(await action());
    } catch (failure) {
      setError(failure);
    }
    setBusy(null);
  };
  return { busy, error, run };
}
