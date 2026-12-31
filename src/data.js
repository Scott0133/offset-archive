'use strict';
(() => {
  function preference(key, fallback) {
    try { return localStorage.getItem(key) ?? fallback; } catch { return fallback; }
  }
  function remember(key, value) {
    try { localStorage.setItem(key,value); } catch { /* Preferences are optional. */ }
  }
  const escape = value => String(value).replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
  const pair = p => p && typeof p.zh === 'string' && typeof p.en === 'string';
  const date = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s)) && new Date(s).toISOString().slice(0,10) === s;
  const webLink = s => { try { return ['https:','http:'].includes(new URL(s).protocol); } catch { return false; } };
  const assetPath = s => typeof s === 'string' && /^assets\/(?:[\w-]+\/)*[\w.-]+\.(?:webp|png|jpe?g|gif|avif)$/i.test(s);
  // Videos are real files next to the site, never data URLs or localStorage payload. The editor
  // writes its compressed MP4 into assets/videos/ and stores only this relative reference.
  const videoSrc = s => typeof s === 'string' && /^assets\/videos\/[\w.-]+\.mp4$/i.test(s);
  const dataImage = s => typeof s === 'string' && /^data:image\/(?:png|jpe?g|webp|gif|avif);base64,[a-z0-9+/=]+$/i.test(s);
  const mediaId = s => typeof s === 'string' && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(s);
  const mediaRef = s => typeof s === 'string' && s.startsWith('media:') && mediaId(s.slice(6));
  // Accepted image sources: empty, a media-table reference, a checked-in asset, an inline data URL, or an external link.
  const imageSrc = s => typeof s === 'string' && (s === '' || mediaRef(s) || assetPath(s) || dataImage(s) || webLink(s));
  // Bilingual category identity for the link directory. The ordered list starts with the
  // stored linkCategories and then adds any category a link references but the list lacks.
  const categoryKey = category => {
    if (!category || typeof category !== 'object') return '';
    const zh = typeof category.zh === 'string' ? category.zh : '';
    const en = typeof category.en === 'string' ? category.en : '';
    return zh || en ? zh + '\u0000' + en : '';
  };
  function linkCategoryList(d) {
    const list = [];
    const seen = new Set();
    const add = category => {
      if (!category || typeof category !== 'object' || typeof category.zh !== 'string' || typeof category.en !== 'string') return;
      const key = categoryKey(category);
      if (!key || seen.has(key)) return;
      seen.add(key);
      list.push({ zh: category.zh, en: category.en });
    };
    if (Array.isArray(d?.linkCategories)) d.linkCategories.forEach(add);
    if (Array.isArray(d?.links)) for (const link of d.links) add(link?.category);
    return list;
  }
  function validate(d) {
    if (d?.version !== 1 || typeof d.site?.name !== 'string' || !d.site.name.trim() || !pair(d.site.intro) || !pair(d.site.about)) throw Error('site / version');
    if (!Array.isArray(d.works) || !Array.isArray(d.logs) || !Array.isArray(d.links)) throw Error('works / logs / links');
    // Optional: the editor stamps this on every save. Archives written before it
    // existed stay valid, and rendering falls back to the newest content date.
    if (d.updated !== undefined && !(typeof d.updated === 'string' && d.updated.trim() && !Number.isNaN(Date.parse(d.updated)))) throw Error('updated');
    // Legacy optional value: site.featured used to pin the home FEATURED panel. The panel
    // and its editor field are gone; keep accepting the string so old archives stay valid.
    if (d.site.featured !== undefined && typeof d.site.featured !== 'string') throw Error('site / featured');
    // Optional: the ordered bilingual category list for the link directory.
    if (d.linkCategories !== undefined && (!Array.isArray(d.linkCategories) || !d.linkCategories.every(pair))) throw Error('linkCategories');
    if (d.media !== undefined) {
      if (!d.media || typeof d.media !== 'object' || Array.isArray(d.media)) throw Error('media');
      for (const [key, value] of Object.entries(d.media)) {
        if (!mediaId(key) || !dataImage(value)) throw Error('media / '+key);
      }
    }
    const ids = new Set();
    // Optional: a private work is hidden from visitors unless the editor is unlocked and
    // the works index has its View all control on. Absent means public.
    for (const w of d.works) {
      if (!w || typeof w.id !== 'string' || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(w.id) || ids.has(w.id) || !date(w.date) ||
          ![w.title,w.category,w.summary,w.body].every(pair) || !imageSrc(w.image) ||
          (w.private !== undefined && typeof w.private !== 'boolean')) throw Error('works / '+(w?.id ?? 'id'));
      ids.add(w.id);
    }
    // Optional on a journal entry: detail gives the entry its own page; private hides it
    // unless the editor is unlocked and the journal index has its View all control on.
    if (!d.logs.every(l => l && date(l.date) && pair(l.title) && pair(l.body)
        && (l.detail === undefined || typeof l.detail === 'boolean')
        && (l.private === undefined || typeof l.private === 'boolean'))) throw Error('logs');
    d.links.forEach((l, index) => {
      if (!l) throw Error('links[' + (index + 1) + ']');
      const zh = l.title?.zh, en = l.title?.en;
      const name = typeof zh === 'string' && zh.trim() ? zh.trim()
        : typeof en === 'string' && en.trim() ? en.trim() : '';
      const at = 'links[' + (index + 1) + ']' + (name ? ' / ' + name : '');
      if (!pair(l.title)) throw Error(at + ' / title');
      if (!webLink(l.url)) throw Error(at + ' / url (use http:// or https://)');
      if (l.category !== undefined && !pair(l.category)) throw Error(at + ' / category');
    });
    return d;
  }
  async function loadArchive() {
    if (location.protocol === 'file:') {
      // Full mode reads its generated full file-data.js here. The public repository has its
      // own separately generated, public-only file-data.js so double-click preview stays
      // read-only and can never contain a private entry.
      await new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.onload = resolve;
        script.onerror = () => reject(new Error('data/file-data.js'));
        script.src = 'data/file-data.js';
        document.head.append(script);
      });
      return validate(window.OffsetArchive.fileData);
    }
    // HTTP mode reads archive.json. The public build never reads or writes a browser
    // archive, so a visitor's old localStorage draft cannot mask a release.
    // The generated public build stamps its content version into the document and appends it
    // here, so a newly reloaded page cannot be served an older archive.json from the HTTP cache.
    const versionMeta = document.querySelector('meta[name="offset-archive-version"]');
    const version = versionMeta ? versionMeta.content : '';
    const archiveUrl = 'data/archive.json' + (version ? '?v=' + encodeURIComponent(version) : '');
    const res = await fetch(archiveUrl, { cache: 'no-store' });
    if (!res.ok) throw Error('HTTP '+res.status);
    return validate(await res.json());
  }

  // The full repository adds its browser-save API below. Keeping it on a separate
  // assignment lets the generated public repository omit the editor capability entirely.
  const api = { preference, remember, escape, validate, loadArchive, assetPath, videoSrc, dataImage, mediaRef, imageSrc, categoryKey, linkCategoryList };
  window.OffsetArchive = Object.assign(window.OffsetArchive || {}, api);
})();
