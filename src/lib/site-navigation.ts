const navigation = document.querySelector<HTMLElement>("[data-site-navigation]");
const menu = document.querySelector<HTMLDialogElement>("#site-menu");
if (navigation && menu) {
  const toggle = navigation.querySelector<HTMLButtonElement>(".site-menu-toggle")!;
  const wordToggle = navigation.querySelector<HTMLButtonElement>(".site-menu-word");
  const triggers = [toggle, wordToggle].filter((el): el is HTMLButtonElement => Boolean(el));
  const links = navigation.querySelector<HTMLElement>(".site-nav-links")!;
  const identity = navigation.querySelector<HTMLElement>(".site-identity")!;
  const closeButton = menu.querySelector<HTMLButtonElement>(".site-menu-close")!;
  const panel = menu.querySelector<HTMLElement>(".site-menu-panel")!;
  const home = navigation.classList.contains("is-home");
  const journey = home ? document.querySelector<HTMLElement>("[data-journey]") : null;
  const stage = home ? document.querySelector<HTMLElement>("[data-stage]") : null;
  const mobile = matchMedia("(max-width: 600px)");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const footer = document.querySelector<HTMLElement>(".home-footer, .about-contact, .site-footer");
  let previousOverflow = "";
  let previousGutter = "";
  let scheduled = false;
  let closing = false;
  let openingFrame = 0;
  let destination: HTMLElement | null = null;
  let activeTrigger: HTMLButtonElement = toggle;

  const smooth = (n: number) => {
    const t = Math.min(1, Math.max(0, n));
    return t * t * (3 - 2 * t);
  };
  const range = (n: number, a: number, b: number) => smooth((n - a) / (b - a));
  const isReducedMotion = () =>
    reduced.matches ||
    document.documentElement.hasAttribute("data-reduced") ||
    new URLSearchParams(location.search).get("motion") === "reduce";

  // The footer can only reach the header (top < 65) once it is on screen, so
  // read its position only while it is near the viewport.
  let footerNear = true;
  if (footer && "IntersectionObserver" in window) {
    new IntersectionObserver(entries => {
      footerNear = entries[entries.length - 1].isIntersecting;
      schedule();
    }, { rootMargin: "300px 0px" }).observe(footer);
  }
  const render = () => {
    scheduled = false;
    const isMobile = mobile.matches;
    const noMotion = isReducedMotion();
    let condensed = false;

    if (home && journey && stage && !noMotion) {
      const travel = journey.offsetHeight - stage.offsetHeight;
      const stageHeight = stage.offsetHeight || innerHeight;
      const progress = travel > 0 ? Math.min(1, Math.max(0, -journey.getBoundingClientRect().top / travel)) : 0;
      // Match the first hero word ("Proof") exit curve so "• Menu" / top links glide in lockstep.
      const leave = range(progress, 0.025, 0.4);
      const offsetY = -leave * stageHeight * 0.3;
      const alpha = String(1 - leave);
      if (wordToggle) {
        wordToggle.style.transform = `translate3d(0, ${offsetY.toFixed(2)}px, 0)`;
        wordToggle.style.opacity = alpha;
      }
      links.style.transform = `translate3d(0, ${offsetY.toFixed(2)}px, 0)`;
      links.style.opacity = alpha;
      // Reveal the floating circular button right as the globe arc starts rising into view.
      condensed = progress >= 0.38;
    } else {
      if (wordToggle) {
        wordToggle.style.transform = "";
        wordToggle.style.opacity = "";
      }
      links.style.transform = "";
      links.style.opacity = "";
      const threshold = isMobile ? Math.max(240, Math.round(innerHeight * 0.34)) : 180;
      condensed = scrollY > threshold;
    }

    navigation.classList.toggle("is-condensed", condensed);
    navigation.classList.toggle("is-dark", !!footer && footerNear && footer.getBoundingClientRect().top < 65);
    links.inert = condensed || isMobile;
    toggle.inert = !condensed;
    if (wordToggle) wordToggle.inert = condensed || !isMobile;
    identity.inert = condensed && !home;
  };
  function schedule() { if (!scheduled) { scheduled = true; requestAnimationFrame(render); } }
  addEventListener("scroll", schedule, { passive: true });
  addEventListener("resize", schedule);
  addEventListener("pageshow", schedule);
  mobile.addEventListener("change", schedule);
  reduced.addEventListener("change", schedule);
  render();

  const openMenu = (trigger: HTMLButtonElement) => {
    if (menu.open) return;
    activeTrigger = trigger;
    menu.dataset.origin = trigger === wordToggle ? "word" : "toggle";
    previousOverflow = document.body.style.overflow;
    previousGutter = document.documentElement.style.scrollbarGutter;
    // Retain the scrollbar's space while the modal locks background scrolling.
    document.documentElement.style.scrollbarGutter = "stable";
    document.body.style.overflow = "hidden";
    // Autofocus must target a stationary onscreen control, not the translated panel.
    closeButton.autofocus = true;
    menu.showModal();
    triggers.forEach(button => button.setAttribute("aria-expanded", "true"));
    closeButton.focus({ preventScroll: true });
    // Resolve the closed geometry before transitioning to the visible state.
    panel.getBoundingClientRect();
    openingFrame = requestAnimationFrame(() => menu.classList.add("is-visible"));
  };

  triggers.forEach(button => {
    button.addEventListener("click", () => openMenu(button));
  });

  const closeMenu = async (afterClose?: () => void) => {
    if (!menu.open || closing) return;
    closing = true;
    cancelAnimationFrame(openingFrame);
    menu.classList.remove("is-visible");
    panel.getBoundingClientRect();
    // Keep the modal (and its focus trap) mounted until ALL exit layers finish.
    // CSS transitions reverse naturally if closed during the entry animation.
    if (!isReducedMotion()) {
      await Promise.allSettled(menu.getAnimations({ subtree: true }).map(animation => animation.finished));
    }
    menu.close();
    closing = false;
    afterClose?.();
  };
  closeButton.addEventListener("click", () => { void closeMenu(); });
  menu.addEventListener("cancel", event => {
    event.preventDefault();
    void closeMenu();
  });
  menu.addEventListener("click", event => {
    const target = event.target instanceof Element ? event.target : null;
    const link = target?.closest<HTMLAnchorElement>("a");
    if (link) {
      const href = link.getAttribute("href") ?? "";
      const normalNavigation = !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey && link.target !== "_blank";
      if (normalNavigation) {
        event.preventDefault();
        destination = href.startsWith("#") ? document.getElementById(href.slice(1)) : null;
        void closeMenu(() => location.assign(href));
      }
    } else if (target?.hasAttribute("data-menu-dismiss")) {
      void closeMenu();
    }
  });
  menu.addEventListener("close", () => {
    cancelAnimationFrame(openingFrame);
    menu.classList.remove("is-visible");
    delete menu.dataset.origin;
    document.body.style.overflow = previousOverflow;
    document.documentElement.style.scrollbarGutter = previousGutter;
    triggers.forEach(button => button.setAttribute("aria-expanded", "false"));
    if (destination) {
      destination.setAttribute("tabindex", "-1");
      destination.focus({ preventScroll: true });
      destination = null;
    } else {
      const returnTarget = !activeTrigger.inert ? activeTrigger : (wordToggle && !wordToggle.inert ? wordToggle : toggle);
      returnTarget.focus({ preventScroll: true });
    }
  });
}
