import type { LucideProps } from 'lucide-react';
import { ICONS } from './icons';

/** Einheitliche Icon-Komponente (Lucide, dünne Linien wie SF Symbols). */
export function Icon({ name, size = 20, strokeWidth = 2, ...rest }: { name: string } & LucideProps) {
  const Cmp = (ICONS as Record<string, React.ComponentType<LucideProps>>)[name] || ICONS.Circle;
  return <Cmp size={size} strokeWidth={strokeWidth} aria-hidden {...rest} />;
}
