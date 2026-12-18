/*
  All Videos page: every class blog the member holds -> castlefit-filters ->
  drawer, chips and grid.

    blog blocks (blog + tier) -> class JSON -> one list

  The choices live in the URL, so links and Back keep them.
*/
// The helpers are deferred scripts further down the page.
document.addEventListener('DOMContentLoaded', () => {
  const ORDER_SEPARATOR = '|';
  // A swipe toward the drawer's edge closes it: far enough, and mostly sideways.
  const SWIPE_CLOSE_PX = 70;
  const SWIPE_SIDEWAYS_RATIO = 2;

  const root = document.querySelector('[data-videos]');
  if (!root) {
    return;
  }

  const filters = window.castlefitFilters;
  // The search box and series rows are sections of their own.
  const find = (name) => document.querySelector(`[data-videos-${name}]`);

  const config = [...root.querySelectorAll('template[data-group-config]')].map(({ dataset }) => ({
    key: dataset.key,
    label: dataset.label,
    prefix: dataset.prefix,
    order: dataset.order.split(ORDER_SEPARATOR).map((value) => value.trim()).filter(Boolean),
    fallback: dataset.fallback,
    duration: dataset.duration === 'true',
  }));

  const template = root.querySelector('[data-video-template]');
  // One block per series card: which category, and how to show it.
  // Read each time: the theme editor swaps the blocks' markup after an edit.
  const seriesConfig = () => [...document.querySelectorAll('template[data-series-config]')].map(({ dataset }) => ({ ...dataset }));
  // One block per class blog: whose members see it.
  const blogs = [...root.querySelectorAll('template[data-blog-config]')].map(({ dataset }) => ({ ...dataset, classes: [] }));
  const drawer = find('drawer');
  const pageSize = Number(root.dataset.pageSize);

  let classes = [];
  let state = filters.readState(window.location.search, config);
  let limit = pageSize;

  function parse(scope, blog) {
    try {
      return JSON.parse(scope.querySelector(`[data-castlefit-classes="${blog}"]`).textContent)
        .map((item) => ({ ...item, series: item.series || [] }));
    } catch (error) {
      return [];
    }
  }

  // Web marks the member's tiers on the section, the app on <html> after load.
  function heldTiers() {
    const html = document.documentElement.classList;
    const has = (web, app) => root.classList.contains(web) || html.contains(app);

    return [
      has('cfp--fit', 'appbrew-castlefit') && 'castlefit',
      has('cfp--ad', 'appbrew-after-dark') && 'after_dark',
    ].filter(Boolean);
  }

  function refresh() {
    classes = filters.mergeClasses(blogs, heldTiers());
    renderSeries();
    render();
  }

  // Liquid renders 250 classes a page per blog; fetch the rest.
  async function loadClasses() {
    blogs.forEach((source) => { source.classes = parse(document, source.blog); });
    refresh();

    const pagesOf = (source) => Number(document.querySelector(`[data-castlefit-classes="${source.blog}"]`)?.dataset.pages) || 1;
    const last = Math.max(1, ...blogs.map(pagesOf));

    for (let page = 2; page <= last; page += 1) {
      const response = await fetch(`${window.location.pathname}?section_id=${root.dataset.section}&page=${page}`);
      if (!response.ok) {
        return;
      }

      const html = new DOMParser().parseFromString(await response.text(), 'text/html');
      blogs.filter((source) => page <= pagesOf(source)).forEach((source) => {
        source.classes = source.classes.concat(parse(html, source.blog));
      });
      refresh();
    }
  }

  const savedIds = () => classes.filter((item) => window.castlefitProgress.isFavorite(item.id)).map((item) => item.id);

  function element(tag, className, text) {
    const node = document.createElement(tag);
    node.className = className;
    node.textContent = text || '';
    return node;
  }

  function chip({ key, value, label }) {
    const button = element('button', 'cfv__chip', `${label} ×`);
    button.type = 'button';
    button.addEventListener('click', () => {
      state.selected[key] = state.selected[key].filter((entry) => entry !== value);
      update();
    });
    return button;
  }

  const titleOf = (name) => seriesConfig().find((entry) => entry.name === name)?.title || name;

  const progressOf = (list) => {
    const { done, total } = window.castlefitProgress.series(list);
    return `${done} of ${total} done`;
  };

  function seriesCard({ name, classes: list }, row) {
    const card = row.querySelector('[data-series-template]').content.firstElementChild.cloneNode(true);
    const image = card.querySelector('img');
    const picture = seriesConfig().find((entry) => entry.name === name)?.image || list.find((item) => item.image)?.image;

    if (picture) {
      image.src = picture;
    } else {
      image.remove();
    }
    card.querySelector('[data-card-title]').textContent = titleOf(name);
    card.querySelector('[data-card-meta]').textContent = progressOf(list);
    card.addEventListener('click', () => {
      state = { selected: {}, blog: '', series: name, tag: '', query: '', savedOnly: false };
      find('search').value = '';
      update();
      find('bar').scrollIntoView({ behavior: 'smooth', block: 'center' });
    });

    return card;
  }

  // Each series section holds one blog's cards.
  function renderSeries() {
    document.querySelectorAll('[data-videos-series]').forEach((row) => {
      // A blank or repeated name makes no card.
      const names = [...new Set([...row.querySelectorAll('template[data-series-config]')].map(({ dataset }) => dataset.name.trim()))]
        .filter(Boolean);
      const track = row.querySelector('.cfp-track');
      const cards = filters.listSeries(classes.filter((item) => item.blog === row.dataset.videosSeries), names)
        .flatMap((entry) => {
          // One bad card is skipped; the rest of the row still shows.
          try {
            return [seriesCard(entry, row)];
          } catch (error) {
            return [];
          }
        });

      row.hidden = !cards.length;
      track.replaceChildren(...cards);
      // The portal's carousel greys its arrows out on scroll; the cards just arrived.
      track.dispatchEvent(new Event('scroll'));
    });
  }

  function seriesChip() {
    const list = classes.filter((item) => item.series.includes(state.series));
    const button = element('button', 'cfv__chip', `${titleOf(state.series)} · ${progressOf(list)} ×`);
    button.type = 'button';
    button.addEventListener('click', () => {
      state.series = '';
      update();
    });
    return button;
  }

  function blogChip() {
    const source = blogs.find((entry) => entry.blog === state.blog);
    const button = element('button', 'cfv__chip', `${source.name} ×`);
    button.type = 'button';
    button.addEventListener('click', () => {
      state.blog = '';
      update();
    });
    return button;
  }

  function render() {
    const found = filters.filterClasses(classes, config, state, savedIds());
    const matches = filters.sortClasses(found, state.series);

    find('grid').replaceChildren(...matches.slice(0, limit).map((item) => window.castlefitCard.videoCard(template, item)));
    find('count').textContent = `${matches.length} ${find('count').dataset.label}`;
    find('empty').hidden = matches.length > 0;
    find('more').hidden = matches.length <= limit;

    const groups = filters.buildGroups(classes, config);
    find('open').hidden = !groups.length;
    find('chips').replaceChildren(...groups.flatMap((group) => group.options
      .filter((option) => (state.selected[group.key] || []).includes(option.slug))
      .map((option) => chip({ key: group.key, value: option.slug, label: option.value }))));
    if (state.series) {
      find('chips').prepend(seriesChip());
    }
    if (classes.some((item) => item.blog === state.blog)) {
      find('chips').prepend(blogChip());
    }

    // A topic no class has would only lead to an empty page.
    root.querySelectorAll('[data-pill]').forEach((pill) => {
      const tag = pill.dataset.pill;
      pill.hidden = Boolean(tag) && !classes.some((item) => filters.matchesTag(item, tag));
      pill.setAttribute('aria-pressed', String(!state.savedOnly && !state.series && filters.slug(tag) === filters.slug(state.tag)));
    });
    find('saved').setAttribute('aria-pressed', String(state.savedOnly));
  }

  function update() {
    limit = pageSize;
    window.history.replaceState(null, '', filters.writeState(state) || window.location.pathname);
    render();
  }

  // Rebuilt on each open, so closing without applying discards changes.
  // focus is a group to show open: "body-area" opens Body.
  function openDrawer(focus = '') {
    find('groups').replaceChildren(...filters.buildGroups(classes, config).map((group) => {
      const details = element('details', 'cfv__group');
      details.append(element('summary', '', group.label));

      const chosen = state.selected[group.key] || [];
      details.open = chosen.length > 0 || focus.startsWith(group.key);
      group.options.forEach((option) => {
        const label = element('label', 'cfv__option');
        const box = element('input', '');
        box.type = 'checkbox';
        box.name = group.key;
        box.value = option.slug;
        box.checked = chosen.includes(option.slug);
        label.append(box, element('span', '', option.value));
        details.append(label);
      });

      return details;
    }));

    drawer.showModal();
  }

  function apply() {
    const selected = {};
    find('groups').querySelectorAll('input:checked').forEach((box) => {
      selected[box.name] = [...(selected[box.name] || []), box.value];
    });

    state.selected = selected;
    drawer.close();
    update();
  }

  function reset() {
    state = { selected: {}, blog: '', series: '', tag: '', query: '', savedOnly: false };
    find('search').value = '';
    update();
  }

  find('search').value = state.query;
  find('search').addEventListener('input', (event) => {
    state.query = event.target.value;
    update();
  });

  root.querySelectorAll('[data-pill]').forEach((pill) => {
    pill.addEventListener('click', () => {
      state.tag = pill.dataset.pill;
      state.blog = '';
      state.series = '';
      state.savedOnly = false;
      update();
    });
  });
  find('saved').addEventListener('click', () => {
    state.savedOnly = !state.savedOnly;
    state.tag = '';
    update();
  });

  // Swipe row or every card at once.
  document.querySelectorAll('[data-videos-series-all]').forEach((button) => {
    button.addEventListener('click', () => {
      const open = button.closest('.cfv__series').classList.toggle('cfv__series--all');
      button.textContent = open ? button.dataset.less : button.dataset.more;
    });
  });

  find('open').addEventListener('click', () => openDrawer());
  find('close').addEventListener('click', () => drawer.close());

  let swipeStart = null;
  drawer.addEventListener('touchstart', (event) => {
    swipeStart = { x: event.touches[0].clientX, y: event.touches[0].clientY };
  }, { passive: true });
  drawer.addEventListener('touchend', (event) => {
    if (!swipeStart) {
      return;
    }

    const moveX = event.changedTouches[0].clientX - swipeStart.x;
    const moveY = event.changedTouches[0].clientY - swipeStart.y;
    swipeStart = null;

    if (moveX < -SWIPE_CLOSE_PX && Math.abs(moveX) > Math.abs(moveY) * SWIPE_SIDEWAYS_RATIO) {
      drawer.close();
    }
  }, { passive: true });
  find('apply').addEventListener('click', apply);
  find('clear').addEventListener('click', () => {
    find('groups').querySelectorAll('input').forEach((box) => { box.checked = false; });
  });
  // A click on the dimmed page lands on the dialog itself.
  drawer.addEventListener('click', (event) => {
    if (event.target === drawer) {
      drawer.close();
    }
  });

  find('more').addEventListener('click', () => {
    limit += pageSize;
    render();
  });
  find('reset').addEventListener('click', reset);

  // The theme editor re-renders a section after each edit, blank. Series rows
  // refill; the other two hold listeners, so the preview reloads.
  document.addEventListener('shopify:section:load', (event) => {
    if (event.target.querySelector('[data-videos-series]')) {
      renderSeries();
      return;
    }

    if (event.target.querySelector('[data-videos], [data-videos-search]')) {
      window.location.reload();
    }
  });

  // The app reports the member's tiers after load.
  new MutationObserver(refresh).observe(document.documentElement, { attributeFilter: ['class'] });

  // Home category cards arrive asking for the drawer.
  const wanted = new URLSearchParams(window.location.search).get('open');
  loadClasses().then(() => {
    if (wanted && !find('open').hidden) {
      openDrawer(wanted);
    }
  });
});
