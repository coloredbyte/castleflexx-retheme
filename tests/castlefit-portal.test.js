const test = require('node:test');
const assert = require('node:assert');
const { createProgress } = require('../assets/castlefit-progress.js');
const { buildView, paint, newest, init } = require('../assets/castlefit-portal.js');

const item = (id, series, tags = []) => ({ id, title: `Class ${id}`, url: `/c/${id}`, series: [series], tags, minutes: 10, image: '' });

const FIT = [item('1', 'Getting Started Series', ['Back Pain']), item('2', 'Getting Started Series'), item('3', 'Lower Body', ['back pain'])];
const AD = [item('10', 'Short Library'), item('11', 'Pool')];
const SERIES = 'Getting Started Series';

function memory() {
  const data = {};
  return createProgress({ getItem: (k) => data[k] ?? null, setItem: (k, v) => { data[k] = v; } });
}

const view = (progress, tier = 'castlefit') => buildView({ fit: FIT, ad: AD, series: SERIES, progress, tier });

test('new CastleFit member starts at the first Getting Started class', () => {
  const result = view(memory());

  assert.deepEqual(result.up, { done: 0, total: 2, percent: 0, url: '/c/1' });
  assert.equal(result.keep.item.id, '1');
  assert.equal(result.keep.started, false);
});

test('keep watching shows the class left unfinished', () => {
  const progress = memory();
  progress.watch('11', 60, 600);

  const { keep } = view(progress);

  assert.equal(keep.item.id, '11');
  assert.equal(keep.percent, 10);
  assert.equal(keep.started, true);
});

test('After Dark only member sees only After Dark progress', () => {
  const progress = memory();
  progress.complete('10');
  progress.watch('1', 60, 600);

  const result = view(progress, 'after_dark');

  assert.deepEqual(result.up, { done: 1, total: 2, percent: 50, url: '/c/11' });
  assert.equal(result.keep.item.id, '11', 'never offers a CastleFit class');
});

test('counts classes per card and per tag', () => {
  const progress = memory();
  progress.complete('1');

  const result = view(progress);

  assert.deepEqual(result.series, { done: 1, total: 2, percent: 50 });
  assert.deepEqual(result.afterDark, { done: 0, total: 2, percent: 0 });
  assert.equal(result.countTag('back-pain'), 2);
});

test('empty blogs do not break the page', () => {
  const result = buildView({ fit: [], ad: [], series: SERIES, progress: memory(), tier: 'castlefit' });

  assert.equal(result.keep, null);
  assert.equal(result.up.url, null);
});

// The class JSON is rendered beside the portal block, not inside it.
test('paints counts from class data outside the root', () => {
  const count = { textContent: '' };
  const data = { textContent: JSON.stringify(FIT) };

  global.document = {
    documentElement: { classList: { contains: () => false } },
    querySelector: (selector) => (selector.includes('"castlefit"') ? data : null),
  };
  global.window = { castlefitProgress: memory() };

  const root = {
    dataset: { series: SERIES },
    classList: { contains: (name) => name === 'cfp--fit' },
    querySelector: () => null,
    querySelectorAll: (selector) => (selector === '[data-portal-count]' ? [count] : []),
  };

  paint(root);

  assert.equal(count.textContent, '0 / 2 videos');
});

const dated = (id, published) => ({ ...item(id, 'Short Library'), published });

test('lists the newest classes of the member\'s own tiers', () => {
  const fit = [dated('1', 100), dated('2', 300)];
  const ad = [dated('10', 200), dated('11', 400)];
  const ids = (hasFit, hasAd, count = 3) => newest({ fit, ad, hasFit, hasAd, count }).map((entry) => `${entry.id}${entry.afterDark ? 'ad' : ''}`);

  assert.deepEqual(ids(true, true), ['11ad', '2', '10ad']);
  assert.deepEqual(ids(true, false), ['2', '1']);
  assert.deepEqual(ids(false, true, 1), ['11ad']);
});

// The theme editor swaps a section's markup after each edit.
test('repaints a section the theme editor reloads', () => {
  const listeners = {};
  const count = { textContent: '' };
  const makeRoot = (nodes) => ({
    dataset: {},
    classList: { contains: (name) => name === 'cfp--fit' },
    querySelector: () => null,
    querySelectorAll: (selector) => (selector === '[data-portal-count]' ? nodes : []),
  });
  let roots = [makeRoot([])];

  global.MutationObserver = class { observe() {} };
  global.window = { castlefitProgress: memory(), addEventListener() {} };
  global.document = {
    documentElement: { classList: { contains: () => false } },
    addEventListener: (name, handler) => { listeners[name] = handler; },
    querySelectorAll: () => roots,
    querySelector: (selector) => (selector.includes('"castlefit"') ? { textContent: JSON.stringify(FIT) } : null),
  };

  init();
  roots = [makeRoot([count])];
  listeners['shopify:section:load']?.();

  assert.equal(count.textContent, '0 / 2 videos');
});
