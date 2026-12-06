import { useState } from 'react';
import clsx from 'clsx';
import { Page } from '@/components/layout/Page';
import { Button, IconButton, Toggle } from '@/components/ui/primitives';
import { Icon } from '@/components/ui/Icon';
import { Sheet } from '@/components/ui/Sheet';
import { HeaderButtons } from '@/features/shared/HeaderButtons';
import { ALL_WIDGETS, DEFAULT_SETTINGS, setSettings, useSettings, type QuickAction, type WidgetConfig } from '@/lib/settings';
import { formatLongDate, greeting } from '@/lib/date';
import { useDashboardData } from './useDashboardData';
import { QUICK, Widget } from './widgets';

export function HomePage() {
  const settings = useSettings();
  const data = useDashboardData();
  const [editing, setEditing] = useState(false);
  const [dragId, setDragId] = useState<string | null>(null);
  const widgets = settings.widgets;
  const visible = widgets.filter((w) => w.visible);

  const update = (ws: WidgetConfig[]) => setSettings({ widgets: ws });
  const move = (id: string, dir: -1 | 1) => {
    const i = widgets.findIndex((w) => w.id === id);
    const j = i + dir;
    if (j < 0 || j >= widgets.length) return;
    const ws = [...widgets];
    [ws[i], ws[j]] = [ws[j], ws[i]];
    update(ws);
  };
  const dropOn = (targetId: string) => {
    if (!dragId || dragId === targetId) return;
    const ws = widgets.filter((w) => w.id !== dragId);
    const idx = ws.findIndex((w) => w.id === targetId);
    ws.splice(idx, 0, widgets.find((w) => w.id === dragId)!);
    update(ws);
    setDragId(null);
  };

  const name = settings.name ? `, ${settings.name}` : '';
  return (
    <Page title={`${greeting()}${name}`} subtitle={<span className="capitalize">{formatLongDate(new Date())}</span>} wide
      actions={<><HeaderButtons /><IconButton icon="LayoutGrid" label="Startseite anpassen" onClick={() => setEditing(true)} /></>}>
      {!data ? (
        <div className="grid gap-3 md:grid-cols-2">{[0, 1, 2, 3].map((i) => <div key={i} className="card h-36 animate-pulse bg-fill/10" />)}</div>
      ) : visible.length === 0 ? (
        <div className="py-16 text-center"><p className="mb-3 text-label3">Alle Widgets ausgeblendet.</p><Button onClick={() => setEditing(true)}>Widgets wählen</Button></div>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:gap-4">
          {visible.map((w) => (
            <div key={w.id} className={clsx('animate-slide-up', w.size === 'full' && 'md:col-span-2', dragId === w.id && 'opacity-40')}
              draggable={window.matchMedia('(pointer: fine)').matches} onDragStart={() => setDragId(w.id)} onDragEnd={() => setDragId(null)}
              onDragOver={(e) => e.preventDefault()} onDrop={() => dropOn(w.id)}>
              <Widget id={w.id} d={data} />
            </div>
          ))}
        </div>
      )}
      <p className="mt-6 hidden text-center text-[12px] text-label3 md:block">Tipp: Widgets per Drag & Drop verschieben.</p>

      <Sheet open={editing} onClose={() => setEditing(false)} title="Startseite anpassen" size="lg"
        right={<Button size="sm" variant="plain" onClick={() => setEditing(false)}>Fertig</Button>}>
        <h3 className="px-4 pb-1.5 text-[13px] uppercase tracking-wide text-label3">Widgets</h3>
        <div className="card mb-2 divide-y divide-sep/20 dark:divide-sep/40">
          {widgets.map((w, i) => {
            const meta = ALL_WIDGETS.find((a) => a.id === w.id)!;
            return (
              <div key={w.id} className="flex items-center gap-2 px-3 py-2">
                <div className="flex flex-col">
                  <button aria-label={`${meta.label} nach oben`} disabled={i === 0} onClick={() => move(w.id, -1)} className="grid h-6 w-8 place-items-center text-label3 disabled:opacity-25"><Icon name="ChevronUp" size={18} /></button>
                  <button aria-label={`${meta.label} nach unten`} disabled={i === widgets.length - 1} onClick={() => move(w.id, 1)} className="grid h-6 w-8 place-items-center text-label3 disabled:opacity-25"><Icon name="ChevronDown" size={18} /></button>
                </div>
                <div className="min-w-0 flex-1">
                  <p className={clsx('text-[16px]', !w.visible && 'text-label3')}>{meta.label}</p>
                  <p className="truncate text-[12px] text-label3">{meta.description}</p>
                </div>
                <button className="hidden rounded-md bg-fill/15 px-2 py-1 text-[12px] md:block" onClick={() => update(widgets.map((x) => x.id === w.id ? { ...x, size: x.size === 'full' ? 'half' : 'full' } : x))}
                  aria-label="Breite umschalten">{w.size === 'full' ? 'Breit' : 'Halb'}</button>
                <Toggle checked={w.visible} label={`${meta.label} anzeigen`} onChange={(v) => update(widgets.map((x) => x.id === w.id ? { ...x, visible: v } : x))} />
              </div>
            );
          })}
        </div>
        <p className="mb-6 px-4 text-[13px] text-label3">Ein- und ausblenden, Reihenfolge festlegen. Auf dem Desktop zusätzlich Breite wählen und per Drag & Drop anordnen.</p>

        <h3 className="px-4 pb-1.5 text-[13px] uppercase tracking-wide text-label3">Schnellzugriffe (max. 4)</h3>
        <div className="card mb-6 grid grid-cols-3 gap-2 p-3 md:grid-cols-6">
          {(Object.keys(QUICK) as QuickAction[]).map((q) => {
            const on = settings.quickActions.includes(q);
            return (
              <button key={q} aria-pressed={on}
                onClick={() => setSettings({ quickActions: on ? settings.quickActions.filter((x) => x !== q) : [...settings.quickActions, q].slice(-4) })}
                className={clsx('tap flex flex-col items-center gap-1 rounded-xl py-2.5 text-[12px]', on ? 'bg-accent/15 text-accent' : 'bg-fill/10 text-label2')}>
                <Icon name={QUICK[q].icon} size={20} />{QUICK[q].label}
              </button>
            );
          })}
        </div>
        <Button variant="gray" block onClick={() => setSettings({ widgets: DEFAULT_SETTINGS.widgets, quickActions: DEFAULT_SETTINGS.quickActions })}>Auf Standard zurücksetzen</Button>
      </Sheet>
    </Page>
  );
}
