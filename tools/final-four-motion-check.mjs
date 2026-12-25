import { withBrowser } from './browser.mjs';
await withBrowser(async (browser) => {
  for (const [name, width, height] of [['desktop', 1920, 1080], ['phone', 390, 844]]) {
    const page = await browser.newPage({ viewport: { width, height } });
    page.on('pageerror', (e) => console.log('ERR', e.message));
    await page.goto('http://localhost:4173/game-round-3.html');
    await page.waitForFunction(() => window.game);
    for (const id of ['topic-2', 'question', 'next']) await page.evaluate((v) => window.game.act(v), id);
    await page.waitForTimeout(1300);
    const watch = (label, presses, gap) => page.evaluate(([l, n, g]) => new Promise((done) => {
      const go = performance.now(); let left = n; let last = go; const gaps = []; let jump = 0; let still = 0; let end = 0; const old = new Map();
      (function look(now) {
        if (left && now - go >= (n - left) * g) { window.game.act('next'); left -= 1; }
        gaps.push(now - last); last = now;
        let moved = false;
        document.querySelectorAll('.spot').forEach((s) => { const b = s.getBoundingClientRect(); const x = b.left + b.width / 2; const y = b.top + b.height / 2; const was = old.get(s); if (was) { const d = Math.hypot(x - was[0], y - was[1]); jump = Math.max(jump, d); if (d > 0.2) moved = true; } old.set(s, [x, y]); });
        if (moved) end = now - go; else if (!end || now - go < end + 700) still += 1;
        if (now - go < 1800 + n * g) requestAnimationFrame(look);
        else { gaps.splice(0, 2); gaps.sort((a, b) => a - b); done(`${l}: move over at ${Math.round(end)} ms, biggest step ${jump.toFixed(0)} px, frame middle ${gaps[gaps.length >> 1].toFixed(1)} ms, slowest ${gaps.at(-1).toFixed(1)} ms, over 25 ms: ${gaps.filter((v) => v > 25).length}, boxes left ${document.querySelectorAll('.spot').length}, step ${window.game.state.phase} ${window.game.state.step}`); }
      })(go);
    }), [label, presses, gap]);
    console.log(name, await watch('one press', 1, 0));
    console.log(name, await watch('three quick presses', 3, 200));
    console.log(name, await watch('last choice', 1, 0));
    console.log(name, await watch('to the board', 1, 0));
    await page.close();
  }
}, ['--enable-gpu', '--use-angle=gl-egl', '--ignore-gpu-blocklist']);
