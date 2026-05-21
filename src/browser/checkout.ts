import { NotImplementedYet } from '../types.js';
import { getPage } from './session.js';
import { ensureNoChallenge } from './captcha.js';

export async function validateOrder(opts: { confirm: boolean }): Promise<{ orderId: string }> {
  if (!opts.confirm) {
    throw new Error(
      'validateOrder: refusé sans confirm=true explicite. Garde-fou: ne JAMAIS valider sans intention humaine claire.'
    );
  }
  const page = await getPage();
  await ensureNoChallenge(page);
  // Phase 4 — n'implémenter qu'après stabilisation complète de search/cart.
  throw new NotImplementedYet('validateOrder');
}
