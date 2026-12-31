'use strict';
(() => {
  // Loaded only by the generated public repository. The token never unlocks an editor:
  // accepting it only flips this page-memory flag. A reload starts with revealed=false.
  const message = 'Unforeseen Consequences';
  let revealed = false;
  window.OffsetArchive.uiExtension = {
    onTokenAccepted() {
      revealed = true;
      const meta = document.querySelector('.rail .rail-meta');
      if (meta && !document.querySelector('.unforeseen')) {
        const text = document.createElement('p');
        text.className = 'unforeseen';
        text.setAttribute('role', 'status');
        text.textContent = message;
        meta.insertAdjacentElement('afterend', text);
      }
      return true;
    },
    sidebar() {
      return revealed ? `<p class="unforeseen" role="status">${message}</p>` : '';
    },
  };

  // GitHub Pages sends Cache-Control: max-age=600 for HTML, scripts, and archive.json. The
  // publisher stamps a content version into this HTML and data/build.json. When the remote
  // version differs, reload with a new URL so the document, versioned assets, and archive.json
  // all bypass the old HTTP cache. This file exists only in the public build; repo1's editor
  // never runs it, so editing is never interrupted by this refresh.
  const VERSION_META = 'meta[name="offset-archive-version"]';
  const RELOAD_KEY = 'offset.auto-refresh';
  const versionNow = () => document.querySelector(VERSION_META)?.content || '';
  const online = () => location.protocol === 'http:' || location.protocol === 'https:';
  const busy = () => Boolean(document.querySelector('dialog[open]'))
    || /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || '');
  let checking = false;

  const reloadFor = version => {
    const current = versionNow();
    if (!current || version === current || busy()) return;
    try {
      const last = JSON.parse(sessionStorage.getItem(RELOAD_KEY) || 'null');
      // A deploy in progress can briefly show a mixed version; never loop on the same target.
      if (last && last.version === version && Date.now() - Number(last.at || 0) < 120000) return;
    } catch { /* Storage may be unavailable; a single reload still avoids a loop. */ }
    try {
      sessionStorage.setItem(RELOAD_KEY, JSON.stringify({ version, at: Date.now() }));
    } catch { /* Non-fatal: the current page is still usable. */ }
    const next = new URL(location.href);
    next.searchParams.set('v', version);
    location.replace(next.href);
  };

  const checkForUpdate = async () => {
    if (checking || !online() || document.visibilityState === 'hidden' || !versionNow() || busy()) return;
    checking = true;
    try {
      // A unique query bypasses the browser and Pages CDN cache for the tiny manifest.
      const response = await fetch('data/build.json?check=' + Date.now(), { cache: 'no-store' });
      if (!response.ok) return;
      const build = await response.json();
      if (build && typeof build.version === 'string' && build.version) reloadFor(build.version);
    } catch { /* Offline or mid-deploy: keep the page and try again on the next check. */ }
    finally {
      checking = false;
    }
  };

  if (online() && versionNow()) {
    window.addEventListener('load', checkForUpdate, { once: true });
    window.setInterval(checkForUpdate, 60000);
    window.addEventListener('focus', checkForUpdate);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) checkForUpdate(); });
  }
})();
