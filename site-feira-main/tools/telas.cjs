/* ============================================================
   TELAS — fotografa cada tela do app e audita a geometria.
   Uso: NODE_PATH=".../node_modules" node tools/telas.cjs [arquivo]
   ============================================================ */
const path = require('path');
const fs = require('fs');
const { chromium } = require('playwright');

const alvo = process.argv[2] || 'designs/05-swiss-lab.html';
const prefixo = process.argv[3] || '05';   // prefixo dos PNGs em designs/renders
const URL = 'file:///' + path.resolve(alvo).replace(/\\/g, '/');
const pasta = path.join('designs', 'renders');
fs.mkdirSync(pasta, { recursive: true });

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
  const erros = [];
  page.on('pageerror', e => erros.push(e.message));
  page.on('console', m => { if (m.type() === 'error') erros.push(m.text()); });
  await page.goto(URL, { waitUntil: 'load' });
  await page.waitForTimeout(500);

  const tiras = [];
  async function tirar(bruto) {
    const nome = bruto.replace(/^05-/, prefixo + '-');
    await page.waitForTimeout(420);
    await page.screenshot({ path: path.join(pasta, nome + '.png') });
    const a = await page.evaluate(() => {
      const st = document.getElementById('stage').getBoundingClientRect();
      const fora = [];
      document.querySelectorAll('#stage *').forEach(el => {
        const r = el.getBoundingClientRect();
        if (!r.width || !r.height) return;
        if (getComputedStyle(el).visibility === 'hidden' || getComputedStyle(el).display === 'none') return;
        if (el.closest('[hidden]')) return;
        if (r.right > st.right + 2 || r.bottom > st.bottom + 2 || r.left < st.left - 2 || r.top < st.top - 2) {
          fora.push(((el.id ? '#' + el.id : '') + '.' + (el.className || '')).slice(0, 46) +
            ' [' + Math.round(r.left - st.left) + ',' + Math.round(r.top - st.top) + ' ' + Math.round(r.width) + 'x' + Math.round(r.height) + ']');
        }
      });
      /* sobreposição: dois blocos com texto por cima um do outro. O palco
         recorta o que passa da borda, mas não impede um bloco de invadir o
         vizinho — e é isso que se vê como "tudo embolado". */
      const comTexto = [];
      document.querySelectorAll('#stage *').forEach(el => {
        const cs = getComputedStyle(el);
        if (cs.display === 'none' || cs.visibility === 'hidden') return;
        if (el.closest('[hidden]')) return;
        if (el.closest('#cursor,#aviso,#guides,#colnums,#trilha,.mk,#mao,#magnet,#ajuda')) return;
        const t = (el.textContent || '').trim();
        if (!t) return;
        if (el.querySelector('*')) return;              // só folhas: quem tem filho é caixa
        const r = el.getBoundingClientRect();
        if (r.width < 4 || r.height < 4) return;
        comTexto.push({ el, r });
      });
      const nome = o => ((o.el.id ? '#' + o.el.id : '') + '.' + String(o.el.className || '')).slice(0, 40);
      const choques = [];
      for (let i = 0; i < comTexto.length; i++) {
        for (let j = i + 1; j < comTexto.length; j++) {
          const A = comTexto[i], B = comTexto[j];
          /* um dentro do outro é aninhamento normal, não choque */
          if (A.el.contains(B.el) || B.el.contains(A.el)) continue;
          const ox = Math.min(A.r.right, B.r.right) - Math.max(A.r.left, B.r.left);
          const oy = Math.min(A.r.bottom, B.r.bottom) - Math.max(A.r.top, B.r.top);
          if (ox <= 2 || oy <= 2) continue;
          const area = Math.round(ox * oy);
          if (area < 300) continue;
          choques.push({ area, par: nome(A) + ' × ' + nome(B) });
        }
      }
      choques.sort((a, b) => b.area - a.area);

      let pequenos = 0, total = 0;
      document.querySelectorAll('#stage *').forEach(el => {
        if (!el.firstChild || el.firstChild.nodeType !== 3) return;
        const t = (el.textContent || '').trim();
        if (!t) return;
        const s = parseFloat(getComputedStyle(el).fontSize);
        if (s < 15.5) pequenos++; total++;
      });
      const st2 = document.getElementById('stage');
      return { fora: fora.slice(0, 14), nFora: fora.length, pequenos, total,
        choques: choques.slice(0, 10), nChoques: choques.length, tela: st2.getAttribute('data-tela') };
    });
    tiras.push([nome, a]);
  }

  await tirar('05-atracao');
  await page.evaluate(() => window.SWISSLAB.irPara('calibracao'));
  await page.waitForTimeout(1200);
  await tirar('05-calibracao');
  await page.evaluate(() => window.SWISSLAB.irPara('modos'));
  await tirar('05-modos');
  await page.evaluate(() => { window.SWISSLAB.ativar({ dataset: { alvo: 'modo', id: 'diagnostico' } }); });
  await tirar('05-modos-diagnostico');
  await page.evaluate(() => { window.SWISSLAB.ativar({ dataset: { alvo: 'modo', id: 'guiada' } }); window.SWISSLAB.comecar(); });
  await page.waitForTimeout(300);
  await tirar('05-montagem-vazia');

  // monta as 9 e fotografa o meio e o fim
  await page.evaluate(() => {
    const L = window.SWISSLAB, C = L.cat.ORDEM, N = { gabinete: 2, placamae: 1, processador: 2, cooler: 2, ram: 2, ssd: 2, gpu: 2, fonte: 2, cabos: 2 };
    ['gabinete', 'placamae', 'processador', 'cooler'].forEach(i => { L.focar(i); L.escolherNivel(i, N[i]); L.encaixar(i); });
    L.focar('ram');
  });
  await tirar('05-montagem-meio');
  await page.evaluate(() => {
    const L = window.SWISSLAB, N = { ram: 2, ssd: 2, gpu: 2, fonte: 2, cabos: 2 };
    ['ram', 'ssd', 'gpu', 'fonte', 'cabos'].forEach(i => { L.focar(i); L.escolherNivel(i, N[i]); L.encaixar(i); });
  });
  await tirar('05-montagem-cheia');

  await page.evaluate(() => window.SWISSLAB.irParaBoot());
  await page.waitForTimeout(4200);
  await tirar('05-boot');
  await page.waitForTimeout(4200);
  await tirar('05-resultado');

  /* a lista do que foi montado, com as nove peças na memória */
  await page.evaluate(() => window.SWISSLAB.irPara('compras'));
  await page.waitForTimeout(160);
  await tirar('05-compras');
  await page.evaluate(() => window.SWISSLAB.irPara('resultado'));

  await page.evaluate(() => { window.SWISSLAB.irPara('professor'); });
  await tirar('05-professor');

  await page.click('#bt-tema');
  await page.evaluate(() => window.SWISSLAB.irPara('modos'));
  await tirar('05-modos-escuro');
  await page.evaluate(() => { window.SWISSLAB.ativar({ dataset: { alvo: 'modo', id: 'guiada' } }); window.SWISSLAB.comecar(); window.SWISSLAB.focar('gpu'); });
  await tirar('05-montagem-escuro');
  await page.click('#bt-ajuda');
  await tirar('05-ajuda');

  // estouro de orçamento: alerta vermelho visível
  await page.click('#bt-fechar-ajuda');
  await page.evaluate(() => {
    const L = window.SWISSLAB;
    L.S.pc = {}; L.cat.ORDEM.forEach(i => L.S.pc[i] = null);
    L.S.ordemRigida = false; L.S.orcamento = 0;
    ['gabinete', 'placamae', 'processador', 'ram', 'ssd', 'gpu', 'fonte', 'cabos'].forEach(i => { L.focar(i); L.escolherNivel(i, 0); L.encaixar(i); });
    L.focar('cooler');
  });
  await tirar('05-montagem-alertas');

  await browser.close();

  console.log('\n=== auditoria de geometria ===');
  for (const [nome, a] of tiras) {
    console.log(`${nome}  (tela=${a.tela})`);
    console.log(`   fora do palco: ${a.nFora}${a.nFora ? '  ->  ' + a.fora.join(' ; ') : ''}`);
    console.log(`   sobrepostos: ${a.nChoques}${a.nChoques ? '  ->  ' + a.choques.map(c => c.par + ' [' + c.area + ']').join(' ; ') : ''}`);
    console.log(`   textos < 15,5px: ${a.pequenos} de ${a.total}`);
  }
  if (erros.length) console.log('\nerros de console:\n' + erros.slice(0, 6).join('\n'));
  else console.log('\nsem erros de console.');
})();
