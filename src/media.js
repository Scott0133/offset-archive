'use strict';
(() => {
  // Images uploaded in the editor are downscaled with a canvas, stored as data URLs in the archive media
  // table, and referenced from text as media:<id>. MP4 figures point at the real file written under
  // assets/videos/ instead. See ARCHITECTURE.md for the body syntax.
  const MAX_EDGE = 1600;
  const QUALITY = 0.85;
  const KEEP_ORIGINAL_BYTES = 200000;
  const FIGURE = /^!\[([^\]\n]*)\]\(\s*([^\s)]+)(?:\s+"([^"]*)")?\s*\)$/;
  const MEDIA_SCAN = /media:[a-z0-9]+(?:-[a-z0-9]+)*/g;

  const widthValue = raw => {
    const match = String(raw ?? '').trim().match(/^(\d{1,4})\s*(%|px)$/i);
    if (!match) return '';
    const n = Number(match[1]);
    return match[2] === '%' ? Math.min(100, Math.max(5, n)) + '%' : Math.min(1600, Math.max(40, n)) + 'px';
  };

  const byteSize = dataUrl => {
    const comma = dataUrl.indexOf(',');
    if (comma < 0) return 0;
    return Math.max(0, Math.round((dataUrl.length - comma - 1) * 3 / 4));
  };

  const kb = bytes => Math.max(1, Math.round(bytes / 1024)) + ' KB';

  function srcOf(src, media) {
    if (typeof src !== 'string' || !src) return '';
    if (src.startsWith('media:')) {
      const value = media && media[src.slice(6)];
      return typeof value === 'string' ? value : '';
    }
    return window.OffsetArchive.imageSrc(src) ? src : '';
  }

  function parseBody(text) {
    const blocks = [];
    let buffer = [];
    const flush = () => {
      if (buffer.length) { blocks.push({ type: 'text', text: buffer.join('\n') }); buffer = []; }
    };
    String(text ?? '').split('\n').forEach((line, index) => {
      const match = line.trim().match(FIGURE);
      if (match) {
        flush();
        blocks.push({ type: /\.mp4$/i.test(match[2]) ? 'video' : 'image', caption: match[1], src: match[2], width: match[3] || '', line: index });
      } else {
        buffer.push(line);
      }
    });
    flush();
    return blocks;
  }

  const figures = text => parseBody(text).filter(block => block.type === 'image' || block.type === 'video');

  function bodyHtml(pair, lang, media) {
    const { escape } = window.OffsetArchive;
    return parseBody(pair && pair[lang]).map(block => {
      if (block.type === 'text') {
        return block.text.trim() ? '<p>' + escape(block.text) + '</p>' : '';
      }
      if (block.type === 'video') {
        // The upload has already written assets/videos/<id>.mp4. Let the browser read dimensions
        // and show its first frame, but never start playback until the visitor presses play.
        if (!window.OffsetArchive.videoSrc(block.src)) return '';
        const width = widthValue(block.width);
        return '<figure class="body-figure body-video">'
          + '<video controls preload="metadata" playsinline'
          + (width ? ' style="width:' + width + '"' : '') + '>'
          + '<source src="' + escape(block.src) + '" type="video/mp4">'
          + '</video>'
          + (block.caption ? '<figcaption>' + escape(block.caption) + '</figcaption>' : '')
          + '</figure>';
      }
      const src = srcOf(block.src, media);
      if (!src) return '';
      const width = widthValue(block.width);
      const english = lang === 'en';
      const openLabel = english ? 'View the full image' : '查看原图';
      const openTitle = english ? 'Click to view the full image' : '点击查看原图';
      const openHint = english ? 'Click for the full image' : '点击查看原图';
      const safeSrc = escape(src);
      // A body photo is its own button; the shared viewer opens its data-original source. The
      // width moves to the button so the button hugs the image and the caption stays outside.
      return '<figure class="body-figure">'
        + '<button type="button" class="body-open' + (width ? '' : ' body-open-natural') + '" data-load-original'
        + ' aria-label="' + openLabel + '" title="' + openTitle + '"'
        + (block.caption ? ' data-viewer-alt="' + escape(block.caption) + '"' : '')
        + (width ? ' style="width:' + width + '"' : '') + '>'
        + '<img src="' + safeSrc + '" data-original="' + safeSrc + '" alt="' + escape(block.caption) + '" loading="lazy">'
        + '<span class="detail-hint" aria-hidden="true">' + openHint + '</span>'
        + '</button>'
        + (block.caption ? '<figcaption>' + escape(block.caption) + '</figcaption>' : '')
        + '</figure>';
    }).join('');
  }

  function figureToken(caption, src, width) {
    const safeCaption = String(caption ?? '').replace(/[\[\]()\n]/g, ' ').trim();
    const normalized = widthValue(width);
    return '![' + safeCaption + '](' + src + (normalized ? ' "' + normalized + '"' : '') + ')';
  }

  function rewriteFigure(text, index, mutate) {
    const lines = String(text ?? '').split('\n');
    const target = figures(text)[index];
    if (!target) return text;
    if (mutate === null) lines.splice(target.line, 1);
    else lines[target.line] = figureToken(target.caption, target.src, mutate);
    return lines.join('\n');
  }

  const setFigureWidth = (text, index, width) => rewriteFigure(text, index, width);
  const removeFigure = (text, index) => rewriteFigure(text, index, null);

  const readAsDataUrl = file => new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(Error('read failed'));
    reader.readAsDataURL(file);
  });

  async function decode(file) {
    const url = URL.createObjectURL(file);
    try {
      const image = new Image();
      image.src = url;
      if (typeof image.decode === 'function') await image.decode();
      else await new Promise((resolve, reject) => { image.onload = resolve; image.onerror = reject; });
      if (!image.naturalWidth || !image.naturalHeight) throw Error('empty image');
      return image;
    } finally {
      // The bitmap is copied by drawImage, so the object URL can be released right away.
      URL.revokeObjectURL(url);
    }
  }

  async function compress(file) {
    if (!file) throw Error('no file');
    if (!/^image\//.test(file.type || '')) throw Error('not an image');
    const original = await readAsDataUrl(file);
    if (/gif/i.test(file.type)) {
      // Animated GIFs are kept as-is; canvas would flatten them to a single frame.
      return { dataUrl: original, width: 0, height: 0, bytes: byteSize(original), name: file.name };
    }
    const image = await decode(file);
    const width0 = image.naturalWidth;
    const height0 = image.naturalHeight;
    const scale = Math.min(1, MAX_EDGE / Math.max(width0, height0));
    if (scale === 1 && file.size <= KEEP_ORIGINAL_BYTES) {
      // Small images are kept unmodified to avoid a pointless lossy re-encode.
      return { dataUrl: original, width: width0, height: height0, bytes: file.size, name: file.name };
    }
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(width0 * scale));
    canvas.height = Math.max(1, Math.round(height0 * scale));
    const context = canvas.getContext('2d');
    context.imageSmoothingEnabled = true;
    context.imageSmoothingQuality = 'high';
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/webp', QUALITY);
    return { dataUrl, width: canvas.width, height: canvas.height, bytes: byteSize(dataUrl), originalBytes: file.size, name: file.name };
  }

  const newMediaId = () => 'img-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6);

  function pruneMedia(data) {
    if (!data || !data.media || typeof data.media !== 'object') return data;
    const used = new Set();
    const scan = value => {
      if (typeof value !== 'string') return;
      for (const match of value.matchAll(MEDIA_SCAN)) used.add(match[0].slice(6));
    };
    for (const work of data.works || []) { scan(work.image); scan(work.body?.zh); scan(work.body?.en); }
    for (const log of data.logs || []) { scan(log.body?.zh); scan(log.body?.en); }
    const kept = {};
    for (const [key, value] of Object.entries(data.media)) if (used.has(key)) kept[key] = value;
    if (Object.keys(kept).length) data.media = kept;
    else delete data.media;
    return data;
  }

  window.OffsetArchive.srcOf = srcOf;
  window.OffsetArchive.bodyHtml = bodyHtml;
  window.OffsetArchive.figures = figures;
  window.OffsetArchive.figureToken = figureToken;
  window.OffsetArchive.setFigureWidth = setFigureWidth;
  window.OffsetArchive.removeFigure = removeFigure;
  window.OffsetArchive.widthValue = widthValue;
  window.OffsetArchive.compress = compress;
  window.OffsetArchive.newMediaId = newMediaId;
  window.OffsetArchive.pruneMedia = pruneMedia;
  window.OffsetArchive.byteSize = byteSize;
  window.OffsetArchive.kb = kb;
})();
