import { useEffect, useRef, useState } from 'react';
import clsx from 'clsx';
import { useNavigate, useParams } from 'react-router-dom';
import { Page } from '@/components/layout/Page';
import { Button, List, Row, Segmented, Toggle } from '@/components/ui/primitives';
import { SelectField, TextField, ToggleField } from '@/components/ui/fields';
import { Icon } from '@/components/ui/Icon';
import { useFeedback } from '@/components/ui/feedback';
import { ALL_WIDGETS, DEFAULT_INTERESTS, setSettings, useSettings, DEFAULT_NEWS_PROXY, type AccentColor, type Interest, type NotificationPrefs } from '@/lib/settings';
import { downloadBlob, exportData, importData, listSnapshots, localSnapshot, getSnapshot, resetAll, storageEstimate } from '@/lib/backup';
import { rescoreAll, diagnoseProxy } from '@/lib/news/service';
import { requestPersistentStorage } from '@/db/db';
import { KIND_META } from '@/features/notifications/NotificationsPage';
import { syncNotifications } from '@/lib/notifications';
import { formatDateTime } from '@/lib/date';
import { uid } from '@/lib/id';
import type { NotificationKind } from '@/types';
import { AppIcon } from '@/components/ui/AppIcon';
import { SyncSettings } from './SyncSettings';
import { useSyncStatus } from '@/lib/sync/engine';
import { checkForUpdate, applyUpdate, useAppUpdate } from '@/lib/pwa';
import { ShortcutHelp } from '@/features/shared/Shortcuts';
import { BGS, DEFAULT_APP_NAME, DEFAULT_ICON, PALETTES, SHAPES, type AppIconConfig } from '@/lib/brand';

const ACCENTS: { id: AccentColor; cls: string; label: string }[] = [
  { id: 'blue', cls: 'bg-ios-blue', label: 'Blau' }, { id: 'indigo', cls: 'bg-ios-indigo', label: 'Indigo' }, { id: 'purple', cls: 'bg-ios-purple', label: 'Lila' },
  { id: 'pink', cls: 'bg-ios-pink', label: 'Pink' }, { id: 'red', cls: 'bg-ios-red', label: 'Rot' }, { id: 'orange', cls: 'bg-ios-orange', label: 'Orange' },
  { id: 'green', cls: 'bg-ios-green', label: 'Grün' }, { id: 'teal', cls: 'bg-ios-teal', label: 'Türkis' },
];

const SECTIONS: Record<string, string> = {
  darstellung: 'Design & Symbol', startseite: 'Startseite', interessen: 'Interessen & News-Themen', news: 'News-Quellen & Abruf',
  mitteilungen: 'Mitteilungen', ansichten: 'Standardansichten', daten: 'Daten & Sicherung', sync: 'Geräte-Sync', datenschutz: 'Datenschutz & Speicherung',
};

export function SettingsPage() {
  const { section } = useParams();
  if (section && SECTIONS[section]) {
    return (
      // Laptop: Einstellungs-Menü bleibt links stehen (wie am iPad), daher kein Zurück-Knopf
      <Page title={SECTIONS[section]} back={{ label: 'Einstellungen', to: '/einstellungen', mobileOnly: 'lg' }} largeTitle={false} wide>
        <div className="pt-4 lg:grid lg:grid-cols-[340px_minmax(0,1fr)] lg:items-start lg:gap-8">
          <nav aria-label="Einstellungen" className="hidden lg:sticky lg:top-16 lg:block"><SettingsMenu active={section} /></nav>
          <div className="mx-auto w-full max-w-3xl lg:mx-0">
            {section === 'darstellung' && <Appearance />}
            {section === 'startseite' && <HomeSettings />}
            {section === 'interessen' && <Interests />}
            {section === 'news' && <NewsSettings />}
            {section === 'mitteilungen' && <NotificationSettings />}
            {section === 'ansichten' && <DefaultViews />}
            {section === 'daten' && <DataSettings />}
            {section === 'sync' && <SyncSettings />}
            {section === 'datenschutz' && <Privacy />}
          </div>
        </div>
      </Page>
    );
  }
  return <SettingsRoot />;
}

function SettingsRoot() {
  const s = useSettings();
  const sync = useSyncStatus();
  return (
    <Page title="Einstellungen" back={{ label: 'Zurück', mobileOnly: true }} wide>
      <div className="lg:grid lg:grid-cols-2 lg:items-start lg:gap-x-8">
        <SettingsMenu />
      </div>
      <p className="pb-6 text-center text-[13px] text-label3">{s.appName || 'Orbit'} · Version 1.3<br />{sync.enabled ? 'Daten werden verschlüsselt zwischen deinen Geräten abgeglichen.' : 'Alle Daten bleiben auf diesem Gerät.'}</p>
    </Page>
  );
}

