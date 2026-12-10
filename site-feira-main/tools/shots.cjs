// Renderiza cada design em 1920x1080 e audita console + requisicoes de rede.
const { chromium } = require('playwright');
const fs = require('fs');

const DIR = 'C:/Users/Danilo/Desktop/site/designs/';
const SHOTS = DIR + 'renders/';
const files = process.argv.slice(2).length
  ? process.argv.slice(2)
  : ['05-swiss-lab'];

fs.mkdirSync(SHOTS, { recursive: true });

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({
    viewport: { width: 1920, height: 1080 },
    deviceScaleFactor: 1,
  });

  let consoleErrs = [];
  let external = [];
  page.on('console', (m) => { if (m.type() === 'error') consoleErrs.push(m.text()); });
  page.on('pageerror', (e) => consoleErrs.push('PAGEERROR: ' + e.message));
  page.on('request', (r) => { if (!r.url().startsWith('file:') && !r.url().startsWith('data:')) external.push(r.url()); });

  for (const f of files) {
    consoleErrs = [];
    external = [];
    try {
      await page.goto('file:///' + DIR + f + '.html', { waitUntil: 'load', timeout: 20000 });
    } catch (e) {
      console.log(f.padEnd(20), 'FALHOU AO CARREGAR:', e.message.slice(0, 120));
      continue;
    }
    await page.waitForTimeout(1500);

    // Mede o palco e a legibilidade
    const probe = await page.evaluate(() => {
      const st = document.getElementById('stage');
      const r = st ? st.getBoundingClientRect() : null;
      const small = [];
      document.querySelectorAll('p,span,div,li,td,th,button,a,label,small').forEach((el) => {
        if (!el.children.length && el.textContent.trim().length > 3) {
          const fs = parseFloat(getComputedStyle(el).fontSize);
          if (fs && fs < 16) small.push(el.textContent.trim().slice(0, 28) + ' @' + fs + 'px');
        }
      });
      const uniq = [...new Set(small)];
      return {
        stage: r ? `${Math.round(r.width)}x${Math.round(r.height)}` : 'sem #stage',
        docScrollH: document.documentElement.scrollHeight,
        tinyCount: small.length,
        tinySample: uniq.slice(0, 6),
      };
    });

    await page.screenshot({ path: SHOTS + f + '.png' });
    console.log(
      f.padEnd(20),
      '| palco:', probe.stage,
      '| doc:', probe.docScrollH + 'px',
      '| textos <16px:', probe.tinyCount,
      '| rede externa:', external.length ? external.slice(0, 3) : 'nenhuma',
      '| erros:', consoleErrs.length ? consoleErrs.slice(0, 2) : 0
    );
    if (probe.tinySample.length) console.log(' '.repeat(20), '   ex:', probe.tinySample.join(' / '));
  }

  await browser.close();
})();
