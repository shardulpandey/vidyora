// Headless smoke test for Vidyora modules (dev only — not shipped).
// Usage: node _dev/smoke.cjs <route> [<route> ...] [--click] [--shot=dir] [--dark] [--mobile] [--school=dwk]
//   route examples: fees  fees/defaulters  "transport?route=dwk-r1"
//   --click  clicks every visible [data-act] / .tab / [data-ract] in the view (one at a time, closing overlays) and reports errors
//   --shot   writes <dir>/<route>.png full-page screenshots
// Each run uses a fresh, isolated browser profile (its own localStorage), so parallel runs never collide.
const path = require('path');
// Needs Playwright: `npm i -D playwright` (or point PLAYWRIGHT_PATH at an existing install).
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');

const args = process.argv.slice(2);
const routes = args.filter((a) => !a.startsWith('--'));
const flag = (n) => args.find((a) => a === '--' + n || a.startsWith('--' + n + '='));
const val = (n) => { const f = flag(n); return f && f.includes('=') ? f.split('=').slice(1).join('=') : null; };
const BASE = process.env.VIDYORA_URL || 'http://localhost:5173/'; // e.g. the published site

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({
    viewport: flag('mobile') ? { width: 390, height: 844 } : { width: 1440, height: 900 },
    colorScheme: flag('dark') ? 'dark' : 'light',
  });
  // headless Chromium crashes when SpeechRecognition starts — stub speech/mic so the typed/example fallback is exercised
  await ctx.addInitScript(() => {
    try { delete window.webkitSpeechRecognition; delete window.SpeechRecognition; } catch (e) {}
    window.webkitSpeechRecognition = undefined; window.SpeechRecognition = undefined;
    if (navigator.mediaDevices) navigator.mediaDevices.getUserMedia = () => Promise.reject(new Error('no mic in headless'));
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push('[pageerror] ' + (e.stack || e.message).split('\n').slice(0, 3).join(' | ')));
  page.on('console', (m) => { if (m.type() === 'error' && !/favicon|404|Failed to load resource/.test(m.text())) errors.push('[console] ' + m.text()); });
  page.on('dialog', (d) => d.dismiss().catch(() => {}));

  // A dropped script load leaves a module silently unregistered, so treat failed JS/CSS as fatal and retry the boot.
  let failedAssets = [];
  page.on('requestfailed', (q) => { if (/\.(js|css)(\?|$)/.test(q.url())) failedAssets.push(q.url().replace(BASE, '') + ' (' + ((q.failure() || {}).errorText || 'failed') + ')'); });
  for (let attempt = 1; ; attempt++) {
    failedAssets = [];
    await page.goto(BASE + '#/dashboard');
    await page.waitForFunction(() => window.V && document.querySelector('#view') && document.querySelector('#view').children.length > 0, null, { timeout: 30000 });
    if (!failedAssets.length) break;
    if (attempt >= 3) { errors.push('[load] assets failed after 3 tries: ' + failedAssets.join(', ')); break; }
    console.log(`  ! ${failedAssets.length} asset(s) failed to load, retrying boot (${attempt}/3)`);
    await page.evaluate(() => localStorage.clear()); await page.waitForTimeout(800 * attempt);
  }
  await page.evaluate(([dark, school]) => {
    if (dark) V.setTheme('dark');
    if (school) V.setSchool(school);
    window.speechSynthesis && (window.speechSynthesis.speak = () => {});
  }, [!!flag('dark'), val('school')]);

  const shotDir = val('shot');
  let total = 0;
  for (const r of routes.length ? routes : ['dashboard']) {
    const before = errors.length;
    // overlays opened late by the previous route (after an AI "thinking" delay) must not leak into this one
    const clean = () => page.evaluate(() => { document.querySelectorAll('#overlays > *, .menu, .pal, .voice').forEach((e) => e.remove()); document.body.classList.remove('nav-open'); });
    await clean();
    await page.evaluate((r) => { location.hash = '#/' + r; }, r);
    await page.waitForTimeout(900);
    await clean(); await page.evaluate(() => { const v = document.querySelector('#view'); if (v) v.scrollTop = 0; });
    const info = await page.evaluate(() => {
      const v = document.querySelector('#view');
      return { title: (v.querySelector('.ph-t') || {}).textContent || '(no .ph-t title)', len: v.innerText.length, acts: v.querySelectorAll('[data-act],[data-ract]').length, unknown: !!v.querySelector('.empty') && v.innerText.length < 300 };
    });
    console.log(`\n# ${r}\n  title: ${info.title.trim()} | text: ${info.len} chars | actionable: ${info.acts}`);
    if (shotDir) {
      const file = path.join(shotDir, r.replace(/[^a-z0-9-]+/gi, '_') + '.png');
      if (flag('tall')) { // #view scrolls internally, so grow the viewport to its content height for a full capture
        const vp = page.viewportSize(); const h = await page.evaluate(() => document.querySelector('#view').scrollHeight + 90);
        await page.setViewportSize({ width: vp.width, height: Math.min(Math.max(h, vp.height), 6000) }); await page.waitForTimeout(400);
        await page.screenshot({ path: file }); await page.setViewportSize(vp);
      } else await page.screenshot({ path: file });
    }

    if (flag('click')) {
      const tag = () => page.evaluate(() => {
        const v = document.querySelector('#view');
        const els = [...v.querySelectorAll('[data-act],[data-ract],.tab')].filter((e) => e.offsetParent !== null);
        els.forEach((e, i) => e.setAttribute('data-smoke', i));
        return els.length;
      });
      const n = await tag();
      let clicked = 0;
      for (let i = 0; i < Math.min(n, 120); i++) {
        // views re-render after most actions, so tag again before every click (order is stable per render)
        const cur = await page.evaluate(() => location.hash);
        if (cur !== '#/' + r) { await page.evaluate((r) => { location.hash = '#/' + r; }, r); await page.waitForTimeout(450); }
        await tag();
        const sel = `#view [data-smoke="${i}"]`;
        const label = await page.evaluate((s) => { const e = document.querySelector(s); return e ? (e.dataset.act || e.dataset.ract || 'tab') + ':' + (e.innerText || e.title || e.getAttribute('aria-label') || '').trim().replace(/\s+/g, ' ').slice(0, 30) : null; }, sel);
        if (!label) continue;
        const eb = errors.length;
        try { await page.click(sel, { timeout: 1500 }); clicked++; } catch (e) { continue; }
        await page.waitForTimeout(300);
        await page.evaluate(() => {
          document.querySelectorAll('#overlays > *, .menu, .pal, .voice').forEach((o) => o.remove());
          if (window.V && V.ai && V.ai.close) V.ai.close();
        });
        if (errors.length > eb) console.log(`  ✗ click ${label} → ${errors.slice(eb).join(' || ')}`);
      }
      console.log(`  clicked ${clicked}/${n} controls`);
    }
    const errs = errors.slice(before);
    total += errs.length;
    console.log(errs.length ? errs.map((e) => '  ✗ ' + e).join('\n') : '  ✓ no errors');
  }
  const size = await page.evaluate(() => (localStorage.getItem('vidyora.z') || '').length);
  console.log(`\nstate size (gzip+b64): ${(size / 1024).toFixed(0)} KB · errors: ${total}`);
  await browser.close();
  process.exit(total ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