/** Menü der Einstellungen: auf der Startseite zweispaltig, auf Unterseiten (Laptop) als Seitenleiste mit markiertem Bereich. */
function SettingsMenu({ active }: { active?: string }) {
  const s = useSettings();
  const sync = useSyncStatus();
  const upd = useAppUpdate();
  const { toast } = useFeedback();
  const [keys, setKeys] = useState(false);
  const nav = useNavigate();
  const go = (p: string) => () => nav(`/einstellungen/${p}`, { replace: !!active });
  const sel = (p: string) => (active === p ? '!bg-accent/15' : undefined);
  return (
    <>
      <div>
      <List>
        <div className="flex items-center gap-4 px-4 py-3">
          <span className="grid h-14 w-14 shrink-0 place-items-center rounded-full bg-gradient-to-br from-ios-blue to-ios-purple text-[22px] font-semibold text-white">
            {(s.name || '?').slice(0, 1).toUpperCase()}
          </span>
          <input className="input text-[20px] font-semibold" placeholder="Dein Name" value={s.name} maxLength={40} onChange={(e) => setSettings({ name: e.target.value })} aria-label="Dein Name" />
        </div>
      </List>
      <List header="Personalisierung">
        <Row left={<AppIcon className="h-[29px] w-[29px] shrink-0" />} title="Design & App-Symbol" value={active ? undefined : s.theme === 'dark' ? 'Dunkel' : s.theme === 'light' ? 'Hell' : 'Automatisch'} chevron onClick={go('darstellung')} className={sel('darstellung')} />
        <Row icon="LayoutGrid" iconBg="ios-indigo" title="Startseite & Widgets" chevron onClick={go('startseite')} className={sel('startseite')} />
        <Row icon="PanelsTopLeft" iconBg="ios-teal" title="Standardansichten" chevron onClick={go('ansichten')} className={sel('ansichten')} />
        <Row icon="Bell" iconBg="ios-red" title="Mitteilungen" chevron onClick={go('mitteilungen')} className={sel('mitteilungen')} />
        <Row icon="Keyboard" iconBg="ios-gray" title="Tastaturkürzel" chevron onClick={() => setKeys(true)} className="hidden [@media(pointer:fine)]:flex" />
      </List>
      <ShortcutHelp open={keys} onClose={() => setKeys(false)} />
      </div>
      <div>
      <List header="News">
        <Row icon="Sparkles" iconBg="ios-purple" title="Interessen & Themen" value={s.interests.filter((i) => i.enabled).length} chevron onClick={go('interessen')} className={sel('interessen')} />
        <Row icon="Rss" iconBg="ios-orange" title="Quellen & Abruf" chevron onClick={go('news')} className={sel('news')} />
      </List>
      <List header="Daten">
        <Row icon="RefreshCw" iconBg="ios-teal" title="Geräte-Sync" value={sync.enabled ? (sync.state === 'error' ? 'Fehler' : 'An') : 'Aus'} chevron onClick={go('sync')} className={sel('sync')} />
        <Row icon="HardDrive" iconBg="ios-gray" title="Daten & Sicherung" chevron onClick={go('daten')} className={sel('daten')} />
        <Row icon="ShieldCheck" iconBg="ios-green" title="Datenschutz & Speicherung" chevron onClick={go('datenschutz')} className={sel('datenschutz')} />
      </List>
      <List header="App" footer={`Updates werden automatisch geladen und erst übernommen, wenn du „Aktualisieren“ tippst. Stand dieser Version: ${formatDateTime(__BUILD_DATE__)}`}>
        {upd.available
          ? <Row icon="Sparkles" iconBg="ios-green" title="Update installieren" subtitle="Eine neue Version ist bereit" onClick={() => void applyUpdate()} right={<span className="text-[15px] font-semibold text-accent">Jetzt</span>} />
          : <Row icon="Download" iconBg="ios-blue" title={upd.checking ? 'Suche nach Updates …' : 'Nach Updates suchen'}
              onClick={async () => { if (upd.checking) return; if (!upd.supported) { toast('Updates gibt es nur in der installierten bzw. veröffentlichten App'); return; } toast((await checkForUpdate()) ? 'Neue Version gefunden' : 'Du hast die neueste Version', { icon: 'CheckCircle2' }); }} />}
      </List>
      </div>
    </>
  );
}

