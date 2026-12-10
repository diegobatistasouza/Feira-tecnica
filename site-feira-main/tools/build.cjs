/* ============================================================
   BUILD — junta lab/ em um arquivo autossuficiente.
   Entrada: lab/shell.html + lab/estilo.css + lab/js/*.js + vendor/qrcode
   Saída:   designs/05-swiss-lab.html

   Os arquivos grandes do MediaPipe (WASM + modelo) NÃO entram: eles
   ficam como arquivos ao lado, porque são buscados pelo navegador.
   Uso: node tools/build.cjs
   ============================================================ */
const fs = require('fs');
const path = require('path');

const raiz = path.resolve(__dirname, '..');
const lab = path.join(raiz, 'lab');
const designs = path.join(raiz, 'designs');

const ler = p => fs.readFileSync(path.join(lab, p), 'utf8');
const blindar = s => s.replace(/<\/script/gi, '<\\/script');

const ordem = ['vendor/qrcode/qrcode.js', 'js/catalogo.js', 'js/motor.js', 'js/som.js', 'js/entrada.js', 'js/app.js'];

const saida = path.join(designs, '05-swiss-lab.html');

let html = ler('shell.html');
const css = ler('estilo.css');

html = html.replace(/<link rel="stylesheet" href="estilo\.css">/, () => '<style>\n' + css + '\n</style>');

let inline = 0;
html = html.replace(/<script src="([^"]+)"><\/script>/g, (todo, src) => {
  if (ordem.indexOf(src) < 0) return todo;          // mediapipe e afins seguem externos
  const codigo = ler(src);
  inline++;
  return '<script>\n/* ==== ' + src + ' ==== */\n' + blindar(codigo) + '\n</script>';
});

fs.writeFileSync(saida, html, 'utf8');
console.log('gerado  ' + path.relative(raiz, saida) + '   ' + (Buffer.byteLength(html) / 1024).toFixed(1) + ' KB');
console.log('scripts embutidos: ' + inline);

if (inline !== ordem.length) { console.error('FALTARAM scripts — confira os nomes no shell.html'); process.exit(1); }

if (!fs.existsSync(path.join(designs, 'vendor', 'mediapipe', 'hand_landmarker.task'))) {
  console.error('AVISO: designs/vendor/mediapipe está incompleto — o rastreio de mãos não vai carregar.');
}
