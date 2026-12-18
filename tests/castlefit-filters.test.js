const test = require('node:test');
const assert = require('node:assert');
const { buildGroups, filterClasses, matchesTag, readState, writeState } = require('../assets/castlefit-filters.js');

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
const state = (changes) => ({ selected: {}, tag: '', query: '', savedOnly: false, ...changes });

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
  const before = state({ selected: { pain: ['neck-upper-back', 'sciatica'] }, tag: 'back pain', query: 'a,b', savedOnly: true });

  assert.deepEqual(readState(writeState(before), CONFIG), before);
  assert.equal(writeState(state({})), '');
});
