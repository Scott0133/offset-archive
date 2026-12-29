'use strict';
(() => {
  // Each deadline lights one whole cell. Longer gaps hold at cells 7 and 17.
  const cellTimes = [
    200, 400, 600, 800, 1000, 1200, 1400,
    2300, 2380, 2460, 2540, 2620, 2700, 2780, 2860, 2940, 3020,
    4400, 4700, 5000
  ];
  const acceptedToken = '1338480';
  const startKey = 'offset.entry.startedAt';
  let startedAt = null;
  let timer;
  try {
    const saved = Number(sessionStorage.getItem(startKey));
    if (Number.isFinite(saved) && saved > 0) startedAt = Math.min(saved, Date.now());
  } catch { /* Keep the switch state in memory when tab storage is unavailable. */ }
  let ready = startedAt !== null && Date.now() - startedAt >= cellTimes.at(-1);
  let position = 0;

  function attachEntryControls(root, onTokenAccepted) {
    clearTimeout(timer);
    if (!root) {
      position = 0;
      return;
    }

    const start = root.querySelector('.start-switch');
    const scale = root.querySelector('.lambda-scale');
    const slider = scale.querySelector('input');
    const bar = root.querySelector('.footer-track');
    const cells = cellTimes.map(() => document.createElement('i'));
    bar.replaceChildren(...cells);
    let lit = 0;
    const dialog = root.querySelector('.token-dialog');
    const token = dialog.querySelector('input');
    function setPosition(value) {
      position = value;
      slider.value = String(value);
      scale.style.setProperty('--position', value + '%');
    }
    setPosition(position);
    slider.oninput = () => {
      if (!ready || dialog.open) return;
      setPosition(slider.valueAsNumber);
      if (position === Number(slider.max)) dialog.showModal();
    };
    function closePanel() {
      token.value = '';
      setPosition(0);
      dialog.close();
      slider.focus({preventScroll:true});
    }
    dialog.querySelector('form').onsubmit = event => {
      event.preventDefault();
      const matches = token.value === acceptedToken;
      closePanel();
      if (matches) onTokenAccepted?.();
    };
    dialog.querySelector('[data-close-token]').onclick = closePanel;
    dialog.oncancel = event => {
      event.preventDefault();
      closePanel();
    };

    // Sync to one deadline across route changes and delayed background timers.
    function updateProgress() {
      const elapsed = Date.now() - startedAt;
      while (lit < cells.length && elapsed >= cellTimes[lit]) {
        cells[lit].classList.add('lit');
        lit++;
      }
      bar.setAttribute('aria-valuenow', String(Math.round(lit * 100 / cells.length)));
      if (lit < cells.length) {
        timer = setTimeout(updateProgress, Math.ceil(cellTimes[lit] - elapsed));
        return;
      }
      slider.disabled = false;
      if (!ready) scale.classList.add('just-ready');
      ready = true;
    }
    function syncSwitch() {
      start.disabled = startedAt !== null;
      start.setAttribute('aria-pressed', String(start.disabled));
      if (start.disabled) updateProgress();
    }
    start.onclick = () => {
      if (startedAt !== null) return;
      startedAt = Date.now();
      try { sessionStorage.setItem(startKey, String(startedAt)); } catch { /* The current page still latches. */ }
      syncSwitch();
    };
    syncSwitch();
  }
  window.OffsetArchive.attachEntryControls = attachEntryControls;
})();
