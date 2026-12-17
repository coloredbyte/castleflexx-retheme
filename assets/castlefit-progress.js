/*
  Member progress for the CastleFit portal, kept per device.

    completedVideos        -> ["video-<article id>", ...]   (shared with castlefit.js)
    favorites              -> ["<article id>", ...]         (written by castlefit.js)
    castlefitLastWatched   -> {"id":"<article id>","seconds":361,"percent":33}

    follow(player) -> watch() -> last watched -> complete() -> ticked,
    leaves "keep watching" (at 95%)
*/
(function (root) {
  const COMPLETED_KEY = 'completedVideos';
  const LAST_KEY = 'castlefitLastWatched';
  const FAVORITES_KEY = 'favorites';
  const ID_PREFIX = 'video-';

  // Never offered as "next" to everyone, e.g. "Day 3 Age 65+ only".
  const OPTIONAL_TITLE = /65\+ only/i;

  // Counts as finished: the player loops, so it never reports an end.
  const FINISHED_SHARE = 0.95;

  function createProgress(storage) {
    // Blocked or corrupt storage reads as empty.
    function read(key) {
      try {
        return JSON.parse(storage.getItem(key));
      } catch (error) {
        return null;
      }
    }

    function write(key, value) {
      try {
        storage.setItem(key, JSON.stringify(value));
      } catch (error) {
        // Private mode: progress just won't persist.
      }
    }

    function completed() {
      const list = read(COMPLETED_KEY);
      return Array.isArray(list) ? list : [];
    }

    function lastWatched() {
      const last = read(LAST_KEY);
      if (!last || !last.id) {
        return null;
      }

      if (completed().includes(ID_PREFIX + last.id)) {
        return null;
      }

      return { id: last.id, seconds: last.seconds, percent: last.percent };
    }

    function complete(id) {
      const list = completed();
      if (list.includes(ID_PREFIX + id)) {
        return;
      }

      write(COMPLETED_KEY, [...list, ID_PREFIX + id]);
    }

    // Position for resuming, percent for the "keep watching" bar.
    function watch(id, seconds, duration) {
      const percent = duration ? Math.round((seconds / duration) * 100) : 0;
      write(LAST_KEY, { id, seconds: Math.floor(seconds), percent });
    }

    function resumeAt(id) {
      const last = lastWatched();
      return last && last.id === id ? last.seconds : 0;
    }

    // Ties a Vimeo player to a class: resume, record, tick when nearly over.
    function follow(player, id, onFinish) {
      const start = resumeAt(id);
      if (start > 0) {
        // Rejects if the player is torn down first; nothing to recover.
        player.setCurrentTime(start).catch(() => {});
      }

      let finished = false;
      player.on('timeupdate', ({ seconds, duration }) => {
        watch(id, seconds, duration);
        if (finished || !duration || seconds < duration * FINISHED_SHARE) {
          return;
        }

        finished = true;
        complete(id);
        onFinish?.(id);
      });
    }

    function isFavorite(id) {
      const list = read(FAVORITES_KEY);
      return Array.isArray(list) && list.includes(id);
    }

    // Progress through an ordered list of classes: [{ id, title }].
    function series(classes) {
      const ticked = new Set(completed());
      const isDone = (item) => ticked.has(ID_PREFIX + item.id);

      const total = classes.length;
      const done = classes.filter(isDone).length;
      const percent = total ? Math.round((done / total) * 100) : 0;
      const next = classes.find((item) => !isDone(item) && !OPTIONAL_TITLE.test(item.title));

      return { done, total, percent, next: next || classes[0] || null };
    }

    return { complete, watch, lastWatched, resumeAt, follow, series, isFavorite };
  }

  // Browser global for the theme, export for the tests.
  if (typeof module !== 'undefined') {
    module.exports = { createProgress };
    return;
  }

  // Looked up on each call: merely touching localStorage throws when blocked.
  root.castlefitProgress = createProgress({
    getItem: (key) => root.localStorage.getItem(key),
    setItem: (key, value) => root.localStorage.setItem(key, value),
  });
})(this);
