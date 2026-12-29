'use strict';
// Day counter.
//
//   origin      2026-12-11 reads as 000001
//   step        one per local calendar day, not per elapsed 24 hours
//   width       six digits, zero padded
//   ceiling     above MAX the readout becomes ERROR instead of overflowing
//   clock skew  a date before the origin clamps to 000001; it never prints zero
//
// dayCount() is a pure calendar difference: both endpoints are rebuilt with
// Date.UTC from local year/month/day, so a daylight-saving change between them
// cannot turn one day into 0.958 or 1.042 days.
(() => {
  const ORIGIN = '2026-12-11';
  const MAX = 999999;
  const ERROR = 'ERROR';
  const WIDTH = 6;
  const DAY_MS = 86400000;

  const [originYear, originMonth, originDay] = ORIGIN.split('-').map(Number);
  const originUTC = Date.UTC(originYear, originMonth - 1, originDay);

  function dayCount(now = new Date()) {
    const todayUTC = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
    return Math.round((todayUTC - originUTC) / DAY_MS) + 1;
  }

  function format(value = dayCount()) {
    if (!Number.isFinite(value)) return ERROR;
    const days = Math.max(1, Math.trunc(value));
    return days > MAX ? ERROR : String(days).padStart(WIDTH, '0');
  }

  window.OffsetArchive.dayCounter = { ORIGIN, MAX, ERROR, WIDTH, dayCount, format };
})();
