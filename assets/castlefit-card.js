/*
  One class card, filled from a section's <template>. Shared by the portal home
  and All Videos.
*/
(function (root) {
  const LEVELS = ['beginner', 'intermediate', 'advanced'];

  // Plain "beginner" today, "Level: Beginner" after the tag revamp.
  const levelOf = (item) => item.tags
    .map((tag) => tag.replace(/^level\s*:\s*/i, '').trim())
    .find((tag) => LEVELS.includes(tag.toLowerCase()));

  function videoCard(template, item) {
    const card = template.content.firstElementChild.cloneNode(true);
    const find = (name) => card.querySelector(`[data-video-${name}]`);

    card.querySelectorAll('[data-video-link]').forEach((link) => { link.href = item.url; });
    // The picture link repeats the title link: keep it out of the tab order.
    const media = find('link');
    media.setAttribute('aria-hidden', 'true');
    media.tabIndex = -1;

    // "Read More" alone is meaningless in a link list: add the class name.
    const more = card.querySelector('[data-video-about] a');
    if (more) {
      more.setAttribute('aria-label', `${more.textContent.trim()}: ${item.title}`);
    }
    // A template may name a stand-in for classes without a picture.
    const image = item.image || find('image').dataset.fallback;
    if (image) {
      find('image').src = image;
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

  const api = { levelOf, videoCard };

  // Browser global for the theme, export for the tests.
  if (typeof module !== 'undefined') {
    module.exports = api;
    return;
  }

  root.castlefitCard = api;
})(this);
