import { useSettings } from '@/lib/settings';
import clsx from 'clsx';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useAppNav } from '@/lib/history';
import { Icon } from '@/components/ui/Icon';

/**
 * Seitengerüst mit iOS "Large Title": Beim Scrollen erscheint der kleine Titel in der
 * durchscheinenden Navigationsleiste.
 */
export function Page({ title, subtitle, actions, back, children, wide, toolbar, largeTitle = true }: {
  title: string; subtitle?: ReactNode; actions?: ReactNode; back?: { label: string; to?: string; mobileOnly?: boolean | 'lg' }; children: ReactNode; wide?: boolean; toolbar?: ReactNode; largeTitle?: boolean;
}) {
  const [scrolled, setScrolled] = useState(false);
  const [atTop, setAtTop] = useState(true);
  const bigRef = useRef<HTMLDivElement>(null);
  const { back: goBack } = useAppNav();
  useEffect(() => {
    const on = () => {
      const y = window.scrollY;
      setScrolled(y > (largeTitle ? 44 : 2));
      setAtTop(y <= 1);
      // Großen Titel beim Hochschieben sanft ausblenden statt hart abzuschneiden (wie iOS)
      if (bigRef.current) bigRef.current.style.opacity = String(Math.max(0, 1 - y / 28));
    };
    on();
    window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }, [largeTitle]);
  const { appName } = useSettings();
  useEffect(() => { document.title = `${title} · ${appName || 'Orbit'}`; }, [title, appName]);

  const showSmall = scrolled || !largeTitle;
  // Wie unter iOS: Reicht der Platz nicht, wird aus dem Zurück-Titel „Zurück“
  const backText = !back ? '' : back.label.length + title.length <= 24 ? back.label : title.length <= 20 ? 'Zurück' : '';
  return (
    <div>
      <header className={clsx('sticky top-0 z-20 pt-bar', !largeTitle ? 'glass hairline-b' : atTop ? 'bg-bg' : scrolled ? 'glass hairline-b' : 'glass')}>
        {/* Drei Spalten: Zurück | Titel | Aktionen – nichts kann sich überlappen; zu lange Texte werden gekürzt */}
        <div className={clsx('mx-auto grid h-11 grid-cols-[minmax(44px,1fr)_minmax(0,max-content)_minmax(max-content,1fr)] items-center gap-1 px-2 pl-safe pr-safe', wide ? 'max-w-6xl' : 'max-w-3xl', 'md:px-6')}>
          <div className="flex min-w-0 items-center">
            {back && (
              <button type="button" onClick={() => goBack(back.to)} aria-label={`Zurück zu ${back.label}`}
                className={clsx('tap flex h-11 min-w-0 max-w-full items-center text-[17px] text-accent', back.mobileOnly === 'lg' ? 'lg:hidden' : back.mobileOnly && 'md:hidden')}>
                <Icon name="ChevronLeft" size={28} strokeWidth={2.2} className="-ml-1 -mr-0.5 shrink-0" />
                {backText && <span className="truncate">{backText}</span>}
              </button>
            )}
          </div>
          <h1 className={clsx('pointer-events-none max-w-[min(58vw,480px)] truncate text-center text-[17px] font-semibold transition-opacity duration-200', showSmall ? 'opacity-100' : 'opacity-0')} aria-hidden={largeTitle}>
            {title}
          </h1>
          <div className="flex min-w-0 items-center justify-end">{actions}</div>
        </div>
      </header>
      <div className={clsx('animate-fade-in mx-auto overflow-x-clip px-4 pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] md:px-8', wide ? 'max-w-6xl' : 'max-w-3xl')}>
        {largeTitle && (
          <div ref={bigRef} className="mb-4 pt-1">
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
