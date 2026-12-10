import { useSyncExternalStore } from 'react';

/**
 * Spracheingabe über die Spracherkennung des Browsers (Safari, Chrome, Edge).
 * Die Erkennung übernimmt das Betriebssystem bzw. der Browser-Anbieter – Orbit speichert keine Audiodaten.
 * Der Start muss direkt aus einem Tippen/Klicken erfolgen (Browser-Vorgabe), deshalb ein globaler Zustand,
 * den die Eingabe-Seite nach dem Seitenwechsel übernimmt.
 */
type Rec = {
  lang: string; continuous: boolean; interimResults: boolean;
  start(): void; stop(): void; abort(): void;
  onresult: ((e: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
};

export interface SpeechState { listening: boolean; interim: string; error: string | null }

const Ctor: (new () => Rec) | undefined = typeof window !== 'undefined'
  ? ((window as unknown as { SpeechRecognition?: new () => Rec; webkitSpeechRecognition?: new () => Rec }).SpeechRecognition
    || (window as unknown as { webkitSpeechRecognition?: new () => Rec }).webkitSpeechRecognition)
  : undefined;

export const speechSupported = !!Ctor;

let state: SpeechState = { listening: false, interim: '', error: null };
const listeners = new Set<() => void>();
let finalSink: ((text: string) => void) | null = null;
let pending = ''; // Erkanntes, bevor die Eingabe-Seite bereit ist
let rec: Rec | null = null;

function set(p: Partial<SpeechState>) { state = { ...state, ...p }; listeners.forEach((l) => l()); }

const ERRORS: Record<string, string> = {
  'not-allowed': 'Mikrofon nicht erlaubt. Erlaube den Zugriff in den Einstellungen deines Geräts oder nutze das Mikrofon der Tastatur.',
  'service-not-allowed': 'Spracherkennung ist hier nicht verfügbar. Nutze das Mikrofon-Symbol auf der Tastatur.',
  'no-speech': 'Nichts gehört – versuch es noch einmal.',
  'audio-capture': 'Kein Mikrofon gefunden.',
  network: 'Spracherkennung braucht eine Internetverbindung.',
};

export function startSpeech() {
  if (!Ctor) { set({ error: 'Dein Browser unterstützt keine Spracheingabe. Nutze das Mikrofon-Symbol auf der Tastatur.' }); return; }
  if (state.listening) return;
  try {
    rec = new Ctor();
    rec.lang = 'de-DE';
    rec.continuous = true;
    rec.interimResults = true;
    rec.onresult = (e) => {
      let interim = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i];
        if (r.isFinal) {
          const t = r[0].transcript.trim();
          if (t) { if (finalSink) finalSink(t); else pending += (pending ? '\n' : '') + t; }
        } else interim += r[0].transcript;
      }
      set({ interim });
    };
    rec.onerror = (e) => set({ error: ERRORS[e.error] || (e.error === 'aborted' ? null : `Spracherkennung: ${e.error}`), listening: false, interim: '' });
    rec.onend = () => set({ listening: false, interim: '' });
    rec.start();
    set({ listening: true, error: null, interim: '' });
  } catch {
    set({ listening: false, error: 'Spracherkennung konnte nicht gestartet werden.' });
  }
}
export function stopSpeech() { rec?.stop(); set({ listening: false }); }
export function clearSpeechError() { set({ error: null }); }

/** Die Eingabe-Seite meldet sich als Empfänger für erkannte Sätze an. */
export function attachSpeechSink(fn: (text: string) => void) {
  finalSink = fn;
  if (pending) { fn(pending); pending = ''; }
  return () => { if (finalSink === fn) finalSink = null; };
}

export function useSpeech(): SpeechState {
  return useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l); }, () => state);
}

/**
 * iOS öffnet die Tastatur nur, wenn das Fokussieren direkt im Tippen passiert.
 * Trick: sofort ein unsichtbares Feld fokussieren, später den Fokus an das echte Feld übergeben.
 */
export function primeKeyboard() {
  const el = document.createElement('input');
  el.setAttribute('aria-hidden', 'true');
  el.style.cssText = 'position:fixed;top:0;left:0;opacity:0;height:0;width:0;font-size:16px;pointer-events:none';
  document.body.appendChild(el);
  el.focus();
  setTimeout(() => el.remove(), 1500);
}
