import { useEffect, useState } from 'react';
import { withApiBase } from '@/lib/queryClient';

export interface HealthStatus {
  status: 'ok' | 'error' | 'checking' | 'waking_up' | 'connecting';
  mongodb: 'connected' | 'disconnected' | 'checking' | 'connecting';
  error?: string;
  timestamp?: string;
  uptime?: number;
}

/**
 * Custom hook to monitor MongoDB connectivity
 * Checks health every 30 seconds in the background
 * @param enabled - Whether to enable health checking (default: true)
 * @param intervalMs - Check interval in milliseconds (default: 30000)
 */
export function useMongoDBHealth(enabled = true, intervalMs = 30000) {
  const [health, setHealth] = useState<HealthStatus>({
    status: 'checking',
    mongodb: 'checking',
  });
  const [consecutiveFailures, setConsecutiveFailures] = useState(0);
  const [isWakingUp, setIsWakingUp] = useState(false);

  useEffect(() => {
    if (!enabled) return;
    let isMounted = true;
    let activeController: AbortController | null = null;

    const timeoutMs = import.meta.env.PROD ? 50000 : 10000;

    const checkHealth = async () => {
      activeController?.abort();
      const controller = new AbortController();
      activeController = controller;
      let timedOut = false;
      const timer = setTimeout(() => {
        timedOut = true;
        controller.abort();
      }, timeoutMs);
      try {
        const url = withApiBase('/api/health');
        const response = await fetch(url, { 
          method: 'GET',
          signal: controller.signal,
          credentials: 'include',
        });
        if (!isMounted) return;

        const contentType = response.headers.get('content-type') || '';
        const isJson = contentType.toLowerCase().includes('application/json');
        
        if (response.ok) {
          if (!isJson) {
            const bodyPreview = (await response.text()).slice(0, 200);
            throw new Error(
              `Health check returned non-JSON from ${url}. Response starts with: ${JSON.stringify(bodyPreview)}`,
            );
          }

          const data = await response.json();
          if (!isMounted) return;
          setHealth({
            status: data.status || 'ok',
            mongodb: data.mongodb || 'connected',
            timestamp: data.timestamp,
            uptime: data.uptime,
            error: undefined,
          });
          setConsecutiveFailures(0);
          setIsWakingUp(false);
        } else {
          const data = isJson ? await response.json().catch(() => ({})) : {};
          const fallbackText = !isJson ? (await response.text()).slice(0, 200) : undefined;
          if (!isMounted) return;
          setHealth({
            status: 'error',
            mongodb: 'disconnected',
            error:
              data.error ||
              data.message ||
              (fallbackText ? `HTTP ${response.status}: ${fallbackText}` : `HTTP ${response.status}`),
            timestamp: new Date().toISOString(),
          });
          setConsecutiveFailures(prev => prev + 1);
          setIsWakingUp(false);
        }
      } catch (error) {
        if (!isMounted) return;
        const errorName =
          error && typeof error === 'object' && typeof (error as any).name === 'string'
            ? String((error as any).name)
            : '';
        if (errorName === 'AbortError' && !timedOut) return;
        const isTimeout = timedOut || errorName === 'TimeoutError';

        if (isTimeout && import.meta.env.PROD) {
          setIsWakingUp(true);
        }

        const message = isTimeout
          ? `Server is waking up. Please wait ~30s...`
          : error instanceof Error
            ? error.message
            : 'Unknown error';
        setHealth({
          status: isTimeout ? 'waking_up' : 'error',
          mongodb: 'disconnected',
          error: message,
          timestamp: new Date().toISOString(),
        });
        setConsecutiveFailures(prev => prev + 1);
      } finally {
        clearTimeout(timer);
      }
    };

    checkHealth();

    const interval = setInterval(checkHealth, intervalMs);
    return () => {
      isMounted = false;
      activeController?.abort();
      clearInterval(interval);
    };
  }, [enabled, intervalMs]);

  return {
    health,
    isConnected: health.status === 'ok' && health.mongodb === 'connected',
    isChecking: health.status === 'checking',
    isWakingUp,
    hasErrors: consecutiveFailures >= 2 && !isWakingUp,
    consecutiveFailures,
  };
}
