import { useMemo } from 'react';
import { iconDataUrl, type AppIconConfig } from '@/lib/brand';
import { useSettings } from '@/lib/settings';

/** Zeigt das gewählte App-Symbol (oder eine Vorschau mit eigener Konfiguration). */
export function AppIcon({ config, className, alt = '' }: { config?: AppIconConfig; className?: string; alt?: string }) {
  const { appIcon } = useSettings();
  const cfg = config ?? appIcon;
  const src = useMemo(() => iconDataUrl(cfg), [cfg.shape, cfg.palette, cfg.bg]); // eslint-disable-line react-hooks/exhaustive-deps
  return <img src={src} alt={alt} className={className} draggable={false} />;
}
