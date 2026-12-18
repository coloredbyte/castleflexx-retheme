/*
  All Videos page: class JSON -> castlefit-filters -> drawer, chips and grid.

  The choices live in the URL, so links and Back keep them.
*/
// The helpers are deferred scripts further down the page.
document.addEventListener('DOMContentLoaded', () => {
  const ORDER_SEPARATOR = '|';

  const root = document.querySelector('[data-videos]');
  if (!root) {
    return;
  }

  const filters = window.castlefitFilters;
  const handle = root.dataset.videos;
  const find = (name) => root.querySelector(`[data-videos-${name}]`);

  const config = [...root.querySelectorAll('template[data-group-config]')].map(({ dataset }) => ({
    key: dataset.key,
    label: dataset.label,
    prefix: dataset.prefix,
    order: dataset.order.split(ORDER_SEPARATOR).map((value) => value.trim()).filter(Boolean),
    fallback: dataset.fallback,
    duration: dataset.duration === 'true',
  }));

  const template = root.querySelector('[data-video-template]');
  const drawer = find('drawer');
  const pageSize = Number(root.dataset.pageSize);

  let classes = [];
  let state = filters.readState(window.location.search, config);
  let limit = pageSize;

  // /tagged/<tag> links (class breadcrumbs) start on that topic.
  state.tag = state.tag || root.dataset.tag;

  function parse(node) {
    try {
      return JSON.parse(node.textContent).map((item) => ({ ...item, afterDark: handle === 'afterdark' }));
    } catch (error) {
      return [];
    }
  }

  const dataIn = (scope) => scope.querySelector(`[data-castlefit-classes="${handle}"]`);

  // Liquid renders 250 classes a page; fetch the rest.
  async function loadClasses() {
    const node = dataIn(document);
    classes = parse(node);
    render();

    for (let page = 2; page <= Number(node.dataset.pages); page += 1) {
      const response = await fetch(`${window.location.pathname}?section_id=${root.dataset.section}&page=${page}`);
      if (!response.ok) {
        return;
      }

      const html = new DOMParser().parseFromString(await response.text(), 'text/html');
      classes = classes.concat(parse(dataIn(html)));
      render();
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

  function render() {
    // Newest first.
    const matches = filters.filterClasses(classes, config, state, savedIds())
      .sort((a, b) => b.published - a.published);

    find('grid').replaceChildren(...matches.slice(0, limit).map((item) => window.castlefitCard.videoCard(template, item)));
    find('count').textContent = `${matches.length} ${find('count').dataset.label}`;
    find('empty').hidden = matches.length > 0;
    find('more').hidden = matches.length <= limit;

    const groups = filters.buildGroups(classes, config);
    find('open').hidden = !groups.length;
    find('chips').replaceChildren(...groups.flatMap((group) => group.options
      .filter((option) => (state.selected[group.key] || []).includes(option.slug))
      .map((option) => chip({ key: group.key, value: option.slug, label: option.value }))));

    // A topic no class has would only lead to an empty page.
    root.querySelectorAll('[data-pill]').forEach((pill) => {
      const tag = pill.dataset.pill;
      pill.hidden = Boolean(tag) && !classes.some((item) => filters.matchesTag(item, tag));
      pill.setAttribute('aria-pressed', String(!state.savedOnly && filters.slug(tag) === filters.slug(state.tag)));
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
    state = { selected: {}, tag: '', query: '', savedOnly: false };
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
      state.savedOnly = false;
      update();
    });
  });
  find('saved').addEventListener('click', () => {
    state.savedOnly = !state.savedOnly;
    state.tag = '';
    update();
  });

  find('open').addEventListener('click', () => openDrawer());
  find('close').addEventListener('click', () => drawer.close());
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

  // Home category cards arrive asking for the drawer.
  const wanted = new URLSearchParams(window.location.search).get('open');
  loadClasses().then(() => {
    if (wanted && !find('open').hidden) {
      openDrawer(wanted);
    }
  });
});
