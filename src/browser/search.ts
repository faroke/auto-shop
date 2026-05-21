import type { Product } from '../types.js';
import { getPage } from './session.js';
import { ensureNoChallenge } from './captcha.js';
import { config } from '../config.js';

export async function searchProducts(query: string, limit = 10): Promise<Product[]> {
  if (!config.baseUrl) {
    throw new Error('LECLERC_DRIVE_URL non configuré dans .env');
  }

  const page = await getPage();
  const searchUrl = new URL(`/${config.magasinSlug}/recherche.aspx`, config.baseUrl);
  searchUrl.searchParams.set('TexteRecherche', query);

  await page.goto(searchUrl.toString(), { waitUntil: 'domcontentloaded' });
  await ensureNoChallenge(page);
  await page.waitForLoadState('networkidle', { timeout: 10_000 }).catch(() => {});

  // Les produits sont dans un <script> inline qui contient le JSON de la grille.
  // On parse via découpage sur "iIdProduit": car chaque occurrence ouvre un bloc produit.
  const products = await page.evaluate(`(() => {
    const allSrc = Array.from(document.querySelectorAll('script:not([src])'))
      .map(s => s.textContent || '')
      .join('\\n');

    const decoder = document.createElement('textarea');
    const decode = (s) => { decoder.innerHTML = s; return decoder.value; };

    const out = [];
    const seen = new Set();
    const splits = allSrc.split('"iIdProduit":');

    for (let i = 1; i < splits.length; i++) {
      const chunk = splits[i].slice(0, 3000);
      const idMatch = chunk.match(/^(\\d+)/);
      if (!idMatch) continue;
      const id = idMatch[1];
      if (seen.has(id)) continue;

      const nameM1 = chunk.match(/"sLibelleLigne1":"([^"]+)"/);
      if (!nameM1) continue;
      const nameM2 = chunk.match(/"sLibelleLigne2":"([^"]*)"/);
      const qtyM = chunk.match(/"iQteDisponible":(-?\\d+)/);
      const priceM = chunk.match(/"sPrixUnitaire":"([^"]+)"/);

      const fullName = decode(nameM1[1] + (nameM2 && nameM2[1] ? ' ' + nameM2[1] : '')).trim();
      const qty = qtyM ? parseInt(qtyM[1], 10) : 0;
      const priceStr = priceM ? priceM[1] : '';
      const pm = priceStr.match(/(\\d+),(\\d{2})/);
      const priceEur = pm ? parseFloat(pm[1] + '.' + pm[2]) : 0;

      seen.add(id);
      out.push({ id, name: fullName, priceEur, available: qty > 0 });
    }
    return out;
  })()`);

  return (products as Product[]).slice(0, limit);
}
