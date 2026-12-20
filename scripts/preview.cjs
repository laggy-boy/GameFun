const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../app/src/main/assets');
const allowed = new Set(['index.html', 'styles.css', 'engine.js', 'app.js', 'valley.svg', 'utilities.js', 'utilities.css', 'ask.js', 'reader.css', 'reader.js', 'pdfjs/pdf.min.mjs', 'pdfjs/pdf.worker.min.mjs']);
http.createServer((req, res) => {
  const name = new URL(req.url, 'http://localhost').pathname.slice(1) || 'index.html';
  if (!allowed.has(name)) { res.writeHead(404); res.end(); return; }
  res.setHeader('Content-Type', (name.endsWith('.js') || name.endsWith('.mjs')) ? 'application/javascript' : name.endsWith('.css') ? 'text/css' : name === 'valley.svg' ? 'image/svg+xml' : 'text/html');
  fs.createReadStream(path.join(root, name)).pipe(res);
}).listen(4173, '127.0.0.1', () => process.stdout.write('GameFun preview: http://127.0.0.1:4173\n'));
