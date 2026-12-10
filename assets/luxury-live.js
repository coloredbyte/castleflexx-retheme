/*
 * Luxury live copy: behaviour for luxury-live-main and luxury-live-below.
 * Plain DOM, no Alpine. Everything is scoped to .luxury-live so it cannot
 * touch the rest of the retheme.
 */
(function () {
  if (window.__luxuryLiveLoaded) {
    return;
  }
  window.__luxuryLiveLoaded = true;

  const ROOT_SELECTOR = '.luxury-live';
  const DESKTOP_MIN_WIDTH = 1024;
  const HOTSPOT_REVEAL_DELAY_MS = 500;
  const SLIDER_GAP_PX = 24;
  const SLIDES_MOBILE = 1.1;
  const SLIDES_DESKTOP = 3.1;

  // Hotspots: line widths scale with the viewport, labels fade in once the
  // section is half visible (desktop only).
  function initHotspots(root) {
    root.querySelectorAll('image-hotspots').forEach(function (el) {
      el.querySelectorAll('.hotspot-lines').forEach(function (line) {
        line.style.width = window.innerWidth * (Number(line.dataset.width) / 100) + 'px';
      });

      if (window.innerWidth < DESKTOP_MIN_WIDTH) {
        return;
      }

      const observer = new IntersectionObserver(function (entries) {
        if (!entries.some(function (entry) { return entry.isIntersecting; })) {
          return;
        }

        observer.disconnect();
        el.querySelectorAll('.opacity-0').forEach(function (node) {
          node.classList.remove('opacity-0');
        });

        setTimeout(function () {
          el.querySelectorAll('.\\!opacity-0').forEach(function (node) {
            node.classList.remove('!opacity-0');
          });
          el.querySelectorAll('.\\!w-0').forEach(function (node) {
            node.classList.remove('!w-0');
          });
        }, HOTSPOT_REVEAL_DELAY_MS);
      }, { threshold: 0.5 });

      observer.observe(el);
    });
  }

  // Chronic pain accordions: one open at a time, "+" / "−" toggle.
  function initChronicAccordions(root) {
    const section = root.querySelector('.castleflexx-section');
    if (!section) {
      return;
    }

    section.querySelectorAll('.accordion-header').forEach(function (header) {
      header.addEventListener('click', function () {
        const content = header.closest('.accordion-item').querySelector('.accordion-content');
        const toggle = header.querySelector('.accordion-toggle');
        const wasOpen = !content.classList.contains('hidden');

        section.querySelectorAll('.accordion-content').forEach(function (el) {
          el.classList.add('hidden');
        });
        section.querySelectorAll('.accordion-toggle').forEach(function (el) {
          el.textContent = '+';
        });

        if (wasOpen) {
          return;
        }

        content.classList.remove('hidden');
        toggle.textContent = '−';
      });
    });
  }

  // "Why choose" slider: scrolls a flex row, arrows step one slide.
  function initTextGrid(root) {
    root.querySelectorAll('text-grid').forEach(function (grid) {
      const track = grid.querySelector('.swiper-wrapper');
      const slides = grid.querySelectorAll('.swiper-slide');
      if (!track || !slides.length) {
        return;
      }

      function layout() {
        const perView = window.innerWidth >= DESKTOP_MIN_WIDTH ? SLIDES_DESKTOP : SLIDES_MOBILE;
        const width = (grid.clientWidth - SLIDER_GAP_PX * (Math.ceil(perView) - 1)) / perView;
        slides.forEach(function (slide) {
          slide.style.flex = '0 0 ' + width + 'px';
        });
        track.style.gap = SLIDER_GAP_PX + 'px';
      }

      function step(direction) {
        const slideWidth = slides[0].getBoundingClientRect().width + SLIDER_GAP_PX;
        track.scrollBy({ left: direction * slideWidth, behavior: 'smooth' });
      }

      track.style.display = 'flex';
      track.style.overflowX = 'auto';
      track.style.scrollSnapType = 'x mandatory';
      track.style.scrollbarWidth = 'none';
      slides.forEach(function (slide) {
        slide.style.scrollSnapAlign = 'start';
      });

      layout();
      window.addEventListener('resize', layout);

      const prev = grid.querySelector('.text-grid-prev');
      const next = grid.querySelector('.text-grid-next');
      if (prev) {
        prev.addEventListener('click', function () { step(-1); });
      }
      if (next) {
        next.addEventListener('click', function () { step(1); });
      }
    });
  }

  // FAQ: one panel open at a time, height animated.
  function initFaq(root) {
    root.querySelectorAll('.accordion-container-js').forEach(function (container) {
      function close(item) {
        const content = item.querySelector('.accordion-component__content');
        content.setAttribute('aria-visible', 'false');
        content.style.height = '0px';
        item.querySelector('.accordion-component__title').setAttribute('aria-expanded', 'false');
        item.querySelector('.accordion-component__plus').classList.remove('hidden');
        item.querySelector('.accordion-component__minus').classList.add('hidden');
      }

      function open(item) {
        const content = item.querySelector('.accordion-component__content');
        content.setAttribute('aria-visible', 'true');
        content.style.height = item.querySelector('.accordion-component__content-inner').offsetHeight + 'px';
        item.querySelector('.accordion-component__title').setAttribute('aria-expanded', 'true');
        item.querySelector('.accordion-component__plus').classList.add('hidden');
        item.querySelector('.accordion-component__minus').classList.remove('hidden');
      }

      container.querySelectorAll('accordion-component').forEach(function (item) {
        const title = item.querySelector('.accordion-component__title');
        const content = item.querySelector('.accordion-component__content');

        title.addEventListener('click', function () {
          const wasOpen = content.getAttribute('aria-visible') === 'true';

          container.querySelectorAll('accordion-component').forEach(close);
          if (!wasOpen) {
            open(item);
          }
        });

        title.addEventListener('keydown', function (event) {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            title.click();
          }
        });
      });
    });
  }


  // ---- Main product: variant picker, gallery filter, price, add to cart ----

  const SWIPE_SNAP_MS = 120;
  const CART_ADD_PATH = '/cart/add.js';

  function slug(value) {
    return String(value).toLowerCase().replace(/ /g, '-');
  }

  // The copied CSS sets display with !important, so toggling needs !important too.
  function setShown(el, shown) {
    if (shown) {
      el.style.removeProperty('display');
      return;
    }
    el.style.setProperty('display', 'none', 'important');
  }

  function formatMoney(cents) {
    const dollars = cents / 100;
    return '$' + (Number.isInteger(dollars) ? dollars : dollars.toFixed(2));
  }

  function initMain(root) {
    const optionsEl = root.querySelector('[data-lx-options]');
    if (!optionsEl) {
      return;
    }

    const variants = JSON.parse(optionsEl.querySelector('[data-lx-variants]').textContent);
    const labels = JSON.parse(document.getElementById('lx-labels').textContent);
    const fieldsets = Array.from(optionsEl.querySelectorAll('fieldset'));
    const addButton = root.querySelector('[data-lx-add]');
    const priceEl = root.querySelector('[data-lx-price] .price-item');
    const qtyInput = root.querySelector('[data-lx-qty-input]');
    const upsellEl = root.querySelector('[data-lx-upsell]');
    const upsellInput = root.querySelector('[data-lx-upsell-input]');
    const paymentId = root.querySelector('[data-lx-payment-id]');
    let current = null;

    function selectedOptions() {
      return fieldsets.map(function (fs) {
        const checked = fs.querySelector('input:checked');
        return checked ? checked.value : null;
      });
    }

    function findVariant(options) {
      return variants.find(function (variant) {
        return options.every(function (value, index) {
          return value === null || variant.options[index] === value;
        });
      });
    }

    // Hides option values no visible variant offers with the earlier options
    // picked (e.g. a colour not made in the picked size) and marks sold-out ones.
    function syncAvailability() {
      const picked = selectedOptions();

      fieldsets.forEach(function (fs, index) {
        fs.querySelectorAll('input').forEach(function (input) {
          const probe = picked.slice(0, index);
          probe[index] = input.value;

          const offered = variants.filter(function (variant) {
            return !variant.hidden && probe.every(function (value, i) {
              return variant.options[i] === value;
            });
          });
          const label = fs.querySelector('label[for="' + input.id + '"]');
          const soldOut = offered.length > 0 && offered.every(function (variant) { return !variant.available; });

          setShown(label, offered.length > 0);
          label.classList.toggle('sold-out', soldOut);
        });
      });
    }

    function totalPrice() {
      const upsellPrice = upsellInput && upsellInput.checked ? Number(upsellEl.dataset.price) : 0;
      return current.price + upsellPrice;
    }

    function renderBuyState() {
      if (!current) {
        addButton.disabled = true;
        addButton.textContent = labels.sold_out;
        return;
      }

      if (!current.region_ok) {
        addButton.disabled = true;
        addButton.textContent = labels.region;
        return;
      }

      if (!current.available) {
        addButton.disabled = true;
        addButton.textContent = labels.sold_out;
        return;
      }

      addButton.disabled = false;
      addButton.textContent = labels.add + ' • ' + formatMoney(totalPrice());
    }

    // Shows only gallery images whose alt matches the picked colour; falls
    // back to everything when nothing matches (same rule as the live page).
    function filterGallery(colorSlug) {
      const desktop = Array.from(root.querySelectorAll('.product-gallery-desktop'));
      const slides = Array.from(root.querySelectorAll('.lx-slide'));
      const hasMatch = desktop.some(function (el) { return el.dataset.alt === colorSlug; });

      desktop.forEach(function (el, index) {
        const show = hasMatch ? el.dataset.alt === colorSlug : index < 6;
        el.classList.toggle('hidden', !show);
      });
      slides.forEach(function (el) {
        setShown(el, !(hasMatch && el.dataset.alt !== colorSlug));
      });

      const track = root.querySelector('.lx-slider-track');
      if (track) {
        track.scrollTo({ left: 0 });
        renderDots();
      }
    }

    function renderDots() {
      const dots = root.querySelector('[data-lx-dots]');
      const track = root.querySelector('.lx-slider-track');
      if (!dots || !track) {
        return;
      }

      const visible = Array.from(track.children).filter(function (el) { return el.style.display !== 'none'; });
      dots.innerHTML = visible.map(function () { return '<span></span>'; }).join('');
      markDot(visible);
    }

    function markDot(visible) {
      const dots = root.querySelectorAll('[data-lx-dots] span');
      const track = root.querySelector('.lx-slider-track');
      const list = visible || Array.from(track.children).filter(function (el) { return el.style.display !== 'none'; });
      const width = list[0] ? list[0].getBoundingClientRect().width : 1;
      const active = Math.round(track.scrollLeft / width);

      dots.forEach(function (dot, index) {
        dot.classList.toggle('active', index === active);
      });
    }

    function onChange(event) {
      const picked = selectedOptions();
      let match = findVariant(picked);

      // Colour not offered in this size: jump to the first colour that is.
      if (!match && event && event.target) {
        const index = fieldsets.indexOf(event.target.closest('fieldset'));
        const fallback = variants.find(function (variant) {
          return variant.options[index] === picked[index];
        });

        if (fallback) {
          fieldsets.forEach(function (fs, i) {
            const input = Array.from(fs.querySelectorAll('input')).find(function (el) {
              return el.value === fallback.options[i];
            });
            if (input) {
              input.checked = true;
            }
          });
          match = fallback;
        }
      }

      current = match || null;

      optionsEl.querySelectorAll('.option-name span').forEach(function (span, index) {
        const value = selectedOptions()[index];
        if (value) {
          span.textContent = value;
        }
      });

      if (current) {
        const url = new URL(window.location);
        url.searchParams.set('variant', current.id);
        window.history.replaceState({}, '', url);

        if (priceEl) {
          priceEl.textContent = formatMoney(totalPrice()) + ' USD';
        }
        if (paymentId) {
          paymentId.value = current.id;
        }

        const colorIndex = Array.from(optionsEl.querySelectorAll('fieldset')).findIndex(function (fs) {
          return fs.id === 'Color';
        });
        if (colorIndex > -1) {
          filterGallery(slug(current.options[colorIndex]));
        }
      }

      syncAvailability();
      renderBuyState();
    }

    optionsEl.addEventListener('change', onChange);
    if (upsellInput) {
      upsellInput.addEventListener('change', function () {
        if (current && priceEl) {
          priceEl.textContent = formatMoney(totalPrice()) + ' USD';
        }
        renderBuyState();
      });
    }

    root.querySelectorAll('[data-lx-qty]').forEach(function (button) {
      button.addEventListener('click', function () {
        const next = Math.max(1, Number(qtyInput.value) + Number(button.dataset.lxQty));
        qtyInput.value = next;
      });
    });

    const track = root.querySelector('.lx-slider-track');
    if (track) {
      let timer = null;
      track.addEventListener('scroll', function () {
        clearTimeout(timer);
        timer = setTimeout(function () { markDot(); }, SWIPE_SNAP_MS);
      });
    }

    // Add to cart: same Eurus cart pipeline the retheme's own buttons use,
    // so the drawer and cart icon update. The upsell goes in as a second line.
    addButton.addEventListener('click', async function () {
      if (!current || addButton.disabled) {
        return;
      }

      const helper = window.Alpine && Alpine.store('xCartHelper');
      const form = new FormData();
      form.append('items[0][id]', current.id);
      form.append('items[0][quantity]', qtyInput.value);

      if (upsellInput && upsellInput.checked) {
        form.append('items[1][id]', upsellEl.dataset.id);
        form.append('items[1][quantity]', 1);
        if (upsellEl.dataset.sellingPlan) {
          form.append('items[1][selling_plan]', upsellEl.dataset.sellingPlan);
        }
      }

      if (!helper) {
        const response = await fetch(window.Shopify.routes.root + CART_ADD_PATH.slice(1), { method: 'POST', body: form });
        if (response.ok) {
          window.location.href = '/cart';
        }
        return;
      }

      form.append('sections', helper.getSectionsToRender().map(function (section) { return section.id; }));
      form.append('sections_url', window.location.pathname);
      addButton.disabled = true;

      await helper.withCartLock(function (standardEvent) {
        return fetch(Eurus.cart_add_url, {
          method: 'POST',
          headers: { Accept: 'application/javascript', 'X-Requested-With': 'XMLHttpRequest' },
          body: form
        }).then(function (response) {
          return helper.cartJson(response);
        }).then(async function (response) {
          if (response.status == '422') {
            await helper.settleWithCart(standardEvent, helper.userErrorsFrom(response));
            return;
          }

          helper.reRenderSections(response.sections);
          Alpine.store('xMiniCart').openCart();
          document.dispatchEvent(new CustomEvent('eurus:cart:items-changed'));
          document.dispatchEvent(new CustomEvent('eurus:cart:redirect'));
          await helper.settleWithCart(standardEvent);
        }).catch(function (error) {
          standardEvent.fail(error);
          console.error('Luxury live add to cart failed', error);
        });
      });

      renderBuyState();
    });

    onChange(null);
  }


  // Size guide drawer: opens from the picker's button, closes on overlay,
  // close button or Escape, and returns focus to the button.
  function initSizeGuide() {
    const modal = document.querySelector('[data-lx-size-guide-modal]');
    const trigger = document.querySelector('[data-lx-size-guide]');
    if (!modal || !trigger) {
      return;
    }

    function setOpen(open) {
      modal.classList.toggle('is-open', open);
      modal.setAttribute('aria-hidden', String(!open));
      document.body.style.overflow = open ? 'hidden' : '';

      if (open) {
        modal.querySelector('.lx-size-guide__close').focus();
        return;
      }
      trigger.focus();
    }

    trigger.addEventListener('click', function () { setOpen(true); });
    modal.querySelectorAll('[data-lx-size-guide-close]').forEach(function (el) {
      el.addEventListener('click', function () { setOpen(false); });
    });
    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape' && modal.classList.contains('is-open')) {
        setOpen(false);
      }
    });
  }

  function init() {
    document.querySelectorAll(ROOT_SELECTOR).forEach(function (root) {
      initHotspots(root);
      initChronicAccordions(root);
      initTextGrid(root);
      initFaq(root);
      initMain(root);
    });
    initSizeGuide();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
