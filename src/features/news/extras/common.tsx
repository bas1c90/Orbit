import clsx from 'clsx';
import type { ReactNode } from 'react';
import { Icon } from '@/components/ui/Icon';
import { timeAgo } from '@/lib/date';

/** „Heute, 20:30“ / „Morgen, 02:15“ / „Sa., 20.12., 15:30“ */
export function whenLabel(d: Date, withTime = true) {
  const t = new Date(); t.setHours(0, 0, 0, 0);
  const x = new Date(d); x.setHours(0, 0, 0, 0);
  const diff = Math.round((x.getTime() - t.getTime()) / 86400000);
  const day = diff === 0 ? 'Heute' : diff === 1 ? 'Morgen' : diff === -1 ? 'Gestern'
    : d.toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'numeric' });
  return withTime ? `${day}, ${d.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })}` : day;
}

export function Panel({ icon, color, title, action, children, footer, className }: { icon: string; color: string; title: ReactNode; action?: ReactNode; children: ReactNode; footer?: ReactNode; className?: string }) {
  return (
    <section className={clsx('mb-6', className)}>
      <div className="mb-1.5 flex items-center gap-1.5 px-1">
        <Icon name={icon} size={16} className={color} />
        <h2 className="flex-1 text-[15px] font-semibold">{title}</h2>
        {action}
      </div>
      {children}
      {footer && <p className="mt-1.5 px-1 text-[12px] leading-snug text-label3">{footer}</p>}
    </section>
  );
}

export function SourceNote({ source, at, error, loading }: { source: string; at?: number; error?: string; loading?: boolean }) {
  return (
    <span className="inline-flex flex-wrap items-center gap-1">
      {loading && <Icon name="LoaderCircle" size={11} className="animate-spin" />}
      Daten: {source}{at ? ` · Stand ${timeAgo(new Date(at).toISOString())}` : ''}
      {error && <span className="text-ios-orange"> · {error}{at ? ' (zeige letzten Stand)' : ''}</span>}
    </span>
  );
}

export function TextButton({ children, onClick }: { children: ReactNode; onClick: () => void }) {
  return <button type="button" onClick={onClick} className="tap text-[15px] text-accent">{children}</button>;
}
