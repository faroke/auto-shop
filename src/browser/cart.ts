import type { CartItem } from '../types.js';
import { getPage } from './session.js';
import { ensureNoChallenge } from './captcha.js';
import { config } from '../config.js';

type CartActionPayload = {
  eTypeAction: 1; // 1 = set quantité
  iIdProduit: string;
  iQuantite: number;
  sNoPointLivraison: string;
  objContexteProvenanceArticle: {
    eOrigine: 4;
    eTypePage: 6;
    eVue: 11;
    sInformationsComplementaires: string;
  };
};

async function ensureOnLeclerc(): Promise<void> {
  const page = await getPage();
  if (!page.url().includes('leclercdrive.fr')) {
    await page.goto(`${config.baseUrl}/${config.magasinSlug}/accueil.aspx`, {
      waitUntil: 'domcontentloaded',
    });
    await ensureNoChallenge(page);
    await page.waitForLoadState('networkidle', { timeout: 10_000 }).catch(() => {});
  }
}

/**
 * Fixe la quantité d'un produit dans le panier à la valeur exacte demandée.
 * qty=0 supprime le produit du panier.
 * panier.aspx?op=1 avec eTypeAction:1 a une sémantique de SET (pas increment).
 */
export async function setCartQuantity(productId: string, quantity: number): Promise<void> {
  if (!Number.isInteger(quantity) || quantity < 0 || quantity > 50) {
    throw new Error(`Quantité invalide: ${quantity}. Attendu un entier entre 0 et 50.`);
  }
  if (!config.baseUrl) {
    throw new Error('LECLERC_DRIVE_URL non configuré dans .env');
  }

  await ensureOnLeclerc();
  const page = await getPage();
  await ensureNoChallenge(page);

  const payload: CartActionPayload = {
    eTypeAction: 1,
    iIdProduit: productId,
    iQuantite: quantity,
    sNoPointLivraison: config.pointDeLivraison,
    objContexteProvenanceArticle: {
      eOrigine: 4,
      eTypePage: 6,
      eVue: 11,
      sInformationsComplementaires: 'uni-2',
    },
  };

  const url = `${config.baseUrl}/${config.magasinShortSlug}/panier.aspx?op=1`;
  const body = `d=${encodeURIComponent(JSON.stringify(payload))}`;

  // Fetch depuis le contexte de la page pour avoir tous les headers du navigateur
  // (sec-ch-ua-*, User-Agent, Origin, Referer) que DataDome veut voir.
  const result = await page.evaluate(
    `(async () => {
      const resp = await fetch(${JSON.stringify(url)}, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
          'X-Requested-With': 'XMLHttpRequest',
          'zcwb': 'ajax-manager',
        },
        body: ${JSON.stringify(body)},
        credentials: 'include',
      });
      return { status: resp.status, text: (await resp.text()).slice(0, 1000) };
    })()`
  ) as { status: number; text: string };

  if (result.status !== 200) {
    throw new Error(`setCartQuantity: HTTP ${result.status} — ${result.text.slice(0, 200)}`);
  }
  // 101 = nouveau, 103 = qty modifiée. Les deux = succès. Si une qté max est
  // dépassée, le serveur peut renvoyer 103 mais avec une qté capée — la
  // vérification définitive se fait via getCart.
  if (!/"eTypeEvenement":(101|102|103|104|105)/.test(result.text)) {
    throw new Error(`setCartQuantity: réponse inattendue. ${result.text.slice(0, 200)}`);
  }
}

export async function addToCart(productId: string, quantity: number): Promise<void> {
  if (!Number.isInteger(quantity) || quantity <= 0 || quantity > 50) {
    throw new Error(`Quantité invalide: ${quantity}. Attendu un entier entre 1 et 50.`);
  }

  const currentCart = await getCart();
  const existing = currentCart.find((i) => i.product.id === productId);
  const currentQty = existing?.quantity ?? 0;
  const targetQty = currentQty + quantity;
  if (targetQty > 50) {
    throw new Error(`Quantité totale ${targetQty} dépasse la limite de 50 par produit.`);
  }

  await setCartQuantity(productId, targetQty);
}

export async function getCart(): Promise<CartItem[]> {
  if (!config.baseUrl) {
    throw new Error('LECLERC_DRIVE_URL non configuré dans .env');
  }

  // Toujours naviguer pour rafraîchir objContenuPanier (qui est rendu côté serveur
  // au chargement de page; il ne se met pas à jour si on reste sur une autre vue).
  const page = await getPage();
  await page.goto(`${config.baseUrl}/${config.magasinSlug}/accueil.aspx`, {
    waitUntil: 'domcontentloaded',
  });
  await ensureNoChallenge(page);
  await page.waitForLoadState('networkidle', { timeout: 10_000 }).catch(() => {});

  const items = await page.evaluate(`(() => {
    const oc = window.objContenuPanier;
    if (!oc || !oc.objElement) return [];
    const list = oc.objElement.lstProduits || oc.objElement.lstProduitsLight || [];

    const decoder = document.createElement('textarea');
    const decode = (s) => { decoder.innerHTML = s || ''; return decoder.value; };

    return list.map((p) => {
      const id = String(p.iIdProduit ?? p.iId ?? p.sId ?? '');
      const l1 = decode(p.sLibelleLigne1 || '');
      const l2 = decode(p.sLibelleLigne2 || '');
      const name = (l1 + (l2 ? ' ' + l2 : '')).trim() || ('Produit ' + id);
      const priceStr = p.sPrixUnitaire || '';
      const pm = priceStr.match(/(\\d+),(\\d{2})/);
      const priceEur = pm ? parseFloat(pm[1] + '.' + pm[2]) : (p.nPrixUnitaire || p.rTotalAPayer || 0);
      // Naming inconsistant chez Leclerc: lstProduits utilise iQuantitePanier,
      // lstProduitsLight utilise iQtePanier. On essaie les deux.
      const qty = p.iQuantitePanier ?? p.iQtePanier ?? p.iQuantite ?? 1;
      return {
        product: { id, name, priceEur, available: (p.iQteDisponible ?? 1) > 0 },
        quantity: qty,
      };
    });
  })()`);

  return items as CartItem[];
}
