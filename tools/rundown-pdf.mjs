import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { withBrowser } from './browser.mjs';

const docs = resolve(import.meta.dirname, '../docs');
await withBrowser(async (browser) => {
  const page = await browser.newPage();
  await page.goto(pathToFileURL(`${docs}/program-rundown.html`).href);
  await page.evaluate(() => document.fonts.ready);
  await page.pdf({ path: `${docs}/Celebrity-Bluff-Program-Rundown.pdf`, preferCSSPageSize: true, printBackground: true, tagged: true });
});
