import { Link } from 'react-router-dom';
import { Icon } from '@/components/ui/Icon';
import { activeProxy, useSettings } from '@/lib/settings';
import type { NewsSource } from '@/types';

/**
 * Erklärt, warum Quellen nicht laden – einmal und verständlich statt pro Quelle.
 */
export function AccessNotice({ sources, onNavigate }: { sources: NewsSource[]; onNavigate?: () => void }) {
  const st = useSettings();
  const newsProxy = activeProxy(st);
  const failing = sources.filter((s) => s.enabled && s.lastErrorKind);
  if (!failing.length) return null;
  const sandbox = failing.some((s) => s.lastErrorKind === 'sandbox');
  const cors = failing.filter((s) => s.lastErrorKind === 'cors').length;
  const proxy = failing.some((s) => s.lastErrorKind === 'proxy');
  const all = failing.length === sources.filter((s) => s.enabled).length;

  if (sandbox) {
    return (
      <div className="mb-5 rounded-card bg-ios-orange/15 p-4 text-[15px] leading-snug" role="status">
        <p className="mb-1.5 flex items-center gap-2 font-semibold text-ios-orange"><Icon name="ShieldAlert" size={18} />News in dieser Vorschau nicht verfügbar</p>
        <p className="text-label2">
          Die App läuft gerade in einer abgeschirmten Vorschau (z. B. in Claude). Diese Umgebung blockiert grundsätzlich jede Verbindung zu
          fremden Servern – auch über einen Proxy. Deine Quellen sind gespeichert und funktionieren, sobald die App auf einer eigenen Adresse
          läuft (z. B. GitHub Pages) und – je nach Quelle – ein Proxy eingetragen ist.
        </p>
      </div>
    );
  }
  return (
    <div className="mb-5 rounded-card bg-ios-red/10 p-4 text-[15px] leading-snug" role="status">
      <p className="mb-1.5 flex items-center gap-2 font-semibold text-ios-red"><Icon name="CloudOff" size={18} />{all ? 'Keine Quelle erreichbar' : `${failing.length} ${failing.length === 1 ? 'Quelle' : 'Quellen'} nicht erreichbar`}</p>
      {cors > 0 && !newsProxy && (
        <p className="text-label2">
          Viele Nachrichtenseiten erlauben Browsern nicht, ihre Feeds direkt zu laden (CORS). Das lässt sich nur über einen kleinen
          Weiterleitungs-Server lösen, den du in den <Link to="/einstellungen/news" onClick={onNavigate} className="font-medium text-accent">News-Einstellungen</Link> einträgst.
        </p>
      )}
      {proxy && <p className="text-label2">Dein eingetragener Proxy antwortet nicht oder nicht korrekt. Mit „Proxy testen“ in den <Link to="/einstellungen/news" onClick={onNavigate} className="font-medium text-accent">News-Einstellungen</Link> findest du die Ursache.</p>}
      {!(cors > 0 && !newsProxy) && !proxy && <p className="text-label2">Die Quellen antworten nicht oder liefern keinen gültigen Feed. Versuche es später erneut.</p>}
      <ul className="mt-2 space-y-0.5 text-[13px] text-label3">
        {failing.slice(0, 4).map((s) => <li key={s.id} className="truncate"><span className="text-label2">{s.name}:</span> {s.lastError}</li>)}
        {failing.length > 4 && <li>… und {failing.length - 4} weitere</li>}
      </ul>
    </div>
  );
}
