#!/usr/bin/env node
/**
 * CodeBot AR — zero-dependency local static server
 * ------------------------------------------------------------
 * Serves the project folder over:
 *   • HTTP  :8080  → 3D simulator on the PC (and phones without camera)
 *   • HTTPS :8443  → required for the phone camera / WebAR, because
 *                    getUserMedia() and MindAR only run in a secure context.
 *
 * The bundled certificate in ./certs is a self-signed DEVELOPMENT certificate.
 * Phones show a one-time "not private" warning — choose Advanced → Proceed.
 *
 * Usage:  node server.js            (or double-click start-server.bat on Windows)
 * Env:    PORT (default 8080), HTTPS_PORT (default 8443)
 */

'use strict';

const http = require('http');
const https = require('https');
const fs = require('fs');
const os = require('os');
const path = require('path');

const ROOT = __dirname;
const HTTP_PORT = Number(process.env.PORT || 8080);
const HTTPS_PORT = Number(process.env.HTTPS_PORT || 8443);
const CERT_DIR = path.join(ROOT, 'certs');
const CERT_FILE = path.join(CERT_DIR, 'dev-cert.pem');
const KEY_FILE = path.join(CERT_DIR, 'dev-key.pem');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.mind': 'application/octet-stream',
  '.wasm': 'application/wasm',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
};

/** Never expose the dev private key (or the server source) over the network. */
const BLOCKED = [path.join(ROOT, 'server.js'), CERT_DIR];

function resolveFile(requestUrl) {
  let pathname;
  try {
    pathname = decodeURIComponent(String(requestUrl || '/').split('?')[0]);
  } catch (error) {
    return null;
  }
  if (pathname.includes('\0')) return null;
  const relative = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
  const file = path.resolve(ROOT, relative);
  if (file !== ROOT && !file.startsWith(ROOT + path.sep)) return null;
  if (BLOCKED.some((blocked) => file === blocked || file.startsWith(blocked + path.sep))) return null;
  return file;
}

function sendText(res, status, text) {
  const body = Buffer.from(text, 'utf8');
  res.writeHead(status, {
    'Content-Type': 'text/plain; charset=utf-8',
    'Content-Length': body.length,
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

function handleRequest(req, res) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { Allow: 'GET, HEAD', 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Method Not Allowed');
    return;
  }

  const file = resolveFile(req.url);
  if (!file) {
    sendText(res, 404, 'Not found');
    return;
  }

  fs.stat(file, (err, stat) => {
    if (err || !stat.isFile()) {
      sendText(res, 404, 'Not found');
      return;
    }
    const ext = path.extname(file).toLowerCase();
    res.writeHead(200, {
      'Content-Type': MIME[ext] || 'application/octet-stream',
      'Content-Length': stat.size,
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    });
    if (req.method === 'HEAD') {
      res.end();
      return;
    }
    const stream = fs.createReadStream(file);
    stream.on('error', () => res.destroy());
    stream.pipe(res);
  });
}

function lanAddresses() {
  const found = [];
  const interfaces = os.networkInterfaces();
  for (const [name, addresses] of Object.entries(interfaces)) {
    for (const addr of addresses || []) {
      const isV4 = addr.family === 'IPv4' || addr.family === 4;
      if (!isV4 || addr.internal) continue;
      if (addr.address.startsWith('169.254.')) continue; // link-local
      found.push({ name, address: addr.address });
    }
  }
  return found;
}

function startHttp(onListening) {
  const server = http.createServer(handleRequest);
  server.once('error', (error) => {
    if (error.code === 'EADDRINUSE') {
      console.error(`[!] HTTP port ${HTTP_PORT} is already in use. Set PORT=8081 and retry.`);
    } else {
      console.error('[!] HTTP server error:', error.message);
    }
  });
  server.listen(HTTP_PORT, '0.0.0.0', onListening);
  return server;
}

function startHttps() {
  if (!fs.existsSync(CERT_FILE) || !fs.existsSync(KEY_FILE)) {
    return null;
  }
  try {
    const options = {
      key: fs.readFileSync(KEY_FILE),
      cert: fs.readFileSync(CERT_FILE),
    };
    const server = https.createServer(options, handleRequest);
    server.once('error', (error) => {
      if (error.code === 'EADDRINUSE') {
        console.error(`[!] HTTPS port ${HTTPS_PORT} is already in use. Set HTTPS_PORT=8444 and retry.`);
      } else {
        console.error('[!] HTTPS server error:', error.message);
      }
    });
    server.listen(HTTPS_PORT, '0.0.0.0');
    return server;
  } catch (error) {
    console.error('[!] Could not read ./certs/dev-cert.pem + dev-key.pem:', error.message);
    return null;
  }
}

const httpServer = startHttp(() => {
  const httpsServer = startHttps();
  const lan = lanAddresses();
  const primary = lan[0]?.address || 'localhost';

  const lines = [];
  lines.push('');
  lines.push('  CodeBot AR — local server is running');
  lines.push('  ------------------------------------------------------------');
  lines.push(`  PC / 3D simulator          :  http://localhost:${HTTP_PORT}/`);
  if (lan.length) {
    lines.push(`  Phone WITHOUT camera (HTTP):  http://${primary}:${HTTP_PORT}/`);
  }
  if (httpsServer) {
    if (lan.length) {
      for (const item of lan) {
        lines.push(`  Phone AR camera (HTTPS)    :  https://${item.address}:${HTTPS_PORT}/   (${item.name})`);
      }
    } else {
      lines.push(`  Phone AR camera (HTTPS)    :  https://localhost:${HTTPS_PORT}/  (no LAN interface detected)`);
    }
    lines.push('');
    lines.push('  On the phone:');
    lines.push('    1. Open the HTTPS link above (same Wi-Fi as this PC).');
    lines.push('    2. If the browser warns about the certificate, choose');
    lines.push('       "Advanced" -> "Proceed" (self-signed dev certificate).');
    lines.push('    3. Tap "ابدأ تجربة الواقع المعزز" and allow the camera.');
  } else {
    lines.push('');
    lines.push('  [!] HTTPS disabled: ./certs/dev-cert.pem or dev-key.pem is missing.');
    lines.push('      The phone camera needs HTTPS — restore the certs folder.');
  }
  lines.push('  ------------------------------------------------------------');
  lines.push('  Press Ctrl+C to stop.');
  lines.push('');
  console.log(lines.join('\n'));

  if (!lan.length) {
    console.log('  Note: no LAN IPv4 address found. Connect the PC to Wi-Fi to test on a phone.\n');
  }
});
