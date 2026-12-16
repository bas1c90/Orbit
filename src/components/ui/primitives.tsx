import clsx from 'clsx';
import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { Icon } from './Icon';
import { tone } from '@/lib/meta';

/** Kurzes haptisches Feedback (Android; iOS-Browser unterstützen keine Vibration). */
export function haptic(ms = 8) { try { navigator.vibrate?.(ms); } catch { /* nicht unterstützt */ } }

export function Card({ className, children, ...rest }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={clsx('card', className)} {...rest}>{children}</div>;
}

/** iOS-Gruppenliste (inset grouped). */
export function List({ header, footer, children, className }: { header?: ReactNode; footer?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={clsx('mb-7', className)}>
      {header && <h3 className="px-4 pb-1.5 text-[13px] uppercase tracking-wide text-label3">{header}</h3>}
      <div className="card overflow-hidden divide-y divide-sep/20 dark:divide-sep/40 [&>*]:ml-0">{children}</div>
      {footer && <p className="px-4 pt-1.5 text-[13px] leading-snug text-label3">{footer}</p>}
    </section>
  );
}

interface RowProps {
  icon?: string;
  iconBg?: string; // ios-Farbe
  title: ReactNode;
  subtitle?: ReactNode;
  value?: ReactNode;
  chevron?: boolean;
  onClick?: () => void;
  right?: ReactNode;
  left?: ReactNode;
  destructive?: boolean;
  className?: string;
}
export function Row({ icon, iconBg, title, subtitle, value, chevron, onClick, right, left, destructive, className }: RowProps) {
  const Comp: any = onClick ? 'button' : 'div';
  return (
    <Comp type={onClick ? 'button' : undefined} onClick={onClick}
      className={clsx('flex w-full min-h-[44px] items-center gap-3 px-4 py-2.5 text-left', onClick && 'row-tap', className)}>
      {left}
      {icon && (
        <span className={clsx('grid h-[29px] w-[29px] shrink-0 place-items-center rounded-[7px] text-white', iconBg ? tone(iconBg).bg : 'bg-accent')}>
          <Icon name={icon} size={17} />
        </span>
      )}
      <span className="min-w-0 flex-1">
        <span className={clsx('block truncate text-[17px] leading-tight', destructive ? 'text-ios-red' : 'text-label')}>{title}</span>
        {subtitle && <span className="mt-0.5 block truncate text-[13px] text-label3">{subtitle}</span>}
      </span>
      {value !== undefined && <span className="shrink-0 truncate text-[17px] text-label3 max-w-[50%]">{value}</span>}
      {right}
      {chevron && <Icon name="ChevronRight" size={18} className="shrink-0 text-label3/70" />}
    </Comp>
  );
}

type BtnVariant = 'filled' | 'tinted' | 'plain' | 'gray' | 'destructive';
export const Button = forwardRef<HTMLButtonElement, ButtonHTMLAttributes<HTMLButtonElement> & { variant?: BtnVariant; size?: 'sm' | 'md' | 'lg'; icon?: string; block?: boolean }>(
  ({ variant = 'filled', size = 'md', icon, block, className, children, ...rest }, ref) => (
    <button ref={ref} type="button" {...rest}
      className={clsx('tap inline-flex items-center justify-center gap-1.5 font-semibold disabled:opacity-40 disabled:pointer-events-none',
        size === 'sm' && 'h-8 rounded-full px-3 text-[14px]',
        size === 'md' && 'h-11 rounded-xl px-4 text-[16px]',
        size === 'lg' && 'h-[50px] rounded-[14px] px-5 text-[17px]',
        variant === 'filled' && 'bg-accent text-white',
        variant === 'tinted' && 'bg-accent/15 text-accent',
        variant === 'gray' && 'bg-fill/20 text-label',
        variant === 'plain' && 'text-accent',
        variant === 'destructive' && 'bg-ios-red/15 text-ios-red',
        block && 'w-full', className)}>
      {icon && <Icon name={icon} size={size === 'sm' ? 15 : 18} className="shrink-0" />}
      {children}
    </button>
  ));

export function IconButton({ icon, label, onClick, className, badge, tint = true, spin }: { icon: string; label: string; onClick?: () => void; className?: string; badge?: number; tint?: boolean; spin?: boolean }) {
  return (
    <button type="button" aria-label={label} title={label} onClick={onClick}
      className={clsx('tap relative grid h-11 w-11 place-items-center rounded-full', tint ? 'text-accent' : 'text-label', className)}>
      <Icon name={icon} size={22} className={spin ? 'animate-spin' : undefined} />
      {!!badge && <span className="absolute right-1 top-1 min-w-[18px] rounded-full bg-ios-red px-1 text-center text-[11px] font-semibold leading-[18px] text-white">{badge > 99 ? '99+' : badge}</span>}
    </button>
  );
}

