import { getPage, disposeSession } from '../browser/session.js';

const page = await getPage();
await page.goto(
  'https://fd7-courses.leclercdrive.fr/magasin-159302-159302-La-Courneuve/accueil.aspx',
  { waitUntil: 'domcontentloaded' }
);
await page.waitForLoadState('networkidle', { timeout: 10_000 }).catch(() => {});

const info = await page.evaluate(`(() => {
  const oc = window.objContenuPanier;
  if (!oc || !oc.objElement) return { error: 'no objContenuPanier' };
  const lp = oc.objElement.lstProduits || [];
  const lpl = oc.objElement.lstProduitsLight || [];

  // Find the tomato (222134) in each list
  const tomatoInLp = lp.find(p => p.iIdProduit === 222134);
  const tomatoInLpl = lpl.find(p => p.iIdProduit === 222134);

  const allKeys = (o) => o ? Object.keys(o).filter(k => /qte|quantite|qty|nbre|nombre/i.test(k)) : [];

  return {
    lstProduitsLength: lp.length,
    lstProduitsLightLength: lpl.length,
    tomatoInLp_qtyKeys: tomatoInLp ? allKeys(tomatoInLp).reduce((acc, k) => (acc[k] = tomatoInLp[k], acc), {}) : null,
    tomatoInLpl_qtyKeys: tomatoInLpl ? allKeys(tomatoInLpl).reduce((acc, k) => (acc[k] = tomatoInLpl[k], acc), {}) : null,
    tomatoInLp_allKeys: tomatoInLp ? Object.keys(tomatoInLp) : null,
    tomatoInLp_sample: tomatoInLp ? JSON.stringify(tomatoInLp).slice(0, 1500) : null,
  };
})()`);

console.log(JSON.stringify(info, null, 2));
await disposeSession();
process.exit(0);
