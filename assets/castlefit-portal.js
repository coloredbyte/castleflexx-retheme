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
  const LEVELS = ['beginner', 'intermediate', 'advanced'];

  // "Back Pain" and the tag URL's "back-pain" are the same tag.
  const slug = (text) => String(text).toLowerCase().replace(/[^a-z0-9]+/g, '-');

  const levelOf = (item) => item.tags.find((tag) => LEVELS.includes(tag.toLowerCase()));

  // Latest first, from the tiers the member holds.
  function newest({ fit, ad, hasFit, hasAd, count }) {
    const afterDark = ad.map((item) => ({ ...item, afterDark: true }));
    const own = [...(hasFit ? fit : []), ...(hasAd ? afterDark : [])];

    return own.sort((a, b) => b.published - a.published).slice(0, count);
  }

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

  // Web puts the tiers on the root, the app on <html>.
  function tiersOf(root) {
    const html = document.documentElement.classList;

    return {
      hasFit: root.classList.contains('cfp--fit') || html.contains(APP_CASTLEFIT),
      hasAd: root.classList.contains('cfp--ad') || html.contains(APP_AFTER_DARK),
    };
  }

  function paint(root) {
    const fit = readClasses('castlefit');
    const ad = readClasses('afterdark');
    const { hasFit, hasAd } = tiersOf(root);
    const view = buildView({
      fit,
      ad,
      // Set on the progress section, which may be switched off.
      series: document.querySelector('[data-series]')?.dataset.series || DEFAULT_SERIES,
      progress: window.castlefitProgress,
      tier: hasAd && !hasFit ? TIER.AFTER_DARK : TIER.CASTLEFIT,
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
    paintNew(root, { fit, ad, hasFit, hasAd });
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
    const level = levelOf(item);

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

  function paintNew(root, classes) {
    const row = root.querySelector('[data-portal-new]');
    if (!row) {
      return;
    }

    const template = row.querySelector('template');
    const items = newest({ ...classes, count: Number(row.dataset.portalNew) });
    row.querySelector('.cfp-track').replaceChildren(...items.map((item) => videoCard(template, item)));
  }

  function videoCard(template, item) {
    const card = template.content.firstElementChild.cloneNode(true);
    const find = (name) => card.querySelector(`[data-video-${name}]`);

    card.querySelectorAll('[data-video-link]').forEach((link) => { link.href = item.url; });
    find('link').setAttribute('aria-label', item.title);
    if (item.image) {
      find('image').src = item.image;
    } else {
      find('image').remove();
    }

    find('title').textContent = item.title;
    find('time').textContent = item.minutes ? `${item.minutes} min` : '';

    const tag = find('tag');
    const label = item.afterDark ? tag.dataset.afterDark : levelOf(item);
    tag.textContent = label || '';
    tag.hidden = !label;
    tag.classList.toggle('cfp-video__tag--dark', Boolean(item.afterDark));

    find('description').textContent = item.description;
    find('about').hidden = !item.description;
    find('equipment').textContent = item.equipment;
    find('gear').hidden = !item.equipment;

    // castlefit.js saves the click; this only shows the current state.
    const star = find('star');
    star.dataset.castlefitFavorites = item.id;
    star.setAttribute('aria-pressed', String(window.castlefitProgress.isFavorite(item.id)));

    return card;
  }

  // Arrows move one card and grey out at the ends.
  function initCarousel(root) {
    const track = root.querySelector('.cfp-track');
    if (!track) {
      return;
    }

    const buttons = [...root.querySelectorAll('[data-portal-slide]')];
    const dots = [...root.querySelectorAll('.cfp-dots span')];
    const stepSize = () => track.firstElementChild?.offsetWidth + parseFloat(getComputedStyle(track).columnGap);

    const mark = () => {
      const shown = Math.round(track.scrollLeft / stepSize()) || 0;
      dots.forEach((dot, index) => dot.classList.toggle('cfp-dots__on', index === shown));

      const end = track.scrollWidth - track.clientWidth;
      buttons.forEach((button) => {
        button.disabled = Number(button.dataset.portalSlide) < 0 ? track.scrollLeft <= 0 : track.scrollLeft >= end - 1;
      });
    };

    buttons.forEach((button) => {
      button.addEventListener('click', () => {
        track.scrollBy({ left: stepSize() * Number(button.dataset.portalSlide), behavior: 'smooth' });
      });
    });
    track.addEventListener('scroll', mark, { passive: true });
    mark();
  }

  // One root per portal section.
  function init() {
    const sections = () => [...document.querySelectorAll('.cfp')];
    const ready = new WeakSet();

    const refresh = () => sections().forEach((root) => {
      paint(root);
      if (!ready.has(root)) {
        ready.add(root);
        initCarousel(root);
      }
    });
    if (!sections().length) {
      return;
    }

    refresh();

    // Repaint once the app reports the member's tiers.
    new MutationObserver(refresh).observe(document.documentElement, { attributeFilter: ['class'] });

    // Back from a class: the browser may restore the page without reloading.
    window.addEventListener('pageshow', refresh);

    // The theme editor replaces a section's markup after each edit.
    document.addEventListener('shopify:section:load', refresh);
  }

  // Browser runs it, tests import the parts.
  if (typeof module !== 'undefined') {
    module.exports = { buildView, paint, newest, init };
    return;
  }

  init();
})();
