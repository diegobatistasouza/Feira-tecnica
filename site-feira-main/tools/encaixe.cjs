/* ============================================================
   ENCAIXE — a peça entra no gabinete APONTANDO?

   O aceite comum chama SWISSLAB.encaixar(id) direto e por isso nunca passa
   pelo elementFromPoint: dá verde mesmo quando o vão não existe como alvo.
   Esta sonda faz o caminho do visitante — varre o gabinete, pergunta ao
   navegador o que há debaixo de cada ponto e solta a peça ali com mouse.

   Um ponto de borda não serve: a 2 px dele o alvo já é outro. Por isso a
   varredura só aceita pontos cuja vizinhança inteira pertence ao mesmo vão
   — o miolo, que é onde uma pessoa realmente aponta.

   Uso: NODE_PATH=... node tools/encaixe.cjs [url] [modo] [zoom]
   O zoom importa: no mínimo (0.55) o gabinete encolhe para ~40 % e o vão
   dos cabos fica com uns 9 px de altura — o caso em que a mira fica cruel.
   ============================================================ */
const { chromium } = require('playwright');

const URL = process.argv[2] || 'http://localhost:8080/05-swiss-lab.html';
const MODO = process.argv[3] || 'guiada';
const ZOOM = process.argv[4] ? parseFloat(process.argv[4]) : null;
const PASSO = 3;

/* varre a caixa do gabinete e devolve, por vão, o ponto mais "sólido" */
function VARRER(passo) {
  const r = document.getElementById('case3d').getBoundingClientRect();
  const grade = new Map(), pts = [];
  for (let y = Math.ceil(r.top); y < r.bottom; y += passo) {
    for (let x = Math.ceil(r.left); x < r.right; x += passo) {
      const e = document.elementFromPoint(x, y);
      if (!e || !e.closest) continue;
      const a = e.closest('[data-alvo="slot"]');
      if (!a) continue;
      grade.set(x + ',' + y, a.dataset.slot);
      pts.push({ x, y, slot: a.dataset.slot });
    }
  }
  const bons = {}, area = {};
  pts.forEach(function (p) {
    area[p.slot] = (area[p.slot] || 0) + 1;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (grade.get((p.x + dx * passo) + ',' + (p.y + dy * passo)) !== p.slot) return;
    }
    (bons[p.slot] = bons[p.slot] || []).push(p);
  });
  /* O centro do miolo, não o primeiro ponto sólido. A varredura desce em y, e
     o primeiro sólido é sempre a borda de cima do vão — a alguns pixels do
     limite, onde qualquer reflow do palco (a legenda mudando de tamanho, por
     exemplo) já joga o ponto para fora. Uma pessoa mira no meio. */
  const solido = {};
  Object.keys(bons).forEach(function (s) {
    const l = bons[s];
    l.sort(function (a, b) { return (a.x + a.y) - (b.x + b.y); });
    solido[s] = l[Math.floor(l.length / 2)];
  });
  return { solido, area };
}

(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1920, height: 1080 } });  // fit.s = 1
  const erros = [];
  p.on('pageerror', e => erros.push(e.message));
  await p.goto(URL, { waitUntil: 'load' });
  await p.waitForFunction(() => document.title === 'SWISS LAB — pronto', { timeout: 15000 });

  await p.evaluate((modo) => {
    const L = window.SWISSLAB;
    L.irPara('modos');
    L.ativar({ dataset: { alvo: 'modo', id: modo } });
    L.comecar();
  }, MODO);
  await p.waitForTimeout(500);

  console.log('url  ' + URL);
  console.log('modo ' + MODO + (ZOOM ? '   zoom ' + ZOOM : '') + '\n');

  /* zoomPara é o mesmo caminho do gesto de duas mãos: escreve S.zoom E chama
     aplicarGiro(), que é quem põe a escala no transform. */
  if (ZOOM) {
    await p.evaluate((z) => { window.SWISSLAB.zoomPara(z); }, ZOOM);
    await p.waitForTimeout(300);
    const caixa = await p.evaluate(() => {
      const r = document.getElementById('case3d').getBoundingClientRect();
      const c = document.querySelector('[data-alvo="slot"][data-slot="cabos"]');
      const rc = c ? c.getBoundingClientRect() : null;
      return { caso: Math.round(r.width) + '×' + Math.round(r.height),
        cabos: rc ? Math.round(rc.width) + '×' + Math.round(rc.height) : '—' };
    });
    console.log('gabinete na tela: ' + caixa.caso + '   vão dos cabos: ' + caixa.cabos + '\n');
  }

  const ids = await p.evaluate(() => window.SWISSLAB.cat.ORDEM);

  console.log('vãos alcançáveis apontando (varredura de ' + PASSO + ' em ' + PASSO + ' px):');
  const v0 = await p.evaluate(VARRER, PASSO);
  ids.forEach(id => {
    const n = v0.area[id] || 0;
    console.log('  ' + id.padEnd(13) + (v0.solido[id] ? 'OK  ' + String(n).padStart(4) + ' pontos' : 'SEM ALVO — nenhum ponto do gabinete resolve para este vão'));
  });
  console.log('');

  /* A varredura acima é do gabinete VAZIO, e num gabinete vazio o miolo é do
     gabinete: os vãos internos só viram alvo depois que a placa-mãe entra.
     Então o caminho de verdade é progressivo — pega a peça, varre de novo,
     solta no miolo do vão que acabou de aparecer. */
  let ok = 0;
  for (const id of ids) {
    const v = await p.evaluate(VARRER, PASSO);
    const alvo = v.solido[id];
    if (!alvo) { console.log('  ' + id.padEnd(13) + 'FALHOU — não há onde apontar'); continue; }

    await p.evaluate((id) => { window.SWISSLAB.focar(id); window.SWISSLAB.escolherNivel(id, 2); }, id);
    await p.mouse.move(alvo.x, alvo.y);
    await p.mouse.down();
    await p.mouse.up();
    await p.waitForTimeout(140);

    const dentro = await p.evaluate((id) => {
      const x = window.SWISSLAB.S.pc[id];
      return x !== null && x !== undefined;
    }, id);
    if (dentro) ok++;
    console.log('  ' + id.padEnd(13) + (dentro ? 'encaixou' : 'NÃO encaixou') + '   (miolo apontado: ' + alvo.x + ',' + alvo.y + ')');
  }

  console.log('\n' + ok + '/' + ids.length + ' peças encaixam apontando');
  if (erros.length) console.log('erros de console: ' + erros.slice(0, 4).join(' | '));
  await b.close();
  process.exit(ok === ids.length ? 0 : 1);
})();
