import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useState } from 'react';

/** Best score of one game, kept on this phone. */
export function useBestScore(game: 'snake' | 'bike' | 'car'): [number, (score: number) => void] {
  const key = `connectcall_best_${game}_v1`;
  const [best, setBest] = useState(0);

  useEffect(() => {
    AsyncStorage.getItem(key)
      .then(raw => setBest(prev => Math.max(prev, Number(raw) || 0)))
      .catch(() => {});
  }, [key]);

  const submit = useCallback(
    (score: number) => {
      if (score > best) {
        setBest(score);
        AsyncStorage.setItem(key, String(score)).catch(() => {});
      }
    },
    [best, key],
  );

  return [best, submit];
}
