/* ============================================================
   SERVIDOR — estático, sem dependências, para rodar o Swiss Lab
   no localhost. A câmera (MediaPipe) só funciona em http://localhost
   ou https:// — em file:// o navegador bloqueia o módulo ES e o wasm.

   Uso:  node tools/servidor.cjs            (porta 8080)
         node tools/servidor.cjs 3000       (outra porta)
   ============================================================ */
const http = require('http');
const fs = require('fs');
const path = require('path');

const porta = parseInt(process.argv[2], 10) || 8080;
const raiz = path.resolve(__dirname, '..', 'designs');

const tipos = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.wasm': 'application/wasm',
  '.task': 'application/octet-stream',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8'
};

const servidor = http.createServer(function (req, res) {
  let caminho = decodeURIComponent(req.url.split('?')[0]);
  if (caminho === '/' || caminho === '') caminho = '/05-swiss-lab.html';

  const alvo = path.join(raiz, path.normalize(caminho).replace(/^([/\\])+/, ''));
  if (!alvo.startsWith(raiz)) { res.writeHead(403); res.end('403'); return; }

  fs.stat(alvo, function (e, st) {
    if (e || !st.isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('404 — não encontrei ' + caminho);
      console.log('404  ' + caminho);
      return;
    }
    const tipo = tipos[path.extname(alvo).toLowerCase()] || 'application/octet-stream';
    res.writeHead(200, {
      'Content-Type': tipo,
      'Content-Length': st.size,
      'Cache-Control': 'no-store',
      /* a câmera precisa de um contexto seguro; localhost já é um,
         mas o header abaixo deixa tudo pronto caso você publique em https. */
      'Cross-Origin-Opener-Policy': 'same-origin'
    });
    const fluxo = fs.createReadStream(alvo);
    fluxo.on('error', function () { res.destroy(); });
    fluxo.pipe(res);
    console.log('200  ' + caminho + '  (' + Math.round(st.size / 1024) + ' KB)');
  });
});

servidor.listen(porta, function () {
  console.log('');
  console.log('  SWISS LAB — servidor no ar');
  console.log('  --------------------------------');
  console.log('  abra:  http://localhost:' + porta + '/');
  console.log('  pasta: ' + raiz);
  console.log('  (Ctrl+C encerra)');
  console.log('');
});
