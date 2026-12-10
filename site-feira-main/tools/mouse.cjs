/* ============================================================
   MOUSE — dá para montar o PC inteiro só com o mouse?

   O tools/encaixe.cjs prova que o vão aceita o soltar, mas pega a peça
   chamando SWISSLAB.escolherNivel() na mão. Esta sonda não usa nada da API
   para jogar: clica no índice, clica no preço, clica no gabinete — o caminho
   inteiro de uma pessoa de verdade. É o que responde "a jogabilidade com
   mouse está ruim?" com um número em vez de uma opinião.

   Uso: NODE_PATH=... node tools/mouse.cjs [url] [modo]
   ============================================================ */
const { chromium } = require('playwright');

const URL = process.argv[2] || 'http://localhost:8080/05-swiss-lab.html';
const MODO = process.argv[3] || 'guiada';
const PAUSA = 160;   // deixa o laço de animação reagir entre os cliques

(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1920, height: 1080 } });
  const erros = [];
  p.on('pageerror', e => erros.push(e.message));
  await p.goto(URL, { waitUntil: 'load' });
  await p.waitForFunction(() => document.title === 'SWISS LAB — pronto');
  await p.waitForTimeout(300);

  /* centro do primeiro elemento que casa, em coordenadas de viewport */
  async function centro(sel) {
    return p.evaluate((s) => {
      const e = document.querySelector(s);
      if (!e) return null;
      const r = e.getBoundingClientRect();
      if (!r.width || !r.height) return null;
      return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) };
    }, sel);
  }
  async function clicar(pt) {
    if (!pt) return false;
    await p.mouse.move(pt.x, pt.y);
    await p.mouse.down(); await p.mouse.up();
    await p.waitForTimeout(PAUSA);
    return true;
  }

  /* começa pelo caminho do visitante: escolhe o modo na tela de modos */
  await p.evaluate(() => window.SWISSLAB.irPara('modos'));
  await p.waitForTimeout(200);
  const clicouModo = await clicar(await centro('[data-alvo="modo"][data-id="' + MODO + '"]'));
  await clicar(await centro('#bt-comecar'));
  await p.waitForTimeout(300);

  console.log('url  ' + URL + '\nmodo ' + MODO);
  console.log('chegou à montagem: ' + (await p.evaluate(() => window.SWISSLAB.S.tela === 'montagem')));
  console.log('clique no modo pegou: ' + clicouModo + '\n');

  const ordem = await p.evaluate(() => window.SWISSLAB.cat.ORDEM);
  let ok = 0;

  for (const id of ordem) {
    /* 1. a peça no índice */
    if (!await clicar(await centro('#idx-rows [data-id="' + id + '"]'))) {
      console.log('  ' + id.padEnd(13) + 'FALHOU — sem linha no índice'); continue;
    }
    /* 2. o nível na ficha */
    if (!await clicar(await centro('#prices [data-id="' + id + '"][data-n="2"]'))) {
      console.log('  ' + id.padEnd(13) + 'FALHOU — sem linha de preço'); continue;
    }
    const naMao = await p.evaluate(() => !!window.SWISSLAB.S.preso);

    /* 3. solta no gabinete — num ponto qualquer da caixa, como quem aponta */
    const alvo = await p.evaluate((id) => {
      const c = document.getElementById('case3d');
      const r = c.getBoundingClientRect();
      const el = document.querySelector('#case3d [data-alvo="slot"][data-slot="' + id + '"]');
      const q = el && el.getBoundingClientRect();
      return q && q.width ? { x: Math.round(q.left + q.width / 2), y: Math.round(q.top + q.height / 2) }
                          : { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) };
    }, id);
    await clicar(alvo);

    const dentro = await p.evaluate(i => {
      const v = window.SWISSLAB.S.pc[i];
      return v !== null && v !== undefined;
    }, id);
    if (dentro) ok++;
    console.log('  ' + id.padEnd(13) + (dentro ? 'montou' : 'NÃO montou') +
      '   (na mão: ' + naMao + ')');
  }

  const fim = await p.evaluate(() => window.SWISSLAB.S.tela);
  console.log('\n' + ok + '/' + ordem.length + ' peças montadas só com cliques');
  console.log('tela final depois da nona peça: ' + fim);
  console.log('erros: ' + (await p.evaluate(() => window.SWISSLAB.S.erros)));
  if (erros.length) console.log('erros de console: ' + erros.slice(0, 3).join(' | '));
  await b.close();
  process.exit(ok === ordem.length ? 0 : 1);
})();
