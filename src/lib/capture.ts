import { parseQuick, type QuickResult } from './quickParse';

/**
 * „Einfach reinlabern“: zerlegt frei gesprochenen oder getippten Text in einzelne Einträge
 * und erkennt, ob ein Termin, eine Aufgabe oder eine Notiz gemeint ist.
 * Läuft komplett lokal – kein Server, keine KI.
 */
export type CaptureKind = 'event' | 'task' | 'note';
export interface CaptureItem {
  id: string;
  source: string; // der Textabschnitt, aus dem der Eintrag stammt
  kind: CaptureKind;
  parsed: QuickResult;
  title: string;
}

const NUM: Record<string, number> = {
  null: 0, ein: 1, eins: 1, eine: 1, zwei: 2, drei: 3, vier: 4, fünf: 5, fuenf: 5, sechs: 6, sieben: 7, acht: 8, neun: 9, zehn: 10,
  elf: 11, zwölf: 12, zwoelf: 12, dreizehn: 13, vierzehn: 14, fünfzehn: 15, sechzehn: 16, siebzehn: 17, achtzehn: 18, neunzehn: 19,
  zwanzig: 20, einundzwanzig: 21, zweiundzwanzig: 22, dreiundzwanzig: 23, vierundzwanzig: 24,
};
const NUM_RE = '(' + Object.keys(NUM).sort((a, b) => b.length - a.length).join('|') + ')';
const MIN_WORDS: Record<string, number> = { fünfzehn: 15, dreißig: 30, dreissig: 30, fünfundvierzig: 45, zehn: 10, zwanzig: 20, fünf: 5, vierzig: 40, fünfzig: 50 };

/** Gesprochene Zeitangaben in Ziffern: „halb sieben“ → 6:30, „viertel nach acht“ → 8:15, „achtzehn Uhr dreißig“ → 18:30 */
export function normalizeSpoken(input: string): string {
  let t = ` ${input} `;
  const n = (w: string) => NUM[w.toLowerCase()];
  t = t.replace(new RegExp(`\\s(?:um\\s+)?halb\\s+${NUM_RE}(?=[\\s,.])`, 'gi'), (_m, w) => ` um ${(n(w) + 23) % 24}:30 `);
  t = t.replace(new RegExp(`\\s(?:um\\s+)?viertel\\s+nach\\s+${NUM_RE}(?=[\\s,.])`, 'gi'), (_m, w) => ` um ${n(w)}:15 `);
  t = t.replace(new RegExp(`\\s(?:um\\s+)?viertel\\s+vor\\s+${NUM_RE}(?=[\\s,.])`, 'gi'), (_m, w) => ` um ${(n(w) + 23) % 24}:45 `);
  t = t.replace(new RegExp(`\\s(?:um\\s+)?dreiviertel\\s+${NUM_RE}(?=[\\s,.])`, 'gi'), (_m, w) => ` um ${(n(w) + 23) % 24}:45 `);
  // „achtzehn Uhr dreißig“ / „18 Uhr 30“
  t = t.replace(new RegExp(`\\s${NUM_RE}\\s+uhr\\s+(${Object.keys(MIN_WORDS).join('|')}|\\d{1,2})(?=[\\s,.])`, 'gi'),
    (_m, h, mi) => ` ${n(h)}:${String(MIN_WORDS[mi.toLowerCase()] ?? +mi).padStart(2, '0')} Uhr `);
  t = t.replace(/\s(\d{1,2})\s+uhr\s+(\d{2})(?=[\s,.])/gi, (_m, h, mi) => ` ${h}:${mi} Uhr `);
  // „um sechs (Uhr)“, „sechs Uhr“
  t = t.replace(new RegExp(`\\s${NUM_RE}\\s+uhr(?=[\\s,.])`, 'gi'), (_m, w) => ` ${n(w)} Uhr `);
  t = t.replace(new RegExp(`\\s(um|ab|gegen)\\s+${NUM_RE}(?=[\\s,.])`, 'gi'), (_m, p, w) => ` ${p} ${n(w)} `);
  // „morgens/vormittags“ ändert nichts, „abends/nachmittags“ übernimmt der Parser
  return t.replace(/\s+/g, ' ').trim();
}

