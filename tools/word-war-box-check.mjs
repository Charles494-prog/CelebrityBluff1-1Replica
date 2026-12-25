import { withBrowser } from './browser.mjs';
await withBrowser(async (browser) => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on('pageerror', (e) => console.log('ERR', e.message));
  await page.goto('http://localhost:4173/round-2-game.html'); await page.waitForFunction(() => window.game);
  const act = (id) => page.evaluate((v) => window.game.act(v), id);
  const box = () => page.evaluate(() => !document.querySelector('.war-panel').hidden);
  console.log('box at the start', await box());
  const fly = () => page.evaluate(() => new Promise((done) => { window.game.act('clue'); const seen = []; const go = performance.now(); (function look() { const p = document.querySelector('.war-panel').getBoundingClientRect(); const c = document.querySelector('.war-clue').getBoundingClientRect(); seen.push([Math.round(p.left), Math.round(c.left - p.left)]); if (performance.now() - go < 600) requestAnimationFrame(look); else done({ boxLeft: seen.filter((_, i) => i % 5 === 0).map((s) => s[0]), hintMovesWithBox: new Set(seen.map((s) => s[1])).size <= 2 }); })(); }));
  console.log('hint 1', JSON.stringify(await fly()));
  await act('scramble');
  console.log('reveal', JSON.stringify(await page.evaluate(() => new Promise((done) => { window.game.act('reveal'); const go = performance.now(); const values = new Set(); const flips = []; let last = 1; (function look() { const o = Number(getComputedStyle(document.querySelector('.war-letters')).opacity); values.add(o); if (o !== last) flips.push([Math.round(performance.now() - go), o]); last = o; if (window.game.state.phase === 'ready') done({ opacitiesSeen: [...values], flips, boxGoneAtMs: Math.round(performance.now() - go), boxHidden: document.querySelector('.war-panel').hidden, word: window.game.state.word }); else if (performance.now() - go < 12000) requestAnimationFrame(look); else done('never left'); })(); }))));
  console.log('click right after it left', await act('clue')); await page.waitForTimeout(450);
  console.log('hint 2', JSON.stringify(await fly()));
  await page.evaluate(() => window.game.undo()); await page.evaluate(() => window.game.undo());
  await page.waitForTimeout(600); console.log('undo shows the answer and stays', await page.evaluate(() => document.querySelector('.war-text').textContent.replaceAll('\n', ' ')), await box());
  await page.evaluate(() => sessionStorage.setItem('celebrity-bluff:round-2-game', JSON.stringify({ word: 4, phase: 'answer', step: 3, paused: false }))); await page.reload(); await page.waitForFunction(() => window.game); await act('next'); console.log('after the last word', await page.evaluate(() => [window.game.state.phase, window.game.actions().length]), 'box', await box());
  await page.evaluate(() => window.game.restart()); await page.waitForTimeout(450); await page.evaluate(() => { window.game.act('clue'); document.querySelector('.war-panel').getAnimations()[0].pause(); document.querySelector('.war-panel').getAnimations()[0].currentTime = 60; }); await page.screenshot({ path: '.verify/2026-12-25-word-war-box/flying-in.png' });
}, ['--enable-gpu', '--use-angle=gl-egl', '--ignore-gpu-blocklist']);
