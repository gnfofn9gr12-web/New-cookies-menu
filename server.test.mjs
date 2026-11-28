import test from 'node:test';
import assert from 'node:assert/strict';
import './public/js/store-helpers.js';
import { createApp } from './server.js';

const helpers = globalThis.NewCookiesHelpers;

const LOGO_PATH = '/assets/aistudio/IMG_20261128_233421_009_99c3f413.jpg';

function startTestServer() {
  const app = createApp();
  return new Promise((resolve) => {
    const server = app.listen(0, '127.0.0.1', () => {
      const address = server.address();
      resolve({ server, port: address.port });
    });
  });
}

test('GET / serves index.html with absolute OG/Twitter logo URLs and without top-bar طازج يومياً badge', async () => {
  const { server, port } = await startTestServer();
  try {
    const res = await fetch(`http://127.0.0.1:${port}/`);
    assert.equal(res.status, 200);
    assert.match(res.headers.get('content-type') || '', /text\/html/i);
    const html = await res.text();
    assert.match(html, /New Cookies/);
    assert.ok(!html.includes('__OG_IMAGE_URL__'), 'OG image placeholder should be replaced');
    assert.ok(!html.includes('__OG_PAGE_URL__'), 'OG page URL placeholder should be replaced');
    assert.match(html, new RegExp(`property="og:image" content="https?://[^"]+${LOGO_PATH}"`));
    assert.match(html, new RegExp(`name="twitter:image" content="https?://[^"]+${LOGO_PATH}"`));
    assert.match(html, new RegExp(`rel="icon"[^>]+href="${LOGO_PATH}"`));
    assert.match(html, new RegExp(`rel="apple-touch-icon"[^>]+href="${LOGO_PATH}"`));
    assert.match(html, /rel="manifest" href="\/manifest\.json"/);

    const barMatch = html.match(/<div id="top-announcement-bar"[\s\S]*?<\/div>\s*<\/div>\s*<\/div>/);
    assert.ok(barMatch, 'Top announcement bar should exist');
    assert.ok(!barMatch[0].includes('طازج يومياً</span>'), 'طازج يومياً badge pill should be removed from top announcement bar');
  } finally {
    server.close();
  }
});

test('Static logo asset, manifest.json, sw.js, and store-helpers.js are served properly', async () => {
  const { server, port } = await startTestServer();
  try {
    const logoRes = await fetch(`http://127.0.0.1:${port}${LOGO_PATH}`);
    assert.equal(logoRes.status, 200);
    assert.match(logoRes.headers.get('content-type') || '', /image\/jpeg/i);

    const manifestRes = await fetch(`http://127.0.0.1:${port}/manifest.json`);
    assert.equal(manifestRes.status, 200);
    const manifest = await manifestRes.json();
    assert.equal(manifest.short_name, 'New Cookies');
    assert.ok(Array.isArray(manifest.icons) && manifest.icons.length >= 2);
    assert.ok(manifest.icons.every((icon) => icon.src === LOGO_PATH));

    const swRes = await fetch(`http://127.0.0.1:${port}/sw.js`);
    assert.equal(swRes.status, 200);
    assert.match(swRes.headers.get('content-type') || '', /javascript/i);

    const helpersRes = await fetch(`http://127.0.0.1:${port}/js/store-helpers.js`);
    assert.equal(helpersRes.status, 200);
    assert.match(helpersRes.headers.get('content-type') || '', /javascript/i);
  } finally {
    server.close();
  }
});

test('GET /health returns ok status', async () => {
  const { server, port } = await startTestServer();
  try {
    const res = await fetch(`http://127.0.0.1:${port}/health`);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.deepEqual(body, { ok: true });
  } finally {
    server.close();
  }
});

test('Sensitive server and config files are blocked with 404', async () => {
  const { server, port } = await startTestServer();
  try {
    for (const blockedPath of ['/server.js', '/package.json', '/metadata.json']) {
      const res = await fetch(`http://127.0.0.1:${port}${blockedPath}`);
      assert.equal(res.status, 404, `Expected 404 for ${blockedPath}`);
    }
  } finally {
    server.close();
  }
});

test('NewCookiesHelpers item status normalization and metadata', () => {
  assert.equal(helpers.normalizeItemStatus({ status: 'available' }), 'available');
  assert.equal(helpers.normalizeItemStatus({ status: 'unavailable' }), 'unavailable');
  assert.equal(helpers.normalizeItemStatus({ status: 'soon' }), 'soon');
  assert.equal(helpers.normalizeItemStatus({ available: false }), 'unavailable');
  assert.equal(helpers.normalizeItemStatus({ available: true }), 'available');
  assert.equal(helpers.normalizeItemStatus({ status: 'unknown' }), 'available');

  assert.equal(helpers.getStatusMeta('available').label, 'متاح');
  assert.equal(helpers.getStatusMeta('unavailable').label, 'غير متاح الآن');
  assert.equal(helpers.getStatusMeta('soon').label, 'قريباً');
});

