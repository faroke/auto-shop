import type { Page } from 'playwright';
import { config } from '../config.js';

const CHALLENGE_SELECTORS = [
  'iframe[src*="recaptcha"]',
  'iframe[src*="datadome"]',
  'iframe[src*="hcaptcha"]',
  'iframe[title*="captcha" i]',
  '#datadome-captcha',
  '[id*="captcha"]',
];

export async function detectChallenge(page: Page): Promise<string | null> {
  for (const sel of CHALLENGE_SELECTORS) {
    const visible = await page.locator(sel).first().isVisible().catch(() => false);
    if (visible) return sel;
  }
  return null;
}

export async function waitForHumanResolution(page: Page, selector: string): Promise<void> {
  try {
    await page.locator(selector).first().waitFor({
      state: 'detached',
      timeout: config.captchaTimeoutMs,
    });
  } catch {
    // Fall back: maybe the element is still in DOM but hidden.
    const stillVisible = await page.locator(selector).first().isVisible().catch(() => false);
    if (stillVisible) {
      throw new Error(
        `Captcha non résolu dans le délai (${config.captchaTimeoutMs / 1000}s). ` +
        `Résous-le dans la fenêtre Chrome puis relance la commande.`
      );
    }
  }
}

export async function ensureNoChallenge(page: Page): Promise<void> {
  const sel = await detectChallenge(page);
  if (!sel) return;
  console.error(`[captcha] Challenge détecté (${sel}). En attente de résolution manuelle dans Chrome…`);
  await waitForHumanResolution(page, sel);
  console.error(`[captcha] Résolu. Reprise.`);
}
