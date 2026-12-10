/* ============================================================
   SOM — Web Audio puro, sem arquivos e sem rede.
   Tudo é sintetizado na hora: clique de encaixe, erro, bipe de
   POST, ventoinha e um ambiente discreto.
   Os navegadores só liberam áudio depois de um gesto do usuário,
   por isso `destravar()` é chamado no primeiro clique/tecla.
   ============================================================ */
window.SOM = (function () {
  'use strict';

  var ctx = null, master = null, ambiente = null, ventoinha = null;
  var mudo = false, ligado = false;

  function garantir() {
    if (ctx) return true;
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    try { ctx = new AC(); } catch (e) { return false; }
    master = ctx.createGain();
    master.gain.value = 0.6;
    master.connect(ctx.destination);
    return true;
  }

  function destravar() {
    if (!garantir()) return;
    if (ctx.state === 'suspended') ctx.resume();
    ligado = true;
    if (!mudo) subirAmbiente();
  }

  function tom(freq, dur, tipo, vol, atraso, desliza) {
    if (mudo || !garantir() || !ligado) return;
    var t0 = ctx.currentTime + (atraso || 0);
    var osc = ctx.createOscillator(), g = ctx.createGain();
    osc.type = tipo || 'sine';
    osc.frequency.setValueAtTime(freq, t0);
    if (desliza) osc.frequency.exponentialRampToValueAtTime(Math.max(30, desliza), t0 + dur);
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(vol === undefined ? 0.25 : vol, t0 + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g); g.connect(master);
    osc.start(t0); osc.stop(t0 + dur + 0.02);
    return osc;
  }

  function ruido(dur, vol, filtro) {
    if (mudo || !garantir() || !ligado) return;
    var n = Math.floor(ctx.sampleRate * dur);
    var buf = ctx.createBuffer(1, n, ctx.sampleRate);
    var d = buf.getChannelData(0);
    for (var i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
    var src = ctx.createBufferSource(); src.buffer = buf;
    var g = ctx.createGain(); g.gain.value = vol === undefined ? 0.2 : vol;
    var f = ctx.createBiquadFilter(); f.type = 'bandpass';
    f.frequency.value = filtro || 1400; f.Q.value = 0.9;
    src.connect(f); f.connect(g); g.connect(master);
    src.start();
  }

  /* ambiente: dois tons graves, quase inaudíveis, para o estande não ficar morto */
  function subirAmbiente() {
    if (!ctx || ambiente || mudo) return;
    ambiente = ctx.createGain(); ambiente.gain.value = 0; ambiente.connect(master);
    [55, 82.5].forEach(function (f) {
      var o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = f;
      var g = ctx.createGain(); g.gain.value = 0.5;
      o.connect(g); g.connect(ambiente); o.start();
    });
    ambiente.gain.linearRampToValueAtTime(0.045, ctx.currentTime + 2.5);
  }

  function abaixarAmbiente() {
    if (ambiente) ambiente.gain.linearRampToValueAtTime(0.012, ctx.currentTime + 1.2);
  }

  /* ventoinha: ruído filtrado contínuo, com volume ligado à temperatura */
  function ventoinhaNivel(pct) {
    if (mudo || !garantir() || !ligado) return;
    if (!ventoinha) {
      var n = ctx.sampleRate * 2;
      var buf = ctx.createBuffer(1, n, ctx.sampleRate);
      var d = buf.getChannelData(0);
      for (var i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
      var src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
      var f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 420; f.Q.value = 0.6;
      ventoinha = ctx.createGain(); ventoinha.gain.value = 0;
      src.connect(f); f.connect(ventoinha); ventoinha.connect(master);
      src.start();
    }
    var alvo = Math.max(0, Math.min(0.05, (pct / 100) * 0.05));
    ventoinha.gain.linearRampToValueAtTime(alvo, ctx.currentTime + 0.6);
  }

  function pararVentoinha() {
    if (ventoinha) ventoinha.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.5);
  }

  var API = {
    destravar: destravar,
    ligado: function () { return ligado && !mudo; },
    mudo: function (v) {
      if (v === undefined) return mudo;
      mudo = !!v;
      if (master) master.gain.value = mudo ? 0 : 0.6;
      return mudo;
    },
    // acertou: dois tons curtos e brilhantes, tipo clique de encaixe
    encaixe: function () { tom(880, 0.07, 'triangle', 0.3); tom(1320, 0.12, 'triangle', 0.22, 0.055); ruido(0.05, 0.10, 2600); },
    // pegou a peça
    pegar: function () { tom(520, 0.06, 'sine', 0.18); },
    // soltou no lugar
    soltar: function () { tom(300, 0.09, 'sine', 0.16, 0, 180); },
    // errou: dois tons graves descendentes, nada agressivo
    erro: function () { tom(180, 0.16, 'square', 0.16, 0, 110); tom(120, 0.22, 'square', 0.12, 0.14, 80); },
    // fora de ordem
    ordem: function () { tom(240, 0.1, 'triangle', 0.14); tom(190, 0.14, 'triangle', 0.12, 0.09); },
    // desfazer
    desfazer: function () { tom(420, 0.1, 'sine', 0.16, 0, 260); },
    // navegação / foco
    mover: function () { tom(1200, 0.025, 'sine', 0.06); },
    // teste de pinça da calibração
    pinca: function () { tom(660, 0.05, 'triangle', 0.2); tom(990, 0.08, 'triangle', 0.16, 0.05); },
    // bipe de POST (o clássico "tá tudo bem")
    post: function () {
      tom(1046, 0.12, 'square', 0.16);
      tom(1318, 0.35, 'square', 0.14, 0.13);
    },
    // POST com problema: agudo, dois bipes
    postErro: function () { tom(1568, 0.14, 'square', 0.15); tom(1568, 0.22, 'square', 0.13, 0.2); },
    // ligando
    ligar: function () { tom(80, 0.5, 'sine', 0.2, 0, 200); ruido(0.3, 0.08, 800); },
    // desligando
    desligar: function () { tom(200, 0.45, 'sine', 0.16, 0, 60); pararVentoinha(); },
    // subiu de nível / ganhou selo
    selo: function (i) {
      var esc = [523, 659, 784, 1046];
      tom(esc[(i || 0) % 4], 0.16, 'triangle', 0.18);
      tom(esc[((i || 0) + 2) % 4], 0.3, 'triangle', 0.14, 0.12);
    },
    vitoria: function () { [523, 659, 784, 1046, 1318].forEach(function (f, i) { tom(f, 0.28, 'triangle', 0.18, i * 0.11); }); },
    tempo: function () { tom(700, 0.08, 'square', 0.12); tom(500, 0.16, 'square', 0.12, 0.09); },
    ambiente: function (v) { if (v) subirAmbiente(); else abaixarAmbiente(); },
    ventoinha: ventoinhaNivel,
    pararVentoinha: pararVentoinha
  };
  return API;
})();
