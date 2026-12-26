import { chromium } from 'playwright';
import { existsSync, mkdirSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { resolve } from 'node:path';

const tmp = resolve(import.meta.dirname, '../.tmp');
mkdirSync(tmp, { recursive: true });
process.env.TMPDIR = tmp;

function findShell() {
  const cache = `${homedir()}/.cache/ms-playwright`;
  if (!existsSync(cache)) return undefined;
  const dir = readdirSync(cache).filter((d) => d.startsWith('chromium_headless_shell')).sort().pop();
  return dir && `${cache}/${dir}/chrome-headless-shell-linux64/chrome-headless-shell`;
}

export async function withBrowser(run, args = []) {
  const browser = await chromium.launch({ executablePath: findShell(), args });
  try {
    return await run(browser);
  } finally {
    await browser.close();
  }
}

export async function openScene(page, label) {
  await page.waitForTimeout(560);
  await page.locator('#more:enabled').click();
  await page.locator('#sheet-body').getByRole('button', { name: 'Go to another part' }).click();
  await page.locator('#sheet-body .jump').getByRole('button', { name: label, exact: true }).click();
}
