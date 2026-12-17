const test = require('node:test');
const assert = require('node:assert');
const { createProgress } = require('../assets/castlefit-progress.js');
const { buildView } = require('../assets/castlefit-portal.js');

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
