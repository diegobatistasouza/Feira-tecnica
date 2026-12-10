/* ============================================================
   MOTOR — compatibilidade, desempenho, alertas, nota e selos.
   Tudo é ESTIMATIVA EDUCATIVA: as fórmulas são pedagógicas,
   proporcionais ao catálogo, não medições reais.
   ============================================================ */
window.MOTOR = (function () {
  'use strict';

  var CAT = window.CAT;
  var REF_CB = 2.30;          // R$ por ponto de referência (o melhor custo-benefício possível)
  var TAM = { mATX: 1, ATX: 2, 'E-ATX': 3 };

  function p(m, id) {
    var n = m && m[id];
    if (n === null || n === undefined) return null;
    return CAT.nivel(id, n);
  }

  function instaladas(m) {
    var n = 0, ids = CAT.ORDEM;
    for (var i = 0; i < ids.length; i++) if (m && m[ids[i]] !== null && m[ids[i]] !== undefined) n++;
    return n;
  }

  function faltando(m) {
    return CAT.ORDEM.filter(function (id) { return !p(m, id); });
  }

  /* ============================================================
     COMPATIBILIDADE — o que impede o PC de funcionar
     ============================================================ */
  function compat(m) {
    var out = [];
    var g = p(m, 'gabinete'), mb = p(m, 'placamae'), cpu = p(m, 'processador'),
        co = p(m, 'cooler'), ram = p(m, 'ram'), gpu = p(m, 'gpu'), fo = p(m, 'fonte');

    if (mb && cpu && mb.socket !== cpu.socket) {
      out.push({ nivel: 'erro', codigo: 'SOCKET', peca: 'processador',
        texto: 'Soquete ' + cpu.socket + ' não entra em placa ' + mb.socket + '. São encaixes fisicamente diferentes — não existe adaptador.' });
    }
    if (mb && ram && mb.tipoRam !== ram.tipo) {
      out.push({ nivel: 'erro', codigo: 'RAM', peca: 'ram',
        texto: 'A placa aceita ' + mb.tipoRam + ' e essa memória é ' + ram.tipo + '. O encaixe é diferente e o PC não liga.' });
    }
    if (mb && ram && ram.pentes > mb.slotsRam) {
      out.push({ nivel: 'erro', codigo: 'SLOTS', peca: 'ram',
        texto: ram.pentes + ' pentes para ' + mb.slotsRam + ' slots de memória. Sobra pente fora do lugar.' });
    }
    if (g && mb && TAM[mb.formato] > TAM[g.formato]) {
      out.push({ nivel: 'erro', codigo: 'FORMATO', peca: 'placamae',
        texto: 'Placa ' + mb.formato + ' não cabe num gabinete ' + g.formato + '. A placa é maior que a bandeja.' });
    }
    if (g && gpu && gpu.comprimento > g.maxGpu) {
      out.push({ nivel: 'erro', codigo: 'COMPRIMENTO', peca: 'gpu',
        texto: 'A placa de vídeo tem ' + gpu.comprimento + ' mm e o gabinete aceita ' + g.maxGpu + ' mm. Faltam ' + (gpu.comprimento - g.maxGpu) + ' mm.' });
    }
    if (g && co && co.altura > g.maxCooler) {
      out.push({ nivel: 'erro', codigo: 'ALTURA', peca: 'cooler',
        texto: 'O cooler tem ' + co.altura + ' mm de altura e o gabinete fecha em ' + g.maxCooler + ' mm. A tampa não encosta.' });
    }
    if (!co && cpu) {
      out.push({ nivel: 'erro', codigo: 'SEM-COOLER', peca: 'cooler',
        texto: 'Processador sem cooler passa de 100 °C em segundos e reduz a própria velocidade para não queimar.' });
    }
    if (fo && cpu) {
      var uso = consumo(m);
      if (fo.potencia < uso) {
        out.push({ nivel: 'erro', codigo: 'FONTE', peca: 'fonte',
          texto: 'O PC pede ' + uso + ' W e a fonte entrega ' + fo.potencia + ' W. Ela desliga sozinha para se proteger.' });
      } else if (fo.potencia < uso * 1.15) {
        out.push({ nivel: 'atencao', codigo: 'FONTE-LIMITE', peca: 'fonte',
          texto: 'A fonte trabalha a ' + Math.round(uso / fo.potencia * 100) + '% da capacidade. Funciona, mas esquenta e envelhece rápido.' });
      }
    }
    if (!p(m, 'cabos') && instaladas(m) >= 7) {
      out.push({ nivel: 'atencao', codigo: 'SEM-CABOS', peca: 'cabos',
        texto: 'Falta ligar os cabos. Sem eles nenhuma peça recebe energia.' });
    }
    return out;
  }

  function temErro(m) {
    var c = compat(m);
    for (var i = 0; i < c.length; i++) if (c[i].nivel === 'erro') return c[i];
    return null;
  }

  /* ============================================================
     CONSUMO E TEMPERATURA
     ============================================================ */
  function consumo(m) {
    var total = 35;
    for (var i = 0; i < CAT.ORDEM.length; i++) {
      var n = p(m, CAT.ORDEM[i]);
      if (n) total += n.watts;
    }
    return Math.round(total);
  }

  function temperatura(m) {
    var cpu = p(m, 'processador'), gpu = p(m, 'gpu'),
        co = p(m, 'cooler'), g = p(m, 'gabinete');
    if (!cpu) return null;
    var carga = cpu.watts * 0.9 + (gpu ? gpu.watts * 0.16 : 0);
    var fluxo = g ? g.fluxo : 0.95;
    var dissipa = co ? co.dissipa * fluxo : 22;
    var t = 30 + (carga / dissipa) * 52;
    return Math.max(30, Math.min(108, Math.round(t)));
  }

  /* ============================================================
     DESEMPENHO
     ============================================================ */
  function fatorRam(ram) {
    if (!ram) return 0.85;
    if (ram.gb >= 32 && ram.pentes >= 2) return 1.05;
    if (ram.gb >= 16) return 1.0;
    if (ram.gb >= 8) return 0.92;
    return 0.85;
  }

  function desempenho(m) {
    var cpu = p(m, 'processador'), gpu = p(m, 'gpu'), ram = p(m, 'ram');
    var fr = fatorRam(ram);

    var cpuFps = cpu ? { leve: cpu.pontos / 62, medio: cpu.pontos / 105, pesado: cpu.pontos / 155 } : null;
    var gpuFps = gpu ? { leve: gpu.pontos / 105, medio: gpu.pontos / 170, pesado: gpu.pontos / 265 } : null;

    var fps = { leve: null, medio: null, pesado: null };
    ['leve', 'medio', 'pesado'].forEach(function (t) {
      var a = cpuFps ? cpuFps[t] : Infinity;
      var b = gpuFps ? gpuFps[t] : Infinity;
      var v = Math.min(a, b);
      fps[t] = v === Infinity ? null : Math.round(v * fr);
    });

    // gargalo: quem está segurando o outro (medido no cenário pesado)
    var gargalo = { existe: false, quem: null, perdaPct: 0 };
    if (cpuFps && gpuFps) {
      var c = cpuFps.pesado, gp = gpuFps.pesado;
      var menor = Math.min(c, gp), maior = Math.max(c, gp);
      var perda = maior > 0 ? Math.round((1 - menor / maior) * 100) : 0;
      if (perda >= 12) {
        gargalo = { existe: true, quem: c < gp ? 'cpu' : 'gpu', perdaPct: perda };
      }
    }

    var exportSeg = null;
    if (cpu) {
      var v = cpu.pontos * 0.9 + (ram ? ram.pontos * 0.3 : 0) + (gpu ? gpu.pontos * 0.22 : 0);
      exportSeg = Math.round(900000 / v);
    }

    var multitarefa = null;
    if (cpu && ram) multitarefa = Math.round(ram.gb * 2.5 + cpu.nucleos * 1.5);

    return { fps: fps, gargalo: gargalo, exportSeg: exportSeg, multitarefa: multitarefa, fatorRam: fr };
  }

  function pontosTotais(m) {
    var w = { processador: 1, gpu: 1, ram: 0.5, ssd: 0.3, placamae: 0.2, cooler: 0.2, fonte: 0.2, gabinete: 0.15, cabos: 0.1 };
    var t = 0;
    for (var id in w) {
      var n = p(m, id);
      if (n) t += n.pontos * w[id];
    }
    return Math.round(t);
  }

  function preco(m) {
    var t = 0;
    for (var i = 0; i < CAT.ORDEM.length; i++) {
      var n = p(m, CAT.ORDEM[i]);
      if (n) t += n.preco;
    }
    return t;
  }

  /* ============================================================
     ALERTAS INTELIGENTES
     ============================================================ */
  function alertas(m, d) {
    var out = [], cpu = p(m, 'processador'), gpu = p(m, 'gpu'), ram = p(m, 'ram'),
        fo = p(m, 'fonte'), co = p(m, 'cooler'), g = p(m, 'gabinete');

    compat(m).forEach(function (c) {
      out.push({ nivel: c.nivel === 'erro' ? 'critico' : 'atencao', codigo: c.codigo, titulo: rotuloCodigo(c.codigo), peca: c.peca, texto: c.texto });
    });

    if (d.gargalo.existe) {
      var quem = d.gargalo.quem === 'cpu' ? 'processador' : 'placa de vídeo';
      var outro = d.gargalo.quem === 'cpu' ? 'placa de vídeo' : 'processador';
      out.push({
        nivel: 'atencao', codigo: 'GARGALO', peca: d.gargalo.quem === 'cpu' ? 'processador' : 'gpu',
        titulo: 'GARGALO',
        texto: 'O ' + quem + ' freia a ' + outro + ' em ' + d.gargalo.perdaPct + '% nos jogos pesados. Os dois não estão equilibrados.'
      });
    } else if (cpu && gpu) {
      out.push({ nivel: 'ok', codigo: 'EQUILIBRIO', titulo: 'SEM GARGALO', texto: 'Processador e placa de vídeo estão equilibrados: nenhum dos dois está sobrando nem faltando.' });
    }

    if (fo && cpu) {
      var uso = consumo(m), pct = Math.round(uso / fo.potencia * 100);
      if (fo.potencia >= uso * 1.3) {
        out.push({ nivel: 'ok', codigo: 'FONTE-FOLGADA', peca: 'fonte', titulo: 'FONTE FOLGADA', texto: 'Pede ' + uso + ' W e a fonte entrega ' + fo.potencia + ' W — sobra margem para um upgrade.' });
      } else if (pct >= 90) {
        out.push({ nivel: 'critico', codigo: 'FONTE-APERTADA', peca: 'fonte', titulo: 'FONTE NO LIMITE', texto: 'A fonte trabalha a ' + pct + '% da capacidade. Sem margem nenhuma para ligar o PC com segurança.' });
      }
    }

    var t = temperatura(m);
    if (t !== null && cpu) {
      if (t >= 95) out.push({ nivel: 'critico', codigo: 'QUENTE', peca: 'cooler', titulo: 'SUPERAQUECIMENTO', texto: cpu.nome + ' chega a ' + t + ' °C. Acima de 95 °C o processador corta a própria velocidade.' });
      else if (t >= 85) out.push({ nivel: 'atencao', codigo: 'MORNO', peca: 'cooler', titulo: 'ESQUENTANDO', texto: 'A ' + t + ' °C o PC funciona, mas o cooler está no limite. Um dissipador maior baixa uns 15 °C.' });
      else if (t <= 70 && co) out.push({ nivel: 'ok', codigo: 'FRIO', peca: 'cooler', titulo: 'BEM FRIO', texto: 'Rodando a ' + t + ' °C. O cooler dá conta tranquilo e as ventoinhas ficam em silêncio.' });
    }

    if (ram && ram.gb <= 8 && cpu) {
      out.push({ nivel: 'atencao', codigo: 'RAM-POUCA', peca: 'ram', titulo: 'POUCA MEMÓRIA', texto: 'Com ' + ram.gb + ' GB o PC engasga ao abrir muitas abas. É o upgrade mais barato que existe.' });
    }

    // dica de upgrade: melhor ganho de pontos por real gasto subindo UM nível
    var melhor = null;
    CAT.ORDEM.forEach(function (id) {
      var at = m[id];
      if (at === null || at === undefined) return;
      var peca = CAT.porId(id);
      if (at >= peca.niveis.length - 1) return;
      var atual = peca.niveis[at], prox = peca.niveis[at + 1];
      var ganho = (prox.pontos - atual.pontos) * (id === 'processador' || id === 'gpu' ? 1 : 0.5);
      var custo = prox.preco - atual.preco;
      if (custo <= 0 || ganho <= 0) return;
      var eficiencia = ganho / custo;
      if (!melhor || eficiencia > melhor.eficiencia) {
        melhor = { id: id, eficiencia: eficiencia, nome: peca.nome, de: atual.nome, para: prox.nome, custo: custo, ganho: Math.round(ganho) };
      }
    });
    if (melhor) {
      out.push({
        nivel: 'dica', codigo: 'UPGRADE', peca: melhor.id, titulo: 'DICA DE UPGRADE',
        texto: 'Trocando ' + melhor.nome + ' de ' + melhor.de + ' para ' + melhor.para + ' (R$ ' + melhor.custo + ') você ganha +' + melhor.ganho + ' pontos — o melhor retorno pelo dinheiro neste PC.'
      });
    }

    return out;
  }

  function rotuloCodigo(c) {
    var M = {
      'SOCKET': 'SOQUETE INCOMPATÍVEL', 'RAM': 'MEMÓRIA INCOMPATÍVEL', 'SLOTS': 'PENTES DEMAIS',
      'FORMATO': 'PLACA NÃO CABE', 'COMPRIMENTO': 'PLACA DE VÍDEO LONGA DEMAIS', 'ALTURA': 'COOLER ALTO DEMAIS',
      'SEM-COOLER': 'FALTA O COOLER', 'FONTE': 'FONTE INSUFICIENTE', 'FONTE-LIMITE': 'FONTE NO LIMITE', 'SEM-CABOS': 'FALTA LIGAR OS CABOS'
    };
    return M[c] || c;
  }

  /* ============================================================
     NOTA, LETRA E SELOS
     ============================================================ */
  function avaliar(m, ctx) {
    ctx = ctx || {};
    var d = desempenho(m);
    var total = pontosTotais(m);
    var pr = preco(m);
    var n = instaladas(m);
    var cb = total > 0 ? pr / (total / 10) : 0;

    var erros = compat(m).filter(function (c) { return c.nivel === 'erro'; }).length;

    var nota = 0;
    nota += (n / 9) * 220;                                            // completude
    nota += d.gargalo.existe ? Math.max(0, 250 - d.gargalo.perdaPct * 7) : 250;  // equilíbrio
    var cbScore = Math.max(0, Math.min(250, 250 - (cb - REF_CB) * 110));          // custo-benefício
    nota += cbScore;

    // tempo (só nos modos com relógio) ou bônus de montagem limpa
    if (ctx.tempoLimite) {
      var sobra = Math.max(0, ctx.tempoLimite - (ctx.tempoSeg || 0));
      nota += (sobra / ctx.tempoLimite) * 200;
    } else {
      nota += 200;
    }
    nota -= (ctx.erros || 0) * 35;
    nota -= erros * 120;
    nota = Math.max(0, Math.min(1000, Math.round(nota)));

    var letra = nota >= 900 ? 'A+' : nota >= 800 ? 'A' : nota >= 700 ? 'B+' : nota >= 600 ? 'B' :
                nota >= 500 ? 'C+' : nota >= 400 ? 'C' : nota >= 300 ? 'D' : 'E';

    var selos = [];
    if (n === 9 && !d.gargalo.existe) selos.push({ id: 'sem-gargalo', nome: 'Sem gargalo', porque: 'Processador e placa de vídeo no mesmo ritmo.' });
    if (cb <= REF_CB * 1.08 && n >= 7) selos.push({ id: 'economia', nome: 'Mestre da economia', porque: 'R$ ' + cb.toFixed(2) + ' por ponto — quase o melhor retorno possível.' });
    if (ctx.tempoLimite && (ctx.tempoSeg || 0) <= 90) selos.push({ id: 'relampago', nome: 'Montagem relâmpago', porque: 'Menos de 90 segundos do início ao fim.' });
    if (n === 9 && (ctx.erros || 0) === 0 && erros === 0) selos.push({ id: 'impecavel', nome: 'Montagem impecável', porque: 'Nove peças, nenhum erro, nenhum alerta.' });
    if (total >= 30000) selos.push({ id: 'potente', nome: 'Máquina potente', porque: 'Mais de 30 mil pontos de desempenho.' });
    var t2 = temperatura(m);
    if (t2 !== null && t2 <= 70 && p(m, 'cooler')) selos.push({ id: 'frio', nome: 'Frio e silencioso', porque: 'Rodando a ' + t2 + ' °C.' });

    return {
      desempenho: d, completo: n === 9, instaladas: n, faltando: faltando(m),
      pontos: total, preco: pr, custoBeneficio: cb, errosErro: erros,
      nota: nota, letra: letra, selos: selos, alertas: alertas(m, d),
      watts: consumo(m), potenciaFonte: p(m, 'fonte') ? p(m, 'fonte').potencia : null,
      usoFontePct: p(m, 'fonte') ? Math.round(consumo(m) / p(m, 'fonte').potencia * 100) : null,
      tempC: temperatura(m),
      orcamento: ctx.orcamento || 0,
      sobra: ctx.orcamento ? ctx.orcamento - pr : 0
    };
  }

  /* ============================================================
     ORDEM DE MONTAGEM — por que esta peça não pode entrar agora
     ============================================================ */
  function porqueNaoAgora(m, id) {
    var ordem = CAT.porId(id).ordem;
    for (var i = 0; i < CAT.ORDEM.length; i++) {
      var outro = CAT.ORDEM[i];
      if (CAT.porId(outro).ordem < ordem && !p(m, outro)) {
        return 'O ' + CAT.porId(outro).nome.toLowerCase() + ' entra antes: ' + CAT.porId(outro).funcao;
      }
    }
    return null;
  }

  /* ============================================================
     CASO DE DIAGNÓSTICO
     ============================================================ */
  function casoValido(caso) {
    // o "defeito" precisa realmente produzir um erro de compatibilidade
    var c = compat(caso.pronto);
    for (var i = 0; i < c.length; i++) if (c[i].nivel === 'erro' && c[i].peca === caso.defeito) return true;
    return false;
  }

  return {
    p: p, instaladas: instaladas, faltando: faltando,
    compat: compat, temErro: temErro, consumo: consumo, temperatura: temperatura,
    desempenho: desempenho, pontosTotais: pontosTotais, preco: preco,
    avaliar: avaliar, porqueNaoAgora: porqueNaoAgora, casoValido: casoValido,
    REF_CB: REF_CB
  };
})();
