const test = require('node:test');
const assert = require('node:assert');
const { buildGroups, filterClasses, matchesTag, readState, writeState, sortClasses, listSeries, mergeClasses } = require('../assets/castlefit-filters.js');

const item = (id, tags, minutes = 8, title = `Class ${id}`) => ({ id, title, tags, minutes, description: '' });

const CONFIG = [
  { key: 'pain', label: 'Pain Area', prefix: 'Pain', order: ['Sciatica', 'Hip Pain'] },
  { key: 'language', label: 'Language', prefix: 'Language', order: [], fallback: 'English' },
  { key: 'length', label: 'Class Duration', duration: true },
];

const CLASSES = [
  item('1', ['Pain: Hip Pain', 'back pain'], 4, 'Hip opener'),
  item('2', ['pain:sciatica ', 'Language: Spanish'], 25),
  item('3', ['Pain: Neck, Upper: Back', 'Pain: Sciatica'], 0),
];

const values = (groups, key) => groups.find((group) => group.key === key)?.options.map((option) => `${option.value} ${option.count}`);
const ids = (state, saved = []) => filterClasses(CLASSES, CONFIG, state, saved).map((entry) => entry.id);
const state = (changes) => ({ selected: {}, blog: '', series: '', tag: '', query: '', savedOnly: false, ...changes });

test('offers prefixed values in the listed order, new ones last', () => {
  assert.deepEqual(values(buildGroups(CLASSES, CONFIG), 'pain'), ['Sciatica 2', 'Hip Pain 1', 'Neck, Upper: Back 1']);
});

test('spelling variants are one option', () => {
  assert.equal(values(buildGroups(CLASSES, CONFIG), 'pain')[0], 'Sciatica 2');
});

test('untagged classes take the fallback value', () => {
  assert.deepEqual(values(buildGroups(CLASSES, CONFIG), 'language'), ['English 2', 'Spanish 1']);
});

test('duration comes from minutes, skipping unknown lengths', () => {
  assert.deepEqual(values(buildGroups(CLASSES, CONFIG), 'length'), ['Under 10 min 1', '20-30 min 1']);
});

test('groups nothing is tagged with are hidden', () => {
  assert.deepEqual(buildGroups([item('9', [], 0)], CONFIG.slice(0, 1)), []);
});

test('either within a group, all across groups', () => {
  assert.deepEqual(ids(state({ selected: { pain: ['sciatica', 'hip-pain'] } })), ['1', '2', '3']);
  assert.deepEqual(ids(state({ selected: { pain: ['sciatica', 'hip-pain'], language: ['spanish'] } })), ['2']);
});

test('a value no class has is ignored', () => {
  assert.deepEqual(ids(state({ selected: { pain: ['nope'] } })), ['1', '2', '3']);
});

test('tag matches the whole tag or its value', () => {
  assert.equal(matchesTag(CLASSES[0], 'back-pain'), true);
  assert.equal(matchesTag(CLASSES[0], 'Hip Pain'), true);
  assert.equal(matchesTag(CLASSES[0], 'Pain: Hip Pain'), true);
  assert.equal(matchesTag(CLASSES[0], 'pain'), false);
});

test('search, pill and saved narrow the list', () => {
  assert.deepEqual(ids(state({ query: ' hip ' })), ['1']);
  assert.deepEqual(ids(state({ tag: 'sciatica' })), ['2', '3']);
  assert.deepEqual(ids(state({ savedOnly: true }), ['3']), ['3']);
});

test('choices survive the URL', () => {
  const before = state({ selected: { pain: ['neck-upper-back', 'sciatica'] }, tag: 'back pain', series: 'Cyclists | Peloton', blog: 'afterdark', query: 'a,b', savedOnly: true });

  assert.deepEqual(readState(writeState(before), CONFIG), before);
  assert.equal(writeState(state({})), '');
});

const inSeries = (id, series, published) => ({ ...item(id, []), series, published });
const SERIES = [inSeries('a', ['Flows'], 200), inSeries('b', ['Flows', 'Core'], 100), inSeries('c', undefined, 300)];

test('a series narrows the list; an unknown one is ignored', () => {
  const inIds = (series) => filterClasses(SERIES, [], state({ series }), []).map((entry) => entry.id);

  assert.deepEqual(inIds('Core'), ['b']);
  assert.deepEqual(inIds('Gone'), ['a', 'b', 'c']);
});

test('a series plays in order, everything else newest first', () => {
  assert.deepEqual(sortClasses(SERIES, '').map((entry) => entry.id), ['c', 'a', 'b']);
  assert.deepEqual(sortClasses(SERIES, 'Flows').map((entry) => entry.id), ['b', 'a', 'c']);
});

test('lists the wanted series that have classes, in the wanted order', () => {
  const found = listSeries(SERIES, ['Core', 'Empty', 'Flows']);

  assert.deepEqual(found.map((entry) => `${entry.name} ${entry.classes.map((c) => c.id)}`), ['Core b', 'Flows b,a']);
});

const SOURCES = [
  { blog: 'castlefit', tier: 'castlefit', classes: [item('1', [])] },
  { blog: 'afterdark', tier: 'after_dark', classes: [item('2', [])] },
  { blog: 'new-blog', tier: 'castlefit', classes: [item('3', [])] },
];

test('every blog the member holds a tier for is listed', () => {
  const merged = (tiers) => mergeClasses(SOURCES, tiers).map((entry) => `${entry.id} ${entry.blog}${entry.afterDark ? ' ad' : ''}`);

  assert.deepEqual(merged(['castlefit', 'after_dark']), ['1 castlefit', '2 afterdark ad', '3 new-blog']);
  assert.deepEqual(merged(['after_dark']), ['2 afterdark ad']);
  assert.deepEqual(merged([]), []);
});

test('one blog can be picked; a blog the member lacks is ignored', () => {
  const classes = mergeClasses(SOURCES, ['castlefit']);
  const inIds = (blog) => filterClasses(classes, [], state({ blog }), []).map((entry) => entry.id);

  assert.deepEqual(inIds('new-blog'), ['3']);
  assert.deepEqual(inIds('afterdark'), ['1', '3']);
});
