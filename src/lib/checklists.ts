import type { CalendarEvent, Checklist, ISODate } from '@/types';
import { uid, nowISO } from './id';
import { today } from './date';

/**
 * Checklisten (Gym, Schule, Arbeit …): Häkchen gelten nur für den Tag, an dem sie gesetzt wurden –
 * am nächsten Tag ist die Liste automatisch wieder leer.
 */
export const CHECKLIST_ICONS = ['ListChecks', 'Dumbbell', 'GraduationCap', 'Briefcase', 'Backpack', 'Luggage', 'House', 'Plane', 'Shirt', 'ShoppingBag', 'Bike', 'Music'];
export const CHECKLIST_COLORS = ['ios-blue', 'ios-red', 'ios-orange', 'ios-green', 'ios-teal', 'ios-purple', 'ios-pink', 'ios-indigo'];
export const WEEKDAY_SHORT = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];

export interface ChecklistTemplate { title: string; icon: string; color: string; items: string[]; days: number[]; time?: string; keywords: string[] }

export const TEMPLATES: ChecklistTemplate[] = [
  { title: 'Schule', icon: 'GraduationCap', color: 'ios-blue', days: [1, 2, 3, 4, 5], time: '06:30', keywords: ['schule'],
    items: ['Rucksack', 'Hausaufgaben', 'Bücher & Hefte nach Stundenplan', 'Federmappe', 'Laptop/Tablet geladen', 'Pausenbrot', 'Trinkflasche', 'Schlüssel', 'Handy', 'Ticket'] },
  { title: 'Arbeit', icon: 'Briefcase', color: 'ios-orange', days: [], keywords: ['arbeit', 'schicht', 'dienst', 'büro'],
    items: ['Laptop + Ladekabel', 'Arbeitsausweis', 'Schlüssel', 'Geldbeutel', 'Handy', 'Kopfhörer', 'Mittagessen', 'Trinkflasche'] },
  { title: 'Gym', icon: 'Dumbbell', color: 'ios-red', days: [], keywords: ['gym', 'fitness', 'training', 'workout'],
    items: ['Sporttasche', 'Trainingskleidung', 'Sportschuhe', 'Handtuch', 'Trinkflasche', 'Kopfhörer', 'Mitgliedskarte', 'Duschzeug', 'Wechselkleidung'] },
  { title: 'Wochenende', icon: 'Luggage', color: 'ios-purple', days: [5], time: '15:00', keywords: ['wochenende'],
    items: ['Kleidung für 2 Tage', 'Schlafsachen', 'Zahnbürste & Kulturbeutel', 'Ladekabel', 'Medikamente', 'Ausweis & Geldbeutel', 'Schlüssel', 'Kopfhörer'] },
];

export function newChecklist(p: Partial<Checklist> = {}): Checklist {
  const t = nowISO();
  return { id: uid(), createdAt: t, updatedAt: t, title: '', icon: 'ListChecks', color: 'ios-blue', items: [], checked: [], days: [], keywords: [], order: Date.now(), ...p };
}
export function fromTemplate(t: ChecklistTemplate): Checklist {
  return newChecklist({ title: t.title, icon: t.icon, color: t.color, days: t.days, time: t.time, keywords: t.keywords, items: t.items.map((text) => ({ id: uid(), text })) });
}

/** Symbol, Farbe und Auslöser zum Namen raten (für per Eingabe angelegte Listen): erscheint bei passenden Terminen. */
export function guessStyle(name: string): { icon: string; color: string; keywords: string[]; days: number[]; time?: string } {
  const n = name.toLowerCase().trim();
  const tpl = TEMPLATES.find((t) => n.includes(t.title.toLowerCase()) || t.keywords.some((k) => n.includes(k)));
  const keywords = tpl ? [...new Set([n, ...tpl.keywords])] : n.length > 1 ? [n] : [];
  const base = { keywords, days: tpl?.days ?? [], time: tpl?.time };
  if (tpl) return { icon: tpl.icon, color: tpl.color, ...base };
  if (/urlaub|reise|flug/.test(n)) return { icon: 'Plane', color: 'ios-teal', ...base };
  if (/einkauf|supermarkt/.test(n)) return { icon: 'ShoppingBag', color: 'ios-green', ...base };
  if (/rad|fahrrad|bike/.test(n)) return { icon: 'Bike', color: 'ios-green', ...base };
  return { icon: 'ListChecks', color: 'ios-blue', ...base };
}

