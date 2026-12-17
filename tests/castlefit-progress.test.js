// Run: node --test tests/
const test = require('node:test');
const assert = require('node:assert');
const { createProgress } = require('../assets/castlefit-progress.js');

function fakeStorage(seed = {}) {
  const data = { ...seed };
  return {
    getItem: (key) => (key in data ? data[key] : null),
    setItem: (key, value) => { data[key] = String(value); },
    data,
  };
}

const SERIES = [
  { id: '1', title: 'Before you start' },
  { id: '2', title: 'Day 1' },
  { id: '3', title: 'Day 3 Age 65+ only' },
  { id: '4', title: 'Day 4' },
];

test('keeps the ticks members already have', () => {
  const storage = fakeStorage({ completedVideos: '["video-1"]' });
  const progress = createProgress(storage);

  progress.complete('2');

  assert.equal(storage.data.completedVideos, '["video-1","video-2"]');
});

test('counts a series and points at the next class', () => {
  const progress = createProgress(fakeStorage({ completedVideos: '["video-1","video-2","video-99"]' }));

  const summary = progress.series(SERIES);

  assert.equal(summary.done, 2);
  assert.equal(summary.total, 4);
  assert.equal(summary.percent, 50);
  assert.equal(summary.next.id, '4', 'skips the 65+ only class');
});

test('starts over once everything is done', () => {
  const progress = createProgress(fakeStorage());
  SERIES.forEach((item) => progress.complete(item.id));

  assert.equal(progress.series(SERIES).next.id, '1');
});

test('handles an empty series', () => {
  const summary = createProgress(fakeStorage()).series([]);

  assert.deepEqual(summary, { done: 0, total: 0, percent: 0, next: null });
});

test('resumes the last class at the same second', () => {
  const progress = createProgress(fakeStorage());

  progress.watch('4', 361.8, 1000);

  assert.deepEqual(progress.lastWatched(), { id: '4', seconds: 361, percent: 36 });
  assert.equal(progress.resumeAt('4'), 361);
  assert.equal(progress.resumeAt('2'), 0);
});

test('drops a finished class from keep watching', () => {
  const progress = createProgress(fakeStorage());
  progress.watch('4', 100, 1080);

  progress.complete('4');

  assert.equal(progress.lastWatched(), null);
});

test('survives blocked or corrupt storage', () => {
  const blocked = { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); } };
  const corrupt = fakeStorage({ completedVideos: '{', castlefitLastWatched: '7' });

  assert.doesNotThrow(() => createProgress(blocked).complete('1'));
  assert.equal(createProgress(corrupt).series(SERIES).done, 0);
  assert.equal(createProgress(corrupt).lastWatched(), null);
});

function fakePlayer() {
  const handlers = {};
  return {
    handlers,
    seeks: [],
    on(name, handler) { handlers[name] = handler; },
    setCurrentTime(seconds) { this.seeks.push(seconds); return Promise.resolve(); },
  };
}

test('records the player position and resumes from it', () => {
  const progress = createProgress(fakeStorage());

  const first = fakePlayer();
  progress.follow(first, '4');
  first.handlers.timeupdate({ seconds: 270, duration: 1080 });

  const second = fakePlayer();
  progress.follow(second, '4');

  assert.equal(progress.lastWatched().percent, 25);
  assert.deepEqual(first.seeks, []);
  assert.deepEqual(second.seeks, [270]);
});

// The player loops, so "ended" never fires.
test('ticks a looping video once it is nearly over, once', () => {
  const progress = createProgress(fakeStorage());
  const player = fakePlayer();
  const finished = [];

  progress.follow(player, '4', (id) => finished.push(id));
  player.handlers.timeupdate({ seconds: 940, duration: 1000 });
  assert.equal(progress.series(SERIES).done, 0);

  player.handlers.timeupdate({ seconds: 951, duration: 1000 });
  player.handlers.timeupdate({ seconds: 999, duration: 1000 });

  assert.equal(progress.series(SERIES).done, 1);
  assert.deepEqual(finished, ['4']);
});
