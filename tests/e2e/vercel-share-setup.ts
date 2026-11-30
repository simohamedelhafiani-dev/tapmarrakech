import { chromium, type FullConfig } from '@playwright/test';
import { mkdirSync } from 'node:fs';

/** Opens the Vercel share link once and saves the access cookie for all tests. */
export default async function globalSetup(_config: FullConfig) {
  const baseURL = process.env.E2E_BASE_URL;
  const token = process.env.E2E_SHARE_TOKEN;
  if (!baseURL || !token) return;
  mkdirSync('test-results', { recursive: true });
  const browser = await chromium.launch();
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto(`${baseURL}/?_vercel_share=${token}`, { waitUntil: 'domcontentloaded' });
  await context.storageState({ path: 'test-results/vercel-share-state.json' });
  await browser.close();
}