/** Text in einzelne Anliegen zerlegen: Zeilen, „;“, Satzenden und Bindewörter wie „und dann“ / „außerdem“. */
export function splitCapture(text: string): string[] {
  return text
    .split(/\n+|;|(?<=[!?])\s+|(?<=[a-zäöüß]{3})\.\s+(?=[A-ZÄÖÜ])|\s+(?:und\s+dann|danach|außerdem|ausserdem|und\s+noch|und\s+außerdem|dann\s+noch|und\s+zusätzlich)\s+/i)
    .map((s) => s.trim().replace(/^[-•*–]\s*/, '').replace(/[.!]+$/, '').trim())
    .filter((s) => s.length > 1);
}

const CMD_EVENT = /^(?:bitte\s+)?(?:(?:füg|füge|trag|trage|leg|lege|mach|mache|erstell|erstelle|plan|plane)\s+(?:mir\s+)?(?:bitte\s+)?(?:einen?\s+|ein\s+)?(?:neuen?\s+)?termin\s*(?:hinzu|ein|an)?|(?:neuer|neuen)\s+termin|termin)\b\s*:?\s*/i;
const CMD_TASK = /^(?:bitte\s+)?(?:(?:füg|füge|trag|trage|leg|lege|mach|mache|erstell|erstelle)\s+(?:mir\s+)?(?:bitte\s+)?(?:eine?\s+)?(?:neue\s+)?(?:aufgabe|to-?do|erinnerung)\s*(?:hinzu|ein|an)?|(?:neue)\s+(?:aufgabe|erinnerung)|aufgabe|to-?do|erinnerung|erinnere\s+mich(?:\s+(?:daran|bitte))*(?:\s*,?\s*(?:dass|an))?|ich\s+muss(?:\s+noch)?|nicht\s+vergessen\s*:?|denk\s+(?:daran|dran)(?:\s*,?\s*dass)?)\b\s*:?\s*/i;
const CMD_NOTE = /^(?:bitte\s+)?(?:(?:notier|notiere|schreib|schreibe)\s+(?:mir\s+)?(?:bitte\s+)?(?:auf|eine\s+notiz)?|merk\s+dir|merke\s+dir|neue\s+notiz|notiz|idee)\b\s*:?\s*/i;
const TAIL = /\s+(?:hinzu|ein|eintragen|hinzufügen|an)$/i;

let seq = 0;
export function interpret(segment: string, now = new Date()): CaptureItem {
  let text = normalizeSpoken(segment);
  let forced: CaptureKind | undefined;
  const strip = (re: RegExp, k: CaptureKind) => { const m = re.exec(text); if (m && m[0].trim()) { forced = k; text = text.slice(m[0].length).trim(); } };
  strip(CMD_NOTE, 'note');
  if (!forced) strip(CMD_EVENT, 'event');
  if (!forced) strip(CMD_TASK, 'task');
  // „Ich muss …“ endet oft mit „kaufen/erledigen“ – Endungen wie „… hinzu“ entfernen
  text = text.replace(TAIL, '').trim();

  const parsed = parseQuick(forced === 'task' ? `Aufgabe: ${text}` : text, now);
  // Artikel am Titelanfang entfernen („ein Meeting mit Tom“ → „Meeting mit Tom“)
  let title = parsed.title;
  // „(dass) ich die Steuer abgebe“ → „Steuer abgeben“
  const firstPerson = /^(?:dass\s+)?(?:ich|wir)\s+/i.test(title);
  title = title.replace(/^(?:dass\s+)?(?:ich|wir)\s+(?:noch\s+)?/i, '');
  if (firstPerson) title = title.replace(/(\S+?)e$/i, (m, stem) => (stem.length >= 3 ? `${stem}en` : m));
  if (parsed.date) title = title.replace(/\s+(?:bis|am|zum|spätestens)(?=\s+\S+$)/i, '');
  title = title.replace(/^(?:ein|eine|einen|einem|der|die|das|den)\s+/i, '').replace(/\s+/g, ' ').trim();
  title = title.charAt(0).toUpperCase() + title.slice(1);

  let kind: CaptureKind;
  if (forced) kind = forced;
  else if (parsed.start || (parsed.date && parsed.kind === 'event')) kind = 'event';
  else if (text.length > 140 || /^(idee|gedanke)\b/i.test(text)) kind = 'note';
  else kind = 'task';
  // Notiz behält den kompletten Originaltext
  if (kind === 'note') title = (forced === 'note' ? text : segment).trim();

  return { id: `c${++seq}`, source: segment, kind, parsed: { ...parsed, title }, title };
}

export function interpretAll(text: string, now = new Date()): CaptureItem[] {
  return splitCapture(text).map((s) => interpret(s, now));
}
