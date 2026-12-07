import clsx from 'clsx';
import { useRef, useState, type ReactNode } from 'react';
import { Icon } from './Icon';
import { tone } from '@/lib/meta';

export interface SwipeAction { label: string; icon: string; color: string; onClick: () => void }

/**
 * iOS-artige Wischgesten (nur Touch): nach links wischen zeigt Aktionen,
 * nach rechts wischen löst die führende Aktion aus (z. B. Erledigen).
 */
export function SwipeRow({ children, actions, leading }: { children: ReactNode; actions: SwipeAction[]; leading?: SwipeAction }) {
  const W = 76;
  const max = actions.length * W;
  const [x, setX] = useState(0);
  const [anim, setAnim] = useState(false);
  const st = useRef<{ x0: number; y0: number; base: number; dir: 'h' | 'v' | null } | null>(null);

  const start = (e: React.TouchEvent) => { setAnim(false); st.current = { x0: e.touches[0].clientX, y0: e.touches[0].clientY, base: x, dir: null }; };
  const move = (e: React.TouchEvent) => {
    const s = st.current;
    if (!s) return;
    const dx = e.touches[0].clientX - s.x0, dy = e.touches[0].clientY - s.y0;
    if (!s.dir) { if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return; s.dir = Math.abs(dx) > Math.abs(dy) ? 'h' : 'v'; }
    if (s.dir !== 'h') return;
    let nx = s.base + dx;
    if (!leading && nx > 0) nx = nx / 4;
    if (nx < -max) nx = -max + (nx + max) / 3;
    setX(nx);
  };
  const end = () => {
    const s = st.current;
    st.current = null;
    setAnim(true);
    if (!s || s.dir !== 'h') return;
    if (leading && x > 90) { setX(0); navigator.vibrate?.(10); leading.onClick(); return; }
    setX(x < -max / 2 ? -max : 0);
  };
  const run = (a: SwipeAction) => { setAnim(true); setX(0); a.onClick(); };

  return (
    <div className="relative overflow-hidden">
      {leading && x > 0 && (
        <div className={clsx('absolute inset-y-0 left-0 flex items-center pl-5 text-white', tone(leading.color).bg)} style={{ width: x }}>
          <Icon name={leading.icon} size={22} className={clsx('transition-transform', x > 90 && 'scale-125')} />
        </div>
      )}
      {x < 0 && (
        <div className="absolute inset-y-0 right-0 flex" style={{ width: Math.max(-x, 0) }}>
          {actions.map((a) => (
            <button key={a.label} type="button" onClick={() => run(a)} className={clsx('flex flex-1 flex-col items-center justify-center gap-0.5 overflow-hidden text-[12px] font-medium text-white', tone(a.color).bg)}>
              <Icon name={a.icon} size={20} />{a.label}
            </button>
          ))}
        </div>
      )}
      <div onTouchStart={start} onTouchMove={move} onTouchEnd={end} onTouchCancel={end}
        onClickCapture={(e) => { if (x !== 0) { e.stopPropagation(); e.preventDefault(); setAnim(true); setX(0); } }}
        className={clsx('relative bg-card', anim && 'transition-transform duration-300 ease-[cubic-bezier(.32,.72,0,1)]')}
        style={{ transform: `translateX(${x}px)`, touchAction: 'pan-y' }}>
        {children}
      </div>
    </div>
  );
}
