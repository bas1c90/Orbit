import type { EventCategory, GoalCategory, GoalStatus, GoalTimeframe, Priority, RoutineCategory, TaskCategory, TaskStatus } from '@/types';

// Einheitliche Bezeichnungen und Farben (Tailwind-Klassen basieren auf iOS-Systemfarben).
export const PRIORITY: Record<Priority, { label: string; color: string; rank: number }> = {
  critical: { label: 'Kritisch', color: 'ios-red', rank: 4 },
  high: { label: 'Hoch', color: 'ios-orange', rank: 3 },
  medium: { label: 'Mittel', color: 'ios-blue', rank: 2 },
  low: { label: 'Niedrig', color: 'ios-gray', rank: 1 },
};

export const GOAL_CATEGORY: Record<GoalCategory, { label: string; color: string; icon: string }> = {
  career: { label: 'Beruf', color: 'ios-blue', icon: 'Briefcase' },
  personal: { label: 'Persönlich', color: 'ios-purple', icon: 'Sparkles' },
  finance: { label: 'Finanzen', color: 'ios-green', icon: 'Wallet' },
  health: { label: 'Fitness & Gesundheit', color: 'ios-red', icon: 'HeartPulse' },
  education: { label: 'Bildung', color: 'ios-orange', icon: 'GraduationCap' },
  relationships: { label: 'Beziehungen', color: 'ios-pink', icon: 'Users' },
  hobby: { label: 'Hobby', color: 'ios-teal', icon: 'Palette' },
  other: { label: 'Sonstiges', color: 'ios-gray', icon: 'Circle' },
};

export const GOAL_STATUS: Record<GoalStatus, { label: string; color: string }> = {
  not_started: { label: 'Nicht begonnen', color: 'ios-gray' },
  active: { label: 'Aktiv', color: 'ios-blue' },
  paused: { label: 'Pausiert', color: 'ios-yellow' },
  completed: { label: 'Erreicht', color: 'ios-green' },
  abandoned: { label: 'Aufgegeben', color: 'ios-gray' },
};

export const GOAL_TIMEFRAME: Record<GoalTimeframe, { label: string; horizon: 'short' | 'long' }> = {
  day: { label: 'Tagesziel', horizon: 'short' },
  week: { label: 'Wochenziel', horizon: 'short' },
  month: { label: 'Monatsziel', horizon: 'short' },
  weeks: { label: 'Mehrere Wochen', horizon: 'short' },
  year: { label: 'Jahresziel', horizon: 'long' },
  multiyear: { label: 'Mehrjährig', horizon: 'long' },
};

export const TASK_STATUS: Record<TaskStatus, { label: string; color: string }> = {
  todo: { label: 'Offen', color: 'ios-gray' },
  in_progress: { label: 'In Arbeit', color: 'ios-blue' },
  waiting: { label: 'Wartet', color: 'ios-yellow' },
  done: { label: 'Erledigt', color: 'ios-green' },
};

export const TASK_CATEGORY: Record<TaskCategory, { label: string; color: string }> = {
  work: { label: 'Arbeit', color: 'ios-blue' },
  personal: { label: 'Persönlich', color: 'ios-purple' },
  health: { label: 'Gesundheit', color: 'ios-red' },
  learning: { label: 'Lernen', color: 'ios-orange' },
  finance: { label: 'Finanzen', color: 'ios-green' },
  household: { label: 'Haushalt', color: 'ios-teal' },
  other: { label: 'Sonstiges', color: 'ios-gray' },
};

export const EVENT_CATEGORY: Record<EventCategory, { label: string; color: string }> = {
  work: { label: 'Arbeit', color: 'ios-blue' },
  personal: { label: 'Privat', color: 'ios-purple' },
  health: { label: 'Gesundheit', color: 'ios-red' },
  social: { label: 'Soziales', color: 'ios-pink' },
  learning: { label: 'Lernen', color: 'ios-orange' },
  travel: { label: 'Reise', color: 'ios-teal' },
  other: { label: 'Sonstiges', color: 'ios-gray' },
};

export const ROUTINE_CATEGORY: Record<RoutineCategory, { label: string; icon: string }> = {
  sport: { label: 'Sport', icon: 'Dumbbell' },
  learning: { label: 'Lernen', icon: 'BookOpen' },
  health: { label: 'Gesundheit', icon: 'HeartPulse' },
  mindfulness: { label: 'Achtsamkeit', icon: 'Leaf' },
  productivity: { label: 'Produktivität', icon: 'Zap' },
  habit: { label: 'Gewohnheit', icon: 'Repeat' },
  other: { label: 'Sonstiges', icon: 'Circle' },
};

export const ROUTINE_COLORS = ['ios-blue', 'ios-green', 'ios-orange', 'ios-red', 'ios-purple', 'ios-pink', 'ios-teal', 'ios-indigo', 'ios-yellow'];

/** Map für Tailwind (vollständige Klassennamen, damit der JIT-Compiler sie findet). */
export const TONE: Record<string, { text: string; bg: string; soft: string; border: string; hex: string }> = {
  'ios-red': { text: 'text-ios-red', bg: 'bg-ios-red', soft: 'bg-ios-red/15', border: 'border-ios-red', hex: 'var(--c-red)' },
  'ios-orange': { text: 'text-ios-orange', bg: 'bg-ios-orange', soft: 'bg-ios-orange/15', border: 'border-ios-orange', hex: 'var(--c-orange)' },
  'ios-yellow': { text: 'text-ios-yellow', bg: 'bg-ios-yellow', soft: 'bg-ios-yellow/15', border: 'border-ios-yellow', hex: 'var(--c-yellow)' },
  'ios-green': { text: 'text-ios-green', bg: 'bg-ios-green', soft: 'bg-ios-green/15', border: 'border-ios-green', hex: 'var(--c-green)' },
  'ios-teal': { text: 'text-ios-teal', bg: 'bg-ios-teal', soft: 'bg-ios-teal/15', border: 'border-ios-teal', hex: 'var(--c-teal)' },
  'ios-blue': { text: 'text-ios-blue', bg: 'bg-ios-blue', soft: 'bg-ios-blue/15', border: 'border-ios-blue', hex: 'var(--c-blue)' },
  'ios-indigo': { text: 'text-ios-indigo', bg: 'bg-ios-indigo', soft: 'bg-ios-indigo/15', border: 'border-ios-indigo', hex: 'var(--c-indigo)' },
  'ios-purple': { text: 'text-ios-purple', bg: 'bg-ios-purple', soft: 'bg-ios-purple/15', border: 'border-ios-purple', hex: 'var(--c-purple)' },
  'ios-pink': { text: 'text-ios-pink', bg: 'bg-ios-pink', soft: 'bg-ios-pink/15', border: 'border-ios-pink', hex: 'var(--c-pink)' },
  'ios-gray': { text: 'text-ios-gray', bg: 'bg-ios-gray', soft: 'bg-ios-gray/15', border: 'border-ios-gray', hex: 'var(--c-gray)' },
};
export const tone = (c: string) => TONE[c] ?? TONE['ios-gray'];
