import { useCallback } from 'react';
import { useAppNav } from '@/lib/history';
import { CAPTURE_PATH } from '@/components/layout/nav';
import { primeKeyboard, startSpeech } from '@/lib/speech';

/** Eingabe öffnen – mit Tastatur (iOS-tauglich) oder direkt mit Mikrofon. Muss aus einem Tippen heraus aufgerufen werden. */
export function useOpenCapture() {
  const { goTab } = useAppNav();
  return useCallback((mode: 'type' | 'mic' = 'type') => {
    if (mode === 'mic') startSpeech();
    else if (window.matchMedia('(pointer: coarse)').matches) primeKeyboard();
    goTab(mode === 'mic' ? `${CAPTURE_PATH}?mic=1` : CAPTURE_PATH);
  }, [goTab]);
}
