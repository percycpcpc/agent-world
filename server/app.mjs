import fs from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import { LIMITS } from './constants.mjs';
import { validateIngestPayload, verifyBearerToken } from './validation.mjs';

const MIME_TYPES = Object.freeze({
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
  '.woff2': 'font/woff2',
});

const CSP_HEADER = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "font-src 'self'",
  "connect-src 'self'",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'none'",
].join('; ');

function applySecurityHeaders(res) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  res.setHeader('Content-Security-Policy', CSP_HEADER);
}

function sendJson(res, statusCode, payload, extraHeaders = {}) {
  const body = Buffer.from(JSON.stringify(payload), 'utf8');
  applySecurityHeaders(res);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'Content-Length': body.length,
    ...extraHeaders,
  });
  res.end(body);
}

function readJsonBody(req, maxBytes) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    let settled = false;

    const fail = (status, message) => {
      if (settled) return;
      settled = true;
      const err = new Error(message);
      err.status = status;
      reject(err);
    };

    req.on('data', (chunk) => {
      if (settled) return;
      total += chunk.length;
      if (total > maxBytes) {
        req.pause();
        fail(413, `Payload exceeds maximum allowed size of ${maxBytes} bytes`);
        return;
      }
      chunks.push(chunk);
    });

    req.on('end', () => {
      if (settled) return;
      settled = true;
      const raw = Buffer.concat(chunks).toString('utf8');
      if (!raw.trim()) {
        const err = new Error('Request body is required');
        err.status = 400;
        reject(err);
        return;
      }
      try {
        resolve(JSON.parse(raw));
      } catch {
        const err = new Error('Malformed JSON body');
        err.status = 400;
        reject(err);
      }
    });

    req.on('error', () => {
      fail(400, 'Failed to read request body');
    });
  });
}

function safeResolveWithin(baseDir, urlPathname) {
  let decoded;
  try {
    decoded = decodeURIComponent(urlPathname);
  } catch {
    return null;
  }
  const normalized = decoded.replace(/^\/+/, '');
  const resolvedBase = path.resolve(baseDir);
  const candidate = path.resolve(resolvedBase, normalized);
  if (candidate !== resolvedBase && !candidate.startsWith(resolvedBase + path.sep)) {
    return null;
  }
  return candidate;
}

