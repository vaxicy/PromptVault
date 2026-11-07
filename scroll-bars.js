/**
 * PromptVault custom scrollbars
 *
 * Hides the native scrollbar and draws a thin one instead. It stays invisible
 * until the user scrolls (or hovers), so a list looks clean but can still be
 * scrolled — mouse wheel, trackpad and dragging the thumb all work.
 *
 * Works in the popup document and inside a shadow root (the in-page panel).
 */
if (typeof window.PromptVaultScrollbars === 'undefined') {
  window.PromptVaultScrollbars = (() => {
    const STYLE_ATTR = 'data-pv-scrollbars';
    const THUMB_MIN = 24;
    const HIDE_DELAY = 1200;

    const CSS = `
      .pv-sb-native-hidden {
        scrollbar-width: none;
        -ms-overflow-style: none;
      }
      .pv-sb-native-hidden::-webkit-scrollbar {
        width: 0;
        height: 0;
      }
      .pv-sb {
        position: absolute;
        top: 0;
        right: 0;
        width: 8px;
        height: 100%;
        pointer-events: none;
        opacity: 0;
        transition: opacity 0.18s ease;
        z-index: 4;
      }
      .pv-sb.is-visible { opacity: 1; }
      .pv-sb-thumb {
        position: absolute;
        right: 2px;
        width: 4px;
        min-height: ${THUMB_MIN}px;
        border-radius: 2px;
        background: rgba(140, 140, 140, 0.55);
        pointer-events: auto;
        cursor: default;
      }
      .pv-sb-thumb:hover { background: rgba(140, 140, 140, 0.8); }
    `;

    function ensureStyle(root) {
      const host = root && root.nodeType === 11 ? root : document;
      if (host.querySelector(`style[${STYLE_ATTR}]`)) return;
      const style = document.createElement('style');
      style.setAttribute(STYLE_ATTR, '1');
      style.textContent = CSS;
      (root && root.nodeType === 11 ? root : document.head).appendChild(style);
    }

    function attach(el) {
      if (!el) return { refresh() {}, destroy() {} };
      if (el.__pvScrollbar) return el.__pvScrollbar;

      ensureStyle(el.getRootNode ? el.getRootNode() : document);
      el.classList.add('pv-sb-native-hidden');
      if (window.getComputedStyle && window.getComputedStyle(el).position === 'static') {
        el.style.position = 'relative';
      }

      const bar = document.createElement('div');
      bar.className = 'pv-sb';
      const thumb = document.createElement('div');
      thumb.className = 'pv-sb-thumb';
      bar.appendChild(thumb);
      el.appendChild(bar);

      let hideTimer = null;
      let dragFrom = null;

      const refresh = () => {
        const contentHeight = el.scrollHeight;
        const viewHeight = el.clientHeight;
        const overflow = contentHeight - viewHeight > 2;

        bar.style.display = overflow ? '' : 'none';
        if (!overflow) return;

        const thumbHeight = Math.max(THUMB_MIN, Math.round(viewHeight * (viewHeight / contentHeight)));
        thumb.style.height = thumbHeight + 'px';

        const maxScroll = contentHeight - viewHeight;
        const maxTop = Math.max(0, viewHeight - thumbHeight);
        const ratio = maxScroll > 0 ? Math.min(1, Math.max(0, el.scrollTop / maxScroll)) : 0;
        thumb.style.top = Math.round(maxTop * ratio) + 'px';
      };

      const show = () => {
        bar.classList.add('is-visible');
        if (hideTimer) clearTimeout(hideTimer);
        hideTimer = setTimeout(() => bar.classList.remove('is-visible'), HIDE_DELAY);
      };

      const onScroll = () => { refresh(); show(); };
      const onEnter = () => { refresh(); bar.classList.add('is-visible'); };
      const onLeave = () => { if (!dragFrom) bar.classList.remove('is-visible'); };

      el.addEventListener('scroll', onScroll, { passive: true });
      el.addEventListener('pointerenter', onEnter);
      el.addEventListener('pointerleave', onLeave);

      thumb.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        dragFrom = { startY: e.clientY, startTop: parseFloat(thumb.style.top) || 0 };
        try { thumb.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
      });
      thumb.addEventListener('pointermove', (e) => {
        if (!dragFrom) return;
        const viewHeight = el.clientHeight;
        const thumbHeight = thumb.offsetHeight || THUMB_MIN;
        const maxTop = Math.max(0, viewHeight - thumbHeight);
        const maxScroll = el.scrollHeight - viewHeight;
        if (maxTop <= 0) return;
        const top = Math.min(maxTop, Math.max(0, dragFrom.startTop + (e.clientY - dragFrom.startY)));
        el.scrollTop = (top / maxTop) * maxScroll;
      });
      const endDrag = () => {
        if (!dragFrom) return;
        dragFrom = null;
        show();
      };
      thumb.addEventListener('pointerup', endDrag);
      thumb.addEventListener('pointercancel', endDrag);

      // Content changes (list re-render, textarea grows) resize the thumb
      let observer = null;
      if (typeof MutationObserver !== 'undefined') {
        observer = new MutationObserver(() => refresh());
        observer.observe(el, { childList: true, subtree: true, characterData: true });
      }
      let resizeObserver = null;
      if (typeof ResizeObserver !== 'undefined') {
        resizeObserver = new ResizeObserver(() => refresh());
        resizeObserver.observe(el);
      }

      const api = {
        refresh,
        destroy() {
          if (hideTimer) clearTimeout(hideTimer);
          if (observer) observer.disconnect();
          if (resizeObserver) resizeObserver.disconnect();
          el.removeEventListener('scroll', onScroll);
          el.removeEventListener('pointerenter', onEnter);
          el.removeEventListener('pointerleave', onLeave);
          bar.remove();
          el.classList.remove('pv-sb-native-hidden');
          delete el.__pvScrollbar;
        },
      };

      el.__pvScrollbar = api;
      refresh();
      return api;
    }

    return { attach };
  })();
}

var PromptVaultScrollbars = window.PromptVaultScrollbars;
