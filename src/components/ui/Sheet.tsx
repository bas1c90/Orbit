import clsx from 'clsx';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

/**
 * iOS-artiges Modal: auf dem Smartphone als Bottom-Sheet, auf dem Desktop als zentrierter Dialog.
 * Fokus wird eingefangen, Escape schließt, Hintergrund-Scroll gesperrt.
 */
export function Sheet({ open, onClose, title, children, left, right, size = 'md', labelledBy }: {
  open: boolean; onClose: () => void; title?: ReactNode; children: ReactNode; left?: ReactNode; right?: ReactNode; size?: 'md' | 'lg'; labelledBy?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  // Wischen nach unten schließt das Sheet (wie unter iOS)
  const drag = useRef<{ y: number; t: number; active: boolean } | null>(null);
  const [dy, setDy] = useState(0);
  const onTouchStart = (e: React.TouchEvent) => {
    const inBody = bodyRef.current?.contains(e.target as Node);
    if (inBody && (bodyRef.current!.scrollTop > 0 || (e.target as HTMLElement).closest('input,textarea,select,[role=slider]'))) { drag.current = null; return; }
    drag.current = { y: e.touches[0].clientY, t: Date.now(), active: false };
  };
  const onTouchMove = (e: React.TouchEvent) => {
    if (!drag.current) return;
    const d = e.touches[0].clientY - drag.current.y;
    if (d > 6) drag.current.active = true;
    if (drag.current.active) setDy(Math.max(0, d));
  };
  const onTouchEnd = () => {
    if (!drag.current) return;
    const v = dy / Math.max(1, Date.now() - drag.current.t);
    drag.current = null;
    if (dy > 140 || (dy > 50 && v > 0.6)) onClose();
    setDy(0);
  };
  // Android-Zurück-Taste / Browser-Zurück schließt zuerst das offene Fenster statt die Seite zu verlassen
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    if (!open) return;
    const id = Math.random().toString(36).slice(2);
    let pushed = true;
    window.history.pushState({ ...(window.history.state || {}), __sheet: id }, '');
    const onPop = () => {
      if (pushed && window.history.state?.__sheet !== id) { pushed = false; closeRef.current(); }
    };
    window.addEventListener('popstate', onPop);
    return () => {
      window.removeEventListener('popstate', onPop);
      // Per Knopf geschlossen: den Hilfseintrag wieder entfernen (nur wenn er noch oben liegt)
      if (pushed && window.history.state?.__sheet === id) window.history.back();
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.stopPropagation(); onClose(); }
      if (e.key === 'Tab' && ref.current) {
        const f = ref.current.querySelectorAll<HTMLElement>('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])');
        if (!f.length) return;
        const first = f[0], last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) { last.focus(); e.preventDefault(); }
        else if (!e.shiftKey && document.activeElement === last) { first.focus(); e.preventDefault(); }
      }
    };
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    document.documentElement.classList.add('sheet-open');
    setTimeout(() => ref.current?.querySelector<HTMLElement>('[data-autofocus]')?.focus(), 50);
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = ''; document.documentElement.classList.remove('sheet-open'); prev?.focus?.(); };
  }, [open, onClose]);

  if (!open) return null;
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center md:items-center" role="dialog" aria-modal="true" aria-labelledby={labelledBy}>
      <div className="absolute inset-0 bg-black/40 animate-fade-in" style={dy ? { opacity: Math.max(0.2, 1 - dy / 500) } : undefined} onClick={onClose} />
      <div ref={ref} onTouchStart={onTouchStart} onTouchMove={onTouchMove} onTouchEnd={onTouchEnd} onTouchCancel={onTouchEnd}
        style={dy ? { transform: `translateY(${dy}px)`, transition: 'none' } : { transition: 'transform .3s cubic-bezier(.32,.72,0,1)' }}
        className={clsx('relative flex max-h-[min(94dvh,calc(100dvh-env(safe-area-inset-top)-min(20px,env(safe-area-inset-top))-6px))] w-full min-w-0 max-w-full flex-col overflow-hidden rounded-t-sheet bg-bg shadow-2xl animate-sheet-in dark:bg-[#1c1c1e]',
          'md:max-h-[86vh] md:rounded-sheet md:animate-pop-in', size === 'lg' ? 'md:max-w-2xl' : 'md:max-w-lg')}>
        <div className="mx-auto mt-1.5 h-[5px] w-9 shrink-0 rounded-full bg-fill/40 md:hidden" />
        {(title || left || right) && (
          <header className="grid h-12 shrink-0 grid-cols-[minmax(max-content,1fr)_minmax(0,auto)_minmax(max-content,1fr)] items-center gap-1 px-1.5">
            <div className="flex min-w-0 justify-start">{left}</div>
            <h2 id={labelledBy} className="truncate text-center text-[17px] font-semibold">{title}</h2>
            <div className="flex min-w-0 justify-end">{right}</div>
          </header>
        )}
        <div ref={bodyRef} className="min-h-0 min-w-0 flex-1 overflow-y-auto overflow-x-hidden overscroll-contain px-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-2">{children}</div>
      </div>
    </div>,
    document.body,
  );
}

export function SheetButton({ children, onClick, bold, disabled, destructive }: { children: ReactNode; onClick: () => void; bold?: boolean; disabled?: boolean; destructive?: boolean }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled}
      className={clsx('tap h-11 whitespace-nowrap rounded-lg px-2.5 text-[17px] disabled:opacity-35', destructive ? 'text-ios-red' : 'text-accent', bold && 'font-semibold')}>
      {children}
    </button>
  );
}