export function createAppServer({
  store,
  distDir,
  ingestToken = '',
  version = '0.1.0',
  buildMarker = 'dev',
  heartbeatIntervalMs = LIMITS.DEFAULT_HEARTBEAT_INTERVAL_MS,
  staleCheckIntervalMs = LIMITS.DEFAULT_STALE_CHECK_INTERVAL_MS,
  maxBodyBytes = LIMITS.MAX_BODY_BYTES,
}) {
  const startedAtMs = Date.now();
  const sseClients = new Set();
  const resolvedDistDir = path.resolve(distDir);

  const removeSseClient = (client) => {
    if (sseClients.delete(client)) {
      try {
        if (!client.res.writableEnded) {
          client.res.end();
        }
      } catch {
        // Ignore teardown errors
      }
    }
  };

  const writeSseEvent = (client, eventName, dataObj) => {
    if (client.res.writableEnded || client.res.destroyed) {
      removeSseClient(client);
      return;
    }
    try {
      client.res.write(`event: ${eventName}\ndata: ${JSON.stringify(dataObj)}\n\n`);
    } catch {
      removeSseClient(client);
    }
  };

  const unsubscribeStore = store.subscribe((snapshot) => {
    for (const client of Array.from(sseClients)) {
      writeSseEvent(client, 'snapshot', snapshot);
    }
  });

  const heartbeatTimer = setInterval(() => {
    const comment = `: heartbeat ${Date.now()}\n\n`;
    for (const client of Array.from(sseClients)) {
      if (client.res.writableEnded || client.res.destroyed) {
        removeSseClient(client);
        continue;
      }
      try {
        client.res.write(comment);
      } catch {
        removeSseClient(client);
      }
    }
  }, heartbeatIntervalMs);
  heartbeatTimer.unref?.();

  const staleTimer = setInterval(() => {
    store.evaluateStaleness().catch(() => {});
  }, staleCheckIntervalMs);
  staleTimer.unref?.();

  async function serveStatic(req, res, pathname) {
    const requestedPath = pathname === '/' ? '/index.html' : pathname;
    const candidate = safeResolveWithin(resolvedDistDir, requestedPath);
    if (!candidate) {
      sendJson(res, 400, { ok: false, error: 'Invalid path' });
      return;
    }

    let filePath = candidate;
    let stat = null;
    try {
      stat = await fs.stat(filePath);
    } catch {
      stat = null;
    }

    // SPA fallback for extension-less frontend routes only.
    if (!stat || !stat.isFile()) {
      const hasExtension = path.extname(pathname).length > 0;
      if (hasExtension) {
        applySecurityHeaders(res);
        res.writeHead(404, {
          'Content-Type': 'text/plain; charset=utf-8',
          'Cache-Control': 'no-store',
        });
        res.end('Not Found');
        return;
      }
      filePath = path.join(resolvedDistDir, 'index.html');
      try {
        stat = await fs.stat(filePath);
      } catch {
        applySecurityHeaders(res);
        res.writeHead(503, {
          'Content-Type': 'text/plain; charset=utf-8',
          'Cache-Control': 'no-store',
        });
        res.end('Frontend build not found. Run npm run build first.');
        return;
      }
    }

    const ext = path.extname(filePath).toLowerCase();
    const contentType = MIME_TYPES[ext] ?? 'application/octet-stream';
    const isHashedAsset =
      pathname.startsWith('/assets/') && /[-.][a-zA-Z0-9_-]{8,}\.[a-z0-9]+$/.test(path.basename(filePath));
    const cacheControl =
      ext === '.html'
        ? 'no-cache'
        : isHashedAsset
          ? 'public, max-age=31536000, immutable'
          : 'public, max-age=300';

    const content = await fs.readFile(filePath);
    applySecurityHeaders(res);
    res.writeHead(200, {
      'Content-Type': contentType,
      'Cache-Control': cacheControl,
      'Content-Length': content.length,
    });
    if (req.method === 'HEAD') {
      res.end();
      return;
    }
    res.end(content);
  }

  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url || '/', 'http://localhost');
      const pathname = url.pathname;
      const method = req.method || 'GET';

      if (pathname === '/api/health') {
        if (method !== 'GET' && method !== 'HEAD') {
          sendJson(res, 405, { ok: false, error: 'Method not allowed' }, { Allow: 'GET, HEAD' });
          return;
        }
        const snapshot = store.getPublicSnapshot(Date.now(), { evaluate: false });
        const payload = {
          ok: true,
          service: 'agent-world',
          status: 'healthy',
          version,
          build: buildMarker,
          source: snapshot.source,
          ingestConfigured: typeof ingestToken === 'string' && ingestToken.trim().length > 0,
          machines: snapshot.summary.machinesTotal,
          sseClients: sseClients.size,
          uptimeSeconds: Math.floor((Date.now() - startedAtMs) / 1000),
          timestamp: new Date().toISOString(),
        };
        if (method === 'HEAD') {
          applySecurityHeaders(res);
          res.writeHead(200, {
            'Content-Type': 'application/json; charset=utf-8',
            'Cache-Control': 'no-store',
          });
          res.end();
          return;
        }
        sendJson(res, 200, payload);
        return;
      }

      if (pathname === '/api/state') {
        if (method !== 'GET') {
          sendJson(res, 405, { ok: false, error: 'Method not allowed' }, { Allow: 'GET' });
          return;
        }
        await store.evaluateStaleness();
        const snapshot = store.getPublicSnapshot(Date.now(), { evaluate: false });
        sendJson(res, 200, snapshot);
        return;
      }

      if (pathname === '/api/stream') {
        if (method !== 'GET') {
          sendJson(res, 405, { ok: false, error: 'Method not allowed' }, { Allow: 'GET' });
          return;
        }
        if (sseClients.size >= LIMITS.MAX_SSE_CLIENTS) {
          sendJson(res, 503, { ok: false, error: 'Too many active stream subscribers' });
          return;
        }

        await store.evaluateStaleness();
        applySecurityHeaders(res);
        res.writeHead(200, {
          'Content-Type': 'text/event-stream; charset=utf-8',
          'Cache-Control': 'no-cache, no-transform',
          Connection: 'keep-alive',
          'X-Accel-Buffering': 'no',
        });
        res.flushHeaders?.();

        const client = { req, res };
        sseClients.add(client);

        const cleanup = () => removeSseClient(client);
        req.on('close', cleanup);
        res.on('close', cleanup);
        res.on('error', cleanup);

        res.write('retry: 3000\n\n');
        writeSseEvent(client, 'snapshot', store.getPublicSnapshot(Date.now(), { evaluate: false }));
        return;
      }

      if (pathname === '/api/ingest') {
        if (method !== 'POST') {
          sendJson(res, 405, { ok: false, error: 'Method not allowed' }, { Allow: 'POST' });
          return;
        }

        if (typeof ingestToken !== 'string' || ingestToken.trim().length === 0) {
          sendJson(res, 503, {
            ok: false,
            error: 'Ingest is disabled: INGEST_TOKEN is not configured on the server',
          });
          return;
        }

        if (!verifyBearerToken(req.headers.authorization, ingestToken)) {
          sendJson(
            res,
            401,
            { ok: false, error: 'Unauthorized' },
            { 'WWW-Authenticate': 'Bearer realm="agent-world"' },
          );
          return;
        }

        const contentType = String(req.headers['content-type'] || '').toLowerCase();
        if (!contentType.includes('application/json')) {
          sendJson(res, 415, { ok: false, error: 'Content-Type must be application/json' });
          return;
        }

        let body;
        try {
          body = await readJsonBody(req, maxBodyBytes);
        } catch (err) {
          sendJson(res, err.status || 400, { ok: false, error: err.message });
          return;
        }

        const validated = validateIngestPayload(body);
        if (!validated.ok) {
          sendJson(res, 400, {
            ok: false,
            error: 'Invalid ingest payload',
            details: validated.errors,
          });
          return;
        }

        const result = await store.ingest(validated.value);
        if (!result.ok) {
          sendJson(res, result.status || 400, { ok: false, error: result.error });
          return;
        }

        sendJson(res, 200, {
          ok: true,
          source: result.source,
          machineId: result.machineId,
          updatedAt: result.updatedAt,
        });
        return;
      }

      if (pathname.startsWith('/api/')) {
        sendJson(res, 404, { ok: false, error: 'API endpoint not found' });
        return;
      }

      if (method !== 'GET' && method !== 'HEAD') {
        applySecurityHeaders(res);
        res.writeHead(405, {
          'Content-Type': 'text/plain; charset=utf-8',
          Allow: 'GET, HEAD',
        });
        res.end('Method Not Allowed');
        return;
      }

      await serveStatic(req, res, pathname);
    } catch (error) {
      if (!res.headersSent) {
        sendJson(res, 500, { ok: false, error: 'Internal server error' });
      } else if (!res.writableEnded) {
        res.end();
      }
      console.error('[agent-world] request error:', error?.message || error);
    }
  });

  const close = async () => {
    clearInterval(heartbeatTimer);
    clearInterval(staleTimer);
    unsubscribeStore();
    for (const client of Array.from(sseClients)) {
      removeSseClient(client);
    }
    const closing = new Promise((resolve) => {
      server.close(() => resolve());
    });
    server.closeIdleConnections?.();
    await closing;
    await store.persistence.flush();
  };

  return {
    server,
    close,
    getSseClientCount: () => sseClients.size,
  };
}
