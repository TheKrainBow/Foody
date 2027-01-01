import { useSyncExternalStore } from 'react';

import { api, ApiError } from '@/api';
import { addPending, applyChanges, type Change, type Pending, type Shopping } from '@/shopping';
import { readStored, writeStored } from '@/storage';
import { addDays, mondayOf, today } from '@/week';

/**
 * Shopping lists, usable without network: the last lists received, and the changes not sent yet.
 * Changes show at once, and are sent in order as soon as the backend answers.
 */
type State = { lists: Record<string, Shopping>; pending: Pending[]; lastWeek: string; error: unknown };

const KEY = 'foody.shopping';
const RETRY_MS = 15_000;
const empty: State = { lists: {}, pending: [], lastWeek: '', error: null };

let state: State = { ...empty, ...readStored<State>(KEY), error: null };
const listeners = new Set<() => void>();
let sending = false;
let retry: ReturnType<typeof setTimeout> | undefined;
/** An answer overtaken by a newer request is dropped. */
let latest = 0;

function update(changes: Partial<State>) {
  state = { ...state, ...changes };
  const oldest = addDays(mondayOf(today()), -7);
  const lists = Object.fromEntries(Object.entries(state.lists).filter(([start]) => start >= oldest));
  writeStored(KEY, { lists, pending: state.pending, lastWeek: state.lastWeek });
  listeners.forEach((listener) => listener());
}

/** Worth trying again later: no network, backend down, too many requests, session to renew. */
const isTemporary = (error: unknown) => !(error instanceof ApiError) || error.status === 0 || error.status >= 500 || [401, 408, 429].includes(error.status);

async function request(start: string, changes?: Change[]) {
  const call = ++latest;
  const list = await api<Shopping>(changes ? 'POST' : 'GET', `/weeks/${start}/shopping`, changes);
  return call === latest ? { lists: { ...state.lists, [start]: list }, error: null } : {};
}

/** Sends what is waiting. */
export async function sendChanges(): Promise<void> {
  if (sending) return;
  sending = true;
  clearTimeout(retry);
  while (state.pending.length) {
    const { start } = state.pending[0];
    const batch = state.pending.filter((item) => item.start === start).slice(0, 500);
    // What was changed again meanwhile is another object, and stays.
    const others = () => state.pending.filter((item) => !batch.includes(item));
    try {
      const received = await request(start, batch.map(({ change }) => change));
      update({ ...received, pending: others() });
    } catch (error) {
      if (isTemporary(error)) {
        update({ error });
        retry = setTimeout(() => void sendChanges(), RETRY_MS);
        break;
      }
      // Refused for good: keeping them would block the next ones.
      update({ pending: others(), error });
    }
  }
  sending = false;
}

/** The list last opened, often prepared for next week: in the shop, the app must open on it. */
export const currentList = () => [state.lastWeek, mondayOf(today())].reduce((a, b) => (a > b ? a : b));

export async function loadShopping(start: string): Promise<void> {
  update({ lastWeek: start });
  await sendChanges();
  try {
    update(await request(start));
  } catch (error) {
    update({ error });
  }
}

export function changeShopping(start: string, change: Change): void {
  update({ pending: addPending(state.pending, { start, change }) });
  void sendChanges();
}

/** On sign-out or without a household: nothing of it stays on the phone. */
export function forgetShopping(): void {
  clearTimeout(retry);
  latest++;
  update(empty);
}

globalThis.addEventListener?.('online', () => void sendChanges());

export function useShopping(start: string) {
  const { lists, pending, error } = useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => state,
  );
  const list = lists[start];
  return {
    list: list ? applyChanges(list, pending.filter((item) => item.start === start).map(({ change }) => change)) : null,
    waiting: pending.length > 0,
    error,
  };
}
