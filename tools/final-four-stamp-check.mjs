import { withBrowser } from './browser.mjs';
await withBrowser(async (b) => {
  await Promise.all([['desktop', 1280, 720], ['phone', 390, 844]].map(async ([name, width, height]) => {
    const page = await (await b.newContext({ viewport: { width, height } })).newPage();
    page.on('pageerror', (e) => console.log('ERR', e.message));
    await page.goto('http://localhost:4173/game-round-3.html'); await page.waitForFunction(() => window.game);
    const act = (id) => page.evaluate((v) => window.game.act(v), id);
    const words = () => page.evaluate(() => [...document.querySelectorAll('.grid .words')].map((w) => Math.round(w.getBoundingClientRect().top * 10)).join());
    for (const id of ['topic-1', 'question', ...Array(7).fill('next')]) await act(id);
    for (const [round, count] of [['six', 6], ['bonus', 4]]) {
      await page.waitForTimeout(1300);
      for (const id of round === 'six' ? ['pick-1', 'pick-3', 'pick-4', 'pick-5'] : ['pick-1']) await act(id); await act('open'); const before = await words();
      await act('show-0');
      await page.waitForTimeout(500); await page.screenshot({ path: `.verify/2026-12-25-final-four-stamps/${name}-${round}-one.png` });
      for (let i = 1; i < count; i++) await act(`show-${i}`);
      await page.waitForTimeout(600); await page.screenshot({ path: `.verify/2026-12-25-final-four-stamps/${name}-${round}.png` });
      console.log(name, round, 'text moved:', before !== await words(), 'size vs box:', await page.evaluate(() => [...document.querySelectorAll('.stamp')].slice(0, 6).map((s) => { const a = s.getBoundingClientRect(); const c = s.parentElement.getBoundingClientRect(); const u = Math.min(innerWidth / 100, innerHeight / 56.25); return `${s.textContent} ${(s.offsetWidth * 1.14 / u).toFixed(1)} wide, off centre ${Math.hypot(a.left + a.right - c.left - c.right, a.top + a.bottom - c.top - c.bottom).toFixed(1)}`; }).join(', ')));
      if (round === 'six') await act('bonus');
    }
  }));
}, ['--enable-gpu', '--use-angle=gl-egl', '--ignore-gpu-blocklist']);