function Tile({ selected, onClick, label, children }: { selected: boolean; onClick: () => void; label: string; children: React.ReactNode }) {
  return (
    <button type="button" aria-pressed={selected} aria-label={label} onClick={onClick} className="tap flex min-w-0 flex-col items-center gap-1.5">
      <span className={clsx('grid w-full place-items-center rounded-[18px] p-1 ring-2 transition', selected ? 'ring-accent' : 'ring-transparent')}>{children}</span>
      <span className={clsx('max-w-full truncate text-[13px]', selected ? 'font-semibold text-accent' : 'text-label2')}>{label}</span>
    </button>
  );
}

function Appearance() {
  const s = useSettings();
  const { toast } = useFeedback();
  const icon = s.appIcon;
  const setIcon = (patch: Partial<AppIconConfig>) => setSettings({ appIcon: { ...icon, ...patch } });
  const [name, setName] = useState(s.appName);
  const pal = PALETTES.find((p) => p.id === icon.palette)!;
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent);
  return (
    <>
      {/* Vorschau wie auf dem Home-Bildschirm */}
      <div className="mb-7 flex flex-col items-center rounded-card bg-gradient-to-br from-[#3a4a7a] via-[#25304f] to-[#121726] px-4 py-7 text-white">
        <AppIcon className="h-[84px] w-[84px] drop-shadow-xl" alt="Vorschau des App-Symbols" />
        <span className="mt-2 max-w-[10rem] truncate text-[14px] font-medium drop-shadow">{s.appName || DEFAULT_APP_NAME}</span>
      </div>

      <List header="App-Name" footer="Erscheint in der Seitenleiste, im Browser-Tab und unter dem Symbol auf dem Home-Bildschirm. Kurze Namen (bis ca. 12 Zeichen) passen dort am besten.">
        <TextField label="App-Name" value={name} maxLength={20} placeholder={DEFAULT_APP_NAME}
          onChange={(v) => { setName(v); setSettings({ appName: v.trim() || DEFAULT_APP_NAME }); }} />
      </List>

      <List header="App-Symbol · Form">
        <div className="grid grid-cols-4 gap-2 p-3">
          {SHAPES.map((x) => (
            <Tile key={x.id} label={x.label} selected={icon.shape === x.id} onClick={() => setIcon({ shape: x.id })}>
              <AppIcon config={{ ...icon, shape: x.id }} className="w-full max-w-[72px]" />
            </Tile>
          ))}
        </div>
      </List>

      <List header="App-Symbol · Farbe">
        <div className="grid grid-cols-4 justify-items-center gap-y-3 p-4 sm:grid-cols-7">
          {PALETTES.map((p) => (
            <button key={p.id} type="button" aria-label={p.label} aria-pressed={icon.palette === p.id} onClick={() => setIcon({ palette: p.id })}
              className="flex w-[3.4rem] flex-col items-center gap-1">
              <span className={clsx('grid h-10 w-10 place-items-center rounded-full ring-2 ring-offset-2 ring-offset-card', icon.palette === p.id ? 'ring-accent' : 'ring-transparent')}
                style={{ background: `linear-gradient(135deg, ${p.colors[0]}, ${p.colors[1]})` }}>
                {icon.palette === p.id && <Icon name="Check" size={18} strokeWidth={3} className={p.id === 'mono' || p.id === 'gold' ? 'text-black/70' : 'text-white'} />}
              </span>
              <span className={clsx('text-[12px]', icon.palette === p.id ? 'font-semibold text-accent' : 'text-label3')}>{p.label}</span>
            </button>
          ))}
        </div>
      </List>

      <List header="App-Symbol · Hintergrund"
        footer={ios
          ? <>iOS übernimmt ein neues Symbol nur beim Hinzufügen: App vom Home-Bildschirm entfernen, diese Seite in Safari öffnen und erneut <b>Teilen → „Zum Home-Bildschirm“</b> wählen. Deine Daten bleiben dabei erhalten.</>
          : <>In der App und im Browser-Tab erscheint sofort dein Symbol. Auf iPhone/iPad wird es beim (erneuten) Hinzufügen zum Home-Bildschirm übernommen; eine bereits installierte Desktop-App behält das Standardsymbol.</>}>
        <div className="grid grid-cols-3 gap-3 p-3">
          {BGS.map((x) => (
            <Tile key={x.id} label={x.label} selected={icon.bg === x.id} onClick={() => setIcon({ bg: x.id })}>
              <AppIcon config={{ ...icon, bg: x.id }} className="w-full max-w-[72px]" />
            </Tile>
          ))}
        </div>
      </List>

      <List header="Erscheinungsbild">
        <div className="grid grid-cols-3 gap-3 p-4">
          {([['light', 'Hell', 'Sun'], ['dark', 'Dunkel', 'Moon'], ['auto', 'Automatisch', 'SunMoon']] as const).map(([v, l, i]) => (
            <button key={v} aria-pressed={s.theme === v} onClick={() => setSettings({ theme: v })} className="flex flex-col items-center gap-2">
              <span className={clsx('grid h-20 w-full place-items-center rounded-xl border-2', v === 'light' ? 'bg-[#f2f2f7] text-black' : v === 'dark' ? 'bg-black text-white' : 'bg-gradient-to-r from-[#f2f2f7] to-black text-ios-gray', s.theme === v ? 'border-accent' : 'border-sep/30')}>
                <Icon name={i} size={26} />
              </span>
              <span className={clsx('text-[14px]', s.theme === v && 'font-semibold text-accent')}>{l}</span>
            </button>
          ))}
        </div>
      </List>

      <List header="Hintergrund im Dunkelmodus">
        <div className="grid grid-cols-3 gap-3 p-4">
          {([['black', 'Schwarz', '#000000', '#1c1c1e'], ['graphite', 'Graphit', '#121214', '#242428'], ['midnight', 'Mitternacht', '#070b18', '#141b30']] as const).map(([v, l, bg, card]) => (
            <button key={v} type="button" aria-pressed={s.surface === v} onClick={() => setSettings({ surface: v })} className="flex flex-col items-center gap-2">
              <span className={clsx('flex h-16 w-full flex-col justify-end gap-1 rounded-xl border-2 p-2', s.surface === v ? 'border-accent' : 'border-sep/30')} style={{ background: bg }}>
                <span className="h-2.5 w-3/4 rounded" style={{ background: card }} /><span className="h-2.5 w-1/2 rounded" style={{ background: card }} />
              </span>
              <span className={clsx('text-[14px]', s.surface === v && 'font-semibold text-accent')}>{l}</span>
            </button>
          ))}
        </div>
      </List>

      <List header="Akzentfarbe" footer="Farbe für Schalter, Links und Hervorhebungen.">
        <div className="grid grid-cols-8 place-items-center gap-1 p-4">
          {ACCENTS.map((a) => (
            <button key={a.id} aria-label={a.label} aria-pressed={s.accent === a.id} onClick={() => setSettings({ accent: a.id })}
              className={clsx('grid h-9 w-9 place-items-center rounded-full text-white', a.cls)}>{s.accent === a.id && <Icon name="Check" size={18} strokeWidth={3} />}</button>
          ))}
        </div>
        <button type="button" onClick={() => { setSettings({ accent: pal.accent as AccentColor }); toast('Akzent an App-Symbol angepasst', { icon: 'Palette' }); }}
          className="row-tap flex w-full items-center gap-2 px-4 py-3 text-left text-[17px] text-accent">
          <span className="h-5 w-5 rounded-full" style={{ background: `linear-gradient(135deg, ${pal.colors[0]}, ${pal.colors[1]})` }} />Passend zum App-Symbol
        </button>
      </List>

      <List header="Ecken & Schrift">
        <div className="px-4 py-3">
          <p className="mb-2 text-[17px]">Ecken</p>
          <Segmented value={s.radius} onChange={(v) => setSettings({ radius: v })} options={[{ value: 'sharp', label: 'Kantig' }, { value: 'default', label: 'Standard' }, { value: 'round', label: 'Rund' }]} />
        </div>
        <div className="px-4 py-3">
          <p className="mb-2 text-[17px]">Schrift</p>
          <Segmented value={s.font} onChange={(v) => setSettings({ font: v })} options={[
            { value: 'system', label: <span style={{ fontFamily: '-apple-system, BlinkMacSystemFont, Inter, sans-serif' }}>System</span> },
            { value: 'rounded', label: <span style={{ fontFamily: 'ui-rounded, "SF Pro Rounded", Nunito, sans-serif' }}>Gerundet</span> },
            { value: 'serif', label: <span style={{ fontFamily: 'ui-serif, "New York", Georgia, serif' }}>Serif</span> },
          ]} />
        </div>
        <div className="px-4 py-3">
          <p className="mb-2 text-[17px]">Textgröße</p>
          <Segmented value={s.textSize} onChange={(v) => setSettings({ textSize: v })} options={[{ value: 'small', label: 'Klein' }, { value: 'default', label: 'Standard' }, { value: 'large', label: 'Groß' }]} />
        </div>
      </List>

      <List header="Bewegung">
        <ToggleField label="Bewegung reduzieren" checked={s.reduceMotion} onChange={(v) => setSettings({ reduceMotion: v })} />
        <ToggleField label="Transparenz reduzieren" checked={s.reduceTransparency} onChange={(v) => setSettings({ reduceTransparency: v })} />
      </List>

      <Button variant="gray" block onClick={() => {
        setName(DEFAULT_APP_NAME);
        setSettings({ appName: DEFAULT_APP_NAME, appIcon: DEFAULT_ICON, surface: 'black', radius: 'default', font: 'system', accent: 'blue', textSize: 'default' });
        toast('Design zurückgesetzt', { icon: 'RotateCcw' });
      }}>Design zurücksetzen</Button>
    </>
  );
}

