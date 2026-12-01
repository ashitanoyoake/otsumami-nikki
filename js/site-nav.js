(function () {
  const header = document.querySelector(".site-header");
  const toggle = document.querySelector(".menu-toggle");
  const nav = document.getElementById("site-nav");
  if (!header || !toggle || !nav) {
    return;
  }

  const mq = window.matchMedia("(max-width: 768px)");
  let open = false;

  function links() {
    return [...nav.querySelectorAll("a")];
  }

  function focusables() {
    return [toggle, ...links()];
  }

  function setHiddenForViewport() {
    if (!mq.matches) {
      nav.removeAttribute("hidden");
      return;
    }
    if (open) {
      nav.removeAttribute("hidden");
    } else {
      nav.setAttribute("hidden", "");
    }
  }

  function closeMenu(options) {
    const restoreFocus = !options || options.restoreFocus !== false;
    if (!open) {
      setHiddenForViewport();
      return;
    }
    open = false;
    header.classList.remove("is-nav-open");
    document.body.classList.remove("is-nav-open");
    toggle.setAttribute("aria-expanded", "false");
    toggle.setAttribute("aria-label", "メニューを開く");
    setHiddenForViewport();
    if (restoreFocus && mq.matches) {
      toggle.focus();
    }
  }

  function openMenu() {
    if (open || !mq.matches) {
      return;
    }
    open = true;
    header.classList.add("is-nav-open");
    document.body.classList.add("is-nav-open");
    toggle.setAttribute("aria-expanded", "true");
    toggle.setAttribute("aria-label", "メニューを閉じる");
    setHiddenForViewport();
  }

  function toggleMenu() {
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
    if (!open || !mq.matches) {
      return false;
    }
    const target = event.target;
    if (isNavChrome(target)) {
      return false;
    }
    if (header.contains(target)) {
      closeMenu({ restoreFocus: false });
      return false;
    }
    event.preventDefault();
    event.stopPropagation();
    suppressBackgroundClick = true;
    closeMenu();
    window.setTimeout(function () {
      suppressBackgroundClick = false;
    }, 400);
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
    if (!open || !mq.matches) {
      return;
    }
    if (event.key === "Escape") {
      event.preventDefault();
      closeMenu();
      return;
    }
    if (event.key !== "Tab") {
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
      closeMenu({ restoreFocus: false });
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