test('NewCookiesHelpers store opening hours calculation and formatting', () => {
  // Default 9 AM - 12 AM (24)
  assert.equal(helpers.isStoreOpenAt(8, 9, 24), false);
  assert.equal(helpers.isStoreOpenAt(9, 9, 24), true);
  assert.equal(helpers.isStoreOpenAt(23, 9, 24), true);
  assert.equal(helpers.isStoreOpenAt(0, 9, 24), false);

  // Custom daytime 10 AM - 11 PM (23)
  assert.equal(helpers.isStoreOpenAt(9, 10, 23), false);
  assert.equal(helpers.isStoreOpenAt(10, 10, 23), true);
  assert.equal(helpers.isStoreOpenAt(22, 10, 23), true);
  assert.equal(helpers.isStoreOpenAt(23, 10, 23), false);

  // Overnight 10 AM - 2 AM
  assert.equal(helpers.isStoreOpenAt(1, 10, 2), true);
  assert.equal(helpers.isStoreOpenAt(2, 10, 2), false);
  assert.equal(helpers.isStoreOpenAt(9, 10, 2), false);
  assert.equal(helpers.isStoreOpenAt(23, 10, 2), true);

  // 24 hours
  assert.equal(helpers.isStoreOpenAt(4, 0, 24), true);
  assert.equal(helpers.getStoreHoursLabels(0, 24).shortRange, '24 ساعة');

  const labels = helpers.getStoreHoursLabels(10, 23);
  assert.equal(labels.shortRange, '10 ص – 11 م');
  assert.equal(labels.longRange, 'يومياً من 10 صباحاً حتى 11 مساءً');
});

test('NewCookiesHelpers category reorder, add, and delete operations', () => {
  const initial = [
    { id: 'bakery', name: 'المخبوزات', subtitle: 'أ', image: 'a' },
    { id: 'oriental', name: 'الحلويات الشرقية', subtitle: 'ب', image: 'b' },
    { id: 'cakes', name: 'التورت', subtitle: 'ج', image: 'c' }
  ];

  const movedDown = helpers.reorderCategories(initial, 0, 1);
  assert.deepEqual(movedDown.map((c) => c.id), ['oriental', 'bakery', 'cakes']);

  const movedUp = helpers.reorderCategories(movedDown, 2, -1);
  assert.deepEqual(movedUp.map((c) => c.id), ['oriental', 'cakes', 'bakery']);

  const outOfBounds = helpers.reorderCategories(initial, 0, -1);
  assert.deepEqual(outOfBounds.map((c) => c.id), ['bakery', 'oriental', 'cakes']);

  const emptyAdd = helpers.createCategoryEntry(initial, { name: '   ' }, 'fallback');
  assert.equal(emptyAdd.ok, false);

  const dupAdd = helpers.createCategoryEntry(initial, { name: 'المخبوزات' }, 'fallback');
  assert.equal(dupAdd.ok, false);

  const added = helpers.createCategoryEntry(initial, { name: 'آيس كريم', subtitle: 'مثلجات' }, 'fallback');
  assert.equal(added.ok, true);
  assert.equal(added.categories.length, 4);
  assert.equal(added.category.image, 'fallback');

  const deleted = helpers.deleteCategoryEntry(added.categories, added.category.id);
  assert.equal(deleted.ok, true);
  assert.equal(deleted.categories.length, 3);

  const cantDeleteLast = helpers.deleteCategoryEntry([initial[0]], initial[0].id);
  assert.equal(cantDeleteLast.ok, false);
});

