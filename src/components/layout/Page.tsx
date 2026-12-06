import clsx from 'clsx';
import { useEffect, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { Icon } from '@/components/ui/Icon';

/**
 * Seitengerüst mit iOS "Large Title": Beim Scrollen erscheint der kleine Titel in der
 * durchscheinenden Navigationsleiste.
 */
export function Page({ title, subtitle, actions, back, children, wide, toolbar, largeTitle = true }: {
  title: string; subtitle?: ReactNode; actions?: ReactNode; back?: { label: string; to?: string }; children: ReactNode; wide?: boolean; toolbar?: ReactNode; largeTitle?: boolean;
}) {
  const [scrolled, setScrolled] = useState(false);
  const nav = useNavigate();
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > (largeTitle ? 44 : 2));
    on();
    window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }, [largeTitle]);
  useEffect(() => { document.title = `${title} · Command Center`; }, [title]);

  return (
    <div className="animate-fade-in">
      <header className={clsx('sticky top-0 z-20 pt-safe transition-[background-color,box-shadow] duration-200', (scrolled || !largeTitle) ? 'glass hairline-b' : 'bg-bg')}>
        <div className={clsx('mx-auto flex h-11 items-center justify-between px-2 pl-safe pr-safe', wide ? 'max-w-6xl' : 'max-w-3xl', 'md:px-6')}>
          <div className="flex min-w-[88px] items-center">
            {back && (
              <button type="button" onClick={() => (back.to ? nav(back.to) : nav(-1))} className="tap flex h-11 items-center text-[17px] text-accent">
                <Icon name="ChevronLeft" size={28} strokeWidth={2.2} className="-mr-0.5" />
                <span className="max-w-[120px] truncate">{back.label}</span>
              </button>
            )}
          </div>
          <h1 className={clsx('pointer-events-none absolute left-1/2 max-w-[50%] -translate-x-1/2 truncate text-[17px] font-semibold transition-opacity duration-200', (scrolled || !largeTitle) ? 'opacity-100' : 'opacity-0')} aria-hidden={largeTitle}>
            {title}
          </h1>
          <div className="flex min-w-[88px] items-center justify-end">{actions}</div>
        </div>
      </header>
      <div className={clsx('mx-auto px-4 pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] md:px-8', wide ? 'max-w-6xl' : 'max-w-3xl')}>
        {largeTitle && (
          <div className="mb-4 pt-1">
            <h1 className="text-[34px] font-bold leading-tight tracking-tight">{title}</h1>
            {subtitle && <div className="mt-0.5 text-[15px] text-label3">{subtitle}</div>}
          </div>
        )}
        {toolbar && <div className="mb-4">{toolbar}</div>}
        {children}
      </div>
    </div>
  );
}
