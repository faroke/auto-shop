import 'dotenv/config';

type LeclercDerived = {
  baseUrl: string;
  pointDeLivraison: string;
  /** `magasin-XXX-YYY` — used for the cart XHR endpoint. */
  magasinShortSlug: string;
  /** `magasin-XXX-YYY-Ville` — used for page URLs (search, cart detail, product). */
  magasinSlug: string;
};

function deriveLeclerc(url: string): LeclercDerived {
  if (!url) {
    return { baseUrl: '', pointDeLivraison: '', magasinShortSlug: '', magasinSlug: '' };
  }
  const u = new URL(url);
  const match = u.pathname.match(/\/magasin-(\d+)-(\d+)-([^.]+)\.aspx/i);
  if (!match) {
    throw new Error(
      `LECLERC_DRIVE_URL inattendue: ${url}. Format attendu: /magasin-XXX-YYY-ville.aspx`
    );
  }
  const [, codeA, codeB, villeRaw] = match;
  const ville = villeRaw
    .split('-')
    .map((p) => (p ? p.charAt(0).toUpperCase() + p.slice(1).toLowerCase() : p))
    .join('-');
  return {
    baseUrl: u.origin,
    pointDeLivraison: codeB,
    magasinShortSlug: `magasin-${codeA}-${codeB}`,
    magasinSlug: `magasin-${codeA}-${codeB}-${ville}`,
  };
}

const driveUrl = process.env.LECLERC_DRIVE_URL ?? '';
const leclerc = deriveLeclerc(driveUrl);

export const config = {
  driveUrl,
  ...leclerc,
  cdpEndpoint: process.env.CDP_ENDPOINT ?? 'http://localhost:9222',
  captchaTimeoutMs: Number(process.env.CAPTCHA_TIMEOUT_MS ?? 120_000),
  defaultActionTimeoutMs: Number(process.env.ACTION_TIMEOUT_MS ?? 15_000),
};
