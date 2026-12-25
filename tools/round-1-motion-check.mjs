import { withBrowser } from './browser.mjs';
await withBrowser(async (b) => {
  for (const [name, width, height] of [['desktop', 1920, 1080], ['phone', 390, 844]]) {
    const page = await b.newPage({ viewport: { width, height } });
    page.on('pageerror', (e) => console.log('ERR', e.message));
    await page.goto('http://localhost:4173/game-round-1.html'); await page.waitForFunction(() => window.game); await page.waitForTimeout(1200);
    const watch = (label, ids, gap, pick) => page.evaluate(([l, list, g, sel]) => new Promise((done) => {
      const go = performance.now(); const gaps = []; let last = go; let step = 0; let end = 0; let seen = 0; const old = new Map(); const left = [...list];
      (function look(now) {
        if (left.length && now - go >= (list.length - left.length) * g) window.game.act(left.shift());
        gaps.push(now - last); last = now; let moved = false;
        document.querySelectorAll(sel).forEach((n) => { const r = n.getBoundingClientRect(); const x = r.left + r.width / 2; const y = r.top + r.height / 2; const was = old.get(n); if (was) { const d = Math.hypot(x - was[0], y - was[1]); step = Math.max(step, d); if (d > 0.3) moved = true; } old.set(n, [x, y]); });
        if (moved) { end = now - go; seen += 1; }
        if (now - go < 1300 + list.length * g) requestAnimationFrame(look); else { gaps.splice(0, 2); done(`${l}: ${Math.round(end)} ms, ${seen} moving frames, biggest step ${step.toFixed(0)} px, slowest frame ${Math.max(...gaps).toFixed(1)} ms`); }
      })(go);
    }), [label, ids, gap, pick]);
    console.log(name, await watch('first card', ['show-next'], 0, '.card'));
    console.log(name, await watch('next card', ['show-next'], 0, '.card'));
    await page.evaluate(() => window.game.restart()); await page.waitForTimeout(300);
    console.log(name, await watch('quick presses', ['show-next', 'show-next', 'show-next', 'ready'], 200, '.card'));
    console.log(name, await watch('fly in', ['open-1'], 0, '.chosen'));
    await page.screenshot({ path: `.verify/2026-12-25-round-1-smooth/${name}-1.png` });
    for (const n of [2, 3]) { await page.evaluate((i) => { window.game.undo(); window.game.act(`open-${i}`); }, n); await page.waitForTimeout(1000); await page.screenshot({ path: `.verify/2026-12-25-round-1-smooth/${name}-${n}.png` }); }
    if (name === 'desktop') {
      await page.evaluate(() => { window.game.restart(); }); await page.evaluate(() => { window.game.act('show-next'); }); await page.waitForTimeout(1000); await page.evaluate(() => window.game.act('show-next'));
      for (const t of [250, 400, 550]) { await page.evaluate((ms) => document.getAnimations().forEach((a) => { if (a.effect.target.matches('.card')) { a.pause(); a.currentTime = ms; } }), t); await page.screenshot({ path: `.verify/2026-12-25-round-1-smooth/pass-${t}.png` }); }
    }
    await page.close();
  }
}, ['--enable-gpu', '--use-angle=gl-egl', '--ignore-gpu-blocklist']);
