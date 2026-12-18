/*
  Filtering for the All Videos page, from class tags written "Group: Value".

    class tags + group blocks -> buildGroups() -> drawer options
    URL <-> readState() / writeState() -> filterClasses() -> grid

  Either choice within a group matches; every chosen group must match.
*/
(function (root) {
  // Class Duration comes from the video length, never from tags.
  const LENGTHS = [
    { value: 'Under 10 min', below: 10 },
    { value: '10-20 min', below: 20 },
    { value: '20-30 min', below: 30 },
    { value: '30+ min', below: Infinity },
  ];
  const BLOG_PARAM = 'blog';
  const SERIES_PARAM = 'series';
  const AFTER_DARK = 'after_dark';
  const TAG_PARAM = 'tag';
  const QUERY_PARAM = 'q';
  const SAVED_PARAM = 'saved';

  // "Hip Pain", "hip pain" and "hip-pain" are one value.
  const slug = (text) => String(text).toLowerCase().replace(/[^a-z0-9+]+/g, '-').replace(/^-|-$/g, '');

  // "Pain: Sciatica" -> { prefix: 'pain', value: 'Sciatica' }; no colon, no prefix.
  function parseTag(tag) {
    const colon = tag.indexOf(':');

    return {
      prefix: colon < 0 ? '' : slug(tag.slice(0, colon)),
      value: tag.slice(colon + 1).trim(),
    };
  }

  function valuesOf(item, group) {
    if (group.duration) {
      return item.minutes > 0 ? [LENGTHS.find((length) => item.minutes < length.below).value] : [];
    }

    const prefix = slug(group.prefix);
    const values = item.tags.map(parseTag).filter((tag) => tag.prefix === prefix && tag.value).map((tag) => tag.value);
    if (values.length || !group.fallback) {
      return values;
    }

    return [group.fallback];
  }

  // Listed values first, in that order; new ones follow alphabetically.
  function sortOptions(options, order) {
    const slugs = order.map(slug);
    const rank = (option) => {
      const index = slugs.indexOf(option.slug);
      return index < 0 ? slugs.length : index;
    };

    return options.sort((a, b) => rank(a) - rank(b) || a.value.localeCompare(b.value));
  }

  // Only values some class has; a group with nothing to pick is left out.
  function buildGroups(classes, config) {
    const groups = config.map((group) => {
      const found = new Map();

      classes.forEach((item) => {
        const unique = new Map(valuesOf(item, group).map((value) => [slug(value), value]));
        unique.forEach((value, key) => {
          const option = found.get(key) || { value, slug: key, count: 0 };
          option.count += 1;
          found.set(key, option);
        });
      });

      const order = group.duration ? LENGTHS.map((length) => length.value) : group.order;
      // The listed spelling wins over however a class happens to type it.
      order.forEach((value) => {
        const option = found.get(slug(value));
        if (option) {
          option.value = value;
        }
      });
      const options = sortOptions([...found.values()], order);
      const onlyFallback = group.fallback && options.length === 1 && options[0].slug === slug(group.fallback);

      return { key: group.key, label: group.label, options: onlyFallback ? [] : options };
    });

    return groups.filter((group) => group.options.length);
  }

  // Matches "back pain" (old tags) as well as "Pain: Back Pain".
  function matchesTag(item, tag) {
    const wanted = slug(tag);

    return item.tags.some((name) => slug(name) === wanted || slug(parseTag(name).value) === wanted);
  }

  const isInSeries = (item, name) => (item.series || []).includes(name);

  // A series is followed from its first class; browsing starts at the newest.
  function sortClasses(classes, series) {
    const direction = series ? 1 : -1;

    return [...classes].sort((a, b) => (a.published - b.published) * direction);
  }

  // The wanted series that have classes, in the order asked for.
  function listSeries(classes, names) {
    return names
      .map((name) => ({ name, classes: sortClasses(classes.filter((item) => isInSeries(item, name)), name) }))
      .filter((entry) => entry.classes.length);
  }

  // [{ blog, tier, classes }] -> one list, only the tiers the member holds.
  function mergeClasses(sources, tiers) {
    return sources.filter((source) => tiers.includes(source.tier)).flatMap((source) => source.classes
      .map((item) => ({ ...item, blog: source.blog, afterDark: source.tier === AFTER_DARK })));
  }

  function filterClasses(classes, config, state, savedIds) {
    const query = state.query.trim().toLowerCase();
    const known = buildGroups(classes, config);

    // A stale link must not empty the list.
    const chosen = known.map((group) => ({
      config: config.find((entry) => entry.key === group.key),
      slugs: (state.selected[group.key] || []).filter((value) => group.options.some((option) => option.slug === value)),
    })).filter((entry) => entry.slugs.length);

    const blog = classes.some((item) => item.blog === state.blog) ? state.blog : '';
    const series = classes.some((item) => isInSeries(item, state.series)) ? state.series : '';

    return classes.filter((item) => {
      if (blog && item.blog !== blog) {
        return false;
      }
      if (series && !isInSeries(item, series)) {
        return false;
      }
      if (state.savedOnly && !savedIds.includes(item.id)) {
        return false;
      }
      if (state.tag && !matchesTag(item, state.tag)) {
        return false;
      }
      if (query && ![item.title, item.description, ...item.tags].join(' ').toLowerCase().includes(query)) {
        return false;
      }

      return chosen.every((entry) => valuesOf(item, entry.config).some((value) => entry.slugs.includes(slug(value))));
    });
  }

  // "?pain=sciatica&pain=hip-pain&tag=adults+65&q=hip&saved=1"
  function readState(search, config) {
    const params = new URLSearchParams(search);
    const selected = {};

    config.forEach((group) => {
      const values = params.getAll(group.key);
      if (values.length) {
        selected[group.key] = values;
      }
    });

    return {
      selected,
      blog: params.get(BLOG_PARAM) || '',
      series: params.get(SERIES_PARAM) || '',
      tag: params.get(TAG_PARAM) || '',
      query: params.get(QUERY_PARAM) || '',
      savedOnly: params.has(SAVED_PARAM),
    };
  }

  function writeState(state) {
    const params = new URLSearchParams();

    Object.entries(state.selected).forEach(([key, values]) => values.forEach((value) => params.append(key, value)));
    if (state.blog) {
      params.set(BLOG_PARAM, state.blog);
    }
    if (state.series) {
      params.set(SERIES_PARAM, state.series);
    }
    if (state.tag) {
      params.set(TAG_PARAM, state.tag);
    }
    if (state.query) {
      params.set(QUERY_PARAM, state.query);
    }
    if (state.savedOnly) {
      params.set(SAVED_PARAM, '1');
    }

    const text = params.toString();
    return text ? `?${text}` : '';
  }

  const api = { slug, mergeClasses, sortClasses, listSeries, buildGroups, filterClasses, matchesTag, readState, writeState };

  // Browser global for the theme, export for the tests.
  if (typeof module !== 'undefined') {
    module.exports = api;
    return;
  }

  root.castlefitFilters = api;
})(this);
