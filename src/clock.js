'use strict';
(() => {
  let timer;
  let clock;
  let counter;

  // The day counter is repainted on the same tick as the clock so a tab left open
  // overnight crosses midnight without a reload.
  function paintCounter() {
    if (!counter?.isConnected) counter = document.querySelector('[data-day-counter]');
    if (!counter) return;
    const days = window.OffsetArchive.dayCounter;
    const value = days.format(days.dayCount());
    if (counter.textContent === value) return;
    counter.textContent = value;
    counter.classList.toggle('is-error', value === days.ERROR);
  }

  function tick() {
    clearTimeout(timer);
    if (document.hidden || !clock?.isConnected) return;
    const now = new Date();
    const time = [now.getHours(), now.getMinutes(), now.getSeconds()]
      .map(part => String(part).padStart(2, '0')).join(':');
    clock.dateTime = time;
    clock.textContent = time;
    paintCounter();
    timer = setTimeout(tick, 1000 - now.getMilliseconds());
  }

  window.OffsetArchive.attachClock = element => {
    clock = element;
    tick();
  };
  document.addEventListener('visibilitychange', tick);
})();
