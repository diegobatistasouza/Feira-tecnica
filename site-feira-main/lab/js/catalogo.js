/* ============================================================
   CATÁLOGO — 9 peças, 4 níveis cada.
   Cada nível tem: nome, preço (R$), watts (consumo), pontos
   (desempenho relativo) e as especificações que geram
   compatibilidade (socket, tipo de RAM, formato, comprimento,
   altura, potência).
   `dissipa` (cooler) e `potencia` (fonte) são CAPACIDADE, não consumo.
   ============================================================ */
window.CAT = (function () {
  'use strict';

  var NIVEIS = ['basico', 'medio', 'topo', 'extremo'];
  var ROTULO = { basico: 'BÁSICO', medio: 'MÉDIO', topo: 'TOPO', extremo: 'EXTREMO' };

  // ordem real de montagem: o gabinete abre a bancada, depois 1..8
  var PECAS = [
    {
      id: 'gabinete', nome: 'Gabinete', verbo: 'Escolha o', ordem: 0,
      funcao: 'a casa de tudo. Ele define o tamanho máximo da placa de vídeo, a altura do cooler e quanto ar entra.',
      curiosidade: 'Gabinete não é só caixa: um bom fluxo de ar derruba 10 °C sem trocar nenhuma peça.',
      niveis: [
        { nome: 'Compacto mATX', preco: 249, watts: 0, pontos: 30, formato: 'mATX', maxGpu: 280, maxCooler: 150, fluxo: 0.9 },
        { nome: 'Torre Média ATX', preco: 349, watts: 0, pontos: 60, formato: 'ATX', maxGpu: 330, maxCooler: 165, fluxo: 1.0 },
        { nome: 'Torre de Vidro ATX', preco: 599, watts: 0, pontos: 100, formato: 'ATX', maxGpu: 360, maxCooler: 175, fluxo: 1.1 },
        { nome: 'Full Tower E-ATX', preco: 1199, watts: 0, pontos: 160, formato: 'E-ATX', maxGpu: 420, maxCooler: 190, fluxo: 1.22 }
      ]
    },
    {
      id: 'placamae', nome: 'Placa-mãe', verbo: 'Encaixe a', ordem: 1,
      funcao: 'o mapa do PC: é ela que liga todas as peças umas nas outras e define qual processador e qual memória servem.',
      curiosidade: 'Sem ela não existe onde fixar o processador, a RAM e a placa de vídeo. É a primeira peça a entrar.',
      niveis: [
        { nome: 'A620M', preco: 549, watts: 25, pontos: 120, socket: 'AM5', tipoRam: 'DDR5', slotsRam: 2, formato: 'mATX' },
        { nome: 'B650', preco: 899, watts: 30, pontos: 210, socket: 'AM5', tipoRam: 'DDR5', slotsRam: 4, formato: 'ATX' },
        { nome: 'B760', preco: 1290, watts: 35, pontos: 300, socket: 'LGA1700', tipoRam: 'DDR5', slotsRam: 2, formato: 'ATX' },
        { nome: 'X870E', preco: 2899, watts: 45, pontos: 420, socket: 'AM5', tipoRam: 'DDR5', slotsRam: 4, formato: 'E-ATX' }
      ]
    },
    {
      id: 'processador', nome: 'Processador', verbo: 'Encaixe o', ordem: 2,
      funcao: 'o cérebro. Ele faz as contas que viram jogo, vídeo e planilha.',
      curiosidade: 'O processador é feito de areia. Cada chip guarda bilhões de interruptores menores que um vírus.',
      niveis: [
        { nome: 'Ryzen 5 8400F', preco: 699, watts: 65, pontos: 4200, socket: 'AM5', nucleos: 6 },
        { nome: 'Ryzen 7 8700F', preco: 1099, watts: 95, pontos: 7800, socket: 'AM5', nucleos: 8 },
        { nome: 'Ryzen 7 9800X3D', preco: 1899, watts: 125, pontos: 12400, socket: 'AM5', nucleos: 8 },
        { nome: 'Core i9-14900K', preco: 3299, watts: 180, pontos: 19600, socket: 'LGA1700', nucleos: 24 }
      ]
    },
    {
      id: 'cooler', nome: 'Cooler', verbo: 'Monte o', ordem: 3,
      funcao: 'o dissipador que tira o calor do processador. Sem ele o PC esquenta em segundos e trava.',
      curiosidade: 'Cooler não esfria nada: ele só empurra o calor do processador para o ar da sala.',
      niveis: [
        { nome: 'Cooler box', preco: 129, watts: 5, pontos: 40, dissipa: 90, altura: 70, ruido: 38 },
        { nome: 'Torre simples', preco: 279, watts: 6, pontos: 90, dissipa: 150, altura: 155, ruido: 32 },
        { nome: 'Torre dupla', preco: 549, watts: 8, pontos: 160, dissipa: 220, altura: 165, ruido: 30 },
        { nome: 'Water cooler 360', preco: 999, watts: 15, pontos: 240, dissipa: 320, altura: 60, ruido: 26, rgb: true }
      ]
    },
    {
      id: 'ram', nome: 'RAM', verbo: 'Encaixe a', ordem: 4,
      funcao: 'a memória de curto prazo: é onde o PC guarda o que está usando agora mesmo.',
      curiosidade: 'A RAM esquece tudo quando o PC desliga. Por isso existe o SSD, para guardar de verdade.',
      niveis: [
        { nome: '8 GB DDR4 3200', preco: 159, watts: 6, pontos: 50, tipo: 'DDR4', gb: 8, pentes: 1, mhz: 3200 },
        { nome: '16 GB DDR5 5600', preco: 349, watts: 10, pontos: 150, tipo: 'DDR5', gb: 16, pentes: 1, mhz: 5600 },
        { nome: '32 GB DDR5 6000 (2×16)', preco: 699, watts: 14, pontos: 260, tipo: 'DDR5', gb: 32, pentes: 2, mhz: 6000 },
        { nome: '64 GB DDR5 6400 (2×32)', preco: 1399, watts: 18, pontos: 420, tipo: 'DDR5', gb: 64, pentes: 2, mhz: 6400 }
      ]
    },
    {
      id: 'ssd', nome: 'SSD', verbo: 'Encaixe o', ordem: 5,
      funcao: 'o lugar de guardar para sempre: sistema, jogos e fotos continuam lá depois de desligar.',
      curiosidade: 'Um SSD não tem peças se mexendo. Por isso ele abre o sistema em segundos e não faz barulho.',
      niveis: [
        { nome: 'SSD SATA 480 GB', preco: 199, watts: 3, pontos: 50, interface: 'SATA', tb: 0.48 },
        { nome: 'NVMe 1 TB', preco: 429, watts: 6, pontos: 120, interface: 'NVMe', tb: 1 },
        { nome: 'NVMe Gen4 2 TB', preco: 799, watts: 8, pontos: 210, interface: 'NVMe', tb: 2 },
        { nome: 'NVMe Gen5 4 TB', preco: 1599, watts: 12, pontos: 340, interface: 'NVMe', tb: 4 }
      ]
    },
    {
      id: 'gpu', nome: 'Placa de vídeo', verbo: 'Encaixe a', ordem: 6,
      funcao: 'quem desenha cada quadro do jogo. Quanto mais forte, mais FPS e mais efeitos ligados.',
      curiosidade: 'A placa de vídeo é um computador inteiro dentro do computador — com memória e processador próprios.',
      niveis: [
        { nome: 'GPU 8 GB entrada', preco: 1199, watts: 120, pontos: 6000, comprimento: 200, memoria: 8 },
        { nome: 'GPU 12 GB média', preco: 2199, watts: 180, pontos: 12000, comprimento: 240, memoria: 12 },
        { nome: 'GPU 16 GB topo', preco: 3499, watts: 250, pontos: 24000, comprimento: 320, memoria: 16 },
        { nome: 'GPU 24 GB extrema', preco: 8999, watts: 450, pontos: 52000, comprimento: 360, memoria: 24 }
      ]
    },
    {
      id: 'fonte', nome: 'Fonte', verbo: 'Encaixe a', ordem: 7,
      funcao: 'converte a energia da tomada na energia que as peças usam. Fonte fraca derruba o PC no meio do jogo.',
      curiosidade: 'A fonte é a peça mais silenciosa e mais perigosa: se ela é ruim, leva o PC inteiro junto.',
      niveis: [
        { nome: '450 W 80+ White', preco: 249, watts: 0, pontos: 40, potencia: 450, selo: '80+ White' },
        { nome: '550 W 80+ Bronze', preco: 349, watts: 0, pontos: 50, potencia: 550, selo: '80+ Bronze' },
        { nome: '650 W 80+ Gold', preco: 449, watts: 0, pontos: 80, potencia: 650, selo: '80+ Gold' },
        { nome: '1000 W 80+ Platinum', preco: 999, watts: 0, pontos: 140, potencia: 1000, selo: '80+ Platinum' }
      ]
    },
    {
      id: 'cabos', nome: 'Cabos', verbo: 'Ligue os', ordem: 8,
      funcao: 'levam energia e dados de um lado para o outro. É o último passo: só se liga o que já está no lugar.',
      curiosidade: 'Cabo mal encaixado é a causa número 1 de "montei e não ligou" em feira de ciências.',
      niveis: [
        { nome: 'Kit essencial', preco: 79, watts: 0, pontos: 30, organizacao: 'simples' },
        { nome: 'Kit com sleeves', preco: 129, watts: 0, pontos: 50, organizacao: 'boa' },
        { nome: 'Kit sleeved + extensões', preco: 199, watts: 0, pontos: 80, organizacao: 'ótima' },
        { nome: 'Kit custom sob medida', preco: 349, watts: 0, pontos: 120, organizacao: 'impecável' }
      ]
    }
  ];

  /* ---------- missões por perfil ---------- */
  var PERFIS = [
    {
      id: 'estudante', nome: 'Estudante', verbo: 'Monte um PC para estudar',
      brief: 'Aulas online, trabalhos e muitos PDFs abertos ao mesmo tempo. Não precisa de jogo pesado — precisa não travar.',
      exige: { multitarefa: 40, fpsMedio: 20, preco: 3500 },
      peso: { custo: 0.5, desempenho: 0.3, equilibrio: 0.2 }
    },
    {
      id: 'gamer', nome: 'Jogos', verbo: 'Monte um PC gamer',
      brief: 'Jogos pesados em 1080p com os efeitos ligados. FPS alto manda aqui.',
      exige: { fpsPesado: 60, multitarefa: 30, preco: 9000 },
      peso: { custo: 0.2, desempenho: 0.55, equilibrio: 0.25 }
    },
    {
      id: 'editor', nome: 'Edição de vídeo', verbo: 'Monte um PC para edição',
      brief: 'Cortar, colorir e exportar vídeo em 4K. Exportar rápido e RAM de sobra são o que importa.',
      exige: { exportSeg: 60, multitarefa: 60, preco: 12000 },
      peso: { custo: 0.2, desempenho: 0.45, equilibrio: 0.35 }
    },
    {
      id: 'servidor', nome: 'Servidor', verbo: 'Monte um servidor',
      brief: 'Fica ligado 24 horas guardando arquivos. Precisa de disco, memória e sossego — e gastar pouca luz.',
      exige: { multitarefa: 80, tempC: 70, preco: 8000 },
      peso: { custo: 0.4, desempenho: 0.25, equilibrio: 0.35 }
    }
  ];

  /* ---------- modos de jogo ---------- */
  var MODOS = [
    {
      id: 'guiada', nome: 'Montagem guiada', resumo: 'o mascote explica cada peça enquanto você encaixa',
      regra: 'sem tempo e sem orçamento — aprender é o objetivo',
      tempo: 0, orcamento: 0, sobra: 0
    },
    {
      id: 'livre', nome: 'Montagem livre', resumo: 'monte na ordem que quiser e veja o que quebra',
      regra: 'sem regras: experimente peças e leia os alertas',
      tempo: 0, orcamento: 0, sobra: 0
    },
    {
      id: 'orcamento', nome: 'Desafio de orçamento', resumo: 'o melhor PC possível com até R$ 5.000',
      regra: 'a nota mede custo-benefício, não potência bruta',
      tempo: 0, orcamento: 5000, sobra: 0
    },
    {
      id: 'perfis', nome: 'Missões por perfil', resumo: 'estudante, jogos, edição ou servidor',
      regra: 'cada perfil pede requisitos diferentes',
      tempo: 0, orcamento: 0, sobra: 0
    },
    {
      id: 'relogio', nome: 'Contra o relógio', resumo: 'monte certo no menor tempo · ranking de tempo',
      regra: '3 minutos no relógio. Cada erro custa 10 segundos.',
      tempo: 180, orcamento: 0, sobra: 0
    },
    {
      id: 'diagnostico', nome: 'Diagnóstico', resumo: 'um PC chega quebrado e você descobre o defeito',
      regra: 'leia os sintomas, ache a peça errada e troque',
      tempo: 240, orcamento: 0, sobra: 0
    },
    {
      id: 'duelo', nome: 'Duelo', resumo: 'dois visitantes montam lado a lado',
      regra: 'o PC mais equilibrado vence — os dois montam e comparam',
      tempo: 240, orcamento: 6000, sobra: 0
    }
  ];

  /* ---------- casos de diagnóstico: o PC chega montado e com defeito ---------- */
  var CASOS = [
    {
      id: 'ram-mal-encaixada',
      titulo: 'Liga, as ventoinhas giram, mas a tela fica preta',
      sintomas: [
        'O PC liga e as ventoinhas rodam, mas nada aparece na tela.',
        'A placa-mãe pisca uma luz vermelha ao lado dos pentes de memória.',
        'O pente não travou no encaixe: ficou só apoiado, meio de fora.'
      ],
      pronto: { gabinete: 0, placamae: 1, processador: 1, cooler: 1, ram: 0, ssd: 1, gpu: 1, fonte: 2, cabos: 1 },
      defeito: 'ram',
      explicacao: 'O pente estava só apoiado. Memória mal encaixada é o defeito mais comum do mundo: a placa liga, mas não chega a mostrar nada na tela.',
      conserto: 'Reencaixe a RAM até ouvir o clique dos dois lados.'
    },
    {
      id: 'fonte-fraca',
      titulo: 'Desliga sozinho no meio do jogo',
      sintomas: [
        'Fora do jogo funciona normalmente.',
        'Depois de uns 5 minutos jogando, a tela apaga e o PC reinicia.',
        'A fonte fica quente e faz um zumbido fino.'
      ],
      pronto: { gabinete: 1, placamae: 1, processador: 2, cooler: 2, ram: 2, ssd: 1, gpu: 2, fonte: 0, cabos: 1 },
      defeito: 'fonte',
      explicacao: 'A fonte entrega 450 W e o PC pede quase 500 W quando a placa de vídeo acelera. A proteção da fonte corta a energia para não queimar.',
      conserto: 'Troque por uma fonte com potência maior que o consumo total.'
    },
    {
      id: 'sem-cooler',
      titulo: 'Começa rápido e fica lento depois de dois minutos',
      sintomas: [
        'Nos primeiros minutos vai bem, depois engasga.',
        'As ventoinhas fazem muito barulho.',
        'O ar que sai do gabinete está muito quente.'
      ],
      pronto: { gabinete: 2, placamae: 1, processador: 2, cooler: null, ram: 2, ssd: 1, gpu: 1, fonte: 2, cabos: 1 },
      defeito: 'cooler',
      explicacao: 'Sem cooler o processador passa de 100 °C e reduz a própria velocidade para não se queimar. É o famoso "throttling".',
      conserto: 'Instale um cooler que caiba na altura do gabinete.'
    },
    {
      id: 'socket-errado',
      titulo: 'Montado, tudo no lugar, e não dá imagem nenhuma',
      sintomas: [
        'Nada acende, nem as ventoinhas.',
        'O processador ficou apoiado — não travou no encaixe.',
        'A placa-mãe é de um soquete e o processador de outro.'
      ],
      pronto: { gabinete: 1, placamae: 2, processador: 2, cooler: 1, ram: 1, ssd: 1, gpu: 1, fonte: 2, cabos: 1 },
      defeito: 'processador',
      explicacao: 'Soquete AM5 e LGA1700 são encaixes fisicamente diferentes: não existe adaptador que resolva.',
      conserto: 'Troque o processador ou a placa-mãe por um par do mesmo soquete.'
    }
  ];

  /* Lojas só por nome, de propósito: o briefing exige 100 % offline, então o
     app não abre nada e a lista não tem link. Não existe campo de URL — um
     campo vazio é um convite para alguém preenchê-lo depois.
     A linha "onde" é o que dá sentido à lista num quiosque: quatro marcas
     soltas não dizem nada a quem está começando. */
  var LOJAS = [
    { nome: 'KaBuM!', onde: 'o maior estoque de hardware do país' },
    { nome: 'Pichau', onde: 'boas promoções em kit placa-mãe + processador' },
    { nome: 'Terabyte Shop', onde: 'tradicional em peças e periféricos' },
    { nome: 'Mercado Livre', onde: 'compare o preço entre vários vendedores' }
  ];

  return {
    NIVEIS: NIVEIS,
    ROTULO: ROTULO,
    PECAS: PECAS,
    PERFIS: PERFIS,
    MODOS: MODOS,
    CASOS: CASOS,
    LOJAS: LOJAS,
    // ids na ordem real de montagem
    ORDEM: PECAS.slice().sort(function (a, b) { return a.ordem - b.ordem; }).map(function (p) { return p.id; }),
    porId: function (id) {
      for (var i = 0; i < PECAS.length; i++) if (PECAS[i].id === id) return PECAS[i];
      return null;
    },
    nivel: function (id, n) { var p = this.porId(id); return p ? p.niveis[n] : null; },
    modo: function (id) {
      for (var i = 0; i < MODOS.length; i++) if (MODOS[i].id === id) return MODOS[i];
      return MODOS[0];
    }
  };
})();