function HomeSettings() {
  const s = useSettings();
  const nav = useNavigate();
  return (
    <>
      <List header="Widgets" footer="Reihenfolge und Breite lassen sich direkt auf der Startseite über das Raster-Symbol anpassen.">
        {s.widgets.map((w) => {
          const m = ALL_WIDGETS.find((a) => a.id === w.id)!;
          return <ToggleField key={w.id} label={m.label} checked={w.visible} onChange={(v) => setSettings({ widgets: s.widgets.map((x) => x.id === w.id ? { ...x, visible: v } : x) })} />;
        })}
      </List>
      <Button block variant="tinted" icon="LayoutGrid" onClick={() => nav('/')}>Zur Startseite</Button>
    </>
  );
}

function DefaultViews() {
  const s = useSettings();
  return (
    <List footer="Legt fest, womit die Bereiche beim Öffnen starten.">
      <SelectField label="Planung startet mit" value={s.defaultPlanningView} onChange={(v) => setSettings({ defaultPlanningView: v })}
        options={[{ value: 'tasks', label: 'Aufgaben' }, { value: 'calendar', label: 'Kalender' }, { value: 'checklists', label: 'Checklisten' }, { value: 'notes', label: 'Notizen' }]} />
      <SelectField label="Aufgaben-Ansicht" value={s.defaultTaskView} onChange={(v) => setSettings({ defaultTaskView: v })}
        options={[{ value: 'today', label: 'Heute' }, { value: 'week', label: 'Woche' }, { value: 'all', label: 'Alle' }, { value: 'kanban', label: 'Kanban' }, { value: 'calendar', label: 'Kalender' }, { value: 'overdue', label: 'Überfällig' }, { value: 'done', label: 'Erledigt' }]} />
      <SelectField label="Kalender-Ansicht" value={s.defaultCalendarView} onChange={(v) => setSettings({ defaultCalendarView: v })}
        options={[{ value: 'day', label: 'Tag' }, { value: 'week', label: 'Woche' }, { value: 'month', label: 'Monat' }]} />
    </List>
  );
}

