import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { SHAPES, TALL } from '../src/game/word-shapes-data.js';
import { withBrowser } from './browser.mjs';

const docs = resolve(import.meta.dirname, '../docs');
const card = (word) => `<div role="img" aria-label="${word}"><svg viewBox="0 ${-(TALL + 1000) / 2} ${SHAPES[word].wide} 1000"><path d="${SHAPES[word].path}"/></svg></div>`;
const side = (word) => `<section class="${word.toLowerCase()}">${card(word)}${card(word)}</section>`;

await withBrowser(async (browser) => {
  const page = await browser.newPage();
  await page.goto(pathToFileURL(`${docs}/fact-or-bluff-paper.html`).href);
  await page.evaluate((html) => { document.body.innerHTML = html; }, side('FACT') + side('BLUFF'));
  await page.pdf({ path: `${docs}/Celebrity-Bluff-Fact-or-Bluff-Paper.pdf`, preferCSSPageSize: true, printBackground: true });
});
