(function () {
  const button = document.querySelector("[data-back-to-top]");
  if (!button) {
    return;
  }

  const THRESHOLD = 400;
  const MIN_DURATION = 500;
  const MAX_DURATION = 1200;
  const DISTANCE_FOR_MAX = 2200;
  const INTERRUPT_GRACE_MS = 80;
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  let ticking = false;
  let scrollToken = 0;
  let rafId = 0;
  let interruptBound = false;
  let interruptArmedAt = 0;

  function pageScrollY() {
    return window.scrollY || document.documentElement.scrollTop || 0;
  }

  function canScrollPastThreshold() {
    const doc = document.documentElement;
    return doc.scrollHeight - window.innerHeight > THRESHOLD;
  }

  function navIsOpen() {
    return document.body.classList.contains("is-nav-open");
  }

  function modalIsOpen() {
    return document.body.classList.contains("instagram-modal-open")
      || document.body.classList.contains("stamp-lightbox-open");
  }

  function setVisible(visible) {
    button.classList.toggle("is-visible", visible);
    button.setAttribute("aria-hidden", visible ? "false" : "true");
    if (visible) {
      button.removeAttribute("tabindex");
    } else {
      button.setAttribute("tabindex", "-1");
      if (document.activeElement === button) {
        button.blur();
      }
    }
  }

  function update() {
    ticking = false;
    const visible =
      canScrollPastThreshold() &&
      pageScrollY() >= THRESHOLD &&
      !navIsOpen() &&
      !modalIsOpen();
    setVisible(visible);
  }

  function requestUpdate() {
    if (ticking) {
      return;
    }
    ticking = true;
    window.requestAnimationFrame(update);
  }

  /**
   * @param {number} distance
   * @returns {number}
   */
  function scrollDurationMs(distance) {
    const d = Math.abs(distance);
    if (d <= THRESHOLD) {
      return MIN_DURATION;
    }
    if (d >= DISTANCE_FOR_MAX) {
      return MAX_DURATION;
    }
    return MIN_DURATION + (d - THRESHOLD) / (DISTANCE_FOR_MAX - THRESHOLD) * (MAX_DURATION - MIN_DURATION);
  }

  /**
   * @param {number} t
   * @returns {number}
   */
  function easeInOutCubic(t) {
    if (t < 0.5) {
      return 4 * t * t * t;
    }
    return 1 - Math.pow(-2 * t + 2, 3) / 2;
  }

  function onUserInterrupt(event) {
    if (performance.now() < interruptArmedAt) {
      return;
    }
    if (event && event.target && button.contains(event.target)) {
      return;
    }
    cancelScrollToTop();
  }

  function bindInterrupt() {
    if (interruptBound) {
      return;
    }
    interruptBound = true;
    window.addEventListener("wheel", onUserInterrupt, { passive: true, capture: true });
    window.addEventListener("touchstart", onUserInterrupt, { passive: true, capture: true });
  }

  function unbindInterrupt() {
    if (!interruptBound) {
      return;
    }
    interruptBound = false;
    window.removeEventListener("wheel", onUserInterrupt, true);
    window.removeEventListener("touchstart", onUserInterrupt, true);
  }

  function cancelScrollToTop() {
    scrollToken += 1;
    if (rafId) {
      window.cancelAnimationFrame(rafId);
      rafId = 0;
    }
    unbindInterrupt();
  }

  /**
   * @param {number} token
   */
  function animateScrollToTop(token) {
    const from = pageScrollY();
    if (from < 2) {
      window.scrollTo(0, 0);
      return;
    }
    if (reducedMotion.matches) {
      window.scrollTo(0, 0);
      return;
    }

    const duration = scrollDurationMs(from);
    const started = performance.now();
    interruptArmedAt = started + INTERRUPT_GRACE_MS;
    bindInterrupt();

    function tick(now) {
      if (token !== scrollToken) {
        rafId = 0;
        return;
      }
      const t = Math.min(1, (now - started) / duration);
      window.scrollTo(0, from * (1 - easeInOutCubic(t)));
      if (t < 1) {
        rafId = window.requestAnimationFrame(tick);
        return;
      }
      window.scrollTo(0, 0);
      rafId = 0;
      unbindInterrupt();
    }

    rafId = window.requestAnimationFrame(tick);
  }

  button.addEventListener("click", function (event) {
    event.preventDefault();
    cancelScrollToTop();
    animateScrollToTop(scrollToken);
  });

  window.addEventListener("scroll", requestUpdate, { passive: true });
  window.addEventListener("resize", requestUpdate);

  if (typeof MutationObserver === "function") {
    new MutationObserver(requestUpdate).observe(document.body, {
      attributes: true,
      attributeFilter: ["class"],
    });
  }

  update();
})();