test('Static build produces Vercel-ready dist/ with index.html, public assets, and absolute OG URLs', async () => {
  const fs = await import('node:fs');
  const os = await import('node:os');
  const path = await import('node:path');
  const { buildStaticSite, resolveBuildOrigin } = await import('./build.mjs');

  assert.equal(
    resolveBuildOrigin({ VERCEL_PROJECT_PRODUCTION_URL: 'new-cookies.vercel.app' }),
    'https://new-cookies.vercel.app'
  );
  assert.equal(
    resolveBuildOrigin({ VERCEL_URL: 'new-cookies-preview.vercel.app' }),
    'https://new-cookies-preview.vercel.app'
  );
  assert.equal(resolveBuildOrigin({}), '');

  const tmpOut = fs.mkdtempSync(path.join(os.tmpdir(), 'new-cookies-dist-'));
  try {
    buildStaticSite({
      outDir: tmpOut,
      env: { VERCEL_PROJECT_PRODUCTION_URL: 'new-cookies.vercel.app' },
    });

    assert.ok(fs.existsSync(path.join(tmpOut, 'index.html')), 'dist/index.html must exist');
    assert.ok(fs.existsSync(path.join(tmpOut, 'manifest.json')), 'dist/manifest.json must exist');
    assert.ok(fs.existsSync(path.join(tmpOut, 'sw.js')), 'dist/sw.js must exist');
    assert.ok(fs.existsSync(path.join(tmpOut, 'js', 'store-helpers.js')), 'dist/js/store-helpers.js must exist');
    assert.ok(
      fs.existsSync(path.join(tmpOut, 'assets', 'aistudio', 'IMG_20261128_233421_009_99c3f413.jpg')),
      'dist logo asset must exist'
    );

    const builtHtml = fs.readFileSync(path.join(tmpOut, 'index.html'), 'utf8');
    assert.ok(
      builtHtml.includes(`property="og:image" content="https://new-cookies.vercel.app${LOGO_PATH}"`),
      'Built HTML should include absolute Vercel og:image URL'
    );
    assert.ok(
      builtHtml.includes(`name="twitter:image" content="https://new-cookies.vercel.app${LOGO_PATH}"`),
      'Built HTML should include absolute Vercel twitter:image URL'
    );
    assert.ok(
      builtHtml.includes('property="og:url" content="https://new-cookies.vercel.app/"'),
      'Built HTML should include absolute Vercel og:url'
    );

    const vercelConfig = JSON.parse(fs.readFileSync(path.resolve('vercel.json'), 'utf8'));
    assert.equal(vercelConfig.buildCommand, 'npm run build');
    assert.equal(vercelConfig.outputDirectory, 'dist');
    assert.ok(
      Array.isArray(vercelConfig.rewrites) &&
        vercelConfig.rewrites.some((r) => r.source === '/(.*)' && r.destination === '/index.html'),
      'vercel.json must rewrite SPA routes to /index.html'
    );
  } finally {
    fs.rmSync(tmpOut, { recursive: true, force: true });
  }
});

test('Cake ordering matches exact size sequence even from scrambled Firebase keys, and hero collage is removed', async () => {
  const fs = await import('node:fs');
  const html = fs.readFileSync('index.html', 'utf8');
  assert.ok(!html.includes('data-hydrate-photo="قطعة كرواسون حلو"'), '4-photo hero showcase should be removed');

  // Simulate exact scrambled Firebase RTDB key order (item_100..108 before item_97..99)
  const scrambledCakes = [
    { id: 'item_100', name: 'تورتة مدورة كبيرة', category: 'cakes', price: 385 },
    { id: 'item_101', name: 'تورتة قلب وسط', category: 'cakes', price: 310 },
    { id: 'item_102', name: 'تورتة قلب كبير', category: 'cakes', price: 410 },
    { id: 'item_103', name: 'تورتة فادج', category: 'cakes', price: 450 },
    { id: 'item_104', name: 'تورتة 25X25', category: 'cakes', price: 450 },
    { id: 'item_105', name: 'تورتة 30X30', category: 'cakes', price: 570 },
    { id: 'item_106', name: 'تورتة 40X30', category: 'cakes', price: 770 },
    { id: 'item_107', name: 'تورتة 40X40', category: 'cakes', price: 940 },
    { id: 'item_108', name: 'تورتة 60X40', category: 'cakes', price: 1350 },
    { id: 'item_97', name: 'تورتة مقاس 20', category: 'cakes', price: 225 },
    { id: 'item_98', name: 'تورتة مقاس 22', category: 'cakes', price: 265 },
    { id: 'item_99', name: 'تورتة مدورة وسط', category: 'cakes', price: 310 }
  ];

  const sorted = helpers.sortMenuItemsDefault(scrambledCakes, [{ id: 'cakes', name: 'التورت' }]);
  assert.deepEqual(
    sorted.map((c) => c.name),
    [
      'تورتة مقاس 20',
      'تورتة مقاس 22',
      'تورتة مدورة وسط',
      'تورتة مدورة كبيرة',
      'تورتة قلب وسط',
      'تورتة قلب كبير',
      'تورتة فادج',
      'تورتة 25X25',
      'تورتة 30X30',
      'تورتة 40X30',
      'تورتة 40X40',
      'تورتة 60X40'
    ]
  );
});

