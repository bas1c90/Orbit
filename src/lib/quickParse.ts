import type { ISODate, Recurrence } from '@/types';
import { addDays, parseDate, toISODate } from './date';

/**
 * Versteht kurze deutsche Eingaben wie
 *   „Mo 05.07 um 13:00 Meeting“, „morgen 9 Uhr Zahnarzt @Praxis Dr. Weber“,
 *   „Fr 14:30–15:15 Call mit Team“, „jeden Mittwoch 18 Uhr Training“,
 *   „Mi und Do im Wechsel 19 Uhr Volleyball“, „Aufgabe: Steuer abgeben bis 31.7.“
 * Alles läuft lokal, ohne Server oder KI.
 */
export interface QuickResult {
  kind: 'event' | 'task';
  title: string;
  date?: ISODate;
  start?: string; // HH:MM
  end?: string; // HH:MM
  allDay: boolean;
  recurrence?: Recurrence;
  location?: string;
  notes: string[]; // Hinweise für die Vorschau
  matched: boolean; // irgendein Datum/Zeit/Wiederholung erkannt
}

const WD: Record<string, number> = {
  sonntag: 0, montag: 1, dienstag: 2, mittwoch: 3, donnerstag: 4, freitag: 5, samstag: 6, sonnabend: 6,
  so: 0, mo: 1, di: 2, mi: 3, do: 4, fr: 5, sa: 6,
};
const WD_RE = '(sonntag|montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonnabend|mo|di|mi|do|fr|sa|so)';
const MONTHS: Record<string, number> = {
  januar: 1, jan: 1, jänner: 1, februar: 2, feb: 2, märz: 3, maerz: 3, mär: 3, mrz: 3, april: 4, apr: 4, mai: 5, juni: 6, jun: 6,
  juli: 7, jul: 7, august: 8, aug: 8, september: 9, sep: 9, sept: 9, oktober: 10, okt: 10, november: 11, nov: 11, dezember: 12, dez: 12,
};
const MONTH_RE = '(januar|jänner|jan|februar|feb|märz|maerz|mär|mrz|april|apr|mai|juni|jun|juli|jul|august|aug|september|sept|sep|oktober|okt|november|nov|dezember|dez)';
const LONG = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];

const pad = (n: number) => String(n).padStart(2, '0');
const hm = (h: number, m: number) => `${pad(h)}:${pad(m)}`;
const validTime = (h: number, m: number) => h >= 0 && h <= 24 && m >= 0 && m < 60;

/** Nimmt einen Treffer aus dem Text heraus (durch Leerzeichen ersetzt), damit der Rest der Titel bleibt. */
class Scanner {
  constructor(public text: string) {}
  take(re: RegExp, accept: (m: RegExpExecArray) => boolean = () => true): RegExpExecArray | null {
    const m = re.exec(this.text);
    if (!m || !accept(m)) return null;
    this.text = this.text.slice(0, m.index) + ' '.repeat(m[0].length) + this.text.slice(m.index + m[0].length);
    return m;
  }
}

/** „so“ ist auch ein normales Wort – als Sonntag nur großgeschrieben („So“). */
const isWeekdayWord = (raw: string) => raw.toLowerCase() !== 'so' || raw[0] === 'S';

