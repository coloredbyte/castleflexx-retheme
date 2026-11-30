/*
  "Look inside" page-turn preview. Ported from the client's viewer; pages
  now come from the section's blocks (JSON in the markup), not a fixed list.

  Page and spread numbering for N spreads:

    spread:   0        1                2          ...   N
            [cover] [photo|steps]   [photo|steps]      [photo|steps]
    page:      0      1     2         3     4          2N-1    2N

  Wide: one spread at a time. Narrow ("single"): one page at a time.
  A custom element, so the theme editor re-initialises it on every re-render.
*/
(() => {
  const TAG = 'book-look-inside';
  if (customElements.get(TAG)) {
    return;
  }

  // Component widths (px): below these, show one page / tighten spacing.
  const SINGLE_PAGE_BELOW = 560;
  const COMPACT_BELOW = 460;

  const TURN_MS = 900;
  const TURN_EASING = 'cubic-bezier(.22,.62,.24,1)';
  const SPREAD_TURN_DEG = 180;
  const PAGE_TURN_DEG = 90;

  const SWIPE_MIN_PX = 55;
  const SWIPE_AXIS_RATIO = 1.5;
  const CLICK_GUARD_MS = 350;

  const ReaderMode = Object.freeze({ PHOTO: 'photo', STEPS: 'instructions', TEXT: 'text' });
  const Direction = Object.freeze({ FORWARD: 1, BACK: -1 });

  // Headings printed on the book's instruction pages.
  const TEXT_FIELDS = [['TIME / REPS', 'time'], ['TARGETS', 'targets'], ['YOU SHOULD FEEL', 'feel'], ['AVOID', 'avoid']];

  const spreadOfPage = (page) => Math.ceil(page / 2);

  const setImage = (img, page) => {
    if (!page) {
      img.removeAttribute('src');
      img.alt = '';
      return;
    }

    img.src = page.src;
    img.alt = page.alt;
  };

  const make = (tag, text, className) => {
    const el = document.createElement(tag);
    if (text) {
      el.textContent = text;
    }

    if (className) {
      el.className = className;
    }

    return el;
  };

  class BookLookInside extends HTMLElement {
    connectedCallback() {
      const data = this.querySelector('script[type="application/json"]');
      if (!data) {
        return;
      }

      this.readData(JSON.parse(data.textContent));
      this.spread = 0;
      this.page = 0;
      this.single = false;
      this.busy = false;
      this.reading = false;
      this.mode = ReaderMode.STEPS;

      this.bindControls();
      this.bindSwipe();
      this.bindEditor();

      this.observer = new ResizeObserver(() => this.fit());
      this.observer.observe(this);
      this.fit();
      this.render();
    }

    disconnectedCallback() {
      this.observer?.disconnect();
      document.removeEventListener('shopify:block:select', this.onBlockSelect);
    }

    // pages[0] is the cover; each spread adds its photo and steps page.
    readData({ cover, spreads }) {
      this.pages = [cover];
      this.spreads = [{ left: null, right: 0, label: cover.label }];
      this.coverNote = cover.note;

      spreads.forEach((spread) => {
        const left = this.pages.push(spread.photo) - 1;
        const right = this.pages.push(spread.steps) - 1;
        this.spreads.push({ ...spread, left, right });
      });

      this.lastSpread = this.spreads.length - 1;
      this.lastPage = this.pages.length - 1;

      // Preload so a page turn never shows a blank leaf.
      this.preload = this.pages.map((page) => Object.assign(new Image(), { src: page.src }));
    }

    $(selector) {
      return this.querySelector(selector);
    }

    $$(selector) {
      return [...this.querySelectorAll(selector)];
    }

    bindControls() {
      this.$('.cf-next').addEventListener('click', () => this.step(Direction.FORWARD));
      this.$('.cf-prev').addEventListener('click', () => this.step(Direction.BACK));
      this.$$('.cf-tabs button').forEach((button) => button.addEventListener('click', () => this.goSpread(Number(button.dataset.spread))));
      this.$('.cf-left').addEventListener('click', () => this.openReader(ReaderMode.PHOTO));
      this.$('.cf-right').addEventListener('click', () => this.onRightPage());
      this.$('.cf-open').addEventListener('click', () => this.step(Direction.FORWARD));
      this.$('.cf-read').addEventListener('click', () => this.openReader(ReaderMode.STEPS));
      this.$('.cf-reader-close').addEventListener('click', () => this.closeReader());
      this.$$('.cf-reader-tabs button').forEach((button) => button.addEventListener('click', () => {
        this.mode = button.dataset.reader;
        this.renderReader();
      }));
      this.addEventListener('keydown', (event) => this.onKey(event));
    }

    bindSwipe() {
      const stage = this.$('.cf-stage');
      let start = null;
      let swiped = false;

      stage.addEventListener('touchstart', (event) => {
        start = event.touches.length === 1 ? { x: event.touches[0].clientX, y: event.touches[0].clientY } : null;
      }, { passive: true });

      stage.addEventListener('touchend', (event) => {
        if (!start || !event.changedTouches.length) {
          return;
        }

        const dx = event.changedTouches[0].clientX - start.x;
        const dy = event.changedTouches[0].clientY - start.y;
        start = null;
        if (Math.abs(dx) <= SWIPE_MIN_PX || Math.abs(dx) <= Math.abs(dy) * SWIPE_AXIS_RATIO) {
          return;
        }

        // A swipe must not also open the reader through the page's click.
        swiped = true;
        setTimeout(() => { swiped = false; }, CLICK_GUARD_MS);
        this.step(dx < 0 ? Direction.FORWARD : Direction.BACK);
      }, { passive: true });

      stage.addEventListener('click', (event) => {
        if (!swiped) {
          return;
        }

        event.preventDefault();
        event.stopPropagation();
      }, true);
    }

    // Selecting a spread block in the theme editor turns the book to it.
    bindEditor() {
      this.onBlockSelect = (event) => {
        const tab = this.$$('.cf-tabs button').find((button) => button.dataset.block === event.detail.blockId);
        if (!tab) {
          return;
        }

        this.closeReader();
        this.goSpread(Number(tab.dataset.spread));
      };
      document.addEventListener('shopify:block:select', this.onBlockSelect);
    }

    onRightPage() {
      if (this.spread === 0) {
        this.step(Direction.FORWARD);
        return;
      }

      const showsPhoto = this.single && this.page % 2 === 1;
      this.openReader(showsPhoto ? ReaderMode.PHOTO : ReaderMode.STEPS);
    }

    onKey(event) {
      if (this.reading) {
        if (event.key === 'Escape') {
          event.preventDefault();
          this.closeReader();
        }

        return;
      }

      const direction = { ArrowRight: Direction.FORWARD, ArrowLeft: Direction.BACK }[event.key];
      if (!direction) {
        return;
      }

      event.preventDefault();
      this.step(direction);
    }

    // One page when single, one spread otherwise.
    step(direction) {
      if (!this.single) {
        this.goSpread(this.spread + direction);
        return;
      }

      const page = Math.max(0, Math.min(this.lastPage, this.page + direction));
      this.turnTo(spreadOfPage(page), page);
    }

    goSpread(target) {
      const spread = Math.max(0, Math.min(this.lastSpread, target));
      this.turnTo(spread, this.spreads[spread].left ?? 0);
    }

    async turnTo(spread, page) {
      if (this.busy || this.reading) {
        return;
      }

      const unchanged = this.single ? page === this.page : spread === this.spread;
      if (unchanged) {
        return;
      }

      this.busy = true;
      this.updateControls();
      if (this.single) {
        await this.flipPage(page);
      } else {
        await this.flipSpread(spread);
      }

      this.spread = spread;
      this.page = page;
      this.busy = false;
      this.render();
    }

    async flipPage(page) {
      const direction = Math.sign(page - this.page);
      setImage(this.$('.cf-right img'), this.pages[page]);
      setImage(this.$('.cf-front img'), this.pages[this.page]);
      setImage(this.$('.cf-back img'), this.pages[page]);
      await this.animateLeaf(direction, -direction * PAGE_TURN_DEG);
    }

    async flipSpread(target) {
      const direction = Math.sign(target - this.spread);
      const from = this.spreads[this.spread];
      const to = this.spreads[target];
      const forward = direction === Direction.FORWARD;

      // The leaf carries the page being lifted and, on its back, the page it lands as.
      setImage(this.$('.cf-front img'), this.pages[forward ? from.right : from.left]);
      setImage(this.$('.cf-back img'), this.pages[forward ? to.left : to.right]);

      if (forward) {
        setImage(this.$('.cf-right img'), this.pages[to.right]);
        if (this.spread === 0) {
          this.$('.cf-book').classList.remove('cf-closed');
          this.$('.cf-left').hidden = true;
        }
      } else {
        setImage(this.$('.cf-left img'), this.pages[to.left]);
        this.$('.cf-left').hidden = to.left === null;
      }

      await this.animateLeaf(direction, -direction * SPREAD_TURN_DEG);
    }

    async animateLeaf(direction, degrees) {
      const leaf = this.$('.cf-leaf');
      leaf.classList.toggle('cf-reverse', direction === Direction.BACK);
      leaf.hidden = false;

      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        return;
      }

      const animation = leaf.animate(
        [{ transform: 'rotateY(0deg)' }, { transform: `rotateY(${degrees}deg)` }],
        { duration: TURN_MS, easing: TURN_EASING, fill: 'forwards' }
      );
      await animation.finished.catch(() => {});
      leaf.getAnimations().forEach((running) => running.cancel());
    }

    render() {
      const spread = this.spreads[this.spread];
      const onCover = this.spread === 0;

      this.$('.cf-leaf').hidden = true;
      this.$('.cf-book').classList.toggle('cf-closed', onCover);
      this.$('.cf-left').hidden = this.single || onCover;
      setImage(this.$('.cf-left img'), this.single || onCover ? null : this.pages[spread.left]);
      setImage(this.$('.cf-right img'), this.pages[this.single ? this.page : spread.right]);

      this.$('.cf-left').setAttribute('aria-label', `Enlarge ${spread.label} photo page`);
      this.$('.cf-right').setAttribute('aria-label', onCover ? 'Open the book' : `Enlarge ${spread.label}`);
      this.updateControls();
    }

    updateControls() {
      const onCover = this.spread === 0;
      const atStart = this.single ? this.page === 0 : onCover;
      const atEnd = this.single ? this.page === this.lastPage : this.spread === this.lastSpread;

      this.$('.cf-current').textContent = this.spreads[this.spread].label;
      this.$('.cf-source').textContent = this.bookPages();
      this.$('.cf-position').textContent = this.position();
      this.$('.cf-prev').disabled = this.busy || atStart;
      this.$('.cf-next').disabled = this.busy || atEnd;
      this.$('.cf-next').setAttribute('aria-label', onCover ? 'Open the book' : 'Next pages');
      this.$('.cf-open').hidden = !onCover;
      this.$('.cf-read').textContent = onCover ? 'Enlarge cover' : 'Enlarge / read pages';
      this.$$('.cf-left, .cf-right, .cf-read').forEach((el) => { el.disabled = this.busy; });
      this.$$('.cf-tabs button').forEach((button) => {
        button.setAttribute('aria-pressed', String(Number(button.dataset.spread) === this.spread));
        button.disabled = this.busy;
      });
    }

    // e.g. "Book pages 24–25", or "Book page 25" when single.
    bookPages() {
      if (this.spread === 0) {
        return this.coverNote;
      }

      const { firstPage } = this.spreads[this.spread];
      if (!firstPage) {
        return '';
      }

      if (!this.single) {
        return `Book pages ${firstPage}–${firstPage + 1}`;
      }

      return `Book page ${firstPage + (this.page % 2 === 0 ? 1 : 0)}`;
    }

    position() {
      if (this.spread === 0) {
        return `Cover + ${this.lastPage} pages`;
      }

      if (this.single) {
        return `Sample page ${this.page} / ${this.lastPage}`;
      }

      return `Spread ${this.spread} / ${this.lastSpread}`;
    }

    openReader(mode) {
      if (this.busy) {
        return;
      }

      this.lastFocus = document.activeElement;
      this.reading = true;
      this.mode = mode;
      this.$('.cf-main').hidden = true;
      this.$('.cf-reader').hidden = false;
      this.renderReader();
      this.$('.cf-reader-close').focus({ preventScroll: true });
    }

    renderReader() {
      const spread = this.spreads[this.spread];
      const onCover = this.spread === 0;
      const asText = !onCover && this.mode === ReaderMode.TEXT;
      const shown = onCover ? 0 : this.mode === ReaderMode.PHOTO ? spread.left : spread.right;

      this.$('.cf-reader-tabs').hidden = onCover;
      this.$('.cf-reader-title').textContent = spread.label;
      this.$('.cf-reader-image').hidden = asText;
      this.$('.cf-text').hidden = !asText;
      this.$$('.cf-reader-tabs button').forEach((button) => button.setAttribute('aria-pressed', String(button.dataset.reader === this.mode)));

      if (asText) {
        this.renderText(spread.text);
        return;
      }

      const page = this.pages[shown];
      setImage(this.$('.cf-reader-image'), { src: page.full, alt: page.alt });
    }

    // The instruction page as large, selectable text.
    renderText(text) {
      const box = this.$('.cf-text');
      const list = make('ol');
      text.steps.split('\n').map((line) => line.trim()).filter(Boolean).forEach((line) => list.append(make('li', line)));
      box.replaceChildren(make('p', 'Original page text · Larger reading view', 'cf-text-label'), make('h3', text.title), list);

      TEXT_FIELDS.forEach(([label, key]) => {
        if (!text[key]) {
          return;
        }

        const line = make('p');
        line.append(make('strong', `${label}: `), text[key]);
        box.append(line);
      });
    }

    closeReader() {
      if (!this.reading) {
        return;
      }

      this.reading = false;
      this.$('.cf-reader').hidden = true;
      this.$('.cf-main').hidden = false;
      this.render();
      if (this.lastFocus?.isConnected) {
        this.lastFocus.focus({ preventScroll: true });
      }
    }

    // Switch between spread and single-page layouts as the width changes.
    fit() {
      const width = this.getBoundingClientRect().width;
      const single = width < SINGLE_PAGE_BELOW;
      this.classList.toggle('cf-small', width < COMPACT_BELOW);
      this.classList.toggle('cf-single', single);
      if (single === this.single) {
        return;
      }

      this.single = single;
      this.page = this.spreads[this.spread].left ?? 0;
      if (!this.busy) {
        this.render();
      }
    }
  }

  customElements.define(TAG, BookLookInside);
})();
