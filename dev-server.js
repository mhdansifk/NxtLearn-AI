/* ==========================================================================
   NxtLearn AI — Local Dev Server (Zero Login, Zero Dependencies)
   - Serves static HTML/CSS/JS files from the workspace
   - Executes api/chat.js at POST /api/chat (same handler Vercel uses)
   - Reads .env.local dynamically so pasting GEMINI_API_KEY takes effect immediately
   - Strictly binds to 127.0.0.1 and blocks dotfiles/source files from HTTP access
   ========================================================================== */

const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = __dirname;
const PORT = Number(process.env.PORT) || 3000;
const HOST = '127.0.0.1';
const ENV_LOCAL_PATH = path.join(ROOT, '.env.local');
const MAX_BODY_BYTES = 64 * 1024;
const chatHandler = require(path.join(ROOT, 'api', 'chat.js'));

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8'
};

function stripQuotes(val) {
  if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
    return val.slice(1, -1);
  }
  return val;
}

function loadEnvLocal() {
  // Reload GEMINI_API_KEY and GEMINI_MODEL from .env.local without ever logging values.
  if (!fs.existsSync(ENV_LOCAL_PATH)) return;
  try {
    const content = fs.readFileSync(ENV_LOCAL_PATH, 'utf8');
    const found = {};
    for (const rawLine of content.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line || line.startsWith('#')) continue;
      const eqIdx = line.indexOf('=');
      if (eqIdx === -1) continue;
      const key = line.slice(0, eqIdx).trim();
      const val = stripQuotes(line.slice(eqIdx + 1).trim());
      if (key === 'GEMINI_API_KEY' || key === 'GEMINI_MODEL') {
        found[key] = val;
      }
    }
    if ('GEMINI_API_KEY' in found) process.env.GEMINI_API_KEY = found.GEMINI_API_KEY;
    if ('GEMINI_MODEL' in found && found.GEMINI_MODEL) process.env.GEMINI_MODEL = found.GEMINI_MODEL;
    else if (!process.env.GEMINI_MODEL) delete process.env.GEMINI_MODEL;
  } catch (_) {
    console.error('[dev-server] Could not read .env.local');
  }
}

function readRequestBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > MAX_BODY_BYTES) {
        reject(new Error('PAYLOAD_TOO_LARGE'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

function isBlockedPath(urlPath) {
  const normalized = urlPath.replace(/\\/g, '/');
  const segments = normalized.split('/').filter(Boolean);
  if (!segments.length) return false;
  if (segments.some((seg) => seg.startsWith('.'))) return true;
  const first = segments[0].toLowerCase();
  if (first === 'api' || first === 'node_modules' || first === 'dev-server.js') return true;
  return false;
}

const server = http.createServer(async (req, res) => {
  const reqUrl = new URL(req.url || '/', `http://${HOST}:${PORT}`);
  const pathname = decodeURIComponent(reqUrl.pathname);

  if (pathname === '/api/chat') {
    loadEnvLocal();
    try {
      const rawBody = await readRequestBody(req);
      req.body = rawBody;
      await chatHandler(req, res);
    } catch (err) {
      if (err && err.message === 'PAYLOAD_TOO_LARGE') {
        res.statusCode = 413;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.end(JSON.stringify({ error: 'Request is too large.', code: 'PAYLOAD_TOO_LARGE' }));
        return;
      }
      res.statusCode = 500;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(JSON.stringify({ error: 'Local server error handling /api/chat.', code: 'SERVER_ERROR' }));
    }
    return;
  }

  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.statusCode = 405;
    res.setHeader('Allow', 'GET, HEAD');
    res.end('Method Not Allowed');
    return;
  }

  if (isBlockedPath(pathname)) {
    res.statusCode = 403;
    res.end('Forbidden');
    return;
  }

  const relPath = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
  const resolved = path.resolve(ROOT, relPath);
  if (resolved !== ROOT && !resolved.startsWith(ROOT + path.sep)) {
    res.statusCode = 403;
    res.end('Forbidden');
    return;
  }

  let target = resolved;
  try {
    const stat = fs.statSync(target);
    if (stat.isDirectory()) target = path.join(target, 'index.html');
  } catch (_) {
    res.statusCode = 404;
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.end('Not Found');
    return;
  }

  const ext = path.extname(target).toLowerCase();
  const mime = MIME_TYPES[ext] || 'application/octet-stream';
  res.statusCode = 200;
  res.setHeader('Content-Type', mime);
  res.setHeader('Cache-Control', 'no-store');
  if (req.method === 'HEAD') {
    res.end();
    return;
  }
  fs.createReadStream(target).pipe(res);
});

server.listen(PORT, HOST, () => {
  loadEnvLocal();
  const hasKey = Boolean((process.env.GEMINI_API_KEY || '').trim());
  console.log(`NxtLearn local server running: http://localhost:${PORT}/doubt.html`);
  console.log(`(Also reachable at http://${HOST}:${PORT}/doubt.html)`);
  console.log(`GEMINI_API_KEY status: ${hasKey ? 'configured' : 'empty — paste key into .env.local'}`);
});
