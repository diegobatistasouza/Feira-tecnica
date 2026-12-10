/* sonda: a calibração sai da tela sozinha quando o tempo acaba?
   Roda duas vezes: sem câmera nenhuma e com uma câmera falsa do próprio
   Chromium (--use-fake-device-for-media-stream), que é o caminho de quem
   tem webcam mas não faz a sequência de gestos.
   Uso: NODE_PATH=... node tools/_cal.cjs [designs/05-swiss-lab.html] */
const path = require('path');
const { chromium } = require('playwright');

const alvo = process.argv[2] || 'designs/05-swiss-lab.html';
const URL = /^https?:/.test(alvo) ? alvo : 'file:///' + path.resolve(alvo).split(path.sep).join('/');

async function tentar(rotulo, args) {
  const b = await chromium.launch(args ? { args } : {});
  const p = await b.newPage({ viewport: { width: 1920, height: 1080 } });
  const erros = [];
  p.on('pageerror', e => erros.push(e.message));
  await p.goto(URL, { waitUntil: 'load' });
  await p.waitForTimeout(600);
  await p.evaluate(() => window.SWISSLAB.irPara('calibracao'));
  const t0 = Date.now();
  let tela = 'calibracao';
  for (let i = 0; i < 34; i++) {
    await p.waitForTimeout(500);
    tela = await p.evaluate(() => document.getElementById('stage').getAttribute('data-tela'));
    if (tela !== 'calibracao') break;
  }
  const dt = ((Date.now() - t0) / 1000).toFixed(1);
  const selo = await p.evaluate(() => (document.querySelector('#cal-selo') || {}).textContent || '');
  console.log(rotulo);
  console.log('  selo no fim: "' + selo + '"');
  console.log(tela === 'calibracao'
    ? '  FALHOU: presa na calibração depois de 17 s'
    : '  OK: chegou em "' + tela + '" em ' + dt + ' s');
  if (erros.length) console.log('  erros: ' + erros.slice(0, 3).join(' | '));
  await b.close();
}

/* o caminho feliz: a webcam liga e o visitante faz os três gestos.
   Como a câmera falsa não tem mãos, os quadros são injetados à mão no
   mesmo evento que o rastreador usa — é o que desenharMao() consome. */
async function comGestos() {
  const b = await chromium.launch({ args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] });
  const p = await b.newPage({ viewport: { width: 1920, height: 1080 } });
  await p.goto(URL, { waitUntil: 'load' });
  await p.waitForTimeout(600);
  await p.evaluate(() => window.SWISSLAB.irPara('calibracao'));
  await p.waitForTimeout(2500);
  await p.evaluate(() => {
    const pts = Array.from({ length: 21 }, () => ({ x: 0.5, y: 0.5, z: 0 }));
    const q = (pinca) => window.ENTRADA.emit('quadro', { maos: [pts], pinca: pinca, dedos: 5 });
    q(0.90);   // mão aberta  -> passo 1
    q(0.10);   // pinça       -> passo 2
    q(0.90);   // soltou      -> passo 3
  });
  const passos = await p.evaluate(() => document.querySelectorAll('#cal-passos .cp.done').length);
  let tela = 'calibracao';
  for (let i = 0; i < 34; i++) {
    await p.waitForTimeout(500);
    tela = await p.evaluate(() => document.getElementById('stage').getAttribute('data-tela'));
    if (tela !== 'calibracao') break;
  }
  console.log('COM CÂMERA E OS TRÊS GESTOS');
  console.log('  passos marcados: ' + passos + '/3');
  console.log(tela === 'modos' ? '  OK: chegou em "modos"' : '  FALHOU: parou em "' + tela + '"');
  await b.close();
}

(async () => {
  await tentar('SEM CÂMERA (webcam indisponível)', null);
  await tentar('COM CÂMERA FALSA (webcam liga, ninguém faz os gestos)',
    ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream']);
  if (/^https?:/.test(alvo)) await comGestos();
})();
