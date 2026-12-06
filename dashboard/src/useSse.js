import { useEffect, useRef, useState } from 'react';

const EVENT_TYPES = [
  'hello',
  'alert.created',
  'alert.updated',
  'ingest.failure',
  'relay.seen',
  'store.reset',
  'simulation.started',
  'simulation.completed',
  'simulation.failed',
];

/**
 * Subscribe to the backend SSE stream. EventSource reconnects automatically;
 * we only surface the connection state.
 *
 * @param {Record<string, (payload: any) => void>} handlers
 * @returns {'connecting'|'live'|'reconnecting'}
 */
export function useEventStream(handlers) {
  const [status, setStatus] = useState('connecting');
  const handlersRef = useRef(handlers);
  handlersRef.current = handlers;

  useEffect(() => {
    const source = new EventSource('/api/events');
    source.onopen = () => setStatus('live');
    source.onerror = () => setStatus('reconnecting');

    const listeners = EVENT_TYPES.map((type) => {
      const listener = (event) => {
        try {
          handlersRef.current[type]?.(JSON.parse(event.data));
        } catch (error) {
          console.warn(`[sse] could not parse ${type}`, error);
        }
      };
      source.addEventListener(type, listener);
      return [type, listener];
    });

    return () => {
      for (const [type, listener] of listeners) source.removeEventListener(type, listener);
      source.close();
    };
  }, []);

  return status;
}
