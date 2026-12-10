/* ============================================================
   CASO — fotografia só o gabinete, em dobro de resolução.
   É a lupa para conferir o desenho: alinhamento das peças, volume,
   cores dos vãos. Uso: node tools/caso.cjs [nivel] [peca]
   ============================================================ */
const path = require('path');
const { chromium } = require('playwright');

const URL = 'file:///' + path.resolve('designs/05-swiss-lab.html').replace(/\\/g, '/');
const SO = process.argv[2] || 'cheio';

(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 2 });
  const erros = [];
  p.on('pageerror', e => erros.push(e.message));
  await p.goto(URL, { waitUntil: 'load' });
  await p.waitForFunction(() => document.title === 'SWISS LAB — pronto');
  await p.evaluate(() => {
    const L = window.SWISSLAB;
    L.irPara('modos'); L.ativar({ dataset: { alvo: 'modo', id: 'guiada' } }); L.comecar();
  });
  await p.waitForTimeout(300);

  if (SO === 'cheio') {
    await p.evaluate(() => {
      const L = window.SWISSLAB;
      const N = { gabinete: 1, placamae: 1, processador: 2, cooler: 2, ram: 2, ssd: 1, gpu: 2, fonte: 2, cabos: 1 };
      Object.keys(N).forEach(i => { L.focar(i); L.escolherNivel(i, N[i]); L.encaixar(i); });
    });
  } else if (SO === 'agua') {
    await p.evaluate(() => {
      const L = window.SWISSLAB;
      const N = { gabinete: 3, placamae: 3, processador: 3, cooler: 3, ram: 3, ssd: 3, gpu: 3, fonte: 3, cabos: 3 };
      Object.keys(N).forEach(i => { L.focar(i); L.escolherNivel(i, N[i]); L.encaixar(i); });
    });
  } else if (SO === 'parcial') {
    await p.evaluate(() => {
      const L = window.SWISSLAB, N = { gabinete: 1, placamae: 1, processador: 1, cooler: 1 };
      Object.keys(N).forEach(i => { L.focar(i); L.escolherNivel(i, N[i]); L.encaixar(i); });
      L.focar('ram');
    });
  } else if (SO === 'vazio') {
    await p.evaluate(() => { const L = window.SWISSLAB; L.focar('gabinete'); });
  }
  await p.waitForTimeout(450);

  const r = await p.evaluate(() => {
    const b = document.getElementById('case3d').parentElement.getBoundingClientRect();
    return { x: b.x, y: b.y, w: b.width, h: b.height };
  });
  await p.screenshot({
    path: path.join('designs', 'renders', '_caso-' + SO + '.png'),
    clip: { x: r.x, y: r.y, width: r.w, height: r.h }
  });
  console.log(SO + '  ' + Math.round(r.w) + '×' + Math.round(r.h) + ' em ' + Math.round(r.x) + ',' + Math.round(r.y));

  const dentro = await p.evaluate(() => {
    const v = document.querySelector('.instaladas');
    if (!v) return '(sem .instaladas)';
    return Array.from(v.children).map(e => {
      const s = getComputedStyle(e);
      return e.className + ' [' + s.left + ' ' + s.top + ' ' + s.width + 'x' + s.height + ' z' + s.transform + ']';
    }).join('\n');
  });
  console.log('---\n' + dentro);
  const cheios = await p.evaluate(() => Array.from(document.querySelectorAll('#case3d .slot.cheio'))
    .map(e => (e.dataset.slot || e.className) + ':' + e.className).join('  '));
  console.log('cheios: ' + cheios);
  if (erros.length) console.log('erros: ' + erros.slice(0, 3).join(' | '));
  await b.close();
})();
