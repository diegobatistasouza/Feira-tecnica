/* sonda: imprime as caixas de uma tela em coordenadas do PALCO (não da tela).
   Uso: node tools/_caixas.cjs designs/05-swiss-lab.html modos [filtro]
   O navegador é aberto no tamanho exato do palco, então escala = 1. */
const path = require('path');
const { chromium } = require('playwright');

const alvo = process.argv[2] || 'designs/05-swiss-lab.html';
const tela = process.argv[3] || 'atracao';
const filtro = process.argv[4] || '';

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  await page.goto('file:///' + path.resolve(alvo).replace(/\\/g, '/'), { waitUntil: 'load' });
  await page.waitForTimeout(400);

  const P = await page.evaluate(() => {
    const st = document.getElementById('stage');
    return { w: st.offsetWidth, h: st.offsetHeight };
  });
  await page.setViewportSize({ width: P.w, height: P.h });
  await page.waitForTimeout(300);

  const ir = {
    atracao: () => window.SWISSLAB.irPara('atracao'),
    calibracao: () => window.SWISSLAB.irPara('calibracao'),
    modos: () => window.SWISSLAB.irPara('modos'),
    professor: () => window.SWISSLAB.irPara('professor'),
    resultado: () => window.SWISSLAB.irParaBoot(),
    montagem: () => {
      const L = window.SWISSLAB;
      L.ativar({ dataset: { alvo: 'modo', id: 'guiada' } });
      L.comecar();
      ['gabinete', 'placamae', 'processador', 'cooler'].forEach(i => {
        L.focar(i); L.escolherNivel(i, 2); L.encaixar(i);
      });
      L.focar('ram');
    }
  }[tela];
  await page.evaluate(ir || (() => {}));
  if (tela === 'resultado') await page.waitForTimeout(9000);
  else await page.waitForTimeout(600);

  const r = await page.evaluate((filtro) => {
    const out = [];
    document.querySelectorAll('#stage *').forEach(el => {
      const cs = getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden') return;
      if (el.closest('[hidden]')) return;
      const t = (el.textContent || '').trim();
      if (!t && cs.borderTopWidth === '0px') return;
      if (el.querySelector('*') && !/flex|grid/.test(cs.display)) return;
      const r = el.getBoundingClientRect();
      if (r.width < 2 || r.height < 2) return;
      const nome = ((el.id ? '#' + el.id : '') + '.' + String(el.className || '')).slice(0, 44);
      if (filtro && nome.indexOf(filtro) < 0 && t.indexOf(filtro) < 0) return;
      out.push({ nome, x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height), t: t.slice(0, 40) });
    });
    out.sort((a, b) => a.y - b.y || a.x - b.x);
    return out;
  }, filtro);

  console.log('palco ' + P.w + 'x' + P.h + '   tela ' + tela + (filtro ? '   filtro "' + filtro + '"' : ''));
  r.forEach(o => console.log(
    String(o.y).padStart(5) + ' ' + String(o.y + o.h).padStart(5) + '  ' +
    String(o.x).padStart(5) + '..' + String(o.x + o.w).padEnd(5) + '  ' +
    o.nome.padEnd(46) + ' "' + o.t + '"'));
  await browser.close();
})();
