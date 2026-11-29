const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../app/src/main/assets');
const allowed = new Set(['index.html', 'styles.css', 'engine.js', 'app.js']);
http.createServer((req, res) => {
  const name = new URL(req.url, 'http://localhost').pathname.slice(1) || 'index.html';
  if (!allowed.has(name)) { res.writeHead(404); res.end(); return; }
  res.setHeader('Content-Type', name.endsWith('.js') ? 'application/javascript' : name.endsWith('.css') ? 'text/css' : 'text/html');
  fs.createReadStream(path.join(root, name)).pipe(res);
}).listen(4173, '127.0.0.1', () => process.stdout.write('GameFun preview: http://127.0.0.1:4173\n'));
