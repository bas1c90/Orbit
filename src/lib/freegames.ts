/**
 * Gratis-Spiele im Epic Games Store (offizielle Store-Schnittstelle, die auch die Epic-Website nutzt).
 * Abruf direkt oder über den eigenen News-Proxy.
 */
import { fetchWithFallback } from '@/lib/news/service';

export interface FreeGame { id: string; title: string; image?: string; url: string; from?: string; until?: string; now: boolean }

const API = 'https://store-site-backend-static-ipv4.ak.epicgames.com/freeGamesPromotions?locale=de&country=DE&allowCountries=DE';

/* eslint-disable @typescript-eslint/no-explicit-any */
const offer = (p: any) => p?.[0]?.promotionalOffers?.find((o: any) => o?.discountSetting?.discountPercentage === 0) || p?.[0]?.promotionalOffers?.[0];

export async function epicFreeGames(): Promise<FreeGame[]> {
  const text = await fetchWithFallback(API, 20000);
  let j: any; try { j = JSON.parse(text); } catch { throw new Error('Unerwartete Antwort von Epic'); }
  const els: any[] = j?.data?.Catalog?.searchStore?.elements || [];
  const out: FreeGame[] = [];
  for (const e of els) {
    const cur = offer(e?.promotions?.promotionalOffers);
    const up = offer(e?.promotions?.upcomingPromotionalOffers);
    const isFreeNow = !!cur && (cur.discountSetting?.discountPercentage === 0 || e?.price?.totalPrice?.discountPrice === 0);
    const isFreeSoon = !!up && up.discountSetting?.discountPercentage === 0;
    if (!isFreeNow && !isFreeSoon) continue;
    const slug = e?.catalogNs?.mappings?.[0]?.pageSlug || e?.offerMappings?.[0]?.pageSlug || e?.productSlug?.replace(/\/home$/, '') || e?.urlSlug;
    const img = (e?.keyImages || []).find((k: any) => k.type === 'OfferImageWide') || (e?.keyImages || []).find((k: any) => k.type === 'Thumbnail') || e?.keyImages?.[0];
    const o = isFreeNow ? cur : up;
    out.push({
      id: String(e.id), title: e.title, image: img?.url, url: slug ? `https://store.epicgames.com/de/p/${slug}` : 'https://store.epicgames.com/de/free-games',
      from: o?.startDate, until: o?.endDate, now: isFreeNow,
    });
  }
  return out.sort((a, b) => Number(b.now) - Number(a.now) || (a.from || '').localeCompare(b.from || ''));
}
