import { useCallback, useEffect, useRef, useState } from 'react';
import type { ConnectionStatus, WorldStateSnapshot } from '../types';

const FALLBACK_POLL_MS = 10_000;
const SSE_RETRY_AFTER_POLL_MS = 30_000;
const CLOCK_TICK_MS = 5_000;

interface UseAgentWorldResult {
  world: WorldStateSnapshot | null;
  status: ConnectionStatus;
  error: string | null;
  lastSyncAt: string | null;
  nowMs: number;
  tabHidden: boolean;
  retry: () => void;
}

export function useAgentWorld(): UseAgentWorldResult {
  const [world, setWorld] = useState<WorldStateSnapshot | null>(null);
  const [status, setStatus] = useState<ConnectionStatus>('connecting');
  const [error, setError] = useState<string | null>(null);
  const [lastSyncAt, setLastSyncAt] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [tabHidden, setTabHidden] = useState<boolean>(() =>
    typeof document !== 'undefined' ? document.visibilityState === 'hidden' : false,
  );
  const [reconnectNonce, setReconnectNonce] = useState(0);

  const pollTimerRef = useRef<number | null>(null);
  const sseRetryTimerRef = useRef<number | null>(null);
  const eventSourceRef = useRef<EventSource | null>(null);
  const hiddenRef = useRef<boolean>(tabHidden);

  const applySnapshot = useCallback((snapshot: WorldStateSnapshot, mode: ConnectionStatus) => {
    setWorld(snapshot);
    setStatus(mode);
    setError(null);
    const now = Date.now();
    setNowMs(now);
    setLastSyncAt(new Date(now).toISOString());
  }, []);

  const fetchStateOnce = useCallback(
    async (modeOnSuccess: ConnectionStatus, signal?: AbortSignal) => {
      try {
        const res = await fetch('/api/state', {
          cache: 'no-store',
          headers: { Accept: 'application/json' },
          signal,
        });
        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`);
        }
        const data = (await res.json()) as WorldStateSnapshot;
        applySnapshot(data, modeOnSuccess);
        return true;
      } catch (err) {
        if ((err as Error)?.name === 'AbortError') {
          return false;
        }
        const message = err instanceof Error ? err.message : 'Unable to reach Agent World server';
        setError(message);
        setStatus('offline');
        return false;
      }
    },
    [applySnapshot],
  );

  // Sync tab visibility with root CSS class to pause all animations when hidden.
  useEffect(() => {
    const syncVisibility = () => {
      const hidden = document.visibilityState === 'hidden';
      hiddenRef.current = hidden;
      setTabHidden(hidden);
      document.documentElement.classList.toggle('tab-hidden', hidden);
      if (!hidden) {
        setNowMs(Date.now());
      }
    };

    syncVisibility();
    document.addEventListener('visibilitychange', syncVisibility);
    return () => {
      document.removeEventListener('visibilitychange', syncVisibility);
      document.documentElement.classList.remove('tab-hidden');
    };
  }, []);

  // Periodic UI clock for relative timestamps — paused while tab is hidden.
  useEffect(() => {
    if (tabHidden) {
      return undefined;
    }
    const id = window.setInterval(() => {
      setNowMs(Date.now());
    }, CLOCK_TICK_MS);
    return () => window.clearInterval(id);
  }, [tabHidden]);

  // Primary SSE stream with bounded polling fallback.
  useEffect(() => {
    let disposed = false;
    const abortController = new AbortController();

    const clearTimers = () => {
      if (pollTimerRef.current !== null) {
        window.clearInterval(pollTimerRef.current);
        pollTimerRef.current = null;
      }
      if (sseRetryTimerRef.current !== null) {
        window.clearTimeout(sseRetryTimerRef.current);
        sseRetryTimerRef.current = null;
      }
    };

    let sseActive = false;

    const closeEventSource = () => {
      sseActive = false;
      if (eventSourceRef.current) {
        eventSourceRef.current.close();
        eventSourceRef.current = null;
      }
    };

    const startPollingFallback = () => {
      if (disposed) return;
      closeEventSource();
      if (pollTimerRef.current === null) {
        setStatus((prev) => (prev === 'offline' ? 'offline' : 'polling'));
        void fetchStateOnce('polling', abortController.signal);
        pollTimerRef.current = window.setInterval(() => {
          if (!hiddenRef.current) {
            void fetchStateOnce('polling', abortController.signal);
          }
        }, FALLBACK_POLL_MS);
      }

      if (sseRetryTimerRef.current === null && typeof EventSource !== 'undefined') {
        sseRetryTimerRef.current = window.setTimeout(() => {
          sseRetryTimerRef.current = null;
          if (!disposed && !hiddenRef.current) {
            connectSse();
          }
        }, SSE_RETRY_AFTER_POLL_MS);
      }
    };

    const connectSse = () => {
      if (disposed) return;
      if (typeof EventSource === 'undefined') {
        startPollingFallback();
        return;
      }

      closeEventSource();
      const es = new EventSource('/api/stream');
      eventSourceRef.current = es;

      const handleSnapshot = (event: MessageEvent) => {
        if (disposed) return;
        try {
          const parsed = JSON.parse(event.data) as WorldStateSnapshot;
          sseActive = true;
          clearTimers();
          applySnapshot(parsed, 'live');
        } catch {
          // Ignore malformed event
        }
      };

      es.addEventListener('snapshot', handleSnapshot as EventListener);
      es.onopen = () => {
        if (disposed) return;
        sseActive = true;
        clearTimers();
        setStatus('live');
        setError(null);
      };

      es.onerror = () => {
        if (disposed) return;
        // Fall back to bounded polling instead of hammering SSE reconnects.
        startPollingFallback();
      };
    };

    connectSse();

    // If SSE does not deliver an initial snapshot quickly, hydrate once via REST without downgrading live SSE.
    const bootstrapTimer = window.setTimeout(() => {
      if (!disposed && !sseActive) {
        void fetch('/api/state', {
          cache: 'no-store',
          headers: { Accept: 'application/json' },
          signal: abortController.signal,
        })
          .then((res) => (res.ok ? (res.json() as Promise<WorldStateSnapshot>) : null))
          .then((data) => {
            if (!disposed && data && !sseActive) {
              applySnapshot(data, 'polling');
            }
          })
          .catch(() => {});
      }
    }, 600);

    const handleVisibleRefresh = () => {
      if (document.visibilityState === 'visible' && !disposed) {
        if (!eventSourceRef.current || eventSourceRef.current.readyState !== EventSource.OPEN) {
          void fetchStateOnce('polling', abortController.signal);
          connectSse();
        }
      }
    };
    document.addEventListener('visibilitychange', handleVisibleRefresh);

    return () => {
      disposed = true;
      window.clearTimeout(bootstrapTimer);
      abortController.abort();
      clearTimers();
      closeEventSource();
      document.removeEventListener('visibilitychange', handleVisibleRefresh);
    };
  }, [applySnapshot, fetchStateOnce, reconnectNonce]);

  const retry = useCallback(() => {
    setStatus('connecting');
    setError(null);
    setReconnectNonce((n) => n + 1);
  }, []);

  return {
    world,
    status,
    error,
    lastSyncAt,
    nowMs,
    tabHidden,
    retry,
  };
}
