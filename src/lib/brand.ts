/**
 * App-Symbol als SVG erzeugen – Form, Farbe und Hintergrund sind frei wählbar.
 * Wird für Seitenleiste, Begrüßung, Browser-Tab und (beim Hinzufügen zum Home-Bildschirm) das iOS-Symbol genutzt.
 */
export type IconShape = 'ring' | 'planet' | 'system' | 'compass';
export type IconPalette = 'sunset' | 'ocean' | 'aurora' | 'mint' | 'gold' | 'indigo' | 'mono';
export type IconBg = 'dark' | 'light' | 'color';
export interface AppIconConfig { shape: IconShape; palette: IconPalette; bg: IconBg }

export const DEFAULT_ICON: AppIconConfig = { shape: 'ring', palette: 'sunset', bg: 'dark' };
export const DEFAULT_APP_NAME = 'Orbit';

export const SHAPES: { id: IconShape; label: string }[] = [
  { id: 'ring', label: 'Ring' },
  { id: 'planet', label: 'Planet' },
  { id: 'system', label: 'System' },
  { id: 'compass', label: 'Kompass' },
];
export const PALETTES: { id: IconPalette; label: string; colors: [string, string]; accent: string }[] = [
  { id: 'sunset', label: 'Sunset', colors: ['#FF9F0A', '#FF375F'], accent: 'orange' },
  { id: 'ocean', label: 'Ozean', colors: ['#64D2FF', '#0A64FF'], accent: 'blue' },
  { id: 'aurora', label: 'Aurora', colors: ['#BF5AF2', '#FF375F'], accent: 'purple' },
  { id: 'mint', label: 'Mint', colors: ['#30D158', '#00A3BF'], accent: 'green' },
  { id: 'gold', label: 'Gold', colors: ['#FFD60A', '#FF9F0A'], accent: 'orange' },
  { id: 'indigo', label: 'Indigo', colors: ['#7D7AFF', '#3634A3'], accent: 'indigo' },
  { id: 'mono', label: 'Graphit', colors: ['#F2F2F7', '#8E8E93'], accent: 'blue' },
];
export const BGS: { id: IconBg; label: string }[] = [
  { id: 'dark', label: 'Dunkel' },
  { id: 'light', label: 'Hell' },
  { id: 'color', label: 'Farbig' },
];

export function iconSvg(cfg: AppIconConfig = DEFAULT_ICON, opts: { square?: boolean } = {}): string {
  const pal = PALETTES.find((p) => p.id === cfg.palette) ?? PALETTES[0];
  let [c1, c2] = pal.colors;
  let bg: string, fg: string;
  if (cfg.bg === 'light') {
    bg = `<rect width="512" height="512" rx="R" fill="#F7F7F9"/>`;
    fg = '#1C1C1E';
    if (cfg.palette === 'mono') { c1 = '#636366'; c2 = '#1C1C1E'; }
  } else if (cfg.bg === 'color') {
    const [b1, b2] = cfg.palette === 'mono' ? ['#8E8E93', '#3A3A3C'] : [c1, c2];
    bg = `<linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${b1}"/><stop offset="1" stop-color="${b2}"/></linearGradient><rect width="512" height="512" rx="R" fill="url(#bg)"/>`;
    fg = '#FFFFFF'; c1 = '#FFFFFF'; c2 = '#FFFFFF';
  } else {
    bg = `<linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#26262B"/><stop offset="1" stop-color="#0A0A0C"/></linearGradient><rect width="512" height="512" rx="R" fill="url(#bg)"/>`;
    fg = '#FFFFFF';
  }
  bg = bg.replace('rx="R"', `rx="${opts.square ? 0 : 112}"`);
  const grad = `<linearGradient id="ac" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="${c2}"/><stop offset="1" stop-color="${c1}"/></linearGradient>`;
  let mark = '';
  switch (cfg.shape) {
    case 'ring':
      mark = `<circle cx="256" cy="256" r="128" fill="none" stroke="url(#ac)" stroke-width="54" stroke-linecap="round" stroke-dasharray="684 120" transform="rotate(-9 256 256)"/><circle cx="359.6" cy="180.8" r="30" fill="${fg}"/>`;
      break;
    case 'planet':
      mark = `<clipPath id="front"><rect x="-200" y="256" width="912" height="456"/></clipPath>`
        + `<ellipse cx="256" cy="256" rx="172" ry="70" fill="none" stroke="${fg}" stroke-opacity=".45" stroke-width="18" transform="rotate(-30 256 256)"/>`
        + `<circle cx="256" cy="256" r="70" fill="url(#ac)"/>`
        + `<ellipse cx="256" cy="256" rx="172" ry="70" fill="none" stroke="${fg}" stroke-width="18" transform="rotate(-30 256 256)" clip-path="url(#front)"/>`
        + `<circle cx="117" cy="356" r="20" fill="${fg}"/>`;
      break;
    case 'system':
      mark = `<circle cx="256" cy="256" r="150" fill="none" stroke="${fg}" stroke-opacity=".18" stroke-width="12"/>`
        + `<circle cx="256" cy="256" r="96" fill="none" stroke="${fg}" stroke-opacity=".32" stroke-width="12"/>`
        + `<circle cx="256" cy="256" r="44" fill="url(#ac)"/><circle cx="362" cy="150" r="22" fill="${fg}"/><circle cx="168" cy="300" r="15" fill="${c1}"/>`;
      break;
    case 'compass':
      mark = `<circle cx="256" cy="256" r="156" fill="none" stroke="${fg}" stroke-opacity=".15" stroke-width="28"/>`
        + `<path d="M256 100 A156 156 0 0 1 391.1 334" fill="none" stroke="url(#ac)" stroke-width="28" stroke-linecap="round"/>`
        + `<path d="M256 140 L298 256 L214 256 Z" fill="url(#ac)"/><path d="M214 256 L298 256 L256 372 Z" fill="${fg}"/>`;
      break;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><defs>${grad}</defs>${bg}${mark}</svg>`;
}

export function iconDataUrl(cfg?: AppIconConfig, opts?: { square?: boolean }): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(iconSvg(cfg, opts))}`;
}

/** PNG für iOS „Zum Home-Bildschirm“ (Safari liest das Symbol beim Hinzufügen aus der Seite). */
export function iconPng(cfg: AppIconConfig, size = 180): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = c.height = size;
      const ctx = c.getContext('2d');
      if (!ctx) return reject(new Error('no canvas'));
      ctx.drawImage(img, 0, 0, size, size);
      resolve(c.toDataURL('image/png'));
    };
    img.onerror = reject;
    img.src = iconDataUrl(cfg, { square: true });
  });
}

const same = (a: AppIconConfig, b: AppIconConfig) => a.shape === b.shape && a.palette === b.palette && a.bg === b.bg;

/** Tab-Symbol, iOS-Home-Bildschirm-Symbol und -Name an die Einstellungen anpassen. */
export async function applyBranding(cfg: AppIconConfig, name: string) {
  const fav = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
  if (fav) fav.href = same(cfg, DEFAULT_ICON) ? './icon.svg' : iconDataUrl(cfg);
  document.querySelector('meta[name="apple-mobile-web-app-title"]')?.setAttribute('content', name || DEFAULT_APP_NAME);
  const touch = document.querySelector<HTMLLinkElement>('link[rel="apple-touch-icon"]');
  if (touch) {
    if (same(cfg, DEFAULT_ICON)) touch.href = './apple-touch-icon.png';
    else { try { touch.href = await iconPng(cfg); } catch { /* Standard-Symbol behalten */ } }
  }
}
