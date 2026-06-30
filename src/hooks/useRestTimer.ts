import { useState, useEffect, useRef, useCallback } from 'react';

export function useRestTimer(defaultSeconds = 90) {
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [isRunning, setIsRunning] = useState(false);
  const [duration, setDuration] = useState(defaultSeconds);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const clear = () => {
    if (intervalRef.current) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
  };

  useEffect(() => () => clear(), []);

  const start = useCallback((secs?: number) => {
    const d = secs ?? duration;
    setDuration(d);
    setSecondsLeft(d);
    setIsRunning(true);
    clear();
    intervalRef.current = setInterval(() => {
      setSecondsLeft(prev => {
        if (prev <= 1) {
          clear();
          setIsRunning(false);
          // Vibración háptica si el dispositivo lo soporta
          if (navigator.vibrate) navigator.vibrate([200, 100, 200]);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
  }, [duration]);

  const stop = useCallback(() => {
    clear();
    setIsRunning(false);
    setSecondsLeft(0);
  }, []);

  const format = (s: number) => {
    const m = Math.floor(s / 60);
    const sec = s % 60;
    return `${m}:${String(sec).padStart(2, '0')}`;
  };

  const progress = isRunning || secondsLeft > 0 ? ((duration - secondsLeft) / duration) * 100 : 0;

  return { secondsLeft, isRunning, start, stop, format, progress, duration, setDuration };
}
