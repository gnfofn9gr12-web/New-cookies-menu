import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const LOGO_PUBLIC_PATH = '/assets/aistudio/IMG_20261128_233421_009_99c3f413.jpg';

export function resolveBuildOrigin(env = process.env) {
  const appUrl = (env.APP_URL || '').trim().replace(/\/+$/, '');
  if (appUrl && /^https?:\/\//i.test(appUrl)) {
    return appUrl;
  }

  const vercelProd = (env.VERCEL_PROJECT_PRODUCTION_URL || '')
    .trim()
    .replace(/^https?:\/\//i, '')
    .replace(/\/+$/, '');
  if (vercelProd) {
    return `https://${vercelProd}`;
  }

  const vercelUrl = (env.VERCEL_URL || '')
    .trim()
    .replace(/^https?:\/\//i, '')
    .replace(/\/+$/, '');
  if (vercelUrl) {
    return `https://${vercelUrl}`;
  }

  return '';
}

export function renderIndexHtml(html, origin = '', pagePath = '/') {
  const cleanOrigin = (origin || '').trim().replace(/\/+$/, '');
  const normalizedPath = pagePath && pagePath.startsWith('/') ? pagePath : `/${pagePath || ''}`;
  const ogImageUrl = cleanOrigin ? `${cleanOrigin}${LOGO_PUBLIC_PATH}` : LOGO_PUBLIC_PATH;
  const ogPageUrl = cleanOrigin ? `${cleanOrigin}${normalizedPath}` : normalizedPath;

  return html
    .replaceAll('__OG_IMAGE_URL__', ogImageUrl)
    .replaceAll('__OG_PAGE_URL__', ogPageUrl)
    .replace(/(<meta\s+property="og:url"\s+content=")[^"]*(")/i, `$1${ogPageUrl}$2`)
    .replace(/(<meta\s+property="og:image"\s+content=")[^"]*(")/i, `$1${ogImageUrl}$2`)
    .replace(/(<meta\s+property="og:image:secure_url"\s+content=")[^"]*(")/i, `$1${ogImageUrl}$2`)
    .replace(/(<meta\s+name="twitter:image"\s+content=")[^"]*(")/i, `$1${ogImageUrl}$2`);
}

export function buildStaticSite({
  rootDir = __dirname,
  outDir = path.join(rootDir, 'dist'),
  env = process.env,
} = {}) {
  const indexSrc = path.join(rootDir, 'index.html');
  const publicSrc = path.join(rootDir, 'public');

  if (!fs.existsSync(indexSrc)) {
    throw new Error(`Missing index.html at ${indexSrc}`);
  }

  fs.rmSync(outDir, { recursive: true, force: true });
  fs.mkdirSync(outDir, { recursive: true });

  if (fs.existsSync(publicSrc)) {
    fs.cpSync(publicSrc, outDir, { recursive: true });
  }

  const origin = resolveBuildOrigin(env);
  const rawHtml = fs.readFileSync(indexSrc, 'utf8');
  const renderedHtml = renderIndexHtml(rawHtml, origin, '/');
  fs.writeFileSync(path.join(outDir, 'index.html'), renderedHtml, 'utf8');

  return { outDir, origin };
}

const isMainModule =
  Boolean(process.argv[1]) && path.resolve(process.argv[1]) === __filename;

if (isMainModule) {
  const { outDir, origin } = buildStaticSite();
  console.log(`Built static site to ${outDir}${origin ? ` (origin: ${origin})` : ''}`);
}
