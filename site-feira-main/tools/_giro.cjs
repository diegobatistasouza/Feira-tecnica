/* ============================================================
   GIRO E VÃO DO COOLER — confere no navegador o que mudou nos
   gestos. Não é o aceite (esse é tools/aceite.cjs): é a lupa de
   duas mudanças específicas:

     1. o vão do cooler existe, acende e recebe a peça — e não
        rouba o encaixe do processador, que fica embaixo dele;
     2. o giro tem dois eixos, sai do deslocamento da mão desde o
        começo do gesto e respeita os limites.

   Uso: NODE_PATH=".../node_modules" node tools/_giro.cjs
   ============================================================ */
const path = require('path');
const { chromium } = require('playwright');

const URL = 'file:///' + path.resolve('lab/shell.html').replace(/\\/g, '/');
const so = [];
function ok(nome, cond, extra) { so.push([cond ? 'OK  ' : 'FALHA', nome, extra || '']); }

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  const erros = [];
  page.on('console', m => { if (m.type() === 'error') erros.push(m.text()); });
  page.on('pageerror', e => erros.push('PAGEERROR: ' + e.message));
  await page.goto(URL, { waitUntil: 'load' });
  await page.waitForFunction(() => document.title === 'SWISS LAB — pronto');
  await page.evaluate(() => {
    const L = window.SWISSLAB;
    L.irPara('modos'); L.ativar({ dataset: { alvo: 'modo', id: 'guiada' } }); L.comecar();
  });
  await page.waitForTimeout(200);

  /* ---------- 1. o vão do cooler ---------- */
  ok('o vão do cooler existe no gabinete',
    await page.locator('#case3d .cooler').count() === 1);

  // gabinete e placa-mãe primeiro: sem chapa e sem placa não há miolo.
  await page.evaluate(() => {
    const L = window.SWISSLAB;
    ['gabinete', 'placamae'].forEach(i => { L.focar(i); L.escolherNivel(i, 1); L.encaixar(i); });
  });

  // de mão vazia, o vão do cooler não pode pegar o ponteiro: ele cobre o
  // processador e roubaria o encaixe de quem está com a CPU na mão.
  const vazio = await page.evaluate(() => {
    const e = document.querySelector('#case3d .cooler');
    return getComputedStyle(e).pointerEvents;
  });
  ok('com a mão vazia o vão do cooler é transparente ao ponteiro', vazio === 'none', vazio);

  await page.evaluate(() => { const L = window.SWISSLAB; L.focar('processador'); L.escolherNivel('processador', 1); });
  const comCpu = await page.evaluate(() => {
    const e = document.querySelector('#case3d .cooler');
    return getComputedStyle(e).pointerEvents;
  });
  ok('com o processador na mão o vão do cooler continua transparente', comCpu === 'none', comCpu);

  // e o ponteiro, na altura do cooler, tem de achar o ENCAIXE DO PROCESSADOR
  const alvoCpu = await page.evaluate(() => {
    const r = document.querySelector('#case3d .cooler').getBoundingClientRect();
    const e = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
    return (e && e.closest('[data-slot]') || {}).dataset;
  });
  ok('apontando para o quadrado com a CPU na mão, o alvo é o processador',
    !!alvoCpu && alvoCpu.slot === 'processador', JSON.stringify(alvoCpu));

  // agora o cooler na mão: o vão acorda, acende e recebe. O processador
  // precisa estar no lugar antes: no modo guiado o cooler vem depois dele.
  await page.evaluate(() => {
    const L = window.SWISSLAB;
    L.focar('processador'); L.escolherNivel('processador', 1); L.encaixar('processador');
    L.focar('cooler'); L.escolherNivel('cooler', 1);
  });
  const comCooler = await page.evaluate(() => {
    const e = document.querySelector('#case3d .cooler');
    return { pe: getComputedStyle(e).pointerEvents, alvo: e.classList.contains('alvo') };
  });
  ok('com o cooler na mão o vão acorda', comCooler.pe === 'auto', JSON.stringify(comCooler));
  ok('com o cooler na mão o vão acende como alvo', comCooler.alvo === true);

  const alvoCooler = await page.evaluate(() => {
    const r = document.querySelector('#case3d .cooler').getBoundingClientRect();
    const e = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
    return (e && e.closest('[data-slot]') || {}).dataset;
  });
  ok('apontando para o mesmo quadrado com o cooler na mão, o alvo é o cooler',
    !!alvoCooler && alvoCooler.slot === 'cooler', JSON.stringify(alvoCooler));

  // soltar de verdade, com o ponteiro do navegador, sobre o quadrado
  const r = await page.evaluate(() => {
    const b = document.querySelector('#case3d .cooler').getBoundingClientRect();
    return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
  });
  await page.mouse.click(r.x, r.y);
  await page.waitForTimeout(250);
  const instalado = await page.evaluate(() => {
    const L = window.SWISSLAB;
    const e = document.querySelector('#case3d .cooler');
    return { pc: L.S.pc.cooler, cheio: e.classList.contains('cheio'), ok: e.classList.contains('ok') };
  });
  ok('clicar no vão do cooler instala o cooler',
    instalado.pc !== null && instalado.pc !== undefined && instalado.cheio, JSON.stringify(instalado));
  ok('o vão do cooler fica marcado como certo', instalado.ok === true);

  // depois de instalado, o vão não pode mais roubar o ponteiro do processador
  await page.evaluate(() => { const L = window.SWISSLAB; L.focar('processador'); L.escolherNivel('processador', 1); });
  const depois = await page.evaluate(() => {
    const r = document.querySelector('#case3d .cooler').getBoundingClientRect();
    const e = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
    return { pe: getComputedStyle(document.querySelector('#case3d .cooler')).pointerEvents,
             alvo: ((e && e.closest('[data-slot]')) || {}).dataset && ((e.closest('[data-slot]')).dataset.slot) };
  });
  ok('cooler instalado, o ponteiro volta a achar o processador',
    depois.pe === 'none' && depois.alvo === 'processador', JSON.stringify(depois));

  /* ---------- 2. o giro ---------- */
  const giro = await page.evaluate(() => {
    const L = window.SWISSLAB, out = {};
    const tr = () => document.querySelector('#case3d').style.transform;

    out.inicial = { y: L.S.rotY, x: L.S.rotX };

    // teclado: um passo para cada lado, nos dois eixos (cada passo medido
    // sozinho, senão um anula o outro e o saldo zero esconde o resultado)
    const tecla = (key, shiftKey) => window.dispatchEvent(new KeyboardEvent('keydown', { key, shiftKey, bubbles: true }));
    let y0 = L.S.rotY, x0 = L.S.rotX;
    tecla('g'); out.g = L.S.rotY - y0;
    y0 = L.S.rotY;
    tecla('g', true); out.gShift = L.S.rotY - y0;
    tecla('i'); out.i = L.S.rotX - x0;
    x0 = L.S.rotX;
    tecla('i', true); out.iShift = L.S.rotX - x0;

    // mão: o gesto começa num ângulo, e a partir daí o deslocamento manda
    const antes = L.S.rotY;
    window.ENTRADA.emit('giro', { ativo: true });
    window.ENTRADA.emit('girar', { abs: 0.5, absY: 0 });
    out.meiaLargura = L.S.rotY - antes;
    window.ENTRADA.emit('girar', { abs: 1, absY: 0 });
    out.larguraCheia = L.S.rotY - antes;
    window.ENTRADA.emit('girar', { abs: 0, absY: 0 });
    out.voltou = Math.abs(L.S.rotY - antes) < 0.001;   // mão de volta = gabinete de volta
    window.ENTRADA.emit('giro', { ativo: false });

    // o gesto guarda o ângulo de partida: começar de novo não salta
    const meio = L.S.rotY;
    window.ENTRADA.emit('giro', { ativo: true });
    window.ENTRADA.emit('girar', { abs: 0, absY: 0 });
    out.semSalto = Math.abs(L.S.rotY - meio) < 0.001;

    // limites
    window.ENTRADA.emit('girar', { abs: 40, absY: -40 });
    out.maxY = L.S.rotY; out.minX = L.S.rotX;
    window.ENTRADA.emit('girar', { abs: -40, absY: 40 });
    out.minY = L.S.rotY; out.maxX = L.S.rotX;
    window.ENTRADA.emit('giro', { ativo: false });

    out.transform = tr().indexOf('rotateY') === 0;
    return out;
  });

  ok('teclado: G gira para a direita', giro.g === 12, 'passo ' + giro.g + '°');
  ok('teclado: Shift+G gira para a esquerda', giro.gShift === -12, 'passo ' + giro.gShift + '°');
  ok('teclado: I inclina', giro.i === 6, 'passo ' + giro.i + '°');
  ok('teclado: Shift+I inclina ao contrário', giro.iShift === -6, 'passo ' + giro.iShift + '°');
  ok('mão: meia largura gira menos que a largura inteira', giro.meiaLargura > 0 && giro.meiaLargura < giro.larguraCheia,
    giro.meiaLargura + '° / ' + giro.larguraCheia + '°');
  ok('mão: uma largura de mão vale o ganho do giro (90°)', Math.abs(giro.larguraCheia - 90) < 0.5, giro.larguraCheia + '°');
  ok('mão: mão de volta ao começo devolve o gabinete ao começo', giro.voltou);
  ok('mão: começar o gesto de novo não salta de posição', giro.semSalto);
  ok('o giro para no limite de um lado', Math.abs(giro.maxY - 118) < 0.001, giro.maxY + '°');
  ok('o giro para no limite do outro', Math.abs(giro.minY + 118) < 0.001, giro.minY + '°');
  ok('a inclinação para no limite de cima', Math.abs(giro.maxX - 48) < 0.001, giro.maxX + '°');
  ok('a inclinação para no limite de baixo', Math.abs(giro.minX + 24) < 0.001, giro.minX + '°');
  ok('o ângulo chega ao transform do gabinete', giro.transform === true);
  ok('a roda do mouse dá zoom na bancada', await page.evaluate(() => {
    const z0 = window.SWISSLAB.S.zoom;
    window.dispatchEvent(new WheelEvent('wheel', { deltaY: -200, bubbles: true }));
    return window.SWISSLAB.S.zoom > z0;
  }));

  ok('sem erro de console', erros.length === 0, erros.slice(0, 3).join(' | '));

  so.forEach(l => console.log(l[0] + '  ' + l[1] + (l[2] ? '   [' + l[2] + ']' : '')));
  const falhas = so.filter(l => l[0] === 'FALHA').length;
  console.log('\n' + (so.length - falhas) + '/' + so.length + (falhas ? '  — ' + falhas + ' FALHARAM' : ' passaram.'));
  await browser.close();
  process.exit(falhas ? 1 : 0);
})();