test('Admin can reorder cakes or products in any category via arrows or exact position', () => {
  const cats = [
    { id: 'bakery', name: 'المخبوزات' },
    { id: 'cakes', name: 'التورت' }
  ];
  const initialItems = [
    { id: 'item_1', name: 'علبة ميني بوكس', category: 'bakery', price: 20 },
    { id: 'item_2', name: 'باتيه جبنة', category: 'bakery', price: 25 },
    { id: 'item_3', name: 'كرواسون سادة', category: 'bakery', price: 30 },
    { id: 'item_97', name: 'تورتة مقاس 20', category: 'cakes', price: 225 },
    { id: 'item_98', name: 'تورتة مقاس 22', category: 'cakes', price: 265 },
    { id: 'item_103', name: 'تورتة فادج', category: 'cakes', price: 450 }
  ];

  // Move 'تورتة مقاس 22' up above 'تورتة مقاس 20'
  const r1 = helpers.reorderItemInCategory(initialItems, cats, 'item_98', -1);
  assert.equal(r1.ok, true);
  assert.equal(r1.newPosition, 1);
  assert.deepEqual(
    r1.items.filter((i) => i.category === 'cakes').map((i) => i.name),
    ['تورتة مقاس 22', 'تورتة مقاس 20', 'تورتة فادج']
  );

  // Moving top item further up is a clean no-op
  const rTop = helpers.reorderItemInCategory(r1.items, cats, 'item_98', -1);
  assert.equal(rTop.ok, false);

  // Jump 'تورتة فادج' directly to position #1 inside cakes without affecting bakery
  const rJump = helpers.moveItemToPositionInCategory(r1.items, cats, 'item_103', 1);
  assert.equal(rJump.ok, true);
  assert.equal(rJump.newPosition, 1);
  assert.deepEqual(
    rJump.items.filter((i) => i.category === 'cakes').map((i) => i.name),
    ['تورتة فادج', 'تورتة مقاس 22', 'تورتة مقاس 20']
  );
  assert.deepEqual(
    rJump.items.filter((i) => i.category === 'bakery').map((i) => i.name),
    ['علبة ميني بوكس', 'باتيه جبنة', 'كرواسون سادة']
  );

  // Move 'كرواسون سادة' up inside bakery and verify scrambled Firebase reload preserves sortOrder
  const rBak = helpers.reorderItemInCategory(rJump.items, cats, 'item_3', -1);
  assert.equal(rBak.ok, true);
  const scrambled = rBak.items.slice().reverse();
  const rehydrated = helpers.sortMenuItemsDefault(scrambled, cats);
  assert.deepEqual(
    rehydrated.filter((i) => i.category === 'bakery').map((i) => i.name),
    ['علبة ميني بوكس', 'كرواسون سادة', 'باتيه جبنة']
  );
  assert.deepEqual(
    rehydrated.filter((i) => i.category === 'cakes').map((i) => i.name),
    ['تورتة فادج', 'تورتة مقاس 22', 'تورتة مقاس 20']
  );
});

test('Red heart emoji helpers normalize bare hearts and segment them cleanly for red color rendering', () => {
  assert.equal(helpers.normalizeRedHearts('أهلاً بكم \u2764 نيو كوكيز'), 'أهلاً بكم \u2764\uFE0F نيو كوكيز');
  assert.equal(helpers.normalizeRedHearts('أهلاً بكم \u2764\uFE0F نيو كوكيز'), 'أهلاً بكم \u2764\uFE0F نيو كوكيز');

  const segs = helpers.splitHeartEmojiSegments('نيو كوكيز \u2764 وبكل حب \u2764\uFE0F و \u2665 و 💜');
  assert.deepEqual(segs, [
    { type: 'text', value: 'نيو كوكيز ' },
    { type: 'red-heart', value: '\u2764\uFE0F' },
    { type: 'text', value: ' وبكل حب ' },
    { type: 'red-heart', value: '\u2764\uFE0F' },
    { type: 'text', value: ' و ' },
    { type: 'red-heart', value: '\u2764\uFE0F' },
    { type: 'text', value: ' و 💜' }
  ]);
  assert.deepEqual(helpers.splitHeartEmojiSegments(''), []);
});

test('Custom cake configurator (صمّم تورتة مناسبتك) is completely removed from index.html', async () => {
  const fs = await import('node:fs');
  const html = fs.readFileSync('index.html', 'utf8');
  assert.ok(!html.includes('صمّم تورتة مناسبتك'), 'Hero/mobile button text should be removed');
  assert.ok(!html.includes('تصميم التورت'), 'Nav/footer cake designer links should be removed');
  assert.ok(!html.includes('id="cakes-banner"'), 'Cakes configurator showcase banner should be removed');
  assert.ok(!html.includes('id="cake-modal"'), 'Cake configurator modal should be removed');
  assert.ok(!html.includes('openCakeConfigurator'), 'No dangling openCakeConfigurator references should remain');
});


