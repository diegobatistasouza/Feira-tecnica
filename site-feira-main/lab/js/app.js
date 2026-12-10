/* ============================================================
   APP — a feira inteira em um arquivo.
   Telas, modos, montagem com ordem real, motor de desempenho
   ao vivo, teste de boot, resultado com certificado e QR Code,
   ranking e painel do professor. Quiosque: reinicia sozinho.
   ============================================================ */
(function () {
  'use strict';

  var CAT = window.CAT, MOTOR = window.MOTOR, SOM = window.SOM, ENTRADA = window.ENTRADA;

  /* ---------------- utilidades ---------------- */
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function criar(t, c, h) { var e = document.createElement(t); if (c) e.className = c; if (h != null) e.innerHTML = h; return e; }
  function txt(e, s) { if (e && e.textContent !== String(s)) e.textContent = String(s); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function brl(v) { return 'R$ ' + String(Math.round(v)).replace(/\B(?=(\d{3})+(?!\d))/g, '.'); }
  function mmss(s) { s = Math.max(0, Math.round(s)); var m = Math.floor(s / 60); return (m < 10 ? '0' : '') + m + ':' + (s % 60 < 10 ? '0' : '') + (s % 60); }
  function lim(x, a, b) { return Math.max(a, Math.min(b, x)); }
  function copia(o) { var n = {}; for (var k in o) n[k] = o[k]; return n; }

  /* ---------------- estado ---------------- */
  var S = {
    tela: 'atracao', modo: 'guiada', perfil: 'estudante', casoId: null,
    pc: {}, foco: 'gabinete', preso: null, ptr: { x: 960, y: 540 }, ptrVivo: false,
    rotY: -22, rotX: 6, zoom: 1,
    erros: 0, inicio: 0, tempoSeg: 0, tempoLimite: 0, orcamento: 0,
    nome: '', duelo: null, ultimaAtividade: 0, tempoAcabou: false,
    chave: null, tAlvo: 0, tPegou: 0, jaAtivou: false, prog: 0,
    historico: { leve: [], medio: [], pesado: [] }, rankAberto: false
  };
  var RANK_KEY = 'swisslab.rank.v1', ST_KEY = 'swisslab.stats.v1', PR_KEY = 'swisslab.prefs.v1';
  var rank = [], stats = { partidas: 0, pecas: {}, erros: {}, modos: {} };
  var prefs = { tema: 'light', som: true, daltonico: false };
  var fit = { s: 1, dx: 0, dy: 0 };
  /* Tamanho de repouso do gabinete. Vivia solto dentro de aplicarGiro(), que
     escreve transform inline e por isso ganhava do CSS — mudar a escala na
     folha de estilo não fazia nada. Fica aqui, num lugar só, com o mesmo
     valor no .case3d do estilo.css (que é o que pinta o primeiro quadro,
     antes de o JS rodar). */
  var ESCALA = 0.83;
  /* O zoom das duas mãos só aproxima. Afastar existia (até 0.55) e não servia
     a nada: não há o que ver em volta do gabinete, e a 0.55 o vão dos cabos
     mede 64×9 px e o da fonte não sobra ponto sólido nenhum para apontar —
     medido, 7 das 9 peças encaixavam. Em repouso a caixa já sobra no palco,
     então o repouso É o mais longe que se pode ir. */
  var ZOOM_MIN = 1, ZOOM_MAX = 1.5;
  /* O GIRO DO GABINETE. Antes só existia em torno do eixo de pé, preso entre
     -70° e +40°, e o ângulo vinha de um delta por quadro — o gabinete não dava
     a volta e a tremedeira da mão ficava acumulada. Agora são dois eixos e o
     ângulo sai do deslocamento da mão desde o começo do gesto (ver entrada.js),
     então dá para olhar a máquina por trás, por cima e de baixo.
     GANHO_GIRO é quantos graus vale uma largura de mão (ou meia tela de
     arrasto no toque): é o número que decide se o gesto parece sensível demais
     ou preguiçoso — mexa nele, não no gesto. */
  var GANHO_GIRO = 90, GANHO_INCLINA = 45;
  /* A caixa é oca e não tem tampa de trás: passar de 118° mostraria a parede
     de fundo por cima do miolo por muito tempo. Na vertical o limite é menor
     ainda porque o "chão" da caixa é uma chapa — de muito baixo só se vê ela. */
  var ROT_Y_MIN = -118, ROT_Y_MAX = 118, ROT_X_MIN = -24, ROT_X_MAX = 48;
  /* Tempos de espera do alvo. Eram 1200 ms parado e 600 ms de pinça fechada —
     quase dois segundos para pegar uma peça, e o visitante achava que o gesto
     não tinha funcionado. 800/350 ainda separam "passar por cima" de "mirar",
     sem parecer travado. */
  var ESPERA_MIRA = 800, ESPERA_PINCA = 350;
  /* Ângulo do gabinete no instante em que o gesto de girar começou (ver o
     handler de 'giro'): é o ponto de referência do giro pela mão. */
  var giroBase = null;

  function ler(k, d) { try { var v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } }
  function gravar(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { } }

  /* ---------------- palco ---------------- */
  function encaixar() {
    var st = $('#stage');
    fit.s = Math.min(window.innerWidth / 1920, window.innerHeight / 1080);
    fit.dx = (window.innerWidth - 1920 * fit.s) / 2;
    fit.dy = (window.innerHeight - 1080 * fit.s) / 2;
    st.style.transform = 'translate(' + fit.dx + 'px,' + fit.dy + 'px) scale(' + fit.s + ')';
  }
  function paraViewport(p) { return { x: p.x * fit.s + fit.dx, y: p.y * fit.s + fit.dy }; }

  /* ---------------- cursor e alvos ---------------- */
  function alvoEm(x, y) {
    var v = paraViewport({ x: x, y: y });
    if (v.x < 0 || v.y < 0 || v.x > window.innerWidth || v.y > window.innerHeight) return null;
    var e = document.elementFromPoint(v.x, v.y);
    if (!e) return null;
    return e.closest('[data-alvo],button,input,.atr-acao');
  }
  function chaveDe(a) {
    if (!a) return null;
    return (a.tagName || '') + '|' + (a.dataset.alvo || '') + '|' + (a.dataset.id || '') + '|' + (a.dataset.n || '') + '|' + (a.id || '') +
      '|' + (a.parentNode && a.parentNode.id ? a.parentNode.id : '');
  }
  function anel(p) {
    var r = $('#ring-p'); if (!r) return;
    r.style.strokeDashoffset = String(251.3 * (1 - p));
    var c = $('#cursor'); if (c) c.classList.toggle('pegando', ENTRADA.preso());
  }
  /* o cursor só aparece depois de um movimento de verdade: numa tela de quiosque
     um ponteiro parado no meio do palco vira sujeira sobre o conteúdo. */
  function moverCursor(p) {
    var c = $('#cursor'); if (!c) return;
    c.style.transform = 'translate(calc(-50% + ' + p.x + 'px), calc(-50% + ' + p.y + 'px))';
    c.classList.toggle('ocioso', !S.ptrVivo);
  }
  function limparTrilha() {
    var t = $('#trilha'); if (t) { t.innerHTML = ''; }
    S.ptrVivo = false;
  }

  /* ---------------- avisos ---------------- */
  var avisoTimer = null;
  function avisar(msg, tipo) {
    var a = $('#aviso');
    if (!a) { a = criar('div', 'aviso-flutuante'); a.id = 'aviso'; $('#stage').appendChild(a); }
    a.textContent = msg;
    a.className = 'aviso-flutuante on ' + (tipo || '');
    clearTimeout(avisoTimer);
    avisoTimer = setTimeout(function () { a.classList.remove('on'); }, 4200);
  }

  /* ---------------- telas ---------------- */
  function irPara(t) {
    S.tela = t;
    $('#stage').setAttribute('data-tela', t);
    $('#ajuda').hidden = true;
    limparTrilha();
    var av = $('#aviso'); if (av) av.classList.remove('on');
    if (t === 'atracao') prepararAtracao();
    if (t === 'calibracao') iniciarCalibracao();
    if (t === 'modos') renderModos();
    if (t === 'professor') renderProfessor();
    if (t === 'resultado') renderResultado();
    if (t === 'compras') renderCompras();
    marcarAtividade();
  }

  /* ============================================================
     1. ATRAÇÃO
     ============================================================ */
  var orbitaAng = 0;
  function prepararAtracao() {
    var orb = $('#orbita');
    if (orb && !orb.childNodes.length) {
      CAT.ORDEM.forEach(function (id, i) {
        var b = criar('span', 'i', '<b>' + String(i + 1).padStart(2, '0') + '</b><span>' + esc(CAT.porId(id).nome) + '</span>');
        orb.appendChild(b);
      });
    }
    txt($('#fila-hoje'), String(stats.partidas || 0).padStart(3, '0'));
    txt($('#fila-melhor'), rank.length ? String(rank[0].nota) : '---');
    var h = $('#atr-rank');
    if (h) {
      if (!rank.length) h.innerHTML = 'Ainda não há partidas hoje. <span class="l">você pode ser o primeiro.</span>';
      else h.innerHTML = 'Melhores de hoje: ' + rank.slice(0, 3).map(function (r, i) {
        return '<span class="l">' + (i + 1) + 'º</span> ' + esc(r.nome) + ' — <b>' + r.nota + '</b>';
      }).join(' · ');
    }
  }
  function animarOrbita(dt) {
    if (S.tela !== 'atracao') return;
    orbitaAng += dt * 0.00016;
    aplicarGiro();
  }

  /* ============================================================
     2. CALIBRAÇÃO
     ============================================================ */
  var cal = { t: 0, passos: [false, false, false], tentou: false, pronto: false, camera: false, comecou: false };
  function iniciarCalibracao() {
    cal = { t: 0, passos: [false, false, false], tentou: false, pronto: false, camera: false, comecou: false };
    $$('#cal-passos .cp').forEach(function (e) { e.className = 'cp'; });
    txt($('#cal-seg'), '10');
    $('#cal-fill').style.width = '0%';
    tentarCamera();
  }
  function tentarCamera() {
    if (cal.tentou) return;
    cal.tentou = true;
    txt($('#cal-selo'), 'ATIVANDO A CÂMERA…');
    $('#cal-selo').className = 'cal-selo';
    txt($('#cal-instrucao'), 'Aguarde um instante: o rastreador de mãos está carregando.');
    if ($('#cal-dica')) $('#cal-dica').hidden = true;
    ENTRADA.usarMaos($('#video')).then(function (r) {
      cal.camera = !!r.ok;
      /* o relógio só começa quando o rastreador termina de carregar: enquanto
         ele baixa o modelo o visitante não tem o que fazer, e gastar os 10 s
         ali seria roubar o tempo de quem já está pronto. Nos 10 s que restam
         ele pode demonstrar os gestos — mas o relógio é que decide a saída. */
      cal.comecou = true;
      if (cal.pronto) { cal.t = 0; cal.pronto = false; }
      if (r.ok) {
        txt($('#cal-selo'), 'CÂMERA LIGADA');
        $('#cal-selo').className = 'cal-selo on';
        txt($('#cal-instrucao'), 'Levante a mão aberta e deixe na frente da câmera.');
        $('#bt-camera').setAttribute('aria-pressed', 'true');
      }
      if (!r.ok) {
        txt($('#cal-selo'), 'CÂMERA INDISPONÍVEL');
        /* diz o motivo exato: "não funcionou" não ajuda ninguém a consertar */
        txt($('#cal-instrucao'), (r.motivo ? r.motivo[0].toUpperCase() + r.motivo.slice(1) + '. ' : '') +
          'Enquanto isso o jogo funciona com o mouse, o toque e o teclado — ou clique em “tentar a câmera”.');
        txt($('#cal-dica'), 'diagnóstico: ' + location.protocol + ' · ' +
          (r.cameras === 0 ? 'nenhuma câmera visível para o navegador' : (r.cameras > 0 ? r.cameras + ' câmera(s) encontrada(s)' : 'lista de câmeras indisponível')) +
          (r.curto ? ' · erro: ' + r.curto : ''));
        if ($('#cal-dica')) $('#cal-dica').hidden = false;
        avisar('Câmera indisponível — ' + (r.motivo || 'use o mouse, o toque ou o teclado') + '.', 'erro');
        $('#bt-camera').setAttribute('aria-pressed', 'false');
      }
    });
  }
  function atualizarCalibracao(dt) {
    /* A calibração não pode ser um beco sem saída: assim que a tentativa de
       câmera termina — com ou sem câmera — o relógio de 10 s corre e, ao
       chegar a zero, o quiosque segue para a escolha de modo. Quem fez os
       três gestos ganha o selo; quem não fez (ou não tem câmera) vai do
       mesmo jeito, porque o jogo inteiro funciona no mouse, no toque e no
       teclado. Antes disso, ficar sem câmera travava a tela para sempre. */
    if (!cal.comecou) return;
    cal.t += dt / 1000;
    var resta = Math.max(0, 10 - cal.t);
    txt($('#cal-seg'), String(Math.ceil(resta)));
    $('#cal-fill').style.width = (cal.t / 10 * 100) + '%';
    if (resta > 0 || cal.pronto) return;
    cal.pronto = true;
    var completo = cal.camera && cal.passos[0] && cal.passos[1] && cal.passos[2];
    if (completo) {
      SOM.selo(0);
      txt($('#cal-instrucao'), 'Mão reconhecida. Tudo pronto!');
    } else if (cal.camera) {
      txt($('#cal-instrucao'), 'Tudo pronto — seguindo para a escolha de modo.');
    } else {
      txt($('#cal-instrucao'), 'Seguindo sem câmera: o jogo funciona com o mouse, o toque e o teclado.');
    }
    setTimeout(function () { if (S.tela === 'calibracao') irPara('modos'); }, 900);
  }
  function passoCal(i, rotulo) {
    if (cal.passos[i]) return;
    cal.passos[i] = true;
    var el = $('#cal-passos .cp[data-p="' + (i + 1) + '"]');
    if (el) { el.className = 'cp done'; }
    SOM.mover();
    txt($('#cal-instrucao'), rotulo);
  }
  var OSSO = [[0, 1], [1, 2], [2, 3], [3, 4], [0, 5], [5, 6], [6, 7], [7, 8], [5, 9], [9, 10], [10, 11], [11, 12], [9, 13], [13, 14], [14, 15], [15, 16], [13, 17], [17, 18], [18, 19], [19, 20], [0, 17]];
  function desenharMao(q) {
    var svg = $('#mao-osso'); if (!svg || S.tela !== 'calibracao') return;
    var m = q.maos && q.maos[0];
    if (!m) { svg.innerHTML = ''; return; }
    var s = '';
    for (var i = 0; i < OSSO.length; i++) {
      var a = m[OSSO[i][0]], b = m[OSSO[i][1]];
      s += '<line x1="' + ((1 - a.x) * 100).toFixed(2) + '" y1="' + (a.y * 100).toFixed(2) + '" x2="' + ((1 - b.x) * 100).toFixed(2) + '" y2="' + (b.y * 100).toFixed(2) + '"/>';
    }
    for (var j = 0; j < m.length; j++) s += '<circle cx="' + ((1 - m[j].x) * 100).toFixed(2) + '" cy="' + (m[j].y * 100).toFixed(2) + '" r="' + (j === 8 || j === 4 ? 1.9 : 1.1) + '"/>';
    svg.innerHTML = s;
    if (q.dedos >= 4) passoCal(0, 'Boa! Mão aberta vista. Agora aproxime o polegar do indicador.');
    if (q.pinca < 0.30) passoCal(1, 'Pinça fechada! Agora solte os dedos — devagar.');
    else if (cal.passos[1] && q.pinca > 0.45) passoCal(2, 'Perfeito. O anel do cursor enche enquanto você segura a pinça.');
  }

  /* ============================================================
     3. MODOS
     ============================================================ */
  var modoSel = 'guiada';
  function renderModos() {
    var box = $('#mod-lista');
    if (!box.childNodes.length) {
      CAT.MODOS.forEach(function (m, i) {
        var r = criar('div', 'mod-row');
        r.dataset.alvo = 'modo'; r.dataset.id = m.id;
        r.innerHTML = '<span class="n">' + String(i + 1).padStart(2, '0') + '</span><span class="p">' + esc(m.nome) + '</span><span class="m">' + esc(m.resumo) + '</span>';
        box.appendChild(r);
      });
    }
    $$('#mod-lista .mod-row').forEach(function (r) { r.classList.toggle('cur', r.dataset.id === modoSel); });
    var m = CAT.modo(modoSel);
    var i = CAT.MODOS.indexOf(m);
    txt($('#mod-num'), String(i + 1).padStart(2, '0'));
    txt($('#mod-nome'), m.nome);
    txt($('#mod-resumo'), m.resumo[0].toUpperCase() + m.resumo.slice(1) + '.');
    var regra = /[.!?]$/.test(m.regra) ? m.regra : m.regra + '.';
    txt($('#mod-regra'), regra + (m.orcamento ? ' Orçamento: ' + brl(m.orcamento) + '.' : '') + (m.tempo ? ' Tempo: ' + mmss(m.tempo) + '.' : ''));
    montarExtra(m);
  }
  var APRENDER = {
    guiada: ['a ordem real de montagem', 'o que cada peça realmente faz', 'por que uma peça não encaixa na outra'],
    livre: ['a reconhecer gargalo sozinho', 'o efeito de cada troca no FPS', 'a diferença entre potência e equilíbrio'],
    orcamento: ['a comparar custo-benefício', 'onde economizar sem perder desempenho', 'quando o barato sai caro'],
    perfis: ['que cada uso pede um PC diferente', 'o peso da memória e do disco', 'a ler requisitos de software'],
    relogio: ['a montar sem hesitar', 'a ordem que evita retrabalho', 'a manter a calma sob pressão'],
    diagnostico: ['a ler sintomas de um PC que não liga', 'a testar uma hipótese por vez', 'a trocar só a peça culpada'],
    duelo: ['a defender suas escolhas', 'a comparar duas máquinas', 'a ouvir o argumento do outro']
  };
  function montarExtra(m) {
    var box = $('#mod-extra'); box.innerHTML = '<div class="k">NESTE MODO</div>';
    if (m.id === 'perfis') {
      CAT.PERFIS.forEach(function (p) {
        var o = criar('div', 'op' + (S.perfil === p.id ? ' cur' : ''));
        o.dataset.alvo = 'perfil'; o.dataset.id = p.id;
        o.innerHTML = '<span>' + esc(p.verbo) + '<span class="d"> — ' + esc(p.brief) + '</span></span><span class="v">até ' + brl(p.exige.preco) + '</span>';
        box.appendChild(o);
      });
    } else if (m.id === 'diagnostico') {
      CAT.CASOS.forEach(function (c) {
        var o = criar('div', 'op' + (S.casoId === c.id ? ' cur' : ''));
        o.dataset.alvo = 'caso'; o.dataset.id = c.id;
        o.innerHTML = '<span>' + esc(c.titulo) + '</span><span class="v">' + esc(CAT.porId(c.defeito).nome) + '</span>';
        box.appendChild(o);
      });
    } else if (m.id === 'orcamento') {
      [3000, 5000, 8000].forEach(function (v) {
        var o = criar('div', 'op' + (S.orcamento === v ? ' cur' : ''));
        o.dataset.alvo = 'orc'; o.dataset.id = String(v);
        o.innerHTML = '<span>Montar com ' + brl(v) + '</span><span class="v">' + (v <= 3000 ? 'apertado' : v <= 5000 ? 'equilibrado' : 'confortável') + '</span>';
        box.appendChild(o);
      });
    } else if (m.id === 'duelo') {
      box.insertAdjacentHTML('beforeend',
        '<div class="op"><span>Dois visitantes, um de cada vez</span><span class="v">R$ 6.000 cada</span></div>' +
        '<div class="op"><span>Vence o PC mais equilibrado</span><span class="v">nota do motor</span></div>');
    } else if (m.id === 'livre') {
      box.insertAdjacentHTML('beforeend',
        '<div class="op"><span>Ordem livre</span><span class="v">sem travas</span></div>' +
        '<div class="op"><span>Os alertas explicam cada escolha</span><span class="v">é assim que se aprende</span></div>');
    } else {
      box.insertAdjacentHTML('beforeend',
        '<div class="op"><span>O mascote explica cada peça</span><span class="v">no painel da direita</span></div>' +
        '<div class="op"><span>A ordem certa é cobrada</span><span class="v">e explicada quando você erra</span></div>');
    }
    var lista = APRENDER[m.id] || [];
    if (lista.length) {
      box.insertAdjacentHTML('beforeend', '<div class="mod-aprender"><div class="k">VOCÊ VAI APRENDER</div>' +
        lista.map(function (t, i) { return '<div class="li"><b>' + (i + 1) + '</b><span>' + esc(t) + '</span></div>'; }).join('') +
        '</div>');
    }
  }
  function escolherModo(id) { modoSel = id; SOM.mover(); renderModos(); }

  /* ============================================================
     4. MONTAGEM — começar, estado, render
     ============================================================ */
  function comecar() {
    var m = CAT.modo(modoSel);
    S.modo = m.id;
    S.erros = 0; S.preso = null; S.tempoAcabou = false; S.historico = { leve: [], medio: [], pesado: [] };
    S.tempoLimite = m.tempo || 0;
    S.orcamento = m.id === 'duelo' ? 6000 : (m.orcamento || 0);
    S.inicio = performance.now(); S.tempoSeg = 0;
    S.ordemRigida = (m.id !== 'livre' && m.id !== 'diagnostico');
    S.pc = {}; CAT.ORDEM.forEach(function (id) { S.pc[id] = null; });
    S.foco = 'gabinete';

    if (m.id === 'diagnostico') {
      if (!S.casoId) S.casoId = CAT.CASOS[0].id;
      var caso = casoAtual();
      S.pc = copia(caso.pronto);
      S.ordemRigida = false;
      S.tempoLimite = m.tempo;
      avisar('Diagnóstico: ' + caso.titulo, 'aviso');
      S.foco = caso.defeito;
    }
    if (m.id === 'duelo' && !S.duelo) S.duelo = { fase: 1, r: [] };
    if (m.id !== 'duelo') S.duelo = null;

    $('#st-esq').innerHTML = 'MODO: <b>' + esc(m.nome) + '</b>';
    irPara('montagem');
    atualizarTudo();
  }
  function casoAtual() {
    for (var i = 0; i < CAT.CASOS.length; i++) if (CAT.CASOS[i].id === S.casoId) return CAT.CASOS[i];
    return CAT.CASOS[0];
  }
  function proximaPeca() {
    for (var i = 0; i < CAT.ORDEM.length; i++) { var id = CAT.ORDEM[i]; if (S.pc[id] === null || S.pc[id] === undefined) return id; }
    return null;
  }
  function podeAgora(id) {
    if (!S.ordemRigida) return true;
    if (S.pc[id] !== null && S.pc[id] !== undefined) return true;
    return proximaPeca() === id;
  }
  function specDe(id, nv) {
    switch (id) {
      case 'gabinete': return nv.formato + ' · ' + nv.maxGpu + ' mm';
      case 'placamae': return nv.socket + ' · ' + nv.tipoRam;
      case 'processador': return nv.socket + ' · ' + nv.nucleos + ' núcleos';
      case 'cooler': return nv.dissipa + ' W';
      case 'ram': return nv.tipo + ' · ' + nv.gb + ' GB';
      case 'ssd': return nv.interface + ' · ' + nv.tb + ' TB';
      case 'gpu': return nv.memoria + ' GB · ' + nv.comprimento + ' mm';
      case 'fonte': return nv.potencia + ' W';
      default: return nv.organizacao;
    }
  }

  function focarPeca(id) {
    S.foco = id;
    SOM.mover();
    renderIndice(); renderFicha(); renderPrices(); renderFits(); renderCasos();
  }

  /* ------------------------------------------------------------
     O GABINETE EM CORTE
     O mesmo desenho serve à bancada, à atração e ao teste de boot.
     As coordenadas das peças instaladas estão em px do .chassi
     (380×470 menos a borda): mexer nelas sem mexer no estilo.css é
     o jeito de a peça sair do lugar.
     ------------------------------------------------------------ */
  function casco() {
    return '' +
      '<div class="f back"></div><div class="f esq"></div><div class="f dir"></div>' +
      '<div class="f topo"></div><div class="f base"></div>' +
      '<div class="f front slot" data-alvo="slot" data-slot="gabinete" data-suave>' +
        '<div class="chassi">' +
          '<div class="alto"><i class="pv"></i><i class="bt"></i><i class="usb"></i><i class="usb"></i></div>' +
          '<div class="mobo slot" data-alvo="slot" data-slot="placamae" data-suave>' +
            '<i class="io"></i><i class="vrm"></i>' +
            '<div class="soquete slot" data-alvo="slot" data-slot="processador"></div>' +
            /* Cada encaixe de memória fica debaixo do pente que vai recebê-lo:
               sem o "left" os quatro empilhavam-se no canto e os pentes
               pareciam encaixados no vazio. */
            '<div class="dimms slot" data-alvo="slot" data-slot="ram">' +
              '<i class="dimm" style="left:0px"></i><i class="dimm" style="left:15px"></i>' +
              '<i class="dimm" style="left:30px"></i><i class="dimm" style="left:45px"></i>' +
            '</div>' +
            '<i class="caps"></i>' +
            '<div class="pcie slot" data-alvo="slot" data-slot="gpu"></div>' +
            /* A ranhura M.2 é alvo também: quando o SSD escolhido é NVMe, é
               aqui que ele entra — não na baia de 2,5". O retângulo de mira é
               mais alto que a ranhura desenhada, senão era um fio de 10 px. */
            '<div class="m2 slot" data-alvo="slot" data-slot="ssd"><i class="m2-linha"></i></div>' +
            '<i class="atx"></i><i class="chip"></i><i class="sata"></i>' +
            '<i class="canal"></i>' +
          '</div>' +
          /* O cooler é a única peça que não tem vão desenhado: ele não é uma
             cavidade da máquina, é o que se pendura EM CIMA do processador.
             Sem um alvo próprio, quem segurava o cooler não via contorno nenhum
             acender e tinha de acertar o quadradinho do processador no escuro —
             o vão que acendia era o do CPU, e o aviso dizia "sobre o mesmo
             quadrado". Agora ele tem o seu, um quadrado um pouco maior, e o
             estilo o mantém transparente ao ponteiro enquanto não é ele o
             procurado (senão roubaria o encaixe do processador, que fica
             exatamente embaixo). */
          '<div class="cooler slot" data-alvo="slot" data-slot="cooler"></div>' +
          '<div class="fonte slot" data-alvo="slot" data-slot="fonte"></div>' +
          '<div class="ssd slot" data-alvo="slot" data-slot="ssd"></div>' +
          '<div class="cabos slot" data-alvo="slot" data-slot="cabos"></div>' +
          /* à direita da placa sobra quase metade da caixa: numa torre é a
             gaiola das baias. Sem ela o corte ficava com um vazio branco do
             tamanho da placa ao lado da placa. */
          '<i class="baias"></i>' +
          '<div class="instaladas"></div>' +
        '</div>' +
        '<div class="rgb"></div>' +
      '</div>';
  }

  /* As peças instaladas, desenhadas por cima da placa. Cada uma é um
     retângulo posicionado em px do chassi; o volume vem do translateZ no
     estilo.css. Os números aqui e os de lá andam juntos. */
  function dimensoesPeca() {
    var h = '';
    var cpu = S.pc.processador, cool = S.pc.cooler, ram = S.pc.ram,
      gpu = S.pc.gpu, ssd = S.pc.ssd, fonte = S.pc.fonte, cabos = S.pc.cabos;

    if (cpu !== null && cpu !== undefined) h += '<div class="pe-cpu"></div>';

    if (cool !== null && cool !== undefined) {
      var nc = CAT.nivel('cooler', cool);
      if (nc.rgb) h += '<div class="pe-rad"></div><div class="pe-cooler baixo"></div>';
      else if (nc.altura <= 80) h += '<div class="pe-cooler baixo"></div>';
      else h += '<div class="pe-cooler' + (nc.altura >= 160 ? ' duplo' : '') + '"></div>';
    }

    if (ram !== null && ram !== undefined) {
      var nr = CAT.nivel('ram', ram);
      /* Dois pentes vão nos encaixes 2 e 4, que é onde a placa-mãe manda
         instalá-los — o espaçamento de um pente entre eles é o que liga o
         canal duplo, e é isso que o desenho mostra. */
      var pos = nr.pentes >= 2 ? [1, 3] : [1];
      pos.forEach(function (k) {
        h += '<div class="pe-ram" style="left:' + (169 + k * 15) + 'px"></div>';
      });
    }

    if (gpu !== null && gpu !== undefined) {
      var ng = CAT.nivel('gpu', gpu);
      var L = Math.round(120 + (ng.comprimento - 200) / 160 * 120);
      h += '<div class="pe-gpu" style="width:' + L + 'px"><i class="br"></i></div>';
    }

    if (ssd !== null && ssd !== undefined) {
      h += CAT.nivel('ssd', ssd).interface === 'NVMe'
        ? '<div class="pe-m2"></div>'
        : '<div class="pe-sata"></div>';
    }

    if (fonte !== null && fonte !== undefined) {
      h += '<div class="pe-fonte"><i class="w">' + CAT.nivel('fonte', fonte).potencia + 'W</i></div>';
    }
    if (cabos !== null && cabos !== undefined) h += cabosSVG();
    return h;
  }

  /* Os cabos são desenho, não retângulo: o que se aprende olhando para eles é
     o caminho — da fonte até o conector da placa, e da fonte até as baias. */
  function cabosSVG() {
    var trilhas =
      'M64 320 C 58 288, 34 272, 36 258' +
      'M104 320 C 96 292, 44 286, 40 260' +
      'M212 322 C 246 302, 244 282, 240 258' +
      'M78 404 C 120 428, 190 428, 236 412';
    return '<svg class="pe-cabos" viewBox="0 0 380 470" preserveAspectRatio="none" aria-hidden="true" style="color:var(--fg)">' +
      '<g fill="none" stroke="currentColor" stroke-width="9" stroke-linecap="round" stroke-linejoin="round" opacity=".92"><path d="' + trilhas + '"/></g>' +
      '<g fill="none" style="stroke:var(--cav-2)" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" opacity=".65"><path d="' + trilhas + '"/></g>' +
      '</svg>';
  }

  /* Aplica a um gabinete o estado do jogo: casco sólido ou só contorno, vãos
     cheios, o vão aceso e — quando tem peça na mão — os outros vãos apagados. */
  /* O SSD tem dois destinos possíveis: a baia de 2,5" ou a ranhura M.2 da
     placa. Quem decide é o nível escolhido — e a bancada tem de decidir junto,
     senão acendia a baia e depois enterrava a peça na placa. Vale tanto com a
     peça já instalada como com ela ainda na mão. */
  function ssdEhM2() {
    var lv = (S.pc.ssd !== null && S.pc.ssd !== undefined) ? S.pc.ssd
      : (S.preso && S.preso.id === 'ssd' ? S.preso.n : null);
    return lv !== null && !!CAT.nivel('ssd', lv) && CAT.nivel('ssd', lv).interface === 'NVMe';
  }

  function pintarCaso(el, alvoId) {
    if (!el) return;
    var comp = MOTOR.compat(S.pc);
    var temGab = S.pc.gabinete !== null && S.pc.gabinete !== undefined;
    var temPl = S.pc.placamae !== null && S.pc.placamae !== undefined;
    var m2 = ssdEhM2();
    el.classList.toggle('solido', temGab || el.classList.contains('vitrine'));
    el.classList.toggle('tem-placamae', temPl);
    el.classList.toggle('mirando', !!S.preso);
    el.classList.toggle('ssd-m2', m2);
    $$('[data-alvo="slot"]', el).forEach(function (s) {
      var id = s.dataset.slot;
      /* os dois vãos do SSD nunca são o mesmo vão: só o que corresponde ao
         tipo escolhido conta como "cheio" e como alvo. */
      var meu = id !== 'ssd' || s.classList.contains('m2') === m2;
      var tem = S.pc[id] !== null && S.pc[id] !== undefined && meu;
      var okk = tem && !comp.some(function (c) { return c.peca === id && c.nivel === 'erro'; });
      s.classList.toggle('cheio', tem);
      s.classList.toggle('ok', tem && okk);
      s.classList.toggle('erro', tem && !okk);
      s.classList.toggle('alvo', !tem && meu && id === alvoId);
    });
    var slots = 4;
    if (S.pc.placamae !== null && S.pc.placamae !== undefined) {
      slots = CAT.nivel('placamae', S.pc.placamae).slotsRam || 4;
    }
    $$('.dimms .dimm', el).forEach(function (d, i) { d.classList.toggle('off', i >= slots); });
  }

  function renderCasos() {
    /* "Onde é que encaixa?" tem uma resposta só, e o jogo sabe qual: a peça
       que está na mão — ou, no modo de ordem real, a próxima da fila. Um
       contorno pulsante marca esse vão. Antes o alvo vinha de podeAgora(), que
       no modo livre libera tudo: os nove vãos piscavam ao mesmo tempo e nenhum
       deles respondia à pergunta. Com nada na mão e ordem livre não se acende
       nada — o visitante escolhe a peça primeiro, e é aí que a bancada ensina. */
    var alvoId = S.preso ? S.preso.id : (S.ordemRigida ? proximaPeca() : null);
    var html = dimensoesPeca();
    [['#case3d', alvoId], ['#case-boot', null], ['#case-atr', null]].forEach(function (par) {
      var el = $(par[0]); if (!el) return;
      pintarCaso(el, par[1]);
      var box = $('.instaladas', el);
      if (box && box.innerHTML !== html) box.innerHTML = html;
    });

    var fig = $('#figcap');
    if (fig) {
      /* A frase do lugar entra em minúscula porque a legenda já a introduz com
         travessão. Os avisos (lugarDe, lá em cima) usam a maiúscula original:
         ali a frase começa depois de um ponto. */
      if (alvoId) {
        var onde = lugarDe(alvoId);
        fig.innerHTML = '<b>FIG. — ' + esc(CAT.porId(alvoId).nome) + '.</b> Encaixe no contorno laranja — ' +
          esc(onde.charAt(0).toLowerCase() + onde.slice(1));
      }
      else if (S.ordemRigida) fig.innerHTML = '<b>FIG. — gabinete em corte.</b> Todas as peças estão no lugar — confira o resultado na bancada de testes.';
      else fig.innerHTML = '<b>FIG. — gabinete em corte.</b> Escolha uma peça no índice: o vão dela acende no gabinete.';
    }
  }

  /* O índice é a única lista de peças da bancada. Ele faz o trabalho que antes
     era dividido entre duas listas iguais — esta e a bandeja do rodapé — e
     ainda mostra o ícone, o nível e o preço de cada uma. */
  function renderIndice() {
    var box = $('#idx-rows');
    box.innerHTML = '';
    var prox = proximaPeca();
    CAT.ORDEM.forEach(function (id, i) {
      var lv = S.pc[id], p = CAT.porId(id);
      var tem = lv !== null && lv !== undefined;
      var r = criar('div', 'idx-row' + (tem ? ' done' : (podeAgora(id) ? '' : ' lock')) + (S.foco === id ? ' cur' : ''));
      r.dataset.alvo = 'idx'; r.dataset.id = id;
      var nv = tem ? CAT.nivel(id, lv) : null;
      r.innerHTML =
        '<span class="n">' + String(i + 1).padStart(2, '0') + '</span>' +
        '<span class="ic">' + (ICONE[id] || '') + '</span>' +
        '<span class="p">' + esc(p.nome) + '</span>' +
        '<span class="m">' + esc(tem ? nv.nome : (podeAgora(id) ? 'escolher nível' : 'bloqueada')) + '</span>' +
        '<span class="pr">' + (tem ? brl(nv.preco) : '—') + '</span>' +
        '<span class="pt">' + (tem ? nv.pontos + ' pts' : '—') + '</span>';
      box.appendChild(r);
    });
    txt($('#idx-dica'), S.ordemRigida ? 'a próxima é a ' + String(CAT.ORDEM.indexOf(prox) + 1).padStart(2, '0') : 'ordem livre neste modo');

    /* o botão de ligar mora no pé do índice: nos outros lugares ele ficava
       longe do gabinete e, na bandeja, custava a altura que hoje é da caixa. */
    var pe = $('#idx-pe');
    if (pe) {
      var tudo = MOTOR.instaladas(S.pc) === 9;
      var h = tudo ? '<button class="btn grande" id="bt-ligar" type="button">ligar o pc</button>' : '';
      if (pe.innerHTML !== h) pe.innerHTML = h;
    }
  }

  function renderFicha() {
    var p = CAT.porId(S.foco);
    txt($('#ficha-titulo'), 'Ficha — ' + p.nome);
    txt($('#passo-titulo'), p.nome);
    var idx = CAT.ORDEM.indexOf(S.foco);
    $('#passo-num').innerHTML = String(idx + 1).padStart(2, '0') + '<small> / 09</small>';
    var lv = S.pc[S.foco];
    var desc = (lv !== null && lv !== undefined)
      ? 'instalado: ' + CAT.nivel(S.foco, lv).nome + '. escolha outro nível para trocar.'
      : p.verbo + ' ' + p.nome.toLowerCase() + ' — ' + p.funcao.split('.')[0] + '.';
    txt($('#passo-desc'), desc);
    $('#ficha-funcao').innerHTML = '<span class="lbl">FUNÇÃO:</span> ' + esc(p.funcao);
    txt($('#ficha-cur'), p.curiosidade);
    txt($('#cena-folio'), 'pág. 04 — passo ' + String(idx + 1).padStart(2, '0'));
  }

  function renderPrices() {
    var box = $('#prices'); box.innerHTML = '';
    var p = CAT.porId(S.foco), atual = S.pc[S.foco];
    var gasto = MOTOR.preco(S.pc);
    var reserva = atual !== null && atual !== undefined ? CAT.nivel(S.foco, atual).preco : 0;
    p.niveis.forEach(function (nv, i) {
      var travado = false;
      if (S.orcamento) {
        var depois = gasto - reserva + nv.preco;
        if (depois > S.orcamento && !(S.modo === 'diagnostico')) travado = true;
      }
      var r = criar('div', 'price' + (atual === i ? ' sel' : '') + (travado ? ' travado' : ''));
      r.dataset.alvo = 'nivel'; r.dataset.id = S.foco; r.dataset.n = String(i);
      r.innerHTML = '<span class="lv">' + CAT.ROTULO[CAT.NIVEIS[i]] + '</span>' +
        '<span class="w">' + esc(specDe(S.foco, nv)) + '</span>' +
        '<span class="pt">' + nv.pontos + ' pts</span>' +
        '<span class="v">' + brl(nv.preco) + '</span>';
      box.appendChild(r);
    });
    var co = $('#closeout');
    if (S.orcamento) {
      var sobra = S.orcamento - gasto;
      co.innerHTML = 'ORÇAMENTO <b>' + brl(S.orcamento) + '</b> · GASTO <b>' + brl(gasto) + '</b> · ' +
        (sobra >= 0 ? 'SOBRA <b>' + brl(sobra) + '</b>' : '<span class="ruim">ESTOUROU EM ' + brl(-sobra) + '</span>');
    } else {
      co.innerHTML = 'TOTAL PARCIAL <b>' + brl(gasto) + '</b> · ' + MOTOR.instaladas(S.pc) + ' de 9 peças';
    }
  }

  function renderFits() {
    var box = $('#fitbars'); box.innerHTML = '';
    var tent = copia(S.pc);
    if (tent[S.foco] === null || tent[S.foco] === undefined) tent[S.foco] = 0;
    var todos = MOTOR.compat(tent);
    var meus = todos.filter(function (c) { return c.peca === S.foco; });
    if (!meus.length) {
      box.appendChild(criar('div', 'fit', '<div class="t">' + CHECK + ' ENCAIXA</div><div class="d">Nada aqui impede esta peça de funcionar com o resto da máquina.</div>'));
    }
    meus.slice(0, 4).forEach(function (c) {
      box.appendChild(criar('div', 'fit ' + (c.nivel === 'erro' ? 'bad' : 'neutro'),
        '<div class="t">' + (c.nivel === 'erro' ? XIS : AVISO) + ' ' + esc(rotulo(c.codigo)) + '</div><div class="d">' + esc(c.texto) + '</div>'));
    });
  }
  function rotulo(c) {
    var M = {
      SOCKET: 'Soquete diferente', RAM: 'Memória diferente', SLOTS: 'Pentes demais', FORMATO: 'Placa não cabe',
      COMPRIMENTO: 'Vídeo longo demais', ALTURA: 'Cooler alto demais', 'SEM-COOLER': 'Falta o cooler',
      FONTE: 'Fonte insuficiente', 'FONTE-LIMITE': 'Fonte no limite', 'SEM-CABOS': 'Faltam os cabos'
    };
    return M[c] || c;
  }

  var hist = S.historico;
  function renderPerf() {
    var d = MOTOR.desempenho(S.pc);
    var av = MOTOR.avaliar(S.pc, contexto());
    var lim2 = d.gargalo.existe ? (d.gargalo.quem === 'cpu' ? 'processador' : 'placa de vídeo') : null;

    ['leve', 'medio', 'pesado'].forEach(function (t) {
      var v = d.fps[t];
      txt($('#fps-' + t), v == null ? '--' : String(v));
      if (v != null && hist[t][hist[t].length - 1] !== v) { hist[t].push(v); if (hist[t].length > 24) hist[t].shift(); }
      desenharSpk(t, hist[t], lim2 ? (t === 'pesado' && d.gargalo.existe) : false);
    });
    $('#fps-pesado').parentNode.classList.toggle('gargalo', d.gargalo.existe && d.fps.pesado != null);

    txt($('#v-export'), av.desempenho.exportSeg == null ? '--' : String(av.desempenho.exportSeg));
    txt($('#v-multi'), av.desempenho.multitarefa == null ? '--' : String(av.desempenho.multitarefa));
    txt($('#v-watts'), av.watts + (av.potenciaFonte ? ' / ' + av.potenciaFonte : ''));
    txt($('#u-watts'), av.potenciaFonte ? 'W · FONTE ' + av.usoFontePct + '%' : 'W · SEM FONTE');
    txt($('#v-temp'), av.tempC == null ? '--' : String(av.tempC));
    txt($('#v-preco'), String(av.preco).replace(/\B(?=(\d{3})+(?!\d))/g, '.'));
    txt($('#v-cb'), av.pontos > 0 ? av.custoBeneficio.toFixed(2) : '--');
    $('#row-temp').classList.toggle('perigo', av.tempC != null && av.tempC >= 95);
    $('#row-watts').classList.toggle('perigo', av.usoFontePct != null && av.usoFontePct >= 100);
    $('#row-watts').classList.toggle('win', av.potenciaFonte != null && av.usoFontePct != null && av.usoFontePct < 75);
    $('#row-export').classList.toggle('win', av.desempenho.exportSeg != null && av.desempenho.exportSeg <= 60);
    var melhor = perfilMelhor();
    txt($('#best-multi'), melhor ? 'MELHOR: ' + melhor : '');

    var box = $('#alerts'); box.innerHTML = '';
    /* o painel tem altura fixa: mostra os 3 alertas que mais importam, do
       mais grave para o mais brando, e deixa o resto fora em vez de cortar texto. */
    var peso = { critico: 0, atencao: 1, dica: 2, ok: 3 };
    var fila = av.alertas.slice().sort(function (a, b) { return (peso[a.nivel] || 9) - (peso[b.nivel] || 9); });
    fila.slice(0, 3).forEach(function (a) {
      box.appendChild(criar('div', 'alert ' + a.nivel, '<i></i><div><b>' + esc(a.titulo) + ':</b> ' + esc(a.texto) + '</div>'));
    });
    if (!av.alertas.length) box.appendChild(criar('div', 'alert dica', '<i></i><div><b>Comece a montar:</b> toque numa peça do índice e solte no contorno laranja.</div>'));
  }
  function desenharSpk(t, arr, marcar) {
    var el = $('#spk-' + t); if (!el) return;
    var cap = Math.max(60, Math.max.apply(null, arr.concat([60])));
    var pts = [];
    if (arr.length <= 1) { pts = ['0,20', '150,20']; }
    else {
      for (var i = 0; i < arr.length; i++) {
        var x = (i / (arr.length - 1)) * 150;
        var y = 20 - lim(arr[i] / cap, 0, 1) * 17;
        pts.push(x.toFixed(1) + ',' + y.toFixed(1));
      }
    }
    el.setAttribute('points', pts.join(' '));
    if (marcar) el.setAttribute('stroke-width', '5');
  }
  function perfilMelhor() {
    if (S.modo !== 'perfis') return null;
    var p = perfilAtual(); if (!p) return null;
    return 'META ' + p.nome.toLowerCase();
  }
  function perfilAtual() {
    for (var i = 0; i < CAT.PERFIS.length; i++) if (CAT.PERFIS[i].id === S.perfil) return CAT.PERFIS[i];
    return null;
  }

  function contexto() {
    return { tempoLimite: S.tempoLimite, tempoSeg: S.tempoSeg, erros: S.erros, orcamento: S.orcamento };
  }

  function atualizarTudo() {
    renderIndice(); renderFicha(); renderPrices(); renderFits(); renderPerf(); renderCasos();
  }

  /* ---------------- pegar e encaixar ---------------- */
  function escolherNivel(id, n) {
    var p = CAT.porId(id), nv = p.niveis[n];
    if (!nv) return;
    if (S.orcamento) {
      var atual = S.pc[id];
      var reserva = atual !== null && atual !== undefined ? CAT.nivel(id, atual).preco : 0;
      if (MOTOR.preco(S.pc) - reserva + nv.preco > S.orcamento && S.modo !== 'diagnostico') {
        SOM.erro(); avisar('Isso estoura o orçamento de ' + brl(S.orcamento) + '. Tente um nível abaixo.', 'erro');
        return;
      }
    }
    S.preso = { id: id, n: n };
    S.foco = id;
    SOM.pegar();
    atualizarTudo();
    var mao = $('#mao');
    if (mao) {
      mao.classList.add('on');
      var ic = $('.m-peca', mao); if (ic) ic.innerHTML = ICONE[id] || '';
      txt($('.m-nome', mao), p.nome + ' — ' + nv.nome);
    }
    avisar('Leve ' + p.nome.toLowerCase() + ' até o contorno laranja e solte em qualquer lugar do gabinete.', 'dica');
  }

  function tentarEncaixar(slotId, suave) {
    if (!S.preso) return;
    var id = S.preso.id, n = S.preso.n;
    /* Acertar um vão de 30 px girado em 3D é mira de circo, e ninguém devia
       perder a peça por isso. Por isso o corpo do gabinete (.front e #mobo,
       os que levam data-suave) perdoa a mira: soltar a peça em QUALQUER ponto
       dele vale como soltar no lugar certo. Antes isso só valia para o
       gabinete e para o modo de ordem real; no modo livre o visitante levava
       um "Quase —" e ficava sem saber o que fazer. O que continua sendo erro é
       cair num vão específico que não é o dela: aí a bancada ensina, e o aviso
       é inequívoco. */
    var cabendo = !S.ordemRigida || podeAgora(id);
    var imantado = slotId !== id && suave && cabendo;
    if (slotId !== id && !imantado) {
      tremer();
      if (suave || !cabendo) {
        var fora = S.ordemRigida ? MOTOR.porqueNaoAgora(S.pc, id) : null;
        if (fora) {
          S.erros++; registrarErro('fora de ordem'); SOM.ordem();
          if (S.tempoLimite) S.penalidade = (S.penalidade || 0) + 10;
          avisar('Fora de ordem — ' + fora, 'erro');
          return;
        }
        SOM.soltar();
        avisar('Ainda não é aqui. ' + lugarDe(id), 'dica');
      } else {
        S.erros++;
        registrarErro('peça no lugar errado');
        SOM.erro();
        avisar('Essa peça não entra aqui. ' + lugarDe(id), 'erro');
      }
      return;
    }
    if (S.ordemRigida) {
      var porque = MOTOR.porqueNaoAgora(S.pc, id);
      if (porque) {
        S.erros++;
        registrarErro('fora de ordem');
        SOM.ordem();
        tremer();
        if (S.tempoLimite) { S.penalidade = (S.penalidade || 0) + 10; }
        avisar('Fora de ordem — ' + porque, 'erro');
        return;
      }
    }
    var troca = S.pc[id] !== null && S.pc[id] !== undefined;
    S.pc[id] = n;
    S.preso = null;
    S.foco = id;
    var mao = $('#mao'); if (mao) mao.classList.remove('on');
    SOM.encaixe();
    registrarPeca(id);
    var c3 = $('#case3d');
    if (c3) { c3.classList.add('ok-flash'); setTimeout(function () { c3.classList.remove('ok-flash'); }, 420); }
    atualizarTudo();
    avisar((troca ? 'Trocado: ' : 'Encaixado: ') + CAT.porId(id).nome + ' — ' + CAT.nivel(id, n).nome + '. ' + CAT.porId(id).curiosidade, 'ok');
    verificarFim();
  }
  var LUGAR = {
    gabinete: 'O gabinete é a própria caixa: solte em qualquer ponto da estrutura.',
    placamae: 'A placa-mãe é a placa escura no fundo, com o encaixe quadrado e as ranhuras compridas.',
    processador: 'O processador entra no encaixe quadrado, no alto da placa-mãe.',
    cooler: 'O cooler vai por cima do processador — sobre o mesmo quadrado.',
    ram: 'A memória entra nas ranhuras compridas, à direita do processador.',
    ssd: 'O SSD fica na baia retangular, embaixo, à direita.',
    gpu: 'A placa de vídeo entra na ranhura comprida que atravessa a parte de baixo da placa.',
    fonte: 'A fonte vai na baia quadrada, no canto de baixo, à esquerda.',
    cabos: 'Os cabos correm pela faixa de baixo, ligando a fonte à placa-mãe e às baias.'
  };
  function lugarDe(id) { return LUGAR[id] || ''; }
  function tremer() {
    var c = $('#case3d');
    if (!c) return;
    c.classList.remove('treme');
    void c.offsetWidth;
    c.classList.add('treme');
  }
  function desfazer() {
    if (S.preso) {
      S.preso = null;
      var m = $('#mao'); if (m) m.classList.remove('on');
      atualizarTudo(); SOM.desfazer(); avisar('Peça devolvida.', 'dica'); return;
    }
    var ultima = null;
    for (var i = CAT.ORDEM.length - 1; i >= 0; i--) if (S.pc[CAT.ORDEM[i]] !== null && S.pc[CAT.ORDEM[i]] !== undefined) { ultima = CAT.ORDEM[i]; break; }
    if (!ultima) { avisar('Não há nada para desfazer ainda.', 'dica'); return; }
    S.pc[ultima] = null; atualizarTudo(); SOM.desfazer(); avisar('Removido: ' + CAT.porId(ultima).nome + '.', 'dica');
  }
  function verificarFim() {
    var acabou;
    if (S.modo === 'diagnostico') acabou = saude().ok;
    else acabou = MOTOR.instaladas(S.pc) === 9;
    if (acabou && !S.tempoAcabou) setTimeout(function () { if (S.tela === 'montagem') fim(); }, 700);
  }
  function saude() {
    var erros = MOTOR.compat(S.pc).filter(function (c) { return c.nivel === 'erro'; });
    var t = MOTOR.temperatura(S.pc);
    return { ok: erros.length === 0 && t !== null && t <= 88, erros: erros, temp: t };
  }

  /* ============================================================
     5. BOOT
     ============================================================ */
  function fim() {
    S.tempoSeg = (performance.now() - S.inicio) / 1000 + (S.penalidade || 0);
    S.penalidade = 0;
    irPara('boot');
    rodarBoot();
  }
  var linhasBoot = [
    { k: 'BIOS', t: 'SWISS LAB BIOS v1.0 — verificação de hardware', tipo: 'info' },
    { k: 'ENERGIA', t: 'Fonte e cabos', codigos: ['FONTE', 'SEM-CABOS', 'FONTE-LIMITE'] },
    { k: 'MEMÓRIA', t: 'Pentes de memória', codigos: ['RAM', 'SLOTS'] },
    { k: 'CPU', t: 'Processador', codigos: ['SOCKET'] },
    { k: 'COOLER', t: 'Dissipador do processador', codigos: ['SEM-COOLER', 'ALTURA'] },
    { k: 'DISCO', t: 'Unidade de armazenamento', codigos: [] },
    { k: 'VÍDEO', t: 'Placa de vídeo', codigos: ['COMPRIMENTO', 'FORMATO'] },
    { k: 'SENSORES', t: 'Temperatura', codigos: [] }
  ];
  var bootTimers = [];
  function rodarBoot() {
    bootTimers.forEach(clearTimeout); bootTimers = [];
    var log = $('#log'); log.innerHTML = '';
    var av = MOTOR.avaliar(S.pc, contexto());
    var comp = MOTOR.compat(S.pc);
    var erro = MOTOR.temErro(S.pc);
    var cb = $('#case-boot');
    renderCasos();
    if (cb) cb.classList.remove('aceso');
    txt($('#boot-titulo'), 'Ligando…');
    txt($('#boot-nota'), '');
    SOM.ligar();

    var espera = 0;
    linhasBoot.forEach(function (L) {
      bootTimers.push(setTimeout(function () {
        var cls = '', st = 'OK';
        if (L.tipo === 'info') { st = ''; cls = ''; }
        else {
          var falhou = comp.filter(function (c) { return c.nivel === 'erro' && L.codigos.indexOf(c.codigo) >= 0; });
          if (falhou.length) { st = 'FALHOU'; cls = 'ruim'; }
          if (L.k === 'SENSORES') { st = (av.tempC == null ? '--' : av.tempC + ' °C'); cls = av.tempC != null && av.tempC >= 95 ? 'ruim' : 'ok'; }
        }
        var ln = criar('div', 'ln');
        ln.innerHTML = '<span class="t">' + L.k + '</span><span>' + esc(L.t) + '</span><span class="' + cls + '">' + esc(st) + '</span>';
        log.appendChild(ln);
      }, espera += 380));
    });

    bootTimers.push(setTimeout(function () {
      if (erro) {
        SOM.postErro();
        txt($('#boot-titulo'), 'O PC não ligou');
        $('#boot-nota').innerHTML = '<b>' + esc(rotulo(erro.codigo)) + '.</b> ' + esc(erro.texto) +
          '<div style="margin-top:14px"><button class="btn grande" id="bt-corrigir" type="button">voltar e corrigir</button></div>';
        registrarErro(erro.codigo);
        avisar('O teste falhou — volte e troque a peça apontada.', 'erro');
        return;
      }
      SOM.post();
      if (cb) cb.classList.add('aceso');
      txt($('#boot-titulo'), 'Testando…');
      var b = $('#bench'); b.innerHTML = '';
      var itens = [
        { n: 'FPS PESADO', v: av.desempenho.fps.pesado, max: 144, suf: '' },
        { n: 'EXPORTAR 1 MIN', v: av.desempenho.exportSeg, max: 300, suf: ' s', inv: true },
        { n: 'MULTITAREFA', v: av.desempenho.multitarefa, max: 300, suf: '' },
        { n: 'PONTOS TOTAIS', v: av.pontos, max: 60000, suf: '' }
      ];
      itens.forEach(function (it) {
        var l = criar('div', 'bl');
        var pct = it.v == null ? 0 : lim(it.inv ? (1 - it.v / it.max) : it.v / it.max, 0.02, 1) * 100;
        l.innerHTML = '<span>' + it.n + '</span><span class="trilho"><i></i></span><span class="n">' + (it.v == null ? '--' : it.v + it.suf) + '</span>';
        b.appendChild(l);
        setTimeout(function () { l.querySelector('i').style.width = pct + '%'; }, 60);
      });
      bootTimers.push(setTimeout(function () {
        SOM.vitoria();
        txt($('#boot-titulo'), 'Tudo pronto');
        $('#boot-nota').innerHTML = '<b>Nota ' + av.nota + ' de 1000 — conceito ' + av.letra + '.</b> ' +
          (av.selos.length ? 'Selos: ' + av.selos.map(function (s) { return s.nome; }).join(', ') + '. ' : '') +
          'Mostrando o resultado…';
        bootTimers.push(setTimeout(function () { if (S.tela === 'boot') fimDoBoot(); }, 2600));
      }, 1500));
    }, espera + 500));
  }
  function fimDoBoot() {
    registrarPartida();
    if (S.modo === 'duelo') {
      var av = MOTOR.avaliar(S.pc, contexto());
      S.duelo.r.push({ nome: S.nome || ('Jogador ' + S.duelo.fase), nota: av.nota, letra: av.letra, pc: copia(S.pc), preco: av.preco, pontos: av.pontos, custoBeneficio: av.custoBeneficio });
      if (S.duelo.fase === 1) { S.duelo.fase = 2; }
    }
    irPara('resultado');
  }
  function registrarPartida() {
    var av = MOTOR.avaliar(S.pc, contexto());
    var nome = (S.nome || '').trim() || 'Visitante';
    rank.push({ nome: nome, nota: av.nota, letra: av.letra, preco: av.preco, modo: CAT.modo(S.modo).nome, quando: Date.now() });
    rank.sort(function (a, b) { return b.nota - a.nota; });
    rank = rank.slice(0, 60);
    gravar(RANK_KEY, rank);
    stats.partidas = (stats.partidas || 0) + 1;
    stats.modos[S.modo] = (stats.modos[S.modo] || 0) + 1;
    MOTOR.compat(S.pc).forEach(function (c) { if (c.nivel === 'erro') registrarErro(c.codigo); });
    gravar(ST_KEY, stats);
  }
  function registrarPeca(id) { stats.pecas[id] = (stats.pecas[id] || 0) + 1; gravar(ST_KEY, stats); }
  function registrarErro(nome) { stats.erros[nome] = (stats.erros[nome] || 0) + 1; gravar(ST_KEY, stats); }

  /* ============================================================
     6. RESULTADO
     ============================================================ */
  function renderResultado() {
    var av = MOTOR.avaliar(S.pc, contexto());
    txt($('#nota-letra'), av.letra);
    txt($('#nota-num'), String(av.nota));
    var sb = $('#selos'); sb.innerHTML = '';
    if (!av.selos.length) sb.appendChild(criar('div', 'selo', '<span class="si">·</span><div><div class="sn">Sem selos desta vez</div><div class="sp">Equilibre processador e placa de vídeo para ganhar “Sem gargalo”.</div></div>'));
    av.selos.forEach(function (s, i) {
      sb.appendChild(criar('div', 'selo', '<span class="si">' + String(i + 1).padStart(2, '0') + '</span><div><div class="sn">' + esc(s.nome) + '</div><div class="sp">' + esc(s.porque) + '</div></div>'));
    });
    txt($('#cert-modo'), CAT.modo(S.modo).nome);
    txt($('#cert-pc'), MOTOR.instaladas(S.pc) + ' peças · ' + av.pontos + ' pts · ' + brl(av.preco));
    txt($('#cert-nota'), av.nota + ' / 1000 — conceito ' + av.letra);
    txt($('#cert-selos'), av.selos.length ? av.selos.map(function (s) { return s.nome; }).join(' · ') : '—');
    txt($('#cert-nome'), (S.nome || '').trim() || '________________');
    var inp = $('#in-nome'); if (inp && inp.value !== S.nome) inp.value = S.nome;
    desenharQR(av);
    renderRanking();
    montarDuelo();
    var bt = $('#bt-denovo');
    if (bt) txt(bt, naVezDoSegundo() ? 'passar para o jogador 2' : 'jogar de novo');
  }
  /* ---------------- a lista do que foi montado ---------------- */
  function renderCompras() {
    var lista = $('#com-lista');
    if (!lista) return;
    /* Mesma fonte do certificado: CAT.ORDEM + S.pc + CAT.nivel. Nada é
       recalculado aqui, então o total nunca discorda do que a bancada mostrou.
       A ordem percorre CAT.ORDEM em vez de uma lista fixa: uma décima peça no
       catálogo aparece nesta tela sem ninguém mexer neste arquivo. */
    lista.innerHTML = CAT.ORDEM.map(function (id, i) {
      var lv = S.pc[id];
      var tem = lv !== null && lv !== undefined;
      var p = CAT.porId(id);
      return '<div class="com-linha' + (tem ? '' : ' off') + '">' +
        '<span><b>' + String(i + 1).padStart(2, '0') + '</b> ' + esc(p.nome) + '</span>' +
        '<span class="com-nivel">' + (tem ? esc(CAT.nivel(id, lv).nome) : 'não instalada') + '</span>' +
        '<span class="com-preco">' + (tem ? brl(CAT.nivel(id, lv).preco) : '—') + '</span>' +
        '</div>';
    }).join('');
    txt($('#com-total'), brl(MOTOR.preco(S.pc)));

    var lojas = $('#com-lojas');
    if (lojas) {
      lojas.innerHTML = CAT.LOJAS.map(function (l) {
        return '<div class="com-loja"><b>' + esc(l.nome) + '</b><span>' + esc(l.onde) + '</span></div>';
      }).join('');
    }
    /* No duelo, "jogar de novo" não pode passar por cima da vez do jogador 2:
       o botão recebe o mesmo rótulo da tela de resultado. A ação em si é a
       mesma função (jogarDenovo), então o rodízio funciona igual das duas telas. */
    var bt = $('#bt-compras-denovo');
    if (bt) txt(bt, naVezDoSegundo() ? 'passar para o jogador 2' : 'jogar de novo');
  }
  /* o duelo está no intervalo entre o jogador 1 e o 2 */
  function naVezDoSegundo() {
    return S.modo === 'duelo' && !!S.duelo && S.duelo.fase === 2 && S.duelo.r.length < 2;
  }

  function desenharQR(av) {
    var cv = $('#qr'); if (!cv) return;
    if (!window.QRCode || !window.QRCode.toCanvas) {
      txt($('#qr-k'), 'Resultado salvo');
      txt($('#qr-s'), 'o gerador de QR não foi carregado');
      return;
    }
    var payload = 'SWISS LAB | ' + ((S.nome || '').trim() || 'Visitante') + ' | nota ' + av.nota + ' (' + av.letra + ') | ' +
      MOTOR.instaladas(S.pc) + ' pecas | ' + brl(av.preco) + ' | ' + av.pontos + ' pts | ' + CAT.modo(S.modo).nome;
    try {
      window.QRCode.toCanvas(cv, payload, { width: 240, margin: 1, errorCorrectionLevel: 'L', color: { dark: '#111111', light: '#FAFAF8' } }, function (e) {
        if (e) { txt($('#qr-s'), 'não foi possível desenhar o QR'); }
      });
    } catch (e) { txt($('#qr-s'), 'não foi possível desenhar o QR'); }
    txt($('#qr-k'), 'Leve seu PC no celular');
    txt($('#qr-s'), 'aponte a câmera: o resumo da montagem está dentro do código');
  }
  function renderRanking() {
    var box = $('#rank-lista'); if (!box) return;
    var n = S.rankAberto ? 10 : 5;
    box.innerHTML = rank.slice(0, n).map(function (r, i) {
      var e = (S.nome || '').trim() && r.nome === (S.nome || '').trim() && i === 0;
      return '<div class="rk' + (e ? ' eu' : '') + '"><span class="p">' + String(i + 1).padStart(2, '0') + '</span><span class="n">' + esc(r.nome) + '</span><span class="v">' + r.nota + '</span></div>';
    }).join('') || '<div class="rk"><span class="p">—</span><span class="n">nenhuma partida ainda</span><span class="v">—</span></div>';
    var bt = $('#bt-ver-rank');
    if (bt) txt(bt, S.rankAberto ? 'mostrar menos' : 'ver ranking completo');
  }
  function montarDuelo() {
    var antigo = $('#duelo-bloco'); if (antigo) antigo.parentNode.removeChild(antigo);
    if (S.modo !== 'duelo' || !S.duelo) return;
    var d = S.duelo;
    var bloco = criar('div', 'duelo-bloco'); bloco.id = 'duelo-bloco';
    if (d.r.length === 1) {
      bloco.innerHTML = '<div class="st-k">DUELO — VEZ DO SEGUNDO JOGADOR</div>' +
        '<p class="cert-pe">O jogador 1 já montou e está guardado. Passe o controle: clique em “passar para o jogador 2”. Os dois PCs serão comparados no fim.</p>';
    } else if (d.r.length >= 2) {
      var a = d.r[0], b = d.r[1];
      var venc = a.nota === b.nota ? 'empate' : (a.nota > b.nota ? a.nome : b.nome);
      bloco.innerHTML = '<div class="st-k">DUELO — COMPARAÇÃO FINAL</div>' +
        linha('JOGADOR', a.nome, b.nome) +
        linha('NOTA', a.nota, b.nota, true) +
        linha('CONCEITO', a.letra, b.letra) +
        linha('PONTOS', a.pontos, b.pontos) +
        linha('PREÇO', brl(a.preco), brl(b.preco)) +
        '<div class="cert-pe">' + (venc === 'empate' ? 'Empate técnico.' : '<b>' + esc(venc) + '</b> levou: o PC mais equilibrado pelo motor de desempenho.') + '</div>';
    }
    $('.res-meio').appendChild(bloco);
  }
  function linha(rot, va, vb, destaque) {
    return '<div class="cert-linha' + (destaque ? ' forte' : '') + '"><span>' + rot + '</span><b>' + esc(va) + ' &nbsp;·&nbsp; ' + esc(vb) + '</b></div>';
  }

  /* ============================================================
     7. PROFESSOR
     ============================================================ */
  function renderProfessor() {
    txt($('#st-partidas'), String(stats.partidas || 0));
    barras($('#st-pecas'), stats.pecas, function (k) { return CAT.porId(k) ? CAT.porId(k).nome : k; });
    barras($('#st-erros'), stats.erros, function (k) { return rotulo(k) === k ? k : rotulo(k); });
    barras($('#st-modos'), stats.modos, function (k) { return CAT.modo(k).nome; });
  }
  function barras(box, obj, nomear) {
    if (!box) return;
    var ent = [];
    for (var k in obj) if (obj[k]) ent.push([k, obj[k]]);
    if (!ent.length) { box.innerHTML = '<div class="barra"><span class="lb">ainda sem dados</span><span class="tr"></span><span class="vv">0</span></div>'; return; }
    ent.sort(function (a, b) { return b[1] - a[1]; });
    var max = ent[0][1];
    box.innerHTML = ent.slice(0, 5).map(function (e) {
      return '<div class="barra"><span class="lb">' + esc(nomear(e[0])) + '</span>' +
        '<span class="tr"><i style="width:' + Math.round(e[1] / max * 100) + '%"></i></span>' +
        '<span class="vv">' + e[1] + '</span></div>';
    }).join('');
  }

  /* ============================================================
     AJUDA, TEMA, SOM, CÂMERA
     ============================================================ */
  function toggleAjuda() { var a = $('#ajuda'); a.hidden = !a.hidden; }
  function aplicarPrefs() {
    document.documentElement.setAttribute('data-theme', prefs.tema);
    document.documentElement.setAttribute('data-daltonico', prefs.daltonico ? '1' : '0');
    txt($('#bt-tema'), prefs.tema === 'dark' ? 'claro' : 'escuro');
    $('#bt-tema').setAttribute('aria-pressed', prefs.tema === 'dark' ? 'true' : 'false');
    $('#bt-tema').title = prefs.tema === 'dark' ? 'Voltar ao modo claro' : 'Mudar para o modo escuro';
    $('#bt-som').setAttribute('aria-pressed', prefs.som ? 'true' : 'false');
    $('#bt-som').title = prefs.som ? 'Som ligado — clique para silenciar' : 'Som desligado — clique para ligar';
    $('#bt-camera').setAttribute('aria-pressed', ENTRADA && ENTRADA.fonte && ENTRADA.fonte() === 'maos' ? 'true' : 'false');
    $('#bt-daltonico').setAttribute('aria-pressed', prefs.daltonico ? 'true' : 'false');
    SOM.mudo(!prefs.som);
    gravar(PR_KEY, prefs);
  }
  function estadoMaos(e) {
    var el = $('#cam-estado'), t = $('#cam-txt');
    el.classList.toggle('on', e.estado === 'ok');
    var M = { carregando: 'LIGANDO A CÂMERA…', ok: (e.quantidade === 2 ? 'DUAS MÃOS' : 'MÃO DETECTADA'), 'sem-mao': 'SEM MÃO NA FRENTE' };
    txt(t, M[e.estado] || ('CÂMERA ' + (e.curto || 'DESLIGADA')));
    el.title = e.motivo || (e.estado === 'indisponivel' ? 'Clique em “câmera” para tentar de novo' : '');
    if (e.estado === 'indisponivel') { txt($('#cal-selo'), 'CÂMERA INDISPONÍVEL'); $('#cal-selo').className = 'cal-selo'; }
  }

  /* ============================================================
     Relógio, laço, ociosidade
     ============================================================ */
  function marcarAtividade() { S.ultimaAtividade = performance.now(); }
  var ultimoQuadro = 0;
  function laco(now) {
    var dt = ultimoQuadro ? now - ultimoQuadro : 16;
    ultimoQuadro = now;

    /* relógio de parede */
    if (!laco._rel || now - laco._rel > 10000) {
      laco._rel = now;
      var d = new Date();
      txt($('#relogio'), String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'));
    }
    animarOrbita(dt);
    if (S.tela === 'calibracao') atualizarCalibracao(dt);

    /* tempo de jogo */
    if (S.tela === 'montagem' && S.inicio) {
      S.tempoSeg = (now - S.inicio) / 1000 + (S.penalidade || 0);
      if (S.tempoLimite) {
        var resta = S.tempoLimite - S.tempoSeg;
        $('#st-dir').innerHTML = 'TEMPO <span class="' + (resta < 20 ? 'perigo' : 't') + '">' + mmss(resta) + '</span>';
        if (resta <= 0 && !S.tempoAcabou) { S.tempoAcabou = true; SOM.tempo(); avisar('Tempo esgotado! Vamos ver o que você montou.', 'erro'); fim(); return requestAnimationFrame(laco); }
      } else {
        $('#st-dir').innerHTML = 'TEMPO <span class="t">' + mmss(S.tempoSeg) + '</span>';
      }
    }

    /* cursor, alvo e anel */
    moverCursor(S.ptr);
    var a = alvoEm(S.ptr.x, S.ptr.y);
    var k = chaveDe(a);
    if (k !== S.chave) {
      S.chave = k; S.tAlvo = now; S.jaAtivou = false;
      if (ENTRADA.preso()) S.tPegou = now;
      destaque(a);
    }
    var prog = 0;
    if (a && !S.jaAtivou) {
      var travado = S.preso && a.dataset.alvo === 'slot';
      if (!travado) {
        prog = ENTRADA.preso() ? (now - S.tPegou) / ESPERA_PINCA : (now - S.tAlvo) / ESPERA_MIRA;
        prog = lim(prog, 0, 1);
        if (prog >= 1) { S.jaAtivou = true; ativar(a); prog = 1; }
      }
    }
    S.prog = prog;
    anel(prog);

    /* a peça na mão vive dentro da cena, então a posição é relativa a ela */
    var mao = $('#mao'), viz = $('#case .viz');
    if (viz && mao) {
      if (S.preso && S.tela === 'montagem') {
        var r = viz.getBoundingClientRect();
        mao.classList.add('on');
        mao.style.left = (S.ptr.x - (r.left - fit.dx) / fit.s + 54) + 'px';
        mao.style.top = (S.ptr.y - (r.top - fit.dy) / fit.s + 20) + 'px';
      } else mao.classList.remove('on');
    }

    /* quiosque: volta sozinho depois de 90 s parado */
    if (now - S.ultimaAtividade > 90000 && S.tela !== 'atracao') {
      S.preso = null; S.duelo = null;
      irPara('atracao');
      avisar('Tela reiniciada por inatividade.', 'dica');
    }
    requestAnimationFrame(laco);
  }
  function destaque(a) {
    $$('.idx-row.hover,.price.hover,.mod-row.hover').forEach(function (e) { e.classList.remove('hover'); });
    if (a && a.classList) a.classList.add('hover');
  }

  /* `porClique` separa o clique do simples passar por cima: parar em cima de uma
     peça do índice só abre a ficha dela; clicar (ou fazer a pinça) já a levanta,
     que é o gesto que o visitante espera de uma bancada de montagem. */
  function ativar(a, porClique) {
    if (!a) return;
    var t = a.dataset ? a.dataset.alvo : null;
    marcarAtividade();
    SOM.destravar();
    if (t === 'slot') { if (S.preso) tentarEncaixar(a.dataset.slot, !!a.dataset.suave); return; }
    if (t === 'idx' || t === 'peca') {
      var id = a.dataset.id;
      focarPeca(id);
      if ((porClique || ENTRADA.preso()) && podeAgora(id)) {
        var lv = S.pc[id];
        escolherNivel(id, (lv !== null && lv !== undefined) ? lv : 0);
      }
      return;
    }
    if (t === 'nivel') { escolherNivel(a.dataset.id, parseInt(a.dataset.n, 10)); return; }
    if (t === 'modo') { escolherModo(a.dataset.id); return; }
    if (t === 'perfil') { S.perfil = a.dataset.id; SOM.mover(); renderModos(); return; }
    if (t === 'caso') { S.casoId = a.dataset.id; SOM.mover(); renderModos(); return; }
    if (t === 'orc') { S.orcamento = parseInt(a.dataset.id, 10); SOM.mover(); renderModos(); return; }
    if (t === 'comecar' || a.id === 'atr-acao') { SOM.pegar(); irPara('calibracao'); return; }
    if (a.tagName === 'INPUT') { a.focus(); return; }
    if (a.tagName === 'BUTTON') { a.click(); return; }
  }

  /* ============================================================
     ÍCONES das peças (traço fino, sem preenchimento)
     ============================================================ */
  var ICONE = {
    gabinete: '<svg viewBox="0 0 38 28" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="6" y="1" width="26" height="26"/><path d="M10 5h18M10 22h10"/></svg>',
    placamae: '<svg viewBox="0 0 38 28" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="2" y="3" width="34" height="22"/><rect x="7" y="8" width="9" height="9"/><path d="M21 8h11M21 13h11M21 18h7"/></svg>',
    processador: '<svg viewBox="0 0 38 28" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="10" y="4" width="18" height="18"/><rect x="15" y="9" width="8" height="8"/><path d="M14 1v3M19 1v3M24 1v3M14 22v3M19 22v3M24 22v3M7 9h3M7 14h3M7 19h3M28 9h3M28 14h3M28 19h3"/></svg>',
    cooler: '<svg viewBox="0 0 38 28" fill="none" stroke="currentColor" stroke-width="1.6"><circle cx="19" cy="14" r="11"/><circle cx="19" cy="14" r="3.5"/><path d="M19 3v7M19 18v7M8 14h7M23 14h7"/></svg>',
    ram: '<svg viewBox="0 0 38 28" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="3" y="6" width="32" height="13"/><path d="M8 19v4M14 19v4M19 19v4M24 19v4M30 19v4M8 10h4M15 10h4M22 10h4M29 10h3"/></svg>',
    ssd: '<svg viewBox="0 0 38 28" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="4" y="7" width="30" height="15"/><path d="M9 12h9M9 16h5M27 12v6"/></svg>',
    gpu: '<svg viewBox="0 0 38 28" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="2" y="8" width="30" height="13"/><circle cx="11" cy="14.5" r="4"/><circle cx="22" cy="14.5" r="4"/><path d="M32 21v4M13 21v3"/></svg>',
    fonte: '<svg viewBox="0 0 38 28" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="4" y="4" width="30" height="20"/><circle cx="15" cy="14" r="7"/><path d="M15 7v14M8 14h14M28 8h4M28 12h4"/></svg>',
    cabos: '<svg viewBox="0 0 38 28" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M6 4v8a6 6 0 0 0 6 6h6a6 6 0 0 1 6 6v4M20 4v6a6 6 0 0 0 6 6h6"/><rect x="1" y="1" width="9" height="5"/><rect x="28" y="22" width="9" height="5"/></svg>'
  };
  var CHECK = '<svg class="check" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="3"><path d="M3 11l5 5L17 4"/></svg>';
  var XIS = '<svg class="check" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="3"><path d="M4 4l12 12M16 4L4 16"/></svg>';
  var AVISO = '<svg class="check" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="3"><path d="M10 3v9M10 16.5v.5"/></svg>';

  /* ============================================================
     INICIALIZAÇÃO
     ============================================================ */
  function iniciar() {
    rank = ler(RANK_KEY, []);
    stats = ler(ST_KEY, { partidas: 0, pecas: {}, erros: {}, modos: {} });
    prefs = ler(PR_KEY, prefs);
    aplicarPrefs();
    encaixar();
    window.addEventListener('resize', encaixar);

    /* O gabinete é construído aqui e vive em três telas. O da atração é
       vitrine: fica sólido mesmo com o catálogo vazio, porque num cartaz uma
       caixa vazia não diz nada. */
    var ca = $('#case-atr');
    if (ca) { ca.innerHTML = casco(); ca.classList.add('vitrine'); }
    var cb = $('#case-boot');
    if (cb) cb.innerHTML = casco();
    var c3 = $('#case3d');
    if (c3) c3.innerHTML = casco();

    $('#atr-acao').dataset.alvo = 'comecar';

    /* entrada unificada: mouse, toque, teclado e mãos */
    ENTRADA.iniciar({
      alvo: document.body,
      paraPalco: function (x, y) { return { x: (x - fit.dx) / fit.s, y: (y - fit.dy) / fit.s }; }
    });
    ENTRADA.on('mover', function (p) { S.ptr = p; S.ptrVivo = true; marcarAtividade(); });
    ENTRADA.on('pegar', function () { marcarAtividade(); SOM.destravar(); });
    ENTRADA.on('soltar', function () {
      marcarAtividade();
      if (S.preso) {
        var a = alvoEm(S.ptr.x, S.ptr.y);
        if (a && a.dataset.alvo === 'slot') tentarEncaixar(a.dataset.slot, !!a.dataset.suave);
      }
    });
    ENTRADA.on('acao', function () { marcarAtividade(); ativar(alvoEm(S.ptr.x, S.ptr.y), true); });
    ENTRADA.on('desfazer', function () { marcarAtividade(); if (S.tela === 'montagem') desfazer(); });
    /* Dois caminhos para o mesmo par de eixos: a mão manda o deslocamento desde
       o começo do gesto (abs/absY, medido em larguras de mão) e o teclado manda
       um passo em graus (delta/deltaY). O gesto guarda o ângulo que o gabinete
       tinha quando o V se formou — sem isso a caixa saltaria para a posição da
       mão toda vez que o gesto começasse. */
    ENTRADA.on('giro', function (d) {
      giroBase = d.ativo ? { y: S.rotY, x: S.rotX } : null;
      var c = $('#cursor'); if (c) c.classList.toggle('girando', !!d.ativo);
      /* Com a transição de 0,3 s ligada, cada quadro do gesto começava uma
         animação NOVA a partir de onde o desenho estava: o gabinete ficava
         sempre atrás da mão e o gesto parecia pesado. No gesto contínuo o
         ângulo vai direto; a transição continua valendo para os passos do
         teclado e para a roda, que são movimentos discretos. */
      var k = $('#case3d'); if (k) k.classList.toggle('girando', !!d.ativo);
    });
    ENTRADA.on('girar', function (d) {
      if (d.abs !== undefined || d.absY !== undefined) {
        if (!giroBase) giroBase = { y: S.rotY, x: S.rotX };
        S.rotY = lim(giroBase.y + (d.abs || 0) * GANHO_GIRO, ROT_Y_MIN, ROT_Y_MAX);
        S.rotX = lim(giroBase.x + (d.absY || 0) * GANHO_INCLINA, ROT_X_MIN, ROT_X_MAX);
      } else {
        S.rotY = lim(S.rotY + (d.delta || 0), ROT_Y_MIN, ROT_Y_MAX);
        S.rotX = lim(S.rotX + (d.deltaY || 0), ROT_X_MIN, ROT_X_MAX);
      }
      marcarAtividade();
      aplicarGiro();
    });
    ENTRADA.on('zoom', function (d) { S.zoom = lim(S.zoom + d.delta * 0.04, ZOOM_MIN, ZOOM_MAX); aplicarGiro(); });
    ENTRADA.on('menu', function () { toggleAjuda(); });
    ENTRADA.on('quadro', desenharMao);
    ENTRADA.on('maos', estadoMaos);
    ENTRADA.on('fonte', function (e) { txt($('#c-fonte'), e.nome.toUpperCase()); });

    /* botões fixos */
    $('#bt-tema').addEventListener('click', function () { prefs.tema = prefs.tema === 'dark' ? 'light' : 'dark'; aplicarPrefs(); });
    $('#bt-som').addEventListener('click', function () { prefs.som = !prefs.som; aplicarPrefs(); if (prefs.som) { SOM.destravar(); SOM.mover(); } });
    $('#bt-daltonico').addEventListener('click', function () { prefs.daltonico = !prefs.daltonico; aplicarPrefs(); });
    $('#bt-ajuda').addEventListener('click', toggleAjuda);
    $('#bt-fechar-ajuda').addEventListener('click', toggleAjuda);
    $('#bt-camera').addEventListener('click', function () {
      if (ENTRADA.fonte() === 'maos') { ENTRADA.desligarMaos(); avisar('Câmera desligada.', 'dica'); return; }
      /* ligar a câmera leva alguns segundos e pede permissão do navegador: a
         tela de calibração é onde o vídeo, o anel e o motivo da falha aparecem. */
      if (S.tela === 'calibracao') { cal.tentou = false; tentarCamera(); }
      else { irPara('calibracao'); }
    });
    $('#bt-sem-camera').addEventListener('click', function () { ENTRADA.desligarMaos(); avisar('Jogando com mouse, toque e teclado.', 'dica'); irPara('modos'); });
    $('#bt-tentar-camera').addEventListener('click', function () { cal.tentou = false; tentarCamera(); });
    $('#bt-voltar-atr').addEventListener('click', function () { irPara('atracao'); });
    $('#bt-comecar').addEventListener('click', function () { SOM.destravar(); comecar(); });
    $('#bt-professor').addEventListener('click', function () { irPara('professor'); });
    $('#bt-voltar-mod').addEventListener('click', function () { irPara('modos'); });
    $('#bt-reset-rank').addEventListener('click', function () { rank = []; gravar(RANK_KEY, rank); renderProfessor(); avisar('Ranking zerado.', 'dica'); });
    $('#bt-reset-tudo').addEventListener('click', function () { rank = []; stats = { partidas: 0, pecas: {}, erros: {}, modos: {} }; gravar(RANK_KEY, rank); gravar(ST_KEY, stats); renderProfessor(); avisar('Ranking e estatísticas zerados.', 'dica'); });
    /* Uma função para as duas telas que oferecem "jogar de novo" (resultado e
       peças e onde comprar). Se o duelo está esperando o jogador 2, ela faz o
       rodízio em vez de recomeçar — senão quem estivesse na tela de compras
       apagaria a montagem do jogador 1 sem passar a vez. */
    function jogarDenovo() {
      if (naVezDoSegundo()) {
        S.pc = {}; CAT.ORDEM.forEach(function (id) { S.pc[id] = null; });
        S.nome = ''; comecar(); return;
      }
      comecar();
    }
    $('#bt-denovo').addEventListener('click', jogarDenovo);
    $('#bt-compras-denovo').addEventListener('click', jogarDenovo);
    $('#bt-compras').addEventListener('click', function () { irPara('compras'); });
    $('#bt-compras-voltar').addEventListener('click', function () { irPara('resultado'); });
    $('#bt-trocar-modo').addEventListener('click', function () { S.duelo = null; irPara('modos'); });
    $('#bt-ver-rank').addEventListener('click', function () { S.rankAberto = !S.rankAberto; renderRanking(); });
    $('#in-nome').addEventListener('input', function () {
      S.nome = this.value.slice(0, 22);
      txt($('#cert-nome'), S.nome.trim() || '________________');
      desenharQR(MOTOR.avaliar(S.pc, contexto()));
    });

    /* qualquer tecla/clique destrava o áudio e reinicia o relógio de ociosidade */
    ['keydown', 'mousedown', 'touchstart', 'wheel'].forEach(function (ev) {
      window.addEventListener(ev, function () { SOM.destravar(); marcarAtividade(); }, { passive: true });
    });
    /* A roda do mouse dá zoom — a ajuda prometia isso e não existia: o único
       ouvinte de 'wheel' só destravava o áudio. Só na bancada, que é onde o
       gabinete está na tela para ser olhado de perto. */
    window.addEventListener('wheel', function (e) {
      if (S.tela !== 'montagem') return;
      S.zoom = lim(S.zoom - e.deltaY * 0.0012, ZOOM_MIN, ZOOM_MAX);
      aplicarGiro();
    }, { passive: true });
    document.addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('button, .idx-row, .price, .mod-row');
      if (b) { SOM.destravar(); marcarAtividade(); }
    });
    document.addEventListener('click', function (e) {
      if (e.target.id === 'bt-corrigir') irPara('montagem');
      if (e.target.id === 'bt-ligar') { S.tempoAcabou = false; fim(); }
    });

    /* document.title como sinal de vida para o teste */
    document.title = 'SWISS LAB — pronto';
    window.SWISSLAB = {
      S: S, irPara: irPara, comecar: comecar, focar: focarPeca,
      escolherNivel: escolherNivel, encaixar: tentarEncaixar, ativar: ativar,
      motor: MOTOR, cat: CAT, fim: fim, irParaBoot: function () { fim(); },
      /* o zoom só mudava por gesto, e aplicarGiro() é quem o escreve no
         transform — mexer em S.zoom por fora não redesenhava nada. O caminho
         do gesto, exposto, para o teste poder provar a mira no zoom mínimo. */
      zoomPara: function (z) { S.zoom = lim(z, ZOOM_MIN, ZOOM_MAX); aplicarGiro(); }
    };

    irPara('atracao');
    requestAnimationFrame(laco);
  }

  function aplicarGiro() {
    var c = $('#case3d');
    if (c) c.style.transform = 'rotateY(' + S.rotY + 'deg) rotateX(' + S.rotX + 'deg) scale(' + (ESCALA * S.zoom + (S.zoom - 1) * 0.1) + ')';
    /* a vitrine da atração balança devagar em vez de girar: o fundo da caixa é
       oco e uma volta inteira mostraria a parede de trás por vários segundos. */
    var a = $('#case-atr');
    if (a) a.style.transform = 'rotateY(' + (-22 + Math.sin(orbitaAng) * 20) + 'deg) rotateX(6deg) scale(.60)';
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar);
  else iniciar();
})();