/** Heute gültige Häkchen (ältere zählen nicht mehr). */
export function checkedToday(c: Checklist, t: ISODate = today()): Set<string> {
  return new Set(c.checkedOn === t ? c.checked.filter((id) => c.items.some((i) => i.id === id)) : []);
}
export function progress(c: Checklist, t: ISODate = today()) {
  const done = checkedToday(c, t).size;
  return { done, total: c.items.length, complete: c.items.length > 0 && done >= c.items.length };
}
export function toggled(c: Checklist, itemId: string, t: ISODate = today()): Partial<Checklist> {
  const s = checkedToday(c, t);
  if (s.has(itemId)) s.delete(itemId); else s.add(itemId);
  return { checked: [...s], checkedOn: t };
}

const norm = (s: string) => s.toLowerCase().normalize('NFC');
export function matchesEvent(c: Checklist, title: string): boolean {
  const t = norm(title);
  return c.keywords.some((k) => { const w = norm(k.trim()); return w.length > 1 && t.includes(w); });
}

export function describeTrigger(c: Checklist): string {
  const parts: string[] = [];
  if (c.days.length) {
    const d = [...c.days].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7));
    const label = d.length === 7 ? 'Täglich' : d.join() === '1,2,3,4,5' ? 'Mo–Fr' : d.join() === '6,0' ? 'Sa–So' : d.map((x) => WEEKDAY_SHORT[x]).join(', ');
    parts.push(`${label}${c.time ? ` ab ${c.time}` : ''}`);
  }
  if (c.keywords.length) parts.push(`bei Terminen „${c.keywords.slice(0, 2).join('“, „')}“${c.keywords.length > 2 ? ' …' : ''}`);
  return parts.join(' · ');
}

export interface ActiveChecklist { list: Checklist; reason: string; at: number }

const SCHEDULE_WINDOW = 6 * 60; // so lange nach der festen Uhrzeit bleibt die Liste sichtbar (Minuten)
const EVENT_LEAD = 4 * 60; // so lange vor einem passenden Termin erscheint sie

/**
 * Welche Checklisten jetzt dran sind: an festen Tagen ab der Uhrzeit (6 Std. lang) oder ab 4 Std. vor einem
 * passenden Termin bis zu dessen Ende. Vollständig abgehakte Listen verschwinden.
 */
export function activeChecklists(lists: Checklist[], events: CalendarEvent[], todayEvents: { refId: string; allDay: boolean; startMin?: number; endMin?: number }[], now = new Date()): ActiveChecklist[] {
  const t = today();
  const min = now.getHours() * 60 + now.getMinutes();
  const out: ActiveChecklist[] = [];
  for (const c of lists) {
    if (!c.items.length || progress(c, t).complete) continue;
    let hit: ActiveChecklist | undefined;
    if (c.days.includes(now.getDay())) {
      const [h, m] = (c.time || '00:00').split(':').map(Number);
      const start = h * 60 + m;
      if (min >= start && min < start + SCHEDULE_WINDOW) hit = { list: c, reason: c.time ? `Heute ab ${c.time}` : 'Heute', at: start };
    }
    if (!hit && c.keywords.length) {
      for (const i of todayEvents) {
        const e = events.find((x) => x.id === i.refId);
        if (!e || !matchesEvent(c, e.title)) continue;
        if (i.allDay) { hit = { list: c, reason: `${e.title} (ganztägig)`, at: 0 }; break; }
        if (min >= (i.startMin ?? 0) - EVENT_LEAD && min < (i.endMin ?? 1440)) {
          const hh = String(Math.floor(i.startMin! / 60)).padStart(2, '0'), mm = String(i.startMin! % 60).padStart(2, '0');
          hit = { list: c, reason: `${e.title} um ${hh}:${mm}`, at: i.startMin! };
          break;
        }
      }
    }
    if (hit) out.push(hit);
  }
  return out.sort((a, b) => a.at - b.at);
}

/** Text in einzelne Punkte zerlegen: „Handtuch, Trinkflasche und Kopfhörer“ */
export function splitItems(text: string): string[] {
  return text.split(/\s*(?:,|;|\n|\s+und\s+|\s+sowie\s+|\s+plus\s+)\s*/i)
    .map((s) => s.replace(/^[-•*–\d.)\s]+/, '').replace(/[.!]+$/, '').trim())
    .filter((s) => s.length > 0)
    .map((s) => s.charAt(0).toUpperCase() + s.slice(1));
}