function Interests() {
  const s = useSettings();
  const { toast } = useFeedback();
  const [editing, setEditing] = useState<string | null>(null);
  const [newLabel, setNewLabel] = useState('');
  const update = (list: Interest[]) => { setSettings({ interests: list }); rescoreAll(); };
  return (
    <>
      <List header="Deine Interessen" footer="Schlüsselwörter bestimmen, welche Artikel einem Thema zugeordnet und wie relevant sie bewertet werden. Gewichtung: wie stark das Thema in die Relevanz einfließt.">
        {s.interests.map((i) => (
          <div key={i.id} className="px-4 py-2.5">
            <div className="flex items-center gap-3">
              <button className="min-w-0 flex-1 text-left" onClick={() => setEditing(editing === i.id ? null : i.id)} aria-expanded={editing === i.id}>
                <span className="block text-[17px]">{i.label}</span>
                <span className="block truncate text-[12px] text-label3">{i.keywords.join(', ') || 'Keine Schlüsselwörter'}</span>
              </button>
              <Toggle checked={i.enabled} label={i.label} onChange={(v) => update(s.interests.map((x) => x.id === i.id ? { ...x, enabled: v } : x))} />
            </div>
            {editing === i.id && (
              <div className="mt-3 space-y-3 animate-fade-in">
                <textarea className="w-full rounded-lg bg-fill/15 p-2 text-[15px]" rows={3} defaultValue={i.keywords.join(', ')} aria-label="Schlüsselwörter, kommagetrennt"
                  onBlur={(e) => update(s.interests.map((x) => x.id === i.id ? { ...x, keywords: e.target.value.split(',').map((k) => k.trim().toLowerCase()).filter(Boolean) } : x))} />
                <div className="flex items-center gap-3 text-[15px]">
                  <span>Gewichtung</span>
                  <Segmented size="sm" className="flex-1" value={String(i.weight)} onChange={(v) => update(s.interests.map((x) => x.id === i.id ? { ...x, weight: Number(v) } : x))}
                    options={[{ value: '0.5', label: 'Niedrig' }, { value: '1', label: 'Normal' }, { value: '1.5', label: 'Hoch' }, { value: '2', label: 'Sehr hoch' }]} />
                </div>
                {!DEFAULT_INTERESTS.some((d) => d.id === i.id) && (
                  <Button size="sm" variant="destructive" onClick={() => update(s.interests.filter((x) => x.id !== i.id))}>Thema entfernen</Button>
                )}
              </div>
            )}
          </div>
        ))}
      </List>
      <List header="Eigenes Thema">
        <TextField label="Neues Thema" value={newLabel} onChange={setNewLabel} placeholder="z. B. Elektromobilität" />
        <div className="px-4 py-2.5">
          <Button block variant="tinted" icon="Plus" disabled={!newLabel.trim()} onClick={() => {
            update([...s.interests, { id: `c-${uid().slice(0, 8)}`, label: newLabel.trim(), keywords: [newLabel.trim().toLowerCase()], enabled: true, weight: 1 }]);
            setNewLabel(''); toast('Thema hinzugefügt');
          }}>Hinzufügen</Button>
        </div>
      </List>
      <Button block variant="gray" onClick={() => update(DEFAULT_INTERESTS)}>Standard-Interessen wiederherstellen</Button>
    </>
  );
}

