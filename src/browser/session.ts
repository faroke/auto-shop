import { chromium, type Browser, type BrowserContext, type Page } from 'playwright';
import { config } from '../config.js';

let browser: Browser | null = null;
let context: BrowserContext | null = null;

export async function getContext(): Promise<BrowserContext> {
  if (context && browser?.isConnected()) return context;

  try {
    browser = await chromium.connectOverCDP(config.cdpEndpoint);
  } catch (err) {
    throw new Error(
      `Impossible de se connecter à Chrome sur ${config.cdpEndpoint}. ` +
      `Lance d'abord Chrome avec: npm run launch-chrome. ` +
      `Détail: ${(err as Error).message}`
    );
  }

  const contexts = browser.contexts();
  context = contexts[0] ?? await browser.newContext();
  return context;
}

export async function getPage(): Promise<Page> {
  const ctx = await getContext();
  const pages = ctx.pages();
  const page = pages[0] ?? await ctx.newPage();
  page.setDefaultTimeout(config.defaultActionTimeoutMs);
  return page;
}

export async function disposeSession(): Promise<void> {
  if (browser?.isConnected()) {
    await browser.close().catch(() => {});
  }
  browser = null;
  context = null;
}