export function parseQuick(input: string, now = new Date()): QuickResult {
  const s = new Scanner(` ${input.trim()} `);
  const notes: string[] = [];
  const todayD = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const todayISO = toISODate(todayD);
  let kind: QuickResult['kind'] = 'event';
  let date: ISODate | undefined;
  let start: string | undefined;
  let end: string | undefined;
  let durationMin: number | undefined;
  let recurrence: Recurrence | undefined;
  let location: string | undefined;
  let weekday: number | undefined;

  // --- Art: Aufgabe / To-do ---
  if (s.take(/^\s*(aufgabe|todo|to-do|task)\b\s*:?/i)) kind = 'task';

  // --- Ort: „@Büro“ oder „Ort: …“ (bis zum Ende oder Komma) ---
  const loc = s.take(/\s(?:@|ort:\s*)([^,;]+?)(?=\s*(?:[,;]|$))/i);
  if (loc) location = loc[1].trim();

  // --- Wiederholung ---
  const wdList = (str: string) => str.toLowerCase().split(/\s*(?:,|und|&|\/|\+|oder)\s*/).map((t) => WD[t.replace(/s$|\.$/, '')] ?? WD[t]).filter((x) => x !== undefined) as number[];
  let r: RegExpExecArray | null;
  if ((r = s.take(new RegExp(`\\s(?:(?:immer\\s+)?(?:im\\s+wechsel|abwechselnd|wechselnd)\\s+)?${WD_RE}s?\\.?\\s*(?:und|/|oder|,)\\s*${WD_RE}s?\\.?\\s+(?:im\\s+wechsel|abwechselnd|wechselnd)(?=\\s)`, 'i')))
    || (r = s.take(new RegExp(`\\s(?:im\\s+wechsel|abwechselnd|wechselnd)\\s+${WD_RE}s?\\.?\\s*(?:und|/|oder|,)\\s*${WD_RE}s?\\.?(?=\\s)`, 'i')))) {
    const a = WD[r[1].toLowerCase()], b = WD[r[2].toLowerCase()];
    recurrence = { freq: 'weekly', interval: 1, weekPattern: [[a], [b]] };
    weekday = a;
  } else if ((r = s.take(/\s(?:alle|jede[nrs]?)\s+(\d+)\.?\s*(tage?n?|wochen?|monate?n?|jahre?n?)(?=\s)/i))) {
    const n = parseInt(r[1], 10), u = r[2].toLowerCase();
    recurrence = { freq: u.startsWith('tag') ? 'daily' : u.startsWith('woch') ? 'weekly' : u.startsWith('mon') ? 'monthly' : 'yearly', interval: Math.max(1, n) };
  } else if ((r = s.take(/\s(?:jede[nrs]?\s+zweite[nrs]?|alle\s+zwei)\s+(woche|wochen|monat|monate|tag|tage)(?=\s)/i))) {
    const u = r[1].toLowerCase();
    recurrence = { freq: u.startsWith('woch') ? 'weekly' : u.startsWith('mon') ? 'monthly' : 'daily', interval: 2 };
  } else if (s.take(/\s(täglich|jeden\s+tag)(?=\s)/i)) recurrence = { freq: 'daily', interval: 1 };
  else if (s.take(/\s(werktags|jeden\s+werktag|mo\s*[-–]\s*fr)(?=\s)/i)) recurrence = { freq: 'weekly', interval: 1, byWeekday: [1, 2, 3, 4, 5] };
  else if (s.take(/\s(wöchentlich|jede\s+woche)(?=\s)/i)) recurrence = { freq: 'weekly', interval: 1 };
  else if (s.take(/\s(monatlich|jeden\s+monat)(?=\s)/i)) recurrence = { freq: 'monthly', interval: 1 };
  else if (s.take(/\s(jährlich|jedes\s+jahr)(?=\s)/i)) recurrence = { freq: 'yearly', interval: 1 };
  // „jeden Montag und Mittwoch“, „montags“, „dienstags und donnerstags“
  const everyDays = s.take(new RegExp(`\\s(?:jeden|immer)\\s+(${WD_RE}\\.?(?:\\s*(?:,|und|&|/)\\s*${WD_RE}\\.?)*)(?=\\s)`, 'i'))
    || s.take(/\s((?:montags|dienstags|mittwochs|donnerstags|freitags|samstags|sonntags)(?:\s*(?:,|und|&|\/)\s*(?:montags|dienstags|mittwochs|donnerstags|freitags|samstags|sonntags))*)(?=\s)/i);
  if (everyDays && !recurrence?.weekPattern) {
    const days = wdList(everyDays[1]);
    if (days.length) {
      recurrence = { freq: 'weekly', interval: recurrence?.freq === 'weekly' ? recurrence.interval : 1, byWeekday: [...new Set(days)] };
      weekday = days[0];
    }
  }

  // --- Datum ---
  let explicitYear = false;
  let dm: { d: number; m: number; y?: number } | undefined;
  if ((r = s.take(/\s(?:am\s+|den\s+|ab\s+)?(\d{1,2})\.(\d{1,2})\.(\d{2,4})?(?=[\s,])/i)) || (r = s.take(/\s(?:am\s+|den\s+|ab\s+)?(\d{1,2})\.(\d{1,2})(?=[\s,])(?!\s*uhr)/i))) {
    dm = { d: +r[1], m: +r[2], y: r[3] ? +r[3] : undefined };
  } else if ((r = s.take(/\s(?:am\s+|den\s+)?(\d{4})-(\d{2})-(\d{2})(?=\s)/))) {
    dm = { d: +r[3], m: +r[2], y: +r[1] };
  } else if ((r = s.take(new RegExp(`\\s(?:am\\s+|den\\s+)?(\\d{1,2})\\.?\\s*${MONTH_RE}\\.?(?:\\s+(\\d{4}))?(?=[\\s,])`, 'i')))) {
    dm = { d: +r[1], m: MONTHS[r[2].toLowerCase()], y: r[3] ? +r[3] : undefined };
  }
  if (dm && dm.y && dm.y < 100) dm.y += 2000;

  // Wochentag (kann zusätzlich zum Datum stehen: „Montag 05.07“)
  const wdm = s.take(new RegExp(`\\s(?:am\\s+|(?:nächsten|nächster|kommenden|diesen)\\s+)?${WD_RE}\\b\\.?,?(?=\\s)`, 'i'), (m) => isWeekdayWord(m[1]));
  if (wdm) weekday = WD[wdm[1].toLowerCase()];

  if (dm) {
    if (dm.m < 1 || dm.m > 12 || dm.d < 1 || dm.d > 31) notes.push('Datum nicht erkannt');
    else {
      explicitYear = !!dm.y;
      const make = (y: number) => new Date(y, dm!.m - 1, dm!.d);
      let d = make(dm.y ?? now.getFullYear());
      if (!explicitYear) {
        // Ohne Jahr: nächstes passendes Datum – und wenn ein Wochentag dabei ist, das Jahr, in dem er passt
        const candidates = [0, 1, 2, 3, 4, 5, 6].map((k) => make(now.getFullYear() + k)).filter((x) => x >= todayD);
        d = (weekday !== undefined && !recurrence ? candidates.find((x) => x.getDay() === weekday) : undefined) || candidates[0] || d;
      }
      if (d.getDate() !== dm.d) notes.push('Diesen Tag gibt es in dem Monat nicht');
      else {
        date = toISODate(d);
        if (weekday !== undefined && !recurrence && d.getDay() !== weekday) notes.push(`Achtung: Der ${d.getDate()}.${d.getMonth() + 1}.${d.getFullYear()} ist ein ${LONG[d.getDay()]}, kein ${LONG[weekday]}.`);
      }
    }
  } else if ((r = s.take(/\s(heute|morgen|übermorgen|uebermorgen)(?=[\s,])/i))) {
    const k = r[1].toLowerCase();
    date = toISODate(addDays(todayD, k === 'heute' ? 0 : k === 'morgen' ? 1 : 2));
  } else if ((r = s.take(/\s(?:in\s+)(\d+)\s+(tagen|wochen)(?=\s)/i))) {
    date = toISODate(addDays(todayD, +r[1] * (r[2].toLowerCase().startsWith('w') ? 7 : 1)));
  } else if (s.take(/\snächste\s+woche(?=\s)/i)) {
    date = toISODate(addDays(todayD, 7 - ((todayD.getDay() + 6) % 7)));
  } else if (weekday !== undefined) {
    let diff = (weekday - todayD.getDay() + 7) % 7;
    if (diff === 0 && !recurrence) diff = 7; // „Montag“ an einem Montag = nächste Woche
    date = toISODate(addDays(todayD, diff));
  }

  // --- Uhrzeit: „13:00“, „13.00 Uhr“, „um 13“, „13 Uhr“, „13-14 Uhr“, „von 9 bis 10:30“ ---
  const T = '(\\d{1,2})(?:[:.](\\d{2}))?';
  const timeOk = (m: RegExpExecArray, i: number) => validTime(+m[i], m[i + 1] ? +m[i + 1] : 0);
  const range = s.take(new RegExp(`\\s(?:von\\s+|um\\s+|ab\\s+)?${T}\\s*(?:uhr\\s*)?(?:-|–|bis)\\s*${T}\\s*(?:uhr)?(?=[\\s,])`, 'i'),
    (m) => timeOk(m, 1) && timeOk(m, 3) && (!!(m[2] || m[4] || /uhr|von|um|bis/i.test(m[0])) || +m[1] < +m[3]));
  if (range) {
    start = hm(+range[1] % 24, range[2] ? +range[2] : 0);
    end = hm(+range[3] % 24, range[4] ? +range[4] : 0);
  } else {
    const tm = s.take(/\s(?:um|ab|gegen)\s+(\d{1,2})(?:[:.](\d{2}))?\s*(?:uhr)?(?=[\s,])/i)
      || s.take(/\s(\d{1,2}):(\d{2})\s*(?:uhr)?(?=[\s,])/i)
      || s.take(/\s(\d{1,2})(?:\.(\d{2}))?\s*uhr(?=[\s,])/i);
    if (tm && validTime(+tm[1], tm[2] ? +tm[2] : 0)) start = hm(+tm[1] % 24, tm[2] ? +tm[2] : 0);
    else if (tm) notes.push('Uhrzeit nicht erkannt');
    const pm = s.take(/\s(?:abends|nachmittags)(?=\s)/i);
    if (pm && start && +start.slice(0, 2) < 12) start = hm(+start.slice(0, 2) + 12, +start.slice(3));
  }

  // --- Dauer: „1h“, „90 min“, „1,5 Std“, „für 2 Stunden“ ---
  const dur = s.take(/\s(?:für\s+|dauer\s+)?(\d+(?:[.,]\d+)?)\s*(h|std\.?|stunden?|min\.?|minuten)(?=[\s,])/i);
  if (dur) {
    const v = parseFloat(dur[1].replace(',', '.'));
    durationMin = Math.round(/^m/i.test(dur[2]) ? v : v * 60);
  }
  if (s.take(/\s(ganztägig|ganztags|den\s+ganzen\s+tag)(?=\s)/i)) { start = undefined; end = undefined; }

  // Aufgaben-Hinweis „bis …“ (Fälligkeit) entfernen
  s.take(/\s(bis|fällig|deadline)(?=\s+$)/i);

  // --- Ende berechnen ---
  if (start && !end) {
    const [h, m] = start.split(':').map(Number);
    const total = h * 60 + m + (durationMin ?? 60);
    end = total >= 24 * 60 ? '23:59' : hm(Math.floor(total / 60), total % 60);
  }
  if (start && end && end <= start) notes.push('Das Ende liegt vor dem Beginn – bitte prüfen.');

  if (!date && start && !recurrence) {
    // Nur Uhrzeit: heute – oder morgen, wenn die Zeit schon vorbei ist
    const [h, m] = start.split(':').map(Number);
    date = toISODate(addDays(todayD, h * 60 + m <= now.getHours() * 60 + now.getMinutes() ? 1 : 0));
  }
  if (recurrence && !date) {
    // Start = nächstes passendes Vorkommen
    if (recurrence.freq === 'weekly') {
      const days = recurrence.weekPattern?.[0] || recurrence.byWeekday || [];
      if (days.length) {
        const diffs = days.map((d) => (d - todayD.getDay() + 7) % 7);
        date = toISODate(addDays(todayD, Math.min(...diffs)));
      }
    }
    date ||= todayISO;
  }
  if (recurrence?.freq === 'weekly' && !recurrence.byWeekday && !recurrence.weekPattern) recurrence.byWeekday = [parseDate(date!).getDay()];

  // --- Titel ---
  let title = s.text.replace(/\suhr(?=\s)/gi, ' ').replace(/\s+/g, ' ').trim();
  // Übrig gebliebene Füllwörter am Anfang/Ende entfernen
  for (let i = 0; i < 4; i++) {
    title = title.replace(/^(?:am|um|ab|von|bis|den|für|im|nächsten|kommenden)\s+/i, '').replace(/\s+(?:am|um|ab|von|bis|den|für|im|nächsten|kommenden)$/i, '')
      .replace(/^[\s,:;–-]+|[\s,:;–-]+$/g, '').trim();
  }
  title = title.charAt(0).toUpperCase() + title.slice(1);

  const matched = !!(date || start || recurrence);
  return { kind, title, date, start, end, allDay: !start, recurrence, location, notes, matched };
}
