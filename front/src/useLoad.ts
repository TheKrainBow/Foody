import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { api } from '@/api';

/** Data of a screen: loaded when it is shown, and again when the app comes back to the front. */
export function useLoad<T>(path: string) {
  const [loaded, setLoaded] = useState<{ path: string; data: T } | null>(null);
  const [error, setError] = useState<unknown>(null);
  const latest = useRef(0);

  const reload = useCallback(() => {
    const call = ++latest.current;
    // An answer overtaken by a newer call or by a change made here is dropped.
    const ifLatest = (then: () => void) => call === latest.current && then();
    setError(null);
    api<T>('GET', path).then(
      (data) => ifLatest(() => setLoaded({ path, data })),
      (failure) => ifLatest(() => setError(failure)),
    );
  }, [path]);
  const setData = useCallback(
    (data: T) => {
      latest.current++;
      setLoaded({ path, data });
    },
    [path],
  );

  useFocusEffect(reload);
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => state === 'active' && reload());
    return () => subscription.remove();
  }, [reload]);

  return { data: loaded?.path === path ? loaded.data : null, error, reload, setData };
}
