import type { Note } from '@/types';

/** Erste nicht-leere Zeile als Titel, Rest als Vorschau (wie Apple Notizen). */
export function splitNote(n: Note): { title: string; body: string } {
  const lines = n.text.split('\n');
  const i = lines.findIndex((l) => l.trim());
  if (i < 0) return { title: 'Neue Notiz', body: '' };
  return { title: lines[i].trim(), body: lines.slice(i + 1).join(' ').replace(/\s+/g, ' ').trim() };
}
export function sortNotes(list: Note[]): Note[] {
  return [...list].sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAt.localeCompare(a.updatedAt));
}
