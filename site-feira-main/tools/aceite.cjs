/* ============================================================
   ACEITE — dirige o aplicativo de verdade, num navegador de verdade.
   Não olha o código: clica, mede e confere o que aparece na tela.
   Uso:
     NODE_PATH=".../node_modules" node tools/aceite.cjs [caminho.html]
   ============================================================ */
const path = require('path');
const fs = require('fs');
const { chromium } = require('playwright');

const alvo = process.argv[2] || 'lab/shell.html';
const URL = 'file:///' + path.resolve(alvo).replace(/\\/g, '/');
const so = [];
function ok(nome, cond, extra) { so.push([cond ? 'OK  ' : 'FALHA', nome, extra || '']); }

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });

  const erros = [];
  page.on('console', m => { if (m.type() === 'error') erros.push(m.text()); });
  page.on('pageerror', e => erros.push('PAGEERROR: ' + e.message));

  await page.goto(URL, { waitUntil: 'load' });
  await page.waitForTimeout(700);

  /* --- 1. carrega limpo --- */
  ok('página carrega sem erro de console', erros.length === 0, erros.slice(0, 3).join(' | '));
  ok('API interna exposta', await page.evaluate(() => !!window.SWISSLAB));
  ok('tela inicial é a atração', await page.getAttribute('#stage', 'data-tela') === 'atracao');
  ok('QR code carregado', await page.evaluate(() => !!(window.QRCode && window.QRCode.toCanvas)));

  /* --- 2. o índice da atração lista as 9 peças, em ordem --- */
  ok('índice de atração com as 9 peças', await page.locator('#orbita .i').count() === 9);
  ok('índice da atração na ordem real', await page.evaluate(() =>
    Array.from(document.querySelectorAll('#orbita .i b')).map(b => b.textContent.trim()).join(',') === '01,02,03,04,05,06,07,08,09'));

  /* --- 3. fluxo: atração -> calibração -> modos --- */
  await page.evaluate(() => window.SWISSLAB.irPara('modos'));
  await page.waitForTimeout(200);
  ok('tela de modos ativa', await page.getAttribute('#stage', 'data-tela') === 'modos');
  ok('7 modos listados', await page.locator('#mod-lista .mod-row').count() === 7);

  /* --- 4. modo guiada: montar as 9 peças na ordem real --- */
  await page.evaluate(() => { window.SWISSLAB.cat; window.SWISSLAB.ativar({ dataset: { alvo: 'modo', id: 'guiada' } }); });
  await page.evaluate(() => window.SWISSLAB.comecar());
  await page.waitForTimeout(300);
  ok('tela de montagem ativa', await page.getAttribute('#stage', 'data-tela') === 'montagem');
  ok('índice com 9 linhas', await page.locator('#idx-rows .idx-row').count() === 9);
  /* a bandeja do rodapé virou coluna do índice: cada linha agora carrega o
     ícone da peça, o nível escolhido e o preço — antes isso era uma segunda
     lista de nove itens, logo abaixo desta. */
  ok('cada linha do índice tem ícone, nível e preço', await page.evaluate(() =>
    Array.from(document.querySelectorAll('#idx-rows .idx-row')).every(r =>
      r.querySelector('.ic svg') && r.querySelector('.m') && r.querySelector('.pr'))));

  const ordem = await page.evaluate(() => window.SWISSLAB.cat.ORDEM);
  const niveis = { gabinete: 1, placamae: 1, processador: 1, cooler: 1, ram: 2, ssd: 1, gpu: 1, fonte: 2, cabos: 1 };

  // tenta instalar FORA DE ORDEM e confere que o app recusa
  const antes = await page.evaluate(() => window.SWISSLAB.S.erros);
  await page.evaluate(() => { window.SWISSLAB.focar('processador'); window.SWISSLAB.escolherNivel('processador', 1); });
  await page.evaluate(() => window.SWISSLAB.encaixar('processador'));
  await page.waitForTimeout(120);
  const depois = await page.evaluate(() => window.SWISSLAB.S.erros);
  const aindaVazio = await page.evaluate(() => window.SWISSLAB.S.pc.processador === null);
  ok('fora de ordem é recusado', depois === antes + 1 && aindaVazio, `erros ${antes}->${depois}`);

  // peça no lugar errado também é recusada
  await page.evaluate(() => { window.SWISSLAB.focar('gabinete'); window.SWISSLAB.escolherNivel('gabinete', 1); });
  await page.evaluate(() => window.SWISSLAB.encaixar('processador', false));
  await page.waitForTimeout(120);
  const depois2 = await page.evaluate(() => window.SWISSLAB.S.erros);
  ok('peça no encaixe errado é recusada', depois2 === depois + 1, `erros ${depois}->${depois2}`);

  // agora monta certo, na ordem
  for (const id of ordem) {
    await page.evaluate(([i, n]) => { window.SWISSLAB.focar(i); window.SWISSLAB.escolherNivel(i, n); }, [id, niveis[id]]);
    await page.evaluate(i => window.SWISSLAB.encaixar(i), id);
    await page.waitForTimeout(90);
  }
  const completo = await page.evaluate(() => window.SWISSLAB.motor.instaladas(window.SWISSLAB.S.pc));
  ok('as 9 peças entram na ordem real', completo === 9, `instaladas=${completo}`);

  /* --- 5. o painel de desempenho reagiu --- */
  const fps = await page.textContent('#fps-pesado');
  const watts = await page.textContent('#v-watts');
  const preco = await page.textContent('#v-preco');
  ok('painel calcula FPS', /^\d+$/.test(fps.trim()), 'fps pesado=' + fps);
  ok('painel calcula consumo', /\d+\s*\/\s*\d+/.test(watts), 'watts=' + watts);
  ok('painel soma o preço', parseInt(preco.replace(/\D/g, ''), 10) > 3000, 'preço=' + preco);
  ok('alertas renderizados', await page.locator('#alerts .alert').count() > 0);

  /* --- 6. boot --- */
  await page.evaluate(() => window.SWISSLAB.irParaBoot());
  await page.waitForTimeout(5200);
  ok('tela de boot ativa', await page.getAttribute('#stage', 'data-tela') === 'boot');
  ok('log de POST escreveu linhas', await page.locator('#log .ln').count() >= 8, 'linhas=' + await page.locator('#log .ln').count());

  await page.waitForTimeout(3000);
  ok('chegou ao resultado', await page.getAttribute('#stage', 'data-tela') === 'resultado');
  const letra = (await page.textContent('#nota-letra')).trim();
  const nota = parseInt(await page.textContent('#nota-num'), 10);
  ok('nota e conceito calculados', /^[A-E][+]?$/.test(letra) && nota > 0, `nota=${nota} letra=${letra}`);
  ok('certificado preenchido', (await page.textContent('#cert-pc')).includes('peças'));
  ok('QR desenhado no canvas', await page.evaluate(() => {
    const c = document.getElementById('qr');
    const g = c.getContext('2d');
    const d = g.getImageData(0, 0, c.width, c.height).data;
    let escuros = 0;
    for (let i = 0; i < d.length; i += 4) if (d[i] < 128) escuros++;
    return escuros > 400;
  }));
  ok('ranking gravado', await page.evaluate(() => JSON.parse(localStorage.getItem('swisslab.rank.v1') || '[]').length > 0));

  /* --- 7. o nome vai para o certificado --- */
  await page.fill('#in-nome', 'Ana');
  await page.waitForTimeout(120);
  ok('nome chega ao certificado', (await page.textContent('#cert-nome')).trim() === 'Ana');

  /* --- 7b. a tela de peças e onde comprar --- */
  await page.click('#bt-compras');
  await page.waitForTimeout(200);
  ok('botão abre a tela de compras', await page.getAttribute('#stage', 'data-tela') === 'compras');
  ok('lista as nove peças', await page.locator('#com-lista .com-linha').count() === 9,
    'linhas=' + await page.locator('#com-lista .com-linha').count());
  ok('nenhuma linha ficou sem escolha', await page.locator('#com-lista .com-linha.off').count() === 0);
  ok('total da tela bate com o motor', await page.evaluate(() => {
    const t = document.getElementById('com-total').textContent.replace(/\D/g, '');
    return t === String(window.SWISSLAB.motor.preco(window.SWISSLAB.S.pc));
  }));
  ok('lista as quatro lojas', await page.locator('#com-lojas .com-loja').count() === 4);
  /* offline é exigência do briefing: a tela não pode ter um único link */
  ok('tela de compras sem nenhum link', await page.evaluate(() =>
    document.querySelectorAll('[data-tela="compras"] a,[data-tela="compras"] [href]').length === 0));
  await page.click('#bt-compras-voltar');
  await page.waitForTimeout(200);
  ok('volta ao resultado', await page.getAttribute('#stage', 'data-tela') === 'resultado');

  /* --- 8. modo orçamento recusa estourar o teto --- */
  await page.evaluate(() => { window.SWISSLAB.S.duelo = null; window.SWISSLAB.irPara('modos'); });
  await page.evaluate(() => { window.SWISSLAB.ativar({ dataset: { alvo: 'modo', id: 'orcamento' } }); });
  await page.evaluate(() => window.SWISSLAB.comecar());
  await page.waitForTimeout(200);
  const orc = await page.evaluate(() => window.SWISSLAB.S.orcamento);
  const recusou = await page.evaluate(() => {
    const S = window.SWISSLAB.S;
    S.foco = 'gabinete';
    window.SWISSLAB.escolherNivel('gabinete', 3);   // Full Tower R$ 1.199
    window.SWISSLAB.encaixar('gabinete');
    window.SWISSLAB.focar('gpu');
    window.SWISSLAB.escolherNivel('gpu', 3);        // GPU extrema R$ 8.999 — estoura
    return S.preso === null;
  });
  ok('orçamento barra a peça caro demais', orc === 5000 && recusou, 'orçamento=' + orc);

  /* --- 9. diagnóstico: o defeito existe e o conserto resolve --- */
  await page.evaluate(() => { window.SWISSLAB.irPara('modos'); window.SWISSLAB.ativar({ dataset: { alvo: 'modo', id: 'diagnostico' } }); });
  await page.evaluate(() => { window.SWISSLAB.S.casoId = 'fonte-fraca'; window.SWISSLAB.comecar(); });
  await page.waitForTimeout(200);
  const temDefeito = await page.evaluate(() => window.SWISSLAB.motor.compat(window.SWISSLAB.S.pc).some(c => c.nivel === 'erro' && c.peca === 'fonte'));
  ok('diagnóstico começa com o defeito presente', temDefeito);
  await page.evaluate(() => { window.SWISSLAB.focar('fonte'); window.SWISSLAB.escolherNivel('fonte', 3); window.SWISSLAB.encaixar('fonte'); });
  await page.waitForTimeout(200);
  const resolvido = await page.evaluate(() => window.SWISSLAB.motor.compat(window.SWISSLAB.S.pc).every(c => c.nivel !== 'erro'));
  ok('trocar a fonte resolve o defeito', resolvido);

  /* --- 10. painel do professor --- */
  await page.evaluate(() => window.SWISSLAB.irPara('professor'));
  await page.waitForTimeout(200);
  ok('professor mostra partidas', parseInt(await page.textContent('#st-partidas'), 10) > 0);
  ok('professor lista peças escolhidas', await page.locator('#st-pecas .barra').count() > 0);

  /* --- 11. tema, daltonismo, ajuda --- */
  await page.click('#bt-tema');
  ok('tema escuro aplicado', await page.getAttribute('html', 'data-theme') === 'dark');
  await page.click('#bt-daltonico');
  ok('modo daltonismo aplicado', await page.getAttribute('html', 'data-daltonico') === '1');
  await page.click('#bt-ajuda');
  ok('ajuda abre', await page.locator('#ajuda').isVisible());
  await page.click('#bt-fechar-ajuda');
  ok('ajuda fecha', !(await page.locator('#ajuda').isVisible()));
  ok('aviso de privacidade visível', (await page.textContent('.priv')).toLowerCase().includes('nada é enviado'));

  /* --- 12. nada de rede --- */
  const pedidos = [];
  page.on('request', r => { if (!r.url().startsWith('file://') && !r.url().startsWith('data:')) pedidos.push(r.url()); });
  await page.evaluate(() => window.SWISSLAB.irPara('atracao'));
  await page.waitForTimeout(400);
  ok('nenhuma requisição de rede', pedidos.length === 0, pedidos.slice(0, 3).join(' | '));

  await page.screenshot({ path: 'designs/renders/_aceite_final.png' });
  await browser.close();

  const falhas = so.filter(s => s[0] === 'FALHA');
  console.log('\n' + so.map(s => `${s[0]}  ${s[1]}${s[2] ? '   [' + s[2] + ']' : ''}`).join('\n'));
  console.log(`\n${so.length - falhas.length}/${so.length} passaram.`);
  if (erros.length) console.log('\nErros de console:\n' + erros.slice(0, 8).join('\n'));
  process.exit(falhas.length ? 1 : 0);
})().catch(e => { console.error('EXCEÇÃO:', e); process.exit(2); });
