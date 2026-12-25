import { withBrowser } from './browser.mjs';
const out = '.verify/2026-12-25-word-war-really-typed';
await withBrowser(async (browser) => {
  for (const [name, width, height] of [['desktop', 1280, 720], ['phone', 390, 844]]) {
    const page = await browser.newPage({ viewport: { width, height } });
    page.on('pageerror', (e) => console.log('ERR', e.message));
    await page.goto('http://localhost:4173/round-2-game.html');
    await page.waitForFunction(() => window.game);
    const act = (id) => page.evaluate((v) => window.game.act(v), id);
    const watch = (id) => page.evaluate((v) => new Promise((done) => {
      const go = performance.now(); const steps = []; let off = 0; let inside = true; let end = 0;
      window.game.act(v);
      (function look() {
        const el = document.querySelector('.war-text'); const b = el.getBoundingClientRect(); const p = document.querySelector('.war-panel').getBoundingClientRect();
        if (el.textContent !== steps.at(-1)) { steps.push(el.textContent); end = performance.now() - go; }
        off = Math.max(off, Math.abs(b.left + b.right - p.left - p.right) / 2, Math.abs(b.top + b.bottom - p.top - p.bottom) / 2);
        inside &&= b.left >= p.left && b.right <= p.right && b.top >= p.top && b.bottom <= p.bottom;
        if (performance.now() - go < 2300) requestAnimationFrame(look);
        else done(`${v}: ${steps.slice(0, 5).join(' > ')} ... ${JSON.stringify(steps.at(-1))} in ${Math.round(end)} ms, ${steps.length} steps, worst off centre ${off.toFixed(1)} px, inside ${inside}`);
      })();
    }), id);
    await act('clue'); console.log(name, await watch('scramble')); await page.screenshot({ path: `${out}/${name}-long.png` });
    console.log(name, await watch('reveal'));
    await act('next'); await act('clue'); console.log(name, await watch('scramble'));
    await act('pause'); await page.setViewportSize({ width: height, height: width }); await page.waitForTimeout(200); await page.screenshot({ path: `${out}/${name}-turned.png` });
    await page.close();
  }
}, ['--enable-gpu', '--use-angle=gl-egl', '--ignore-gpu-blocklist']);
