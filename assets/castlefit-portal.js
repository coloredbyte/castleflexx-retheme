/*
  Portal home: fills the server-rendered markup with this member's progress.

    class data (JSON) + castlefit-progress -> buildView() -> [data-portal-*]

  Tiers (CastleFit / After Dark) are shown and hidden by CSS alone, because
  the app only learns them after load.
*/
(function () {
  const TIER = { CASTLEFIT: 'castlefit', AFTER_DARK: 'after_dark' };
  const APP_AFTER_DARK = 'appbrew-after-dark';
  const APP_CASTLEFIT = 'appbrew-castlefit';
  const DEFAULT_SERIES = 'Getting Started Series';

  // "Back Pain" and the tag URL's "back-pain" are the same tag.
  const slug = (text) => String(text).toLowerCase().replace(/[^a-z0-9]+/g, '-');

  function buildView({ fit, ad, series, progress, tier }) {
    const gettingStarted = fit.filter((item) => item.series.includes(series));
    const isAfterDark = tier === TIER.AFTER_DARK;
    const own = isAfterDark ? ad : gettingStarted;
    const visible = isAfterDark ? ad : [...fit, ...ad];

    const main = progress.series(own);
    const up = { done: main.done, total: main.total, percent: main.percent, url: main.next?.url ?? null };

    // The unfinished class, else the next one up.
    const last = progress.lastWatched();
    const watched = last && visible.find((item) => item.id === last.id);
    const item = watched || main.next;
    const keep = item ? { item, percent: watched ? last.percent : 0, started: Boolean(watched) } : null;

    const summary = (classes) => {
      const { done, total, percent } = progress.series(classes);
      return { done, total, percent };
    };

    const countTag = (tag) => fit.filter((entry) => entry.tags.some((name) => slug(name) === slug(tag))).length;

    return { up, keep, series: summary(gettingStarted), afterDark: summary(ad), countTag };
  }

  function readClasses(handle) {
    const node = document.querySelector(`[data-castlefit-classes="${handle}"]`);
    try {
      // A class without a category arrives as null.
      return JSON.parse(node.textContent).map((item) => ({ ...item, series: item.series || [] }));
    } catch (error) {
      return [];
    }
  }

  // After Dark only: web says so on the root, the app on <html>.
  function tierOf(root) {
    const html = document.documentElement.classList;
    const hasFit = root.classList.contains('cfp--fit') || html.contains(APP_CASTLEFIT);
    const hasAd = root.classList.contains('cfp--ad') || html.contains(APP_AFTER_DARK);

    return hasAd && !hasFit ? TIER.AFTER_DARK : TIER.CASTLEFIT;
  }

  function paint(root) {
    const view = buildView({
      fit: readClasses('castlefit'),
      ad: readClasses('afterdark'),
      // Set on the progress section, which may be switched off.
      series: document.querySelector('[data-series]')?.dataset.series || DEFAULT_SERIES,
      progress: window.castlefitProgress,
      tier: tierOf(root),
    });

    const each = (name, apply) => root.querySelectorAll(`[data-portal-${name}]`).forEach(apply);
    const setText = (name, value) => each(name, (node) => { node.textContent = value; });
    const setWidth = (name, percent) => each(name, (node) => { node.style.width = `${percent}%`; });
    const setLink = (name, url) => each(name, (node) => { if (url) { node.href = url; } });

    setText('percent', `${view.up.percent}%`);
    setText('count', `${view.up.done} / ${view.up.total} videos`);
    setWidth('bar', view.up.percent);
    setLink('next', view.up.url);

    setText('series-meta', `${view.series.total} Classes • ${view.series.done} Done`);
    setWidth('series-bar', view.series.percent);
    setText('ad-meta', `${view.afterDark.total} Classes • ${view.afterDark.done} Done`);
    setWidth('ad-bar', view.afterDark.percent);

    each('tag', (node) => {
      const count = view.countTag(node.dataset.portalTag);
      node.textContent = `${count} ${count === 1 ? 'class' : 'classes'}`;
    });

    paintKeep(root, view.keep, { setText, setWidth, setLink, each });
  }

  function paintKeep(root, keep, { setText, setWidth, setLink, each }) {
    const card = root.querySelector('.cfp-keep');
    if (!card) {
      return;
    }

    card.hidden = !keep;
    if (!keep) {
      return;
    }

    const { item, percent, started } = keep;
    const level = item.tags.find((tag) => ['beginner', 'intermediate', 'advanced'].includes(tag.toLowerCase()));

    // Wording for both states comes from the section settings.
    const label = started ? 'started' : 'new';
    each('keep-heading', (node) => { node.textContent = node.dataset[label]; });
    each('keep-button', (node) => { node.textContent = node.dataset[label]; });
    setText('keep-series', item.series[0] || '');
    setText('keep-title', item.title);
    setText('keep-time', item.minutes ? `${item.minutes} min` : '');
    setText('keep-level', level || '');
    setWidth('keep-bar', percent);
    setLink('keep-link', item.url);

    each('keep-level', (node) => { node.hidden = !level; });
    each('keep-image', (node) => {
      if (item.image) {
        node.src = item.image;
      }
    });

    // castlefit.js toggles it; point it at this class before it paints.
    const saved = window.castlefitProgress.isFavorite(item.id);
    each('keep-favorite', (node) => {
      node.dataset.castlefitFavorites = item.id;
      node.setAttribute('aria-pressed', String(saved));
      node.firstElementChild.textContent = saved ? node.dataset.labelOn : node.dataset.labelOff;
    });
  }

  function initCarousel(root) {
    const track = root.querySelector('.cfp-track');
    if (!track) {
      return;
    }

    root.querySelectorAll('[data-portal-slide]').forEach((button) => {
      button.addEventListener('click', () => {
        const card = track.firstElementChild;
        const step = card.offsetWidth + parseFloat(getComputedStyle(track).columnGap);
        track.scrollBy({ left: step * Number(button.dataset.portalSlide), behavior: 'smooth' });
      });
    });
  }

  // One root per portal section.
  function init() {
    const roots = [...document.querySelectorAll('.cfp')];
    if (!roots.length) {
      return;
    }

    const paintAll = () => roots.forEach(paint);
    paintAll();
    roots.forEach(initCarousel);

    // Repaint once the app reports the member's tiers.
    new MutationObserver(paintAll).observe(document.documentElement, { attributeFilter: ['class'] });

    // Back from a class: the browser may restore the page without reloading.
    window.addEventListener('pageshow', paintAll);
  }

  // Browser runs it, tests import the view builder.
  if (typeof module !== 'undefined') {
    module.exports = { buildView, paint };
    return;
  }

  init();
})();
