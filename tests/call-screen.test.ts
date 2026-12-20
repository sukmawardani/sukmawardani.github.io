import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

function loadHtmlAndHelpers() {
  const html = fs.readFileSync('index.html', 'utf8');
  const scriptMatch = html.match(/<script>([\s\S]*?)<\/script>/);
  assert.ok(scriptMatch, 'index.html should contain an inline <script> block');

  const fullScript = scriptMatch[1];
  const initIndex = fullScript.indexOf('(function initMicrosite()');
  assert.ok(initIndex > 0, 'Expected initMicrosite IIFE after CONFIG and helpers');

  const pureSource = fullScript.slice(0, initIndex);
  const context: Record<string, unknown> = {
    URL,
    window: { location: { href: 'https://sukmawardani.github.io/' } },
  };
  vm.createContext(context);
  vm.runInContext(
    `${pureSource}\nthis.__exports = { CONFIG, SLIDE_THRESHOLD, sanitizeUrl, computeSliderState };`,
    context
  );
  return {
    html,
    exports: context.__exports as {
      CONFIG: {
        firstName: string;
        lastName: string;
        photoUrl: string;
        whatsappUrl: string;
        instagramUrl: string;
        roomUrl: string;
      };
      SLIDE_THRESHOLD: number;
      sanitizeUrl: (raw: string) => string;
      computeSliderState: (
        offsetPx: number,
        maxOffsetPx: number
      ) => { offset: number; progress: number; shouldTrigger: boolean };
    },
  };
}

test('CONFIG uses /photo.png directly with preload and no placeholder', () => {
  const { html, exports } = loadHtmlAndHelpers();
  const { CONFIG, SLIDE_THRESHOLD } = exports;
  assert.equal(CONFIG.firstName, 'Sukma');
  assert.equal(CONFIG.lastName, 'Wardani');
  assert.equal(CONFIG.photoUrl, '/photo.png');
  assert.equal(fs.existsSync('public/photo.png'), true);
  assert.equal(html.includes('./photo.jpg'), false);
  assert.equal(html.includes('bg-placeholder'), false);
  assert.equal(html.includes('geo-drift-slow'), false);
  assert.equal(
    html.includes('<link rel="preload" as="image" href="/photo.png" />'),
    true
  );
  assert.match(html, /<img[\s\S]*?id="bgPhoto"[\s\S]*?src="\/photo\.png"/);
  assert.equal('bgMediaUrl' in CONFIG, false);
  assert.equal('bgMediaType' in CONFIG, false);
  assert.equal('infoLinks' in CONFIG, false);
  assert.equal(CONFIG.whatsappUrl, 'https://wa.me/62895400990497');
  assert.equal(
    CONFIG.instagramUrl,
    'https://www.instagram.com/sukmwardani?knvt=MjAwYXExdXlnMTNs'
  );
  assert.equal(CONFIG.roomUrl, 'https://room.sukmawardani.workers.dev');
  assert.equal(SLIDE_THRESHOLD, 0.75);

  // Confirm removed UI and updated label in markup/CSS
  assert.equal(html.includes('infoBtn'), false);
  assert.equal(html.includes('infoSheet'), false);
  assert.equal(html.includes('geser untuk memanggil'), false);
  assert.equal(html.includes('geser untuk menjawab'), true);
  assert.match(html, /object-position:\s*top center;/);
  assert.match(html, /object-fit:\s*cover;/);
});

test('computeSliderState clamps bounds and triggers at 75% threshold', () => {
  const { exports } = loadHtmlAndHelpers();
  const { computeSliderState } = exports;
  assert.deepEqual({ ...computeSliderState(-20, 200) }, {
    offset: 0,
    progress: 0,
    shouldTrigger: false,
  });
  assert.deepEqual({ ...computeSliderState(149, 200) }, {
    offset: 149,
    progress: 0.745,
    shouldTrigger: false,
  });
  assert.deepEqual({ ...computeSliderState(150, 200) }, {
    offset: 150,
    progress: 0.75,
    shouldTrigger: true,
  });
  assert.deepEqual({ ...computeSliderState(260, 200) }, {
    offset: 200,
    progress: 1,
    shouldTrigger: true,
  });
});

test('sanitizeUrl allows safe photo/web URLs and blocks unsafe schemes', () => {
  const { exports } = loadHtmlAndHelpers();
  const { sanitizeUrl } = exports;
  assert.equal(sanitizeUrl('/photo.png'), '/photo.png');
  assert.equal(sanitizeUrl('https://wa.me/62895400990497'), 'https://wa.me/62895400990497');
  assert.equal(sanitizeUrl('javascript:alert(1)'), '');
  assert.equal(sanitizeUrl('data:text/html,<script>alert(1)</script>'), '');
  assert.equal(sanitizeUrl('//evil.example/x.js'), '');
  assert.equal(sanitizeUrl(''), '');
});
