import { AppIcon } from '@/components/ui/AppIcon';
import { useState } from 'react';
import clsx from 'clsx';
import { Button } from '@/components/ui/primitives';
import { Icon } from '@/components/ui/Icon';
import { setSettings, useSettings } from '@/lib/settings';

const FEATURES = [
  { icon: 'Target', color: 'bg-ios-green', title: 'Ziele', text: 'Kurz- und langfristige Ziele mit Meilensteinen und Zwischenzielen.' },
  { icon: 'CalendarCheck', color: 'bg-ios-red', title: 'Planung', text: 'Aufgaben, Deadlines, Kalender und Routinen an einem Ort.' },
  { icon: 'Newspaper', color: 'bg-ios-purple', title: 'News', text: 'Deine Themen aus Quellen, die du selbst wählst.' },
  { icon: 'ShieldCheck', color: 'bg-ios-blue', title: 'Privat', text: 'Alles bleibt lokal auf diesem Gerät. Kein Konto, kein Tracking.' },
];

export function Onboarding() {
  const s = useSettings();
  const [step, setStep] = useState(0);
  const [name, setName] = useState(s.name);
  return (
    <div className="fixed inset-0 z-[60] flex flex-col bg-bg pt-safe pb-safe animate-fade-in" role="dialog" aria-modal="true" aria-labelledby="onb-title">
      <div className="mx-auto flex w-full max-w-md flex-1 flex-col overflow-y-auto px-8 pt-14">
        {step === 0 ? (
          <>
            <AppIcon className="mx-auto mb-6 h-20 w-20 drop-shadow-lg" />
            <h1 id="onb-title" className="mb-8 text-center text-[32px] font-bold leading-tight tracking-tight">Willkommen bei {s.appName || 'Orbit'}</h1>
            <ul className="space-y-6">
              {FEATURES.map((f) => (
                <li key={f.title} className="flex items-start gap-4">
                  <span className={clsx('grid h-11 w-11 shrink-0 place-items-center rounded-xl text-white', f.color)}><Icon name={f.icon} size={22} /></span>
                  <div><p className="text-[17px] font-semibold">{f.title}</p><p className="text-[15px] text-label3">{f.text}</p></div>
                </li>
              ))}
            </ul>
          </>
        ) : (
          <>
            <h1 id="onb-title" className="mb-2 text-center text-[28px] font-bold">Wie heißt du?</h1>
            <p className="mb-8 text-center text-[15px] text-label3">Für eine persönliche Begrüßung. Optional.</p>
            <input autoFocus className="card h-12 w-full px-4 text-center text-[19px] outline-none" placeholder="Vorname" value={name} maxLength={40}
              onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && setSettings({ name: name.trim(), onboarded: true })} aria-label="Vorname" />
            <p className="mt-8 text-center text-[13px] text-label3">Tipp: Auf dem iPhone in Safari über „Teilen → Zum Home-Bildschirm“ installieren, um die App im Vollbild zu nutzen.</p>
          </>
        )}
      </div>
      <div className="mx-auto w-full max-w-md px-8 pb-8 pt-4">
        {step === 0 ? <Button size="lg" block onClick={() => setStep(1)}>Weiter</Button>
          : <Button size="lg" block onClick={() => setSettings({ name: name.trim(), onboarded: true })}>Los geht’s</Button>}
      </div>
    </div>
  );
}
