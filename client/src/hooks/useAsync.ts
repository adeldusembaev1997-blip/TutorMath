import { useCallback, useEffect, useReducer, useRef, useState } from 'react';

export interface AsyncState<T> {
  data: T | null;
  loading: boolean;
  isFetching: boolean;
  error: string | null;
  refetch: () => void;
}

type State<T> = {
  data: T | null;
  loading: boolean;
  error: string | null;
};

type Action<T> =
  | { type: 'START' }
  | { type: 'SUCCESS'; payload: T }
  | { type: 'ERROR'; error: string };

function reducer<T>(state: State<T>, action: Action<T>): State<T> {
  switch (action.type) {
    case 'START':
      return { ...state, loading: true, error: null };
    case 'SUCCESS':
      return { data: action.payload, loading: false, error: null };
    case 'ERROR':
      return { ...state, loading: false, error: action.error };
  }
}

// Универсальный хук для загрузки данных с бэкенда: сам хранит data, крутилку loading, error и кнопку обновить (refetch).
// Использует useReducer, чтобы обновление было атомарным и графики не мигали при сдвиге ползунков.
export function useAsync<T>(fetcher: () => Promise<T>, deps: unknown[] = []): AsyncState<T> {
  const [state, dispatch] = useReducer(reducer<T>, {
    data: null,
    loading: true,
    error: null,
  });
  const [trigger, setTrigger] = useState(0);
  const fetcherRef = useRef(fetcher);

  useEffect(() => {
    fetcherRef.current = fetcher;
  });

  const depsKey = JSON.stringify(deps);

  useEffect(() => {
    let cancelled = false;
    dispatch({ type: 'START' });

    fetcherRef
      .current()
      .then((res) => {
        if (!cancelled) {
          dispatch({ type: 'SUCCESS', payload: res });
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          const message = err instanceof Error ? err.message : 'Ошибка загрузки данных';
          dispatch({ type: 'ERROR', error: message });
        }
      });

    return () => {
      cancelled = true;
    };
  }, [trigger, depsKey]);

  const refetch = useCallback(() => {
    setTrigger((prev) => prev + 1);
  }, []);

  return {
    data: state.data,
    loading: state.loading && state.data === null,
    isFetching: state.loading,
    error: state.error,
    refetch,
  };
}
