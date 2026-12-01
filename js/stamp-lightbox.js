/**
 * LINEスタンプ専用ページのセット画像ライトボックス。
 */
(function () {
  const pageRoot = document.querySelector("[data-line-stamps]");
  const lightbox = document.querySelector("[data-stamp-lightbox]");
  if (!pageRoot || !lightbox) {
    return;
  }

  const imageEl = lightbox.querySelector("[data-stamp-lightbox-image]");
  const closeBtn = lightbox.querySelector("[data-stamp-lightbox-close]");
  if (!(imageEl instanceof HTMLImageElement) || !(closeBtn instanceof HTMLButtonElement)) {
    return;
  }

  const FADE_MS = 200;
  const MIN_SCALE = 1;
  const MAX_SCALE = 4;
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

  let isOpen = false;
  let lastFocus = null;
  let lockY = 0;
  let closeTimer = 0;
  let scale = 1;
  let panX = 0;
  let panY = 0;
  let pinchStartDist = 0;
  let pinchStartScale = 1;
  let panStartX = 0;
  let panStartY = 0;
  let panOriginX = 0;
  let panOriginY = 0;

  function prefersReduced() {
    return reducedMotion.matches;
  }

  function resetTransform() {
    scale = 1;
    panX = 0;
    panY = 0;
    pinchStartDist = 0;
    imageEl.style.transform = "";
  }

  function applyTransform() {
    if (scale <= MIN_SCALE) {
      imageEl.style.transform = "";
      return;
    }
    imageEl.style.transform = "translate(" + panX + "px, " + panY + "px) scale(" + scale + ")";
  }

  function lockScroll() {
    lockY = window.scrollY || document.documentElement.scrollTop || 0;
    document.documentElement.classList.add("stamp-lightbox-open");
    document.body.classList.add("stamp-lightbox-open");
    document.body.style.top = "-" + lockY + "px";
  }

  function unlockScroll() {
    document.documentElement.classList.remove("stamp-lightbox-open");
    document.body.classList.remove("stamp-lightbox-open");
    document.body.style.top = "";
    window.scrollTo(0, lockY);
  }

  /**
   * @param {string} src
   * @param {string} alt
   */
  function openLightbox(src, alt) {
    if (closeTimer) {
      window.clearTimeout(closeTimer);
      closeTimer = 0;
    }
    lastFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    resetTransform();
    imageEl.src = src;
    imageEl.alt = alt;
    lightbox.hidden = false;
    lightbox.setAttribute("aria-hidden", "false");
    lightbox.style.transition = prefersReduced() ? "none" : "";
    lockScroll();
    isOpen = true;
    if (prefersReduced()) {
      lightbox.classList.add("is-open");
      closeBtn.focus();
    } else {
      lightbox.classList.remove("is-open");
      window.requestAnimationFrame(function () {
        window.requestAnimationFrame(function () {
          if (!isOpen) {
            return;
          }
          lightbox.classList.add("is-open");
          closeBtn.focus();
        });
      });
    }
  }

  function closeLightbox() {
    if (!isOpen) {
      return;
    }
    isOpen = false;
    lightbox.classList.remove("is-open");
    lightbox.setAttribute("aria-hidden", "true");

    function finish() {
      closeTimer = 0;
      lightbox.hidden = true;
      imageEl.removeAttribute("src");
      imageEl.alt = "";
      resetTransform();
      unlockScroll();
      if (lastFocus) {
        lastFocus.focus();
        lastFocus = null;
      }
    }

    if (prefersReduced()) {
      finish();
      return;
    }
    closeTimer = window.setTimeout(finish, FADE_MS);
  }

  /**
   * @param {TouchList} touches
   * @returns {number}
   */
  function touchDistance(touches) {
    const dx = touches[0].clientX - touches[1].clientX;
    const dy = touches[0].clientY - touches[1].clientY;
    return Math.hypot(dx, dy);
  }

  pageRoot.addEventListener("click", function (event) {
    const target = event.target;
    if (!(target instanceof Element)) {
      return;
    }
    const zoom = target.closest(".stamp-card-zoom");
    if (!(zoom instanceof HTMLElement) || !pageRoot.contains(zoom)) {
      return;
    }
    const thumb = zoom.querySelector(".stamp-card-image");
    if (!(thumb instanceof HTMLImageElement) || !thumb.getAttribute("src")) {
      return;
    }
    event.preventDefault();
    const label = zoom.getAttribute("aria-label") || "";
    const alt = label.replace(/を拡大表示$/, "") || thumb.getAttribute("alt") || "";
    openLightbox(thumb.currentSrc || thumb.src, alt);
  });

  lightbox.addEventListener("click", function (event) {
    if (event.target === lightbox) {
      closeLightbox();
    }
  });

  closeBtn.addEventListener("click", function () {
    closeLightbox();
  });

  document.addEventListener("keydown", function (event) {
    if (!isOpen) {
      return;
    }
    if (event.key === "Escape") {
      event.preventDefault();
      closeLightbox();
      return;
    }
    if (event.key !== "Tab") {
      return;
    }
    event.preventDefault();
    closeBtn.focus();
  });

  lightbox.addEventListener("touchstart", function (event) {
    if (!isOpen) {
      return;
    }
    if (event.touches.length === 2) {
      pinchStartDist = touchDistance(event.touches);
      pinchStartScale = scale;
      return;
    }
    if (event.touches.length === 1 && scale > MIN_SCALE) {
      panStartX = event.touches[0].clientX;
      panStartY = event.touches[0].clientY;
      panOriginX = panX;
      panOriginY = panY;
    }
  }, { passive: true });

  lightbox.addEventListener("touchmove", function (event) {
    if (!isOpen) {
      return;
    }
    if (event.touches.length === 2) {
      event.preventDefault();
      if (!pinchStartDist) {
        pinchStartDist = touchDistance(event.touches);
        pinchStartScale = scale;
        return;
      }
      const next = pinchStartScale * (touchDistance(event.touches) / pinchStartDist);
      scale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, next));
      if (scale <= MIN_SCALE) {
        panX = 0;
        panY = 0;
      }
      applyTransform();
      return;
    }
    if (event.touches.length === 1 && scale > MIN_SCALE) {
      event.preventDefault();
      panX = panOriginX + (event.touches[0].clientX - panStartX);
      panY = panOriginY + (event.touches[0].clientY - panStartY);
      applyTransform();
    }
  }, { passive: false });

  lightbox.addEventListener("touchend", function (event) {
    if (event.touches.length < 2) {
      pinchStartDist = 0;
    }
    if (event.touches.length === 1 && scale > MIN_SCALE) {
      panStartX = event.touches[0].clientX;
      panStartY = event.touches[0].clientY;
      panOriginX = panX;
      panOriginY = panY;
    }
  });

  imageEl.addEventListener("click", function (event) {
    event.stopPropagation();
  });
})();
