/* ============================================================
   ENTRADA — uma única camada para TODAS as formas de apontar.
   Mouse, toque, teclado e mãos (MediaPipe) produzem exatamente o
   mesmo cursor e os mesmos eventos, então o app não sabe — nem
   precisa saber — de onde veio o gesto.

   Eventos:
     mover    {x,y}            cursor andou (coordenadas do palco)
     pegar    {}               fechou a pinça / pressionou
     soltar   {}               abriu a pinça / soltou
     acao     {}               confirmação explícita (clique curto, polegar)
     desfazer {}               punho fechado 1 s / tecla Z
     girar    {abs, absY}      dois dedos: giro da mão DESDE o começo do gesto
     girar    {delta, deltaY}  teclado: passo fixo, em graus
     giro     {ativo}          começou / terminou o gesto de girar
     zoom     {delta}          duas mãos afastando / roda / +-
     menu     {}               Esc / dois dedos parados (toque)
     fonte    {nome}           trocou a fonte de entrada
     maos     {estado, motivo} estado do rastreio da câmera
   ============================================================ */
window.ENTRADA = (function () {
  'use strict';

  var ouvintes = {};
  var fonte = 'mouse';
  var paraPalco = function (x, y) { return { x: x, y: y }; };
  var preso = false;         // pinça fechada / botão pressionado
  var maos = null;           // instância do HandLandmarker
  var video = null, laco = null, stream = null;
  var ultimo = { x: 960, y: 540 };
  var punhoDesde = 0, punhoAvisado = false;
  var giroAtivo = false, giroBase = null;   // dedos em V: onde a mão estava quando o gesto começou

  function on(ev, fn) { (ouvintes[ev] = ouvintes[ev] || []).push(fn); return function () { off(ev, fn); }; }
  function off(ev, fn) { ouvintes[ev] = (ouvintes[ev] || []).filter(function (f) { return f !== fn; }); }
  function emit(ev, dados) { (ouvintes[ev] || []).forEach(function (f) { try { f(dados || {}); } catch (e) { console.error(e); } }); }

  function trocarFonte(nome) { if (fonte !== nome) { fonte = nome; emit('fonte', { nome: nome }); } }

  function mover(x, y) {
    var p = paraPalco(x, y);
    ultimo = p;
    emit('mover', p);
  }

  function fechar() { if (!preso) { preso = true; emit('pegar', {}); } }
  function abrir() { if (preso) { preso = false; emit('soltar', {}); } }
  function enviarAcao() { emit('acao', {}); }

  /* ============================================================
     MOUSE E TOQUE
     ============================================================ */
  function ligarPonteiro(el) {
    el.addEventListener('mousemove', function (e) { trocarFonte('mouse'); mover(e.clientX, e.clientY); });
    el.addEventListener('mousedown', function (e) { trocarFonte('mouse'); mover(e.clientX, e.clientY); fechar(); });
    window.addEventListener('mouseup', function (e) { if (fonte === 'mouse') { abrir(); } });
    el.addEventListener('contextmenu', function (e) { e.preventDefault(); });

    /* Um dedo pega e arrasta; DOIS dedos giram o gabinete. Antes os dois dedos
       só abriam a ajuda, e por isso não sobrava gesto para girar na tela de
       toque. Agora um toque de dois dedos PARADO ainda abre a ajuda, e dois
       dedos que andam giram — o mesmo gesto de duas velocidades que a mão faz
       com o V. */
    var toque2 = null;
    el.addEventListener('touchstart', function (e) {
      trocarFonte('toque');
      if (e.touches.length === 2) {
        abrir();
        var mx = (e.touches[0].clientX + e.touches[1].clientX) / 2;
        var my = (e.touches[0].clientY + e.touches[1].clientY) / 2;
        toque2 = { x: mx, y: my, x0: mx, y0: my, andou: false };
        emit('giro', { ativo: true });
        return;
      }
      var t = e.touches[0]; mover(t.clientX, t.clientY); fechar();
    }, { passive: true });
    el.addEventListener('touchmove', function (e) {
      if (toque2 && e.touches.length === 2) {
        var mx = (e.touches[0].clientX + e.touches[1].clientX) / 2;
        var my = (e.touches[0].clientY + e.touches[1].clientY) / 2;
        if (Math.abs(mx - toque2.x0) > 10 || Math.abs(my - toque2.y0) > 10) toque2.andou = true;
        /* meio palmo de tela arrastado = um quarto de volta, igual à mão */
        emit('girar', { abs: (mx - toque2.x0) / (window.innerWidth * 0.5),
                        absY: (my - toque2.y0) / (window.innerHeight * 0.5) });
        e.preventDefault();
        return;
      }
      var t = e.touches[0]; mover(t.clientX, t.clientY); e.preventDefault();
    }, { passive: false });
    el.addEventListener('touchend', function () {
      if (toque2) {
        var parado = !toque2.andou;
        toque2 = null;
        emit('giro', { ativo: false });
        if (parado) emit('menu', {});
        return;
      }
      abrir();
    });

    /* O clique do navegador é capturado ANTES de chegar ao botão.
       Assim o app decide a ativação e ela acontece uma vez só —
       sem o clique nativo disparar o mesmo botão em dobro.
       Cliques sintéticos (a.click() que o próprio app faz) passam
       direto: são eles que executam a ação de verdade. */
    document.addEventListener('click', function (e) {
      if (!e.isTrusted) return;
      var t = e.target;
      if (!t || !t.closest || !t.closest('#stage')) return;
      if (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'LABEL' || t.isContentEditable) return;
      e.stopPropagation();
      e.preventDefault();
      mover(e.clientX, e.clientY);
      enviarAcao();
    }, true);
  }

  /* ============================================================
     TECLADO — paridade total com a mão (o briefing exige)
     ============================================================ */
  function ligarTeclado() {
    window.addEventListener('keydown', function (e) {
      // digitando num campo? o teclado é do visitante, não do jogo.
      var al = e.target || {};
      if (al.tagName === 'INPUT' || al.tagName === 'TEXTAREA' || al.isContentEditable) return;
      trocarFonte('teclado');
      var passo = e.shiftKey ? 90 : 36;
      switch (e.key) {
        case 'ArrowLeft': ultimo = { x: Math.max(0, ultimo.x - passo), y: ultimo.y }; emit('mover', ultimo); e.preventDefault(); break;
        case 'ArrowRight': ultimo = { x: Math.min(1920, ultimo.x + passo), y: ultimo.y }; emit('mover', ultimo); e.preventDefault(); break;
        case 'ArrowUp': ultimo = { x: ultimo.x, y: Math.max(0, ultimo.y - passo) }; emit('mover', ultimo); e.preventDefault(); break;
        case 'ArrowDown': ultimo = { x: ultimo.x, y: Math.min(1080, ultimo.y + passo) }; emit('mover', ultimo); e.preventDefault(); break;
        case 'Enter': case ' ':
          if (preso) { abrir(); } else { fechar(); }
          e.preventDefault(); break;
        case 'z': case 'Z': emit('desfazer', {}); break;
        /* G gira em torno do eixo de pé, I inclina para ver por cima; Shift
           inverte o sentido, que é o mesmo par que a mão faz com os dois eixos. */
        case 'g': case 'G': emit('girar', { delta: e.shiftKey ? -12 : 12 }); break;
        case 'i': case 'I': emit('girar', { deltaY: e.shiftKey ? -6 : 6 }); break;
        case 'Escape': emit('menu', {}); break;
        case '+': case '=': emit('zoom', { delta: 1 }); break;
        case '-': case '_': emit('zoom', { delta: -1 }); break;
      }
    });
  }

  /* ============================================================
     MÃOS (MediaPipe) — carregado só se os arquivos existirem.
     Sem os arquivos, ou fora de localhost, o app continua
     funcionando inteiro no mouse/toque/teclado.
     ============================================================ */
  function dist(a, b) { var dx = a.x - b.x, dy = a.y - b.y; return Math.sqrt(dx * dx + dy * dy); }

  /* pontas = 8 indicador, 12 médio, 16 anelar, 20 mindinho;
     juntas = 6, 10, 14, 18 (a dobra logo abaixo de cada ponta). Dedo de pé é
     aquele cuja ponta ficou mais longe do punho do que a própria dobra. */
  var DEDOS = [[8, 6], [12, 10], [16, 14], [20, 18]];

  function dedosEstendidos(m) {
    var n = 0;
    for (var i = 0; i < DEDOS.length; i++) {
      if (dist(m[DEDOS[i][0]], m[0]) > dist(m[DEDOS[i][1]], m[0]) * 1.15) n++;
    }
    return n;
  }

  /* quais dedos, um a um: o gesto de girar precisa saber que é o indicador E o
     médio, não "dois dedos quaisquer" — anelar e mindinho juntos também somam
     dois, e ninguém quer girar o gabinete sem querer ao relaxar a mão. */
  function dedosDetalhe(m) {
    var d = {};
    for (var i = 0; i < DEDOS.length; i++) {
      d[DEDOS[i][0]] = dist(m[DEDOS[i][0]], m[0]) > dist(m[DEDOS[i][1]], m[0]) * 1.15;
    }
    return d;
  }

  function polegarParaCima(m) {
    var est = dedosEstendidos(m);
    return est <= 1 && m[4].y < m[3].y && m[4].y < m[2].y && m[3].y < m[0].y;
  }

  function mapear(p) {
    // espelha no eixo X (a câmera é um espelho) e abre uma margem confortável
    var x = 1 - p.x, y = p.y;
    var margem = 0.12;
    x = (x - margem) / (1 - margem * 2);
    y = (y - margem) / (1 - margem * 2);
    return { x: Math.max(0, Math.min(1, x)) * 1920, y: Math.max(0, Math.min(1, y)) * 1080 };
  }

  function processar(res, t) {
    var maosVistas = res.landmarks || [];
    if (!maosVistas.length) {
      punhoDesde = 0; punhoAvisado = false;
      if (giroAtivo) { giroAtivo = false; giroBase = null; emit('giro', { ativo: false }); }
      emit('maos', { estado: 'sem-mao', motivo: 'ninguém na frente da câmera' });
      return;
    }
    emit('maos', { estado: 'ok', motivo: maosVistas.length === 2 ? 'duas mãos' : 'mão detectada', quantidade: maosVistas.length });

    var m = maosVistas[0];
    var tam = Math.max(0.0001, dist(m[0], m[9]));
    var pinca = dist(m[4], m[8]) / tam;

    // dados crus para a tela de calibração desenhar o esqueleto
    emit('quadro', { maos: maosVistas, pinca: pinca, dedos: dedosEstendidos(m), abertas: maosVistas.length });

    /* DOIS DEDOS = GIRAR O GABINETE. Indicador e médio de pé, anelar e mindinho
       recolhidos — o "V". É um gesto que não se faz sem querer, ao contrário da
       mão aberta, que era o gesto antigo: ela é a mesma pose de "aponte para
       longe" e, como o cursor anda com a ponta do indicador, girar arrastava a
       mira junto pela tela. Enquanto o V está de pé o cursor congela; e é uma
       mão só, porque duas mãos continuam sendo o zoom. */
    var dd = dedosDetalhe(m);
    var girando = dd[8] && dd[12] && !dd[16] && !dd[20] && maosVistas.length === 1 && !preso;

    // cursor = ponta do indicador, suavizado para não tremer
    if (!girando) {
      var alvo = mapear(m[8]);
      ultimo = { x: ultimo.x + (alvo.x - ultimo.x) * 0.35, y: ultimo.y + (alvo.y - ultimo.y) * 0.35 };
      emit('mover', { x: Math.round(ultimo.x), y: Math.round(ultimo.y) });
    }

    // pinça com histerese: fecha em 0.30, só solta acima de 0.45
    if (!preso && pinca < 0.30) fechar();
    else if (preso && pinca > 0.45) abrir();

    // polegar para cima = confirmar
    if (polegarParaCima(m) && !preso) enviarAcao();

    // punho fechado por 1 segundo = desfazer
    var fechada = dedosEstendidos(m) === 0;
    if (fechada) {
      if (!punhoDesde) punhoDesde = t;
      else if (!punhoAvisado && t - punhoDesde > 1000) { punhoAvisado = true; emit('desfazer', {}); }
    } else { punhoDesde = 0; punhoAvisado = false; }

    /* O ângulo sai do deslocamento da palma DESDE O INÍCIO do gesto, dividido
       pelo tamanho da mão na tela — não de um delta por quadro. O delta
       acumulava a tremedeira (cada tremor andava um pouco e não voltava), e
       perto ou longe da câmera o mesmo movimento dava giros diferentes. Agora o
       gabinete segue a mão: mão para a esquerda, gabinete para um lado; para a
       direita, para o outro; mão de volta ao começo, gabinete de volta ao
       começo. abs = 1 é uma largura de mão. */
    if (girando) {
      if (!giroAtivo) {
        giroAtivo = true;
        giroBase = { x: m[9].x, y: m[9].y };
        emit('giro', { ativo: true });
      }
      emit('girar', { abs: (m[9].x - giroBase.x) / tam, absY: (m[9].y - giroBase.y) / tam });
    } else if (giroAtivo) {
      giroAtivo = false;
      giroBase = null;
      emit('giro', { ativo: false });
    }

    // duas mãos afastando = zoom
    if (maosVistas.length === 2) {
      var d = dist(maosVistas[0][0], maosVistas[1][0]);
      if (processar._duasMaos) emit('zoom', { delta: (d - processar._duasMaos) * 12 });
      processar._duasMaos = d;
    } else { processar._duasMaos = 0; }
  }

  function usarMaos(videoEl) {
    video = videoEl;
    /* o rastreador é um módulo ES + wasm: o navegador bloqueia os dois em file://,
       então nem tentamos — o app cai no mouse/toque/teclado sem sujar o console. */
    if (location.protocol === 'file:') {
      emit('maos', { estado: 'indisponivel', motivo: 'abra por http://localhost para usar a câmera' });
      return Promise.resolve({ ok: false, motivo: 'a câmera exige http://localhost ou https://' });
    }
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      emit('maos', { estado: 'indisponivel', motivo: 'este navegador não expõe a câmera' });
      return Promise.resolve({ ok: false, motivo: 'sem suporte a câmera' });
    }
    emit('maos', { estado: 'carregando', motivo: 'carregando o rastreador de mãos' });

    /* 1) o rastreador: tenta GPU e, se o navegador recusar, cai para CPU.
          A delegação por GPU falha em muita máquina de feira (driver antigo,
          WebGL indisponível, placa na lista de bloqueio) e antes isso derrubava
          a câmera inteira em vez de só ficar mais lento. */
    var rastreador = import('./vendor/mediapipe/vision_bundle.mjs').then(function (mod) {
      var Arquivos = mod.FilesetResolver, Mao = mod.HandLandmarker;
      return Arquivos.forVisionTasks('./vendor/mediapipe/wasm').then(function (fs) {
        function montar(delegado) {
          return Mao.createFromOptions(fs, {
            baseOptions: { modelAssetPath: './vendor/mediapipe/hand_landmarker.task', delegate: delegado },
            runningMode: 'VIDEO', numHands: 2
          });
        }
        return montar('GPU').catch(function () {
          emit('maos', { estado: 'carregando', motivo: 'acelerador indisponível — usando o processador' });
          return montar('CPU');
        });
      });
    });

    /* 2) a câmera: pede o vídeo cru, sem exigir resolução — pedir formato fixo
          faz algumas webcams recusarem de saída (OverconstrainedError). */
    var pedido = { audio: false, video: { width: { ideal: 960 }, height: { ideal: 540 }, facingMode: 'user' } };

    return rastreador
      .then(function (inst) {
        maos = inst;
        return navigator.mediaDevices.getUserMedia(pedido);
      })
      .then(function (s) {
        stream = s;
        video.srcObject = s;
        return video.play();
      })
      .then(function () {
        trocarFonte('maos');
        var t0 = performance.now();
        laco = requestAnimationFrame(function passo() {
          if (!maos || !video || video.readyState < 2) { laco = requestAnimationFrame(passo); return; }
          var t = performance.now();
          try {
            var res = maos.detectForVideo(video, t);
            processar(res, t - t0 > 0 ? t : t0);
          } catch (e) { /* um quadro perdido não derruba o rastreio */ }
          laco = requestAnimationFrame(passo);
        });
        return { ok: true };
      })
      .catch(function (e) {
        var nome = (e && e.name) || '';
        return contarCameras().then(function (n) {
          var m = explicar(e);
          /* sem nenhuma câmera na lista e sem erro de permissão, o bloqueio é
             do sistema operacional, não do navegador. */
          if (n === 0 && nome !== 'NotAllowedError') {
            m = { curto: 'WINDOWS BLOQUEOU',
              texto: 'o Windows não está entregando nenhuma câmera ao navegador — abra Configurações → Privacidade e segurança → Câmera e ligue o acesso para apps da área de trabalho' };
          }
          emit('maos', { estado: 'indisponivel', motivo: m.texto, curto: m.curto, cameras: n });
          return { ok: false, motivo: m.texto, curto: m.curto, cameras: n };
        });
      });
  }

  /* quantas câmeras o sistema entrega ao navegador — separa "o Windows não
     está vendo a webcam" de "o navegador não tem permissão para usá-la". */
  function contarCameras() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.enumerateDevices) return Promise.resolve(-1);
    return navigator.mediaDevices.enumerateDevices().then(function (l) {
      var n = 0;
      for (var i = 0; i < l.length; i++) if (l[i].kind === 'videoinput') n++;
      return n;
    }).catch(function () { return -1; });
  }

  /* traduz a falha para algo que a pessoa atrás do balcão consiga resolver */
  function explicar(e) {
    var n = (e && e.name) || '';
    if (n === 'NotAllowedError' || n === 'SecurityError')
      return { curto: 'SEM PERMISSÃO', texto: 'o navegador está bloqueando a câmera — clique no cadeado ao lado de localhost:8080 e mude a câmera para "Permitir"' };
    if (n === 'NotFoundError' || n === 'DevicesNotFoundError')
      return { curto: 'SEM CÂMERA', texto: 'nenhuma câmera encontrada neste computador' };
    if (n === 'NotReadableError' || n === 'TrackStartError')
      return { curto: 'CÂMERA OCUPADA', texto: 'a câmera está ocupada por outro programa (Teams, Zoom, OBS) — feche e tente de novo' };
    if (n === 'OverconstrainedError')
      return { curto: 'FORMATO', texto: 'esta câmera não aceita o formato pedido' };
    if (n === 'AbortError')
      return { curto: 'INTERROMPIDA', texto: 'a câmera foi interrompida ao ligar' };
    if (n === 'TypeError' || n === 'NotSupportedError')
      return { curto: 'SEM HTTPS', texto: 'o navegador exige https:// ou http://localhost para liberar a câmera' };
    return { curto: 'FALHOU', texto: (e && e.message) || 'não consegui iniciar a câmera' };
  }

  function desligarMaos() {
    if (laco) cancelAnimationFrame(laco), laco = null;
    if (stream) { stream.getTracks().forEach(function (t) { t.stop(); }); stream = null; }
    if (maos) { try { maos.close(); } catch (e) {} maos = null; }
    trocarFonte('mouse');
  }

  function iniciar(opcoes) {
    opcoes = opcoes || {};
    if (opcoes.paraPalco) paraPalco = opcoes.paraPalco;
    ligarPonteiro(opcoes.alvo || document.body);
    ligarTeclado();
    return API;
  }

  var API = {
    iniciar: iniciar,
    on: on, off: off, emit: emit,
    usarMaos: usarMaos, desligarMaos: desligarMaos,
    fonte: function () { return fonte; },
    pointer: function () { return { x: Math.round(ultimo.x), y: Math.round(ultimo.y) }; },
    preso: function () { return preso; }
  };
  return API;
})();
