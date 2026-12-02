// Shows Appikon's Notify Me button only while the selected variant is
// sold out. Appikon's SIPopover.variants lists just the sold-out variants.
(function () {
  const TRIGGER_ID = 'SI_trigger';
  const POLL_MS = 50;
  const MAX_POLLS = 100;
  const SETTLE_MS = 150;

  function selectedId() {
    const input = document.querySelector('input[id^="update-variant-"]');
    return input ? String(input.value) : null;
  }

  function sync() {
    const trigger = document.getElementById(TRIGGER_ID);
    const popover = window.SIPopover;
    if (!trigger || !popover || !popover.variants) {
      return;
    }

    const id = selectedId();
    const soldOut = popover.variants.some((v) => String(v.id) === id);
    if (soldOut) {
      trigger.setAttribute('data-variant-id', id);
    }
    trigger.style.setProperty('display', soldOut ? 'block' : 'none', 'important');
  }

  // Appikon injects the trigger asynchronously after page load.
  function waitForTrigger(polls) {
    if (document.getElementById(TRIGGER_ID)) {
      sync();
      return;
    }
    if (polls > MAX_POLLS) {
      return;
    }
    setTimeout(() => waitForTrigger(polls + 1), POLL_MS);
  }

  // Variant pickers fire change; the hidden id input updates just after.
  document.addEventListener('change', () => setTimeout(sync, SETTLE_MS));
  waitForTrigger(0);
})();
