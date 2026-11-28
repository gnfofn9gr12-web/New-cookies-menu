import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const LOGO_PUBLIC_PATH = '/assets/aistudio/IMG_20261128_233421_009_99c3f413.jpg';

const BLOCKED_PATH_RE =
  /^\/(server\.js|server\.test\.mjs|package(-lock)?\.json|metadata\.json|node_modules(\/|$))/i;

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
  const ogImageUrl = `${origin}${LOGO_PUBLIC_PATH}`;
  const ogPageUrl = `${origin}${req.originalUrl || '/'}`;

  let html = fs.readFileSync(indexPath, 'utf8');
  html = html
    .replaceAll('__OG_IMAGE_URL__', ogImageUrl)
    .replaceAll('__OG_PAGE_URL__', ogPageUrl);

  res.setHeader('Content-Type', 'text/html; charset=utf-8');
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
