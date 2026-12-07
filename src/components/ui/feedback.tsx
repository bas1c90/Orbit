import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import clsx from 'clsx';
import { Icon } from './Icon';

interface Toast { id: number; text: string; icon?: string; action?: { label: string; onClick: () => void } }
interface ConfirmOpts { title: string; message?: string; confirmLabel?: string; destructive?: boolean }
interface Ctx {
  toast: (text: string, opts?: { icon?: string; action?: Toast['action'] }) => void;
  confirm: (o: ConfirmOpts) => Promise<boolean>;
  actions: (title: string | undefined, items: { label: string; icon?: string; destructive?: boolean; onClick: () => void }[]) => void;
}
const FeedbackCtx = createContext<Ctx>(null as unknown as Ctx);
export const useFeedback = () => useContext(FeedbackCtx);

export function FeedbackProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [dialog, setDialog] = useState<(ConfirmOpts & { resolve: (v: boolean) => void }) | null>(null);
  const [sheet, setSheet] = useState<{ title?: string; items: { label: string; icon?: string; destructive?: boolean; onClick: () => void }[] } | null>(null);

  const toast = useCallback<Ctx['toast']>((text, opts) => {
    const id = Date.now() + Math.random();
    setToasts([{ id, text, ...opts }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), opts?.action ? 5000 : 2600);
  }, []);
  const confirm = useCallback<Ctx['confirm']>((o) => new Promise((resolve) => setDialog({ ...o, resolve })), []);
  const actions = useCallback<Ctx['actions']>((title, items) => setSheet({ title, items }), []);

  const close = (v: boolean) => { dialog?.resolve(v); setDialog(null); };

  return (
    <FeedbackCtx.Provider value={{ toast, confirm, actions }}>
      {children}
      {createPortal(
        <>
          <div className="pointer-events-none fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom)+62px)] z-[70] flex flex-col-reverse items-center gap-2 px-4 md:bottom-6 md:pl-[244px]" aria-live="polite">
            {toasts.map((t) => (
              <div key={t.id} className="glass relative pointer-events-auto flex max-w-full items-center gap-2 rounded-full px-4 py-2.5 text-[15px] font-medium shadow-[0_8px_30px_rgba(0,0,0,.25)] animate-slide-up">
                {t.icon && <Icon name={t.icon} size={18} className="text-accent" />}
                <span>{t.text}</span>
                {t.action && <button className="ml-2 font-semibold text-accent" onClick={() => { t.action!.onClick(); setToasts((x) => x.filter((y) => y.id !== t.id)); }}>{t.action.label}</button>}
              </div>
            ))}
          </div>
          {dialog && (
            <div className="fixed inset-0 z-[80] grid place-items-center bg-black/40 p-8 animate-fade-in" role="alertdialog" aria-modal="true" aria-labelledby="dlg-title">
              <div className="w-full max-w-[270px] overflow-hidden rounded-[14px] bg-[#f2f2f2]/95 text-center backdrop-blur-xl animate-pop-in dark:bg-[#252525]/95">
                <div className="px-4 pb-4 pt-5">
                  <h2 id="dlg-title" className="text-[17px] font-semibold">{dialog.title}</h2>
                  {dialog.message && <p className="mt-1 text-[13px] leading-snug">{dialog.message}</p>}
                </div>
                <div className="grid grid-cols-2 hairline-t">
                  <button autoFocus className="h-11 text-[17px] text-accent" onClick={() => close(false)}>Abbrechen</button>
                  <button className={clsx('h-11 text-[17px] font-semibold', dialog.destructive ? 'text-ios-red' : 'text-accent')} style={{ boxShadow: 'inset 0.5px 0 0 var(--c-sep)' }} onClick={() => close(true)}>
                    {dialog.confirmLabel || 'OK'}
                  </button>
                </div>
              </div>
            </div>
          )}
          {sheet && (
            <div className="fixed inset-0 z-[75] flex items-end justify-center bg-black/40 p-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] animate-fade-in md:items-center" onClick={() => setSheet(null)}>
              <div className="w-full max-w-md space-y-2 animate-sheet-in md:animate-pop-in" onClick={(e) => e.stopPropagation()} role="menu">
                <div className="overflow-hidden rounded-[14px] bg-[#f2f2f2]/95 backdrop-blur-xl dark:bg-[#252525]/95">
                  {sheet.title && <p className="px-4 py-3 text-center text-[13px] text-label3 hairline-b">{sheet.title}</p>}
                  {sheet.items.map((it, i) => (
                    <button key={i} role="menuitem" className={clsx('flex h-14 w-full items-center justify-center gap-2 text-[19px] row-tap', i > 0 && 'hairline-t', it.destructive ? 'text-ios-red' : 'text-accent')}
                      onClick={() => { setSheet(null); it.onClick(); }}>
                      {it.icon && <Icon name={it.icon} size={20} />}{it.label}
                    </button>
                  ))}
                </div>
                <button autoFocus className="h-14 w-full rounded-[14px] bg-white text-[19px] font-semibold text-accent dark:bg-[#2c2c2e]" onClick={() => setSheet(null)}>Abbrechen</button>
              </div>
            </div>
          )}
        </>,
        document.body,
      )}
    </FeedbackCtx.Provider>
  );
}