function NewsSettings() {
  const s = useSettings();
  const [proxy, setProxy] = useState(s.newsProxy);
  const [err, setErr] = useState('');
  const [diag, setDiag] = useState<{ ok: boolean; message: string } | null>(null);
  const [testing, setTesting] = useState(false);
  const { toast } = useFeedback();
  // Nackte Worker-Adresse automatisch vervollständigen (…workers.dev/ → …workers.dev/?url={url})
  const complete = (v: string) => {
    const t = v.trim();
    if (!t || t.includes('{url}') || /[?&][a-z]+=$/i.test(t)) return t;
    try { const u = new URL(t); if (!u.search && (u.pathname === '/' || u.pathname === '')) return `${u.origin}/?url={url}`; } catch { /* unten geprüft */ }
    return t;
  };
  const runTest = async () => {
    let v = DEFAULT_NEWS_PROXY;
    if (s.newsProxyMode === 'custom') { v = complete(proxy); setProxy(v); }
    setTesting(true); setDiag(null);
    try { setDiag(await diagnoseProxy(v)); } finally { setTesting(false); }
  };
  const save = () => {
    const v = complete(proxy); setProxy(v);
    if (v) { try { new URL(v.replace('{url}', 'x')); } catch { setErr('Ungültige URL.'); return; } }
    setErr(''); setSettings({ newsProxy: v }); toast('Gespeichert');
  };
  return (
    <>
      <List header="Proxy" footer={s.newsProxyMode === 'default'
        ? 'Voreingestellt ist der Orbit-Proxy (Cloudflare Worker). Er lädt nur die Feed-Adressen deiner Quellen und antwortet ausschließlich dieser App.'
        : s.newsProxyMode === 'off' ? 'Ohne Proxy laden nur Feeds, die Browser-Abrufe erlauben (CORS). Viele Nachrichtenseiten funktionieren dann nicht.'
        : err ? <span className="text-ios-red">{err}</span> : <>Eigener Proxy oder Server, z. B. <code>https://dein-worker.workers.dev/?url={'{url}'}</code>. Nur die Feed-URL wird übermittelt. Nutze nur Dienste, denen du vertraust.</>}>
        <div className="px-4 py-2.5">
          <Segmented value={s.newsProxyMode} onChange={(v) => { setSettings({ newsProxyMode: v }); setDiag(null); }}
            options={[{ value: 'default', label: 'Standard' }, { value: 'custom', label: 'Eigener' }, { value: 'off', label: 'Aus' }]} />
        </div>
        {s.newsProxyMode === 'custom' && (
          <>
            <TextField label="Proxy-URL" value={proxy} onChange={setProxy} placeholder="https://…/?url={url}" type="url" inputMode="url" />
            <div className="px-4 py-2.5"><Button block variant="tinted" onClick={save} disabled={!proxy.trim()}>Speichern</Button></div>
          </>
        )}
        {s.newsProxyMode !== 'off' && (
          <div className="px-4 py-2.5">
            <Button block variant="gray" icon="ShieldCheck" onClick={runTest} disabled={testing || (s.newsProxyMode === 'custom' && !proxy.trim())}>{testing ? 'Teste …' : 'Proxy testen'}</Button>
          </div>
        )}
        {diag && <p role="status" className={`px-4 pb-3 text-[14px] leading-snug ${diag.ok ? 'text-ios-green' : 'text-ios-red'}`}>{diag.message}</p>}
      </List>
      <List header="Automatische Aktualisierung" footer="Aktualisiert nur, solange die App geöffnet ist. Eine Hintergrund-Aktualisierung bei geschlossener App benötigt einen Server (vorbereitet).">
        <SelectField label="Intervall" value={String(s.newsAutoRefreshMinutes)} onChange={(v) => setSettings({ newsAutoRefreshMinutes: Number(v) })}
          options={[{ value: '0', label: 'Aus (manuell)' }, { value: '30', label: 'Alle 30 Min.' }, { value: '60', label: 'Stündlich' }, { value: '180', label: 'Alle 3 Std.' }]} />
      </List>
    </>
  );
}

function NotificationSettings() {
  const s = useSettings();
  const { toast } = useFeedback();
  const perm = typeof Notification !== 'undefined' ? Notification.permission : 'unsupported';
  const set = (p: Partial<NotificationPrefs>) => { setSettings({ notifications: { ...s.notifications, ...p } }); setTimeout(syncNotifications, 0); };
  const enablePush = async (v: boolean) => {
    if (!v) return set({ browserPush: false });
    if (perm === 'unsupported') { toast('Browser unterstützt keine Mitteilungen'); return; }
    const r = await Notification.requestPermission();
    if (r === 'granted') { set({ browserPush: true }); toast('Browser-Mitteilungen aktiviert'); } else toast('Berechtigung abgelehnt');
  };
  return (
    <>
      <List header="Arten" footer="Mitteilungen werden lokal aus deinen Daten erzeugt.">
        {(Object.keys(KIND_META) as NotificationKind[]).map((k) => (
          <ToggleField key={k} label={KIND_META[k].label} icon={KIND_META[k].icon} iconBg={KIND_META[k].color.replace('bg-', '')} checked={s.notifications[k]} onChange={(v) => set({ [k]: v } as Partial<NotificationPrefs>)} />
        ))}
      </List>
      <List header="Vorlauf">
        <SelectField label="Deadline-Hinweis" value={String(s.notifications.deadlineDays)} onChange={(v) => set({ deadlineDays: Number(v) })}
          options={[0, 1, 2, 3, 5, 7].map((n) => ({ value: String(n), label: n === 0 ? 'Am Tag selbst' : `${n} ${n === 1 ? 'Tag' : 'Tage'} vorher` }))} />
      </List>
      <List header="Browser-Mitteilungen" footer={<>Status: {perm === 'granted' ? 'erlaubt' : perm === 'denied' ? 'blockiert (in den Browser-Einstellungen ändern)' : perm === 'unsupported' ? 'nicht unterstützt' : 'nicht angefragt'}. Funktioniert, solange die App geöffnet oder im Hintergrund aktiv ist. Echte Push-Nachrichten bei geschlossener App erfordern einen Push-Server (Web Push/VAPID) – die App ist dafür vorbereitet. Auf dem iPhone nur nach „Zum Home-Bildschirm“ (iOS 16.4+).</>}>
        <ToggleField label="Systemmitteilungen" checked={s.notifications.browserPush && perm === 'granted'} onChange={enablePush} />
      </List>
    </>
  );
}

function fmtBytes(b?: number) {
  if (b === undefined) return '–';
  if (b < 1024 * 1024) return `${(b / 1024).toFixed(0)} KB`;
  return `${(b / 1024 / 1024).toFixed(1)} MB`;
}

function DataSettings() {
  const { toast, confirm } = useFeedback();
  const fileRef = useRef<HTMLInputElement>(null);
  const [mode, setMode] = useState<'merge' | 'replace'>('merge');
  const [snaps, setSnaps] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  useEffect(() => { listSnapshots().then(setSnaps); }, []);

  const doExport = async () => {
    const blob = await exportData();
    downloadBlob(blob, `orbit-backup-${new Date().toISOString().slice(0, 10)}.json`);
    localStorage.setItem('pcc.lastExport', new Date().toISOString());
    toast('Export erstellt', { icon: 'Download' });
  };
  const doImport = async (f: File) => {
    if (mode === 'replace' && !(await confirm({ title: 'Daten ersetzen?', message: 'Alle aktuellen Daten werden durch die Sicherung ersetzt.', confirmLabel: 'Ersetzen', destructive: true }))) return;
    setBusy(true);
    try {
      const r = await importData(f, mode);
      const total = Object.values(r.counts).reduce((a, b) => a + b, 0);
      toast(`${total} Einträge importiert`, { icon: 'Upload' });
    } catch (e) { toast((e as Error).message, { icon: 'AlertCircle' }); } finally { setBusy(false); }
  };
  const last = localStorage.getItem('pcc.lastExport');
  const lastSnap = localStorage.getItem('pcc.lastSnapshot');
  return (
    <>
      <List header="Exportieren" footer={last ? `Letzter Export: ${formatDateTime(last)}` : 'Speichert alle Ziele, Aufgaben, Termine, Notizen, Artikel und Einstellungen als JSON-Datei.'}>
        <Row icon="Download" iconBg="ios-blue" title="Alle Daten exportieren" onClick={doExport} chevron />
      </List>
      <List header="Importieren" footer="Zusammenführen: vorhandene Einträge mit gleicher ID werden aktualisiert, andere bleiben erhalten.">
        <div className="px-4 py-3"><Segmented value={mode} onChange={setMode} options={[{ value: 'merge', label: 'Zusammenführen' }, { value: 'replace', label: 'Ersetzen' }]} /></div>
        <Row icon="Upload" iconBg="ios-green" title={busy ? 'Importiere …' : 'Sicherung importieren'} onClick={() => fileRef.current?.click()} chevron />
        <input ref={fileRef} type="file" accept="application/json,.json" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) doImport(f); e.target.value = ''; }} />
      </List>
      <List header="Lokale Datensicherung" footer={`Automatischer Schnappschuss einmal täglich beim Öffnen (die letzten 7 werden aufbewahrt).${lastSnap ? ` Zuletzt: ${formatDateTime(lastSnap)}` : ''}`}>
        <Row icon="Archive" iconBg="ios-orange" title="Jetzt Schnappschuss erstellen" onClick={async () => { await localSnapshot(); setSnaps(await listSnapshots()); toast('Schnappschuss gespeichert'); }} />
        {snaps.map((u) => (
          <Row key={u} title={u.split('/').pop()!.replace('.json', '')} subtitle="Herunterladen" icon="FileJson" iconBg="ios-gray"
            onClick={async () => { const b = await getSnapshot(u); if (b) downloadBlob(b, `orbit-${u.split('/').pop()}`); }} />
        ))}
      </List>
      <List header="Zurücksetzen">
        <Row icon="Trash2" iconBg="ios-red" title="Alle Daten löschen" destructive onClick={async () => {
          if (await confirm({ title: 'Wirklich alles löschen?', message: 'Alle Daten und Einstellungen werden unwiderruflich von diesem Gerät entfernt. Exportiere vorher eine Sicherung.', confirmLabel: 'Alles löschen', destructive: true })) {
            await resetAll(); toast('Alle Daten gelöscht'); setTimeout(() => location.reload(), 600);
          }
        }} />
      </List>
    </>
  );
}

