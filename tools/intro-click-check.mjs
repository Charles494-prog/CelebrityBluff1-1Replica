import { resolve } from 'node:path';
import { PAGES } from '../src/show/pages.js';
import { createReport, withShow } from './guided.mjs';

const root = resolve(import.meta.dirname, '..');
const { say, end } = createReport();

await withShow({ folder: process.argv[2] ?? `${root}/dist`, port: 5216, size: { width: 640, height: 360 }, args: ['--enable-unsafe-swiftshader'] }, async ({ screen, local, problems }) => {
  const desk = await local({ width: 640, height: 360 });
  const time = () => screen.evaluate(() => document.getElementById('frame').contentWindow.titleIntro.time);
  for (const { label, file } of PAGES.filter(({ kind }) => kind === 'intro')) {
    await desk.jump(label);
    await screen.locator(`#frame[src^="/${file}"]`).waitFor();
    await screen.waitForTimeout(1_200);
    const first = await time();
    await screen.mouse.click(300, 150);
    await screen.keyboard.press('Space');
    await screen.keyboard.press('Enter');
    await screen.waitForTimeout(300);
    const second = await time();
    await desk.jump(label);
    await screen.waitForTimeout(1_200);
    const third = await time();
    say(label, first > 0 && second > first && third > second, [first, second, third].map((value) => value.toFixed(2)).join(' -> '));
  }
  const before = await time();
  await desk.press('Play again');
  await screen.waitForFunction((old) => (document.getElementById('frame').contentWindow.titleIntro?.time ?? old) < old, before);
  say('Play again still starts it over', true);
  say('no errors in any page', !problems.length, problems.join(' | '));
});
end();