export function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label?: string }) {
  return (
    <button type="button" role="switch" aria-checked={checked} aria-label={label} onClick={() => { haptic(); onChange(!checked); }}
      className={clsx('relative block h-[31px] w-[51px] shrink-0 overflow-hidden rounded-full p-0 transition-colors duration-200', checked ? 'bg-ios-green' : 'bg-fill/30')}>
      <span aria-hidden className={clsx('pointer-events-none absolute left-0 top-[2px] block h-[27px] w-[27px] rounded-full bg-white shadow-[0_3px_8px_rgba(0,0,0,.15),0_3px_1px_rgba(0,0,0,.06)] transition-transform duration-200 ease-[cubic-bezier(.32,.72,0,1)]',
        checked ? 'translate-x-[22px]' : 'translate-x-[2px]')} />
    </button>
  );
}

export function Segmented<T extends string>({ value, onChange, options, className, size = 'md', dense }: { value: T; onChange: (v: T) => void; options: { value: T; label: ReactNode }[]; className?: string; size?: 'sm' | 'md'; dense?: boolean }) {
  return (
    <div role="tablist" className={clsx('flex rounded-[9px] bg-fill/20 p-[2px]', className)}>
      {options.map((o) => (
        <button key={o.value} role="tab" aria-selected={value === o.value} type="button" onClick={() => onChange(o.value)}
          className={clsx('whitespace-nowrap rounded-[7px] font-medium transition-all duration-200', dense ? 'flex-auto px-1.5 max-md:!text-[13px] max-[360px]:px-1 max-[360px]:!text-[12px] md:flex-1 md:px-2.5' : 'flex-1 px-2.5 max-[380px]:px-1.5',
            size === 'sm' ? 'h-7 text-[13px]' : 'h-8 text-[14px] max-[380px]:text-[13px]',
            value === o.value ? 'bg-white text-black shadow-[0_3px_8px_rgba(0,0,0,.12)] dark:bg-[#636366] dark:text-white' : 'text-label')}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function ProgressBar({ value, color = 'accent', className, height = 6 }: { value: number; color?: string; className?: string; height?: number }) {
  const v = Math.max(0, Math.min(100, value));
  return (
    <div className={clsx('w-full overflow-hidden rounded-full bg-fill/20', className)} style={{ height }} role="progressbar" aria-valuenow={v} aria-valuemin={0} aria-valuemax={100}>
      <div className={clsx('h-full rounded-full transition-[width] duration-500', color === 'accent' ? 'bg-accent' : tone(color).bg)} style={{ width: `${v}%` }} />
    </div>
  );
}

export function ProgressRing({ value, size = 56, stroke = 6, color = 'var(--c-accent)', children, track = 'rgb(var(--fill) / .2)' }: { value: number; size?: number; stroke?: number; color?: string; children?: ReactNode; track?: string }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const v = Math.max(0, Math.min(100, value));
  return (
    <div className="relative grid shrink-0 place-items-center" style={{ width: size, height: size }} role="img" aria-label={`${Math.round(v)} Prozent`}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={track} strokeWidth={stroke} />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={stroke} strokeLinecap="round"
          strokeDasharray={c} strokeDashoffset={c - (v / 100) * c} style={{ transition: 'stroke-dashoffset .6s cubic-bezier(.32,.72,0,1)' }} />
      </svg>
      <div className="absolute inset-0 grid place-items-center">{children}</div>
    </div>
  );
}

export function Badge({ color = 'ios-gray', children, className }: { color?: string; children: ReactNode; className?: string }) {
  const t = tone(color);
  return <span className={clsx('inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[12px] font-medium', t.soft, t.text, className)}>{children}</span>;
}

export function Dot({ color, className }: { color: string; className?: string }) {
  return <span className={clsx('inline-block h-2.5 w-2.5 shrink-0 rounded-full', tone(color).bg, className)} />;
}

export function EmptyState({ icon, title, text, action }: { icon: string; title: string; text?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center px-6 py-12 text-center animate-fade-in">
      <span className="mb-3 grid h-14 w-14 place-items-center rounded-full bg-fill/15 text-label3"><Icon name={icon} size={28} /></span>
      <p className="text-[17px] font-semibold">{title}</p>
      {text && <p className="mt-1 max-w-sm text-[15px] text-label3">{text}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function SectionTitle({ children, action, className }: { children: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div className={clsx('mb-2 flex items-end justify-between px-1', className)}>
      <h2 className="text-[20px] font-bold tracking-tight">{children}</h2>
      {action}
    </div>
  );
}

export function Checkbox({ checked, onChange, color = 'accent', label, size = 24 }: { checked: boolean; onChange: () => void; color?: string; label: string; size?: number }) {
  return (
    <button type="button" role="checkbox" aria-checked={checked} aria-label={label} onClick={(e) => { e.stopPropagation(); haptic(); onChange(); }}
      className="tap grid shrink-0 place-items-center rounded-full -m-2 p-2">
      <span style={{ width: size, height: size }}
        className={clsx('grid place-items-center rounded-full border-[1.5px] transition-colors',
          checked ? (color === 'accent' ? 'border-accent bg-accent' : `${tone(color).border} ${tone(color).bg}`) : 'border-label3/60')}>
        {checked && <Icon name="Check" size={size * 0.62} strokeWidth={3} className="text-white animate-pop-in" />}
      </span>
    </button>
  );
}
