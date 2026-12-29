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
})();