function Privacy() {
  const [est, setEst] = useState<{ usage?: number; quota?: number; persisted?: boolean }>({});
  const { toast } = useFeedback();
  useEffect(() => { storageEstimate().then(setEst); }, []);
  return (
    <>
      <List header="Speicher">
        <Row title="Belegt" value={fmtBytes(est.usage)} />
        <Row title="Kontingent" value={fmtBytes(est.quota)} />
        <Row title="Dauerhaft" subtitle={est.persisted ? 'Vom Browser zugesichert' : 'Nicht garantiert'} value={est.persisted ? 'Aktiv' : undefined}
          right={!est.persisted ? <Button size="sm" variant="tinted" onClick={async () => { const ok = await requestPersistentStorage(); setEst(await storageEstimate()); toast(ok ? 'Dauerhafter Speicher aktiv' : 'Browser hat abgelehnt – regelmäßig exportieren'); }}>Anfragen</Button> : undefined} />
      </List>
      <div className="card mb-7 space-y-3 p-4 text-[15px] leading-relaxed">
        <p className="flex items-center gap-2 font-semibold"><Icon name="ShieldCheck" size={18} className="text-ios-green" />So werden deine Daten behandelt</p>
        <ul className="list-disc space-y-1.5 pl-5 text-label2">
          <li>Alle persönlichen Daten (Ziele, Aufgaben, Termine, Notizen) liegen ausschließlich in der IndexedDB dieses Browsers.</li>
          <li>Kleine Einstellungen (Theme, Widgets, Interessen) liegen im LocalStorage.</li>
          <li>Es gibt kein Konto, kein Tracking, keine Analyse-Tools und keine Werbung. Nur wenn du den Geräte-Sync einschaltest, werden deine Daten Ende-zu-Ende-verschlüsselt über deinen eigenen Sync-Server abgeglichen – lesen kann er sie nicht.</li>
          <li>Externe Verbindungen entstehen nur beim Abruf von News-Feeds, die du selbst hinzugefügt hast – dabei wird ausschließlich die Feed-URL angefragt. Quellen werden bei jedem Artikel angezeigt.</li>
          <li>Beim Öffnen eines Original-Artikels verlässt du die App; es gelten die Datenschutzbestimmungen der jeweiligen Website.</li>
          <li>Du kannst alle Daten jederzeit exportieren, importieren und vollständig löschen.</li>
          <li>Private Fenster oder das Löschen von Website-Daten entfernen auch die App-Daten. Für Sicherheit regelmäßig exportieren.</li>
        </ul>
      </div>
    </>
  );
}
