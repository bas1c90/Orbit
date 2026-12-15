// Vorschläge für echte, öffentliche Feeds. Nichts wird automatisch abonniert –
// der Nutzer wählt bewusst aus. Viele Feeds erlauben keinen direkten Browser-Abruf (CORS);
// dafür kann in den Einstellungen ein eigener Proxy/Server-Endpunkt hinterlegt werden.
export interface SourceSuggestion { name: string; url: string; topicIds: string[]; lang: 'de' | 'en' }

export const SOURCE_SUGGESTIONS: SourceSuggestion[] = [
  { name: 'tagesschau.de', url: 'https://www.tagesschau.de/index~rss2.xml', topicIds: ['politics'], lang: 'de' },
  { name: 'tagesschau Wirtschaft', url: 'https://www.tagesschau.de/wirtschaft/index~rss2.xml', topicIds: ['economy'], lang: 'de' },
  { name: 'heise online', url: 'https://www.heise.de/rss/heise-atom.xml', topicIds: ['tech', 'security', 'dev'], lang: 'de' },
  { name: 'Golem.de', url: 'https://rss.golem.de/rss.php?feed=RSS2.0', topicIds: ['tech', 'gaming'], lang: 'de' },
  { name: 'Spektrum.de', url: 'https://www.spektrum.de/alias/rss/spektrum-de-rss-feed/996406', topicIds: ['science'], lang: 'de' },
  { name: 'BBC World', url: 'https://feeds.bbci.co.uk/news/world/rss.xml', topicIds: ['politics'], lang: 'en' },
  { name: 'The Verge', url: 'https://www.theverge.com/rss/index.xml', topicIds: ['tech', 'apple', 'gaming'], lang: 'en' },
  { name: 'Ars Technica', url: 'https://feeds.arstechnica.com/arstechnica/index', topicIds: ['tech', 'science'], lang: 'en' },
  { name: '9to5Mac', url: 'https://9to5mac.com/feed/', topicIds: ['apple'], lang: 'en' },
  { name: 'MacRumors', url: 'https://feeds.macrumors.com/MacRumors-All', topicIds: ['apple'], lang: 'en' },
  { name: 'Hacker News (Frontpage)', url: 'https://hnrss.org/frontpage', topicIds: ['dev', 'tech'], lang: 'en' },
  { name: 'BleepingComputer', url: 'https://www.bleepingcomputer.com/feed/', topicIds: ['security'], lang: 'en' },
  { name: 'Krebs on Security', url: 'https://krebsonsecurity.com/feed/', topicIds: ['security'], lang: 'en' },
  { name: 'AWS News Blog', url: 'https://aws.amazon.com/blogs/aws/feed/', topicIds: ['cloud'], lang: 'en' },
  { name: 'Kubernetes Blog', url: 'https://kubernetes.io/feed.xml', topicIds: ['cloud'], lang: 'en' },
  { name: 'ScienceDaily – Top Science', url: 'https://www.sciencedaily.com/rss/top/science.xml', topicIds: ['science'], lang: 'en' },
  { name: 'ScienceDaily – Health', url: 'https://www.sciencedaily.com/rss/health_medicine.xml', topicIds: ['health'], lang: 'en' },
  { name: 'ESPN NFL', url: 'https://www.espn.com/espn/rss/nfl/news', topicIds: ['sports'], lang: 'en' },
  { name: 'Polygon', url: 'https://www.polygon.com/rss/index.xml', topicIds: ['gaming'], lang: 'en' },
  { name: 'Anime News Network', url: 'https://www.animenewsnetwork.com/all/rss.xml', topicIds: ['anime'], lang: 'en' },
  // Anime auf Deutsch: Releases, Synchro, Blu-ray, Kino
  { name: 'Anime2You', url: 'https://www.anime2you.de/feed/', topicIds: ['anime'], lang: 'de' },
  // Sport
  { name: 'kicker – Aktuell', url: 'https://newsfeed.kicker.de/news/aktuell', topicIds: ['sports'], lang: 'de' },
  { name: 'kicker – Bundesliga', url: 'https://newsfeed.kicker.de/news/bundesliga', topicIds: ['sports'], lang: 'de' },
  { name: 'ESPN NBA', url: 'https://www.espn.com/espn/rss/nba/news', topicIds: ['sports'], lang: 'en' },
  { name: 'ESPN NHL', url: 'https://www.espn.com/espn/rss/nhl/news', topicIds: ['sports'], lang: 'en' },
  { name: 'ESPN College Football', url: 'https://www.espn.com/espn/rss/ncf/news', topicIds: ['sports'], lang: 'en' },
  // Gaming
  { name: 'GameStar', url: 'https://www.gamestar.de/news/rss/news.rss', topicIds: ['gaming'], lang: 'de' },
  { name: 'IGN', url: 'https://feeds.feedburner.com/ign/all', topicIds: ['gaming'], lang: 'en' },
  // Apple, KI, Entwicklung
  { name: 'iphone-ticker.de', url: 'https://www.iphone-ticker.de/feed/', topicIds: ['apple'], lang: 'de' },
  { name: 'THE DECODER (KI)', url: 'https://the-decoder.de/feed/', topicIds: ['ai'], lang: 'de' },
  { name: 't3n', url: 'https://t3n.de/rss.xml', topicIds: ['tech', 'dev'], lang: 'de' },
  { name: 'heise Developer', url: 'https://www.heise.de/developer/rss/news-atom.xml', topicIds: ['dev'], lang: 'de' },
  { name: 'GitHub Blog', url: 'https://github.blog/feed/', topicIds: ['dev'], lang: 'en' },
];
