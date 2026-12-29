import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { createReport, pause, withShow } from './guided.mjs';

const root = resolve(import.meta.dirname, '..');
const out = `${root}/.verify/2026-12-29-full-screen`;
mkdirSync(out, { recursive: true });
const { say, end } = createReport();
const words = /F11\s*Full screen\. Press F11 again to leave it\./;

const fits = (page, id) => page.locator(`${id} .full-hint`).evaluate((node) => {
  const box = node.getBoundingClientRect();
  return box.top >= 0 && box.bottom <= innerHeight && box.right <= innerWidth && box.height > 0;
});

async function first(page) {
  await page.locator('#gate[open]').waitFor();
  say('the first page explains F11, in and out', words.test(await page.locator('#gate').innerText()) && await fits(page, '#gate'));
  await page.screenshot({ path: `${out}/1-first-page.png` });
}

await withShow({ folder: process.argv[2] ?? `${root}/dist`, port: 5320, first }, async ({ screen, problems }) => {
  await pause(600);
  say('Start the show makes the screen full', await screen.evaluate(() => Boolean(document.fullscreenElement)));
  say('the code page explains F11, in and out', words.test(await screen.locator('#connect').innerText()) && await fits(screen, '#connect'));
  await screen.evaluate(() => {
    for (const id of ['where', 'code']) document.getElementById(id).style.visibility = 'hidden';
  });
  await screen.screenshot({ path: `${out}/2-code-page.png` });
  say('no errors in any page', !problems.length, problems.join(' | '));
});
end();
