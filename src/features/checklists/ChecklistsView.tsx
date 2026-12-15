import { useEffect } from 'react';
import clsx from 'clsx';
import { useLiveQuery } from 'dexie-react-hooks';
import { useLocation, useNavigate } from 'react-router-dom';
import { Icon } from '@/components/ui/Icon';
import { Button, ProgressRing } from '@/components/ui/primitives';
import { useFeedback } from '@/components/ui/feedback';
import { useEditors } from '@/features/editors/EditorContext';
import { db } from '@/db/db';
import { saveChecklist } from '@/db/repo';
import { describeTrigger, fromTemplate, progress, TEMPLATES } from '@/lib/checklists';
import { tone } from '@/lib/meta';
import type { Checklist } from '@/types';

export function sortChecklists(l: Checklist[]) { return [...l].sort((a, b) => a.order - b.order); }

export function ChecklistCard({ c, onOpen, sub }: { c: Checklist; onOpen: () => void; sub?: string }) {
  const p = progress(c);
  return (
    <button type="button" onClick={onOpen} className="card row-tap flex w-full min-w-0 items-center gap-3 p-3.5 text-left">
      <ProgressRing value={p.total ? (p.done / p.total) * 100 : 0} size={44} stroke={4} color={p.complete ? 'var(--c-green)' : `var(--c-${c.color.replace('ios-', '')})`}>
        <Icon name={p.complete ? 'Check' : c.icon} size={19} className={p.complete ? 'text-ios-green' : tone(c.color).text} strokeWidth={p.complete ? 3 : 2} />
      </ProgressRing>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[17px] font-semibold">{c.title}</span>
        {/* Handy: eine gekürzte Zeile · Laptop: Auslöser vollständig in eigener Zeile */}
        <span className="block truncate text-[13px] text-label3 md:hidden">{p.complete ? 'Alles dabei ✓' : `${p.done}/${p.total} abgehakt`}{sub ? ` · ${sub}` : ''}</span>
        <span className="hidden text-[13px] text-label3 md:block">{p.complete ? 'Alles dabei ✓' : `${p.done}/${p.total} abgehakt`}</span>
        {sub && <span className="hidden text-[13px] leading-snug text-label3 md:line-clamp-2">{sub}</span>}
      </span>
      <Icon name="ChevronRight" size={18} className="text-label3" />
    </button>
  );
}

export function ChecklistsView() {
  const lists = useLiveQuery(() => db.checklists.toArray(), []);
  const { openChecklist, editChecklist } = useEditors();
  const { toast } = useFeedback();
  const loc = useLocation();
  const nav = useNavigate();
  // ?open=<id> öffnet direkt die Liste (z. B. aus einer Mitteilung)
  useEffect(() => {
    const id = new URLSearchParams(loc.search).get('open');
    if (id) { openChecklist(id); nav(loc.pathname, { replace: true }); }
  }, [loc.search]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!lists) return null;
  const sorted = sortChecklists(lists);
  const unused = TEMPLATES.filter((t) => !lists.some((l) => l.title.toLowerCase() === t.title.toLowerCase()));
  const addTemplate = async (i: number) => {
    const c = fromTemplate(unused[i]);
    await saveChecklist(c);
    toast(`„${c.title}“ angelegt – passe die Punkte gern an`, { icon: 'CheckCircle2' });
    openChecklist(c.id);
  };

  return (
    <div>
      {sorted.length === 0 && (
        <div className="py-8 text-center">
          <span className="mx-auto mb-3 grid h-14 w-14 place-items-center rounded-2xl bg-ios-teal text-white"><Icon name="ListChecks" size={28} /></span>
          <h2 className="text-[20px] font-semibold">Nichts mehr vergessen</h2>
          <p className="mx-auto mt-1 max-w-sm text-[15px] text-label2">Checklisten für Gym, Schule, Arbeit oder das Wochenende. Abhaken, und am nächsten Tag ist die Liste wieder frisch.</p>
        </div>
      )}
      {sorted.length > 0 && (
        <div className="grid gap-2.5 md:grid-cols-2 xl:grid-cols-3">
          {sorted.map((c) => <ChecklistCard key={c.id} c={c} sub={describeTrigger(c) || undefined} onOpen={() => openChecklist(c.id)} />)}
        </div>
      )}
      <div className="mt-4 flex justify-center"><Button icon="Plus" variant={sorted.length ? 'gray' : 'filled'} onClick={() => editChecklist()}>Eigene Checkliste</Button></div>
      {unused.length > 0 && (
        <>
          <h2 className="mb-1.5 mt-7 px-4 text-[13px] uppercase tracking-wide text-label3">Vorlagen</h2>
          <div className="grid grid-cols-2 gap-2.5 md:grid-cols-4">
            {unused.map((t, i) => (
              <button key={t.title} type="button" onClick={() => void addTemplate(i)} className="card tap flex flex-col items-start gap-2 p-3.5 text-left">
                <span className={clsx('grid h-9 w-9 place-items-center rounded-[10px] text-white', tone(t.color).bg)}><Icon name={t.icon} size={19} /></span>
                <span className="text-[16px] font-semibold">{t.title}</span>
                <span className="line-clamp-2 text-[12px] leading-snug text-label3">{t.items.slice(0, 4).join(', ')} …</span>
                <span className="flex items-center gap-1 text-[13px] font-medium text-accent"><Icon name="Plus" size={14} />Hinzufügen</span>
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
