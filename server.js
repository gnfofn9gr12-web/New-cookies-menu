import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { renderIndexHtml } from './build.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const BLOCKED_PATH_RE =
  /^\/(server\.js|server\.test\.mjs|build\.mjs|vercel\.json|package(-lock)?\.json|metadata\.json|node_modules(\/|$)|dist(\/|$))/i;

function resolveOrigin(req) {
  const envUrl = (process.env.APP_URL || '').trim().replace(/\/+$/, '');
  if (envUrl && /^https?:\/\//i.test(envUrl)) {
    return envUrl;
  }
  const forwardedProto = (req.headers['x-forwarded-proto'] || '').toString().split(',')[0].trim();
  const proto = forwardedProto || req.protocol || 'http';
  const host = (req.headers['x-forwarded-host'] || req.get('host') || 'localhost:3000').toString().split(',')[0].trim();
  return `${proto}://${host}`;
}

function sendRenderedIndex(req, res, indexPath) {
  if (!fs.existsSync(indexPath)) {
    return res.status(404).send('index.html not found');
  }
  const origin = resolveOrigin(req);
  const rawHtml = fs.readFileSync(indexPath, 'utf8');
  const html = renderIndexHtml(rawHtml, origin, req.originalUrl || '/');

  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache');
  return res.send(html);
}

export function createApp(rootDir = __dirname) {
  const app = express();
  const publicDir = path.join(rootDir, 'public');
  const indexPath = path.join(rootDir, 'index.html');

  app.disable('x-powered-by');

  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    if (BLOCKED_PATH_RE.test(req.path)) {
      return res.status(404).send('Not Found');
    }
    next();
  });

  app.get('/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.get('/', (req, res) => sendRenderedIndex(req, res, indexPath));
  app.get('/index.html', (req, res) => sendRenderedIndex(req, res, indexPath));

  if (fs.existsSync(publicDir)) {
    app.use(
      express.static(publicDir, {
        dotfiles: 'deny',
        maxAge: '1h',
        setHeaders: (res, filePath) => {
          if (/\.(js|json|html)$/i.test(filePath)) {
            res.setHeader('Cache-Control', 'no-cache');
          }
        },
      })
    );
  }

  app.use(
    express.static(rootDir, {
      dotfiles: 'deny',
      index: false,
    })
  );

  app.use((req, res, next) => {
    if (req.method !== 'GET' || path.extname(req.path)) {
      return next();
    }
    return sendRenderedIndex(req, res, indexPath);
  });

  app.use((_req, res) => {
    res.status(404).send('Not Found');
  });

  return app;
}

export function startServer(port = Number(process.env.PORT) || 3000, host = '0.0.0.0') {
  const app = createApp();
  const server = app.listen(port, host, () => {
    console.log(`Server listening on http://${host}:${port}`);
  });
  return server;
}

const isMainModule =
  Boolean(process.argv[1]) && path.resolve(process.argv[1]) === __filename;

if (isMainModule) {
  startServer();
}
