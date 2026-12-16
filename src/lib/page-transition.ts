import { pageTransitionNames } from "../config/page-transitions";

// Keep native document navigation: every page's canvas, observers and listeners
// get a fresh lifecycle. Inline first-paint curtain styling + session handoff
// keep the curtain seamless across documents without any white flash.
const curtain = document.querySelector<HTMLDialogElement>("[data-page-transition]");
if (curtain) {
  const root = document.documentElement;
  const screen = curtain.querySelector<HTMLElement>(".page-transition-screen")!;
  const top = curtain.querySelector<HTMLElement>(".is-top")!;
  const bottom = curtain.querySelector<HTMLElement>(".is-bottom")!;
  const words = curtain.querySelector<HTMLElement>(".page-transition-label")!;
  const label = curtain.querySelector<HTMLElement>("[data-transition-label]")!;
  const themeMeta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  const CURTAIN_BG = "#141517";
  const key = "rebornnight-page-transition";
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const noMotion = () => reduced.matches || root.hasAttribute("data-reduced") || new URLSearchParams(location.search).get("motion") === "reduce";
  const base = import.meta.env.BASE_URL.replace(/\/$/, "");
  const routes = pageTransitionNames;
  let busy = false;
  let navigating = false;
  let generation = 0;
  let watchdog = 0;
  let origin: HTMLElement | null = null;
  const animations = new Set<Animation>();
  const animate = async (element: HTMLElement, frames: Keyframe[], duration: number, easing: string, delay = 0) => {
    const animation = element.animate(frames, { duration, easing, delay, fill: "both" });
    animations.add(animation);
    try { await animation.finished; } catch { /* Cancellation is an expected recovery path. */ }
  };
  const setThemeColor = (color: string) => {
    if (themeMeta) themeMeta.setAttribute("content", color);
  };
  const clearToken = () => { try { sessionStorage.removeItem(key); } catch { /* Storage may be disabled. */ } };
  const releaseOpening = () => {
    if (!root.hasAttribute("data-opening-intro")) return;
    delete root.dataset.openingIntro;
    dispatchEvent(new Event("site:opening-reveal"));
  };
  const reset = (restoreFocus = false) => {
    generation++;
    clearTimeout(watchdog);
    animations.forEach(animation => animation.cancel());
    animations.clear();
    if (curtain.open) curtain.close();
    delete root.dataset.transitionIncoming;
    delete root.dataset.transitionLifting;
    delete root.dataset.transitionTitle;
    delete root.dataset.transitionKeyboard;
    delete root.dataset.pageTransitioning;
    root.style.background = "";
    document.body.style.background = "";
    setThemeColor("#fdfdfd");
    curtain.style.pointerEvents = "";
    screen.removeAttribute("style");
    words.removeAttribute("style");
    top.removeAttribute("style");
    bottom.removeAttribute("style");
    busy = false;
    navigating = false;
    clearToken();
    releaseOpening();
    if (restoreFocus) origin?.focus({ preventScroll: true });
  };
  const show = () => {
    busy = true;
    root.dataset.pageTransitioning = "";
    setThemeColor(CURTAIN_BG);
    if (!curtain.open) curtain.showModal();
  };
  const isHomeReplay = (link: HTMLAnchorElement, url: URL, route: string) =>
    route === "" &&
    url.pathname === location.pathname &&
    url.search === location.search &&
    !url.hash &&
    Boolean(link.closest("#site-menu, .site-identity"));
  const destination = (link: HTMLAnchorElement) => {
    if (link.download || link.hasAttribute("download") || (link.target && link.target !== "_self") || link.hasAttribute("data-no-transition")) return null;
    const url = new URL(link.href, location.href);
    if (url.origin !== location.origin) return null;
    if (base && !url.pathname.startsWith(base + "/")) return null;
    const route = url.pathname.slice(base.length).replace(/^\/|\/$/g, "");
    const replayOpening = isHomeReplay(link, url, route);
    if (!replayOpening && url.pathname === location.pathname && url.search === location.search) return null;
    return routes[route] ? { url, names: routes[route], replayOpening } : null;
  };
  const prefetched = new Set<string>();
  const prefetchUrl = (href: string) => {
    if (import.meta.env.DEV) return; // Do not cache stale HTML during live editing.
    if (prefetched.has(href) || prefetched.size >= 8) return;
    const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
    if (connection?.saveData) return;
    prefetched.add(href);
    const hint = document.createElement("link");
    hint.rel = "prefetch";
    hint.as = "document";
    hint.href = href;
    document.head.append(hint);
  };
  const prefetch = (link: HTMLAnchorElement) => {
    const next = destination(link);
    if (next) prefetchUrl(next.url.href);
  };
  for (const eventName of ["pointerover", "focusin", "touchstart"] as const) {
    document.addEventListener(eventName, event => {
      const link = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>("a[href]") : null;
      if (link && !busy) prefetch(link);
    }, { passive: true });
  }
  // Warm primary internal routes on idle so mobile menu taps navigate immediately.
  const warmPrimaryRoutes = () => {
    for (const path of ["/", "/work/", "/hobby/", "/about/"]) {
      const url = new URL(base + path, location.origin);
      if (url.pathname !== location.pathname) prefetchUrl(url.href);
    }
  };
  if ("requestIdleCallback" in window) {
    (window as Window & { requestIdleCallback: (cb: () => void, opts?: { timeout: number }) => void })
      .requestIdleCallback(warmPrimaryRoutes, { timeout: 2500 });
  } else {
    setTimeout(warmPrimaryRoutes, 1200);
  }
  document.addEventListener("click", event => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const link = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>("a[href]") : null;
    if (!link) return;
    const next = destination(link);
    if (!next || noMotion()) return;
    if (busy) { event.preventDefault(); return; }
    const title = next.replayOpening ? "Hello" : next.names[root.lang === "zh-CN" ? 1 : 0];
    // When storage is unavailable, leave navigation entirely to the browser.
    try {
      sessionStorage.setItem(
        key,
        JSON.stringify({ url: next.url.href, title, opening: next.replayOpening, keyboard: event.detail === 0, at: Date.now() })
      );
    } catch { return; }
    event.preventDefault();
    event.stopImmediatePropagation(); // The sidebar must not issue a second navigation.
    origin = link;
    label.textContent = title;
    prefetch(link);
    show();
    const turn = ++generation;
    const enterCurve = innerWidth > 540 ? "14vh" : "10vh";
    watchdog = window.setTimeout(() => reset(true), 9000);
    void animate(top, [{ height: "0vh" }, { height: enterCurve }], 420, "cubic-bezier(.7,0,.2,1)");
    if (next.replayOpening) {
      words.style.opacity = "0";
    } else {
      void animate(words, [
        { opacity: 0, transform: "translate3d(-50%, calc(-50% + 40px), 0)" },
        { opacity: 1, transform: "translate3d(-50%, -50%, 0)" }
      ], 520, "cubic-bezier(.16,1,.3,1)", 260);
    }
    void animate(screen, [
      { transform: "translate3d(0, 118%, 0)" },
      { transform: "translate3d(0, 0, 0)" }
    ], 500, "cubic-bezier(.7,0,.2,1)").then(() => {
      if (turn !== generation) return;
      // Lock the outgoing document background to the curtain color before unloading
      // so the browser never flashes white between documents.
      root.style.background = CURTAIN_BG;
      document.body.style.background = CURTAIN_BG;
      document.querySelector<HTMLDialogElement>("#site-menu[open]")?.close();
      navigating = true;
      location.assign(next.url.href);
    });
  }, true);

  const reveal = async () => {
    const keyboard = root.hasAttribute("data-transition-keyboard");
    const opening = root.hasAttribute("data-opening-intro");
    show();
    const turn = ++generation;
    screen.style.transform = "translate3d(0, 0, 0)";
    words.style.opacity = opening ? "0" : "1";
    watchdog = window.setTimeout(() => reset(), 5000);
    // Paint the destination behind the curtain before lifting it. Font loading
    // has a short ceiling so a slow font can never trap someone behind a loader.
    await Promise.race([document.fonts.ready, new Promise(resolve => setTimeout(resolve, 300))]);
    if (turn !== generation) return;
    if (opening) {
      // Match the reference's quiet arrival, quick language changes and final greeting.
      await animate(words, [
        { opacity: 0, transform: "translate3d(-50%, calc(-50% + 24px), 0)" },
        { opacity: 1, transform: "translate3d(-50%, -50%, 0)" }
      ], 700, "cubic-bezier(.16,1,.3,1)", 250);
      for (const greeting of ["Bonjour", "Ciao", "Olá", "こんにちは", "Hallå", "Guten Tag", "你好"]) {
        if (turn !== generation) return;
        label.textContent = greeting;
        await new Promise(resolve => setTimeout(resolve, greeting === "你好" ? 380 : 150));
      }
    } else {
      await new Promise(resolve => setTimeout(resolve, 240));
    }
    if (turn !== generation) return;
    releaseOpening();
    // Release the dark first-paint backing right as the curtain starts lifting so
    // the underlying page's true surface shows cleanly underneath the curve.
    root.dataset.transitionLifting = "";
    delete root.dataset.transitionIncoming;
    root.style.background = "";
    document.body.style.background = "";
    curtain.style.pointerEvents = "none";
    const curve = innerWidth > 540 ? "14vh" : "9vh";
    const liftEasing = "cubic-bezier(.7,0,.2,1)";
    const settleEasing = "cubic-bezier(.16,1,.3,1)";

    // Ride the label upward toward the top edge with the rising curtain as it fades.
    void animate(words, [
      { opacity: 1, transform: "translate3d(-50%, -50%, 0)" },
      { opacity: 0.9, transform: "translate3d(-50%, calc(-50% - 14vh), 0)", offset: 0.35 },
      { opacity: 0, transform: "translate3d(-50%, calc(-50% - 44vh), 0)" }
    ], 620, liftEasing);

    // Keep the convex bottom arc full as it sweeps up, flattening near the top.
    void animate(bottom, [{ height: curve }, { height: "0vh" }], 820, liftEasing, 60);

    // Parallax rise-in matching Dennis: portrait rises subtly (14vh, no zoom)
    // while foreground text/UI rises further (32vh) with a long Expo-out tail.
    const heroPortrait = document.querySelector<HTMLElement>(".hero-portrait");
    const heroTextLayers = [...document.querySelectorAll<HTMLElement>(".hero-marquee, .hero-role, .hero-globe-icon")];
    const navBar = document.querySelector<HTMLElement>("[data-site-navigation]");
    const pageLayers = [...document.querySelectorAll<HTMLElement>(
      "main#main-content > .about-page > .about-light, main#main-content > :not(.about-page)"
    )];
    const revealTasks: Promise<void>[] = [
      animate(screen, [
        { transform: "translate3d(0, 0, 0)" },
        { transform: "translate3d(0, -118%, 0)" }
      ], 820, liftEasing)
    ];
    if (heroTextLayers.length && !location.hash && scrollY < 40) {
      if (heroPortrait) {
        revealTasks.push(
          animate(heroPortrait, [
            { translate: "0 14vh" },
            { translate: "0 0" }
          ], 1250, settleEasing)
        );
      }
      heroTextLayers.forEach(layer => {
        revealTasks.push(
          animate(layer, [
            { transform: "translate3d(0, 32vh, 0)" },
            { transform: "translate3d(0, 0, 0)" }
          ], 1300, settleEasing)
        );
      });
      if (navBar) {
        revealTasks.push(
          animate(navBar, [
            { transform: "translate3d(0, 32px, 0)" },
            { transform: "translate3d(0, 0, 0)" }
          ], 1100, settleEasing)
        );
      }
    } else if (pageLayers.length && !location.hash && scrollY < 40) {
      pageLayers.forEach(layer => {
        revealTasks.push(
          animate(layer, [
            { transform: "translate3d(0, 26vh, 0)" },
            { transform: "translate3d(0, 0, 0)" }
          ], 1300, settleEasing)
        );
      });
      if (navBar) {
        revealTasks.push(
          animate(navBar, [
            { transform: "translate3d(0, 32px, 0)" },
            { transform: "translate3d(0, 0, 0)" }
          ], 1100, settleEasing)
        );
      }
    }
    await Promise.all(revealTasks);
    if (turn !== generation) return;
    reset();
    const target = location.hash ? document.getElementById(decodeURIComponent(location.hash.slice(1))) : document.querySelector<HTMLElement>("main h1");
    if (target && keyboard) {
      const tabIndex = target.getAttribute("tabindex");
      target.setAttribute("tabindex", "-1");
      target.focus({ preventScroll: true });
      target.addEventListener("blur", () => { if (tabIndex === null) target.removeAttribute("tabindex"); else target.setAttribute("tabindex", tabIndex); }, { once: true });
    }
  };
  curtain.addEventListener("cancel", event => { event.preventDefault(); if (!navigating) reset(true); });
  addEventListener("pageshow", event => {
    if (!event.persisted) return;
    reset();
    if (noMotion()) return;
    label.textContent = (root.lang === "zh-CN" ? root.dataset.pageNameZh : root.dataset.pageNameEn) || "";
    root.dataset.transitionIncoming = "";
    void reveal();
  });
  addEventListener("page-transition-release", () => reset());
  // Only close the curtain when entering bfcache; keep it covering the old document
  // during forward navigation so the browser does not flash white while swapping pages.
  addEventListener("pagehide", event => {
    if (!event.persisted) return;
    generation++;
    clearTimeout(watchdog);
    if (curtain.open) curtain.close();
  });
  reduced.addEventListener("change", () => { if (reduced.matches && !navigating) reset(true); });
  if (root.hasAttribute("data-transition-incoming") && !noMotion()) void reveal();
  else reset();
}
