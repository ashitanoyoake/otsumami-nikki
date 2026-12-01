(function () {
  const header = document.querySelector(".site-header");
  const toggle = document.querySelector(".menu-toggle");
  const nav = document.getElementById("site-nav");
  if (!header || !toggle || !nav) {
    return;
  }

  const mq = window.matchMedia("(max-width: 768px)");
  const CLOSE_MS = 350;
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  let open = false;
  let closing = false;
  let closeTimer = 0;
  let closeGeneration = 0;
  let onCloseAnimationEnd = null;

  function prefersReduced() {
    return reducedMotion.matches;
  }

  function links() {
    return [...nav.querySelectorAll("a")];
  }

  function focusables() {
    return [toggle, ...links()];
  }

  function menuIsVisible() {
    return open || closing;
  }

  function setHiddenForViewport() {
    if (!mq.matches) {
      nav.removeAttribute("hidden");
      return;
    }
    if (menuIsVisible()) {
      nav.removeAttribute("hidden");
    } else {
      nav.setAttribute("hidden", "");
    }
  }

  function clearCloseTimer() {
    if (closeTimer) {
      window.clearTimeout(closeTimer);
      closeTimer = 0;
    }
  }

  function removeCloseAnimationListener() {
    if (onCloseAnimationEnd) {
      nav.removeEventListener("animationend", onCloseAnimationEnd);
      onCloseAnimationEnd = null;
    }
  }

  function cancelClosing() {
    if (!closing) {
      return;
    }
    closing = false;
    closeGeneration += 1;
    clearCloseTimer();
    removeCloseAnimationListener();
    header.classList.remove("is-nav-closing");
    document.body.classList.remove("is-nav-closing");
  }

  /**
   * @param {{ restoreFocus?: boolean }} [options]
   */
  function finishClose(options) {
    const restoreFocus = !options || options.restoreFocus !== false;
    closing = false;
    open = false;
    clearCloseTimer();
    header.classList.remove("is-nav-open", "is-nav-closing");
    document.body.classList.remove("is-nav-open", "is-nav-closing");
    toggle.setAttribute("aria-expanded", "false");
    toggle.setAttribute("aria-label", "メニューを開く");
    setHiddenForViewport();
    removeCloseAnimationListener();
    if (restoreFocus && mq.matches) {
      toggle.focus();
    }
  }

  /**
   * @param {{ restoreFocus?: boolean, instant?: boolean }} [options]
   */
  function closeMenu(options) {
    const restoreFocus = !options || options.restoreFocus !== false;
    const instant = Boolean(options && options.instant) || !mq.matches || prefersReduced();
    if (closing) {
      if (instant) {
        closeGeneration += 1;
        finishClose({ restoreFocus: restoreFocus });
      }
      return;
    }
    if (!open) {
      setHiddenForViewport();
      return;
    }

    toggle.setAttribute("aria-expanded", "false");
    toggle.setAttribute("aria-label", "メニューを開く");

    if (instant) {
      finishClose({ restoreFocus: restoreFocus });
      return;
    }

    closing = true;
    const generation = closeGeneration + 1;
    closeGeneration = generation;
    header.classList.add("is-nav-closing");
    document.body.classList.add("is-nav-closing");

    function done() {
      if (generation !== closeGeneration || !closing) {
        return;
      }
      finishClose({ restoreFocus: restoreFocus });
    }

    removeCloseAnimationListener();
    onCloseAnimationEnd = function (event) {
      if (event.target !== nav || event.animationName !== "nav-close-fade") {
        return;
      }
      removeCloseAnimationListener();
      done();
    };
    nav.addEventListener("animationend", onCloseAnimationEnd);

    clearCloseTimer();
    closeTimer = window.setTimeout(done, CLOSE_MS + 80);
  }

  function openMenu() {
    if (!mq.matches) {
      return;
    }
    cancelClosing();
    if (open) {
      setHiddenForViewport();
      return;
    }
    open = true;
    header.classList.add("is-nav-open");
    header.classList.remove("is-nav-closing");
    document.body.classList.add("is-nav-open");
    document.body.classList.remove("is-nav-closing");
    toggle.setAttribute("aria-expanded", "true");
    toggle.setAttribute("aria-label", "メニューを閉じる");
    setHiddenForViewport();
  }

  function toggleMenu() {
    if (closing) {
      openMenu();
      return;
    }
    if (open) {
      closeMenu();
    } else {
      openMenu();
    }
  }

  function isNavChrome(node) {
    return node instanceof Node && (nav.contains(node) || toggle.contains(node));
  }

  let suppressBackgroundClick = false;

  function dismissFromBackground(event) {
    if (!menuIsVisible() || !mq.matches) {
      return false;
    }
    const target = event.target;
    if (isNavChrome(target)) {
      return false;
    }
    if (header.contains(target)) {
      if (!closing) {
        closeMenu({ restoreFocus: false });
      }
      return false;
    }
    event.preventDefault();
    event.stopPropagation();
    suppressBackgroundClick = true;
    if (!closing) {
      closeMenu();
    }
    window.setTimeout(function () {
      suppressBackgroundClick = false;
    }, CLOSE_MS + 80);
    return true;
  }

  document.addEventListener("pointerdown", dismissFromBackground, { capture: true, passive: false });
  document.addEventListener("click", function (event) {
    if (suppressBackgroundClick) {
      event.preventDefault();
      event.stopPropagation();
      suppressBackgroundClick = false;
      return;
    }
    dismissFromBackground(event);
  }, true);

  toggle.addEventListener("click", function (event) {
    event.preventDefault();
    toggleMenu();
  });

  document.addEventListener("keydown", function (event) {
    if (!menuIsVisible() || !mq.matches) {
      return;
    }
    if (event.key === "Escape") {
      event.preventDefault();
      if (!closing) {
        closeMenu();
      }
      return;
    }
    if (event.key !== "Tab" || closing) {
      return;
    }
    const items = focusables();
    const first = items[0];
    const last = items[items.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  });

  function onViewportChange() {
    if (!mq.matches) {
      closeMenu({ restoreFocus: false, instant: true });
    } else {
      setHiddenForViewport();
    }
  }

  if (typeof mq.addEventListener === "function") {
    mq.addEventListener("change", onViewportChange);
  } else if (typeof mq.addListener === "function") {
    mq.addListener(onViewportChange);
  }

  setHiddenForViewport();
})();
