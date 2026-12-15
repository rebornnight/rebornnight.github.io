const journey = document.querySelector<HTMLElement>("[data-journey]");
const opening = document.querySelector<HTMLElement>("[data-opening]");
const marqueeTrack = document.querySelector<HTMLElement>("[data-marquee-track]");

if (journey && opening) {
  const motionPreference = window.matchMedia("(prefers-reduced-motion: reduce)");
  const isReducedMotion = () =>
    motionPreference.matches ||
    document.documentElement.hasAttribute("data-reduced") ||
    new URLSearchParams(location.search).get("motion") === "reduce";

  // GPU-composited marquee via Web Animations API (120Hz native refresh rate)
  // with seamless direction reversal whenever scroll direction flips.
  const MARQUEE_DURATION = 30000;
  const MARQUEE_BASE_CYCLE = MARQUEE_DURATION * 1000;
  let marqueeAnim: Animation | null = null;
  let marqueeDir: 1 | -1 = 1;
  let lastScrollDir: -1 | 0 | 1 = 0;
  let prevScrollY = window.scrollY;
  let lastTouchY: number | null = null;
  let visible = true;

  const syncPlayback = () => {
    const offscreen = !visible || document.hidden;
    opening.classList.toggle("is-offscreen", offscreen);
    if (!marqueeAnim) return;
    const shouldPlay = !offscreen && !isReducedMotion();
    if (shouldPlay && marqueeAnim.playState !== "running") marqueeAnim.play();
    else if (!shouldPlay && marqueeAnim.playState === "running") marqueeAnim.pause();
  };

  const initMarquee = () => {
    marqueeAnim?.cancel();
    marqueeAnim = null;
    if (!marqueeTrack) return;
    if (isReducedMotion()) {
      marqueeTrack.style.animation = "";
      return;
    }
    marqueeTrack.style.animation = "none";
    marqueeAnim = marqueeTrack.animate(
      [{ transform: "translate3d(0, 0, 0)" }, { transform: "translate3d(-50%, 0, 0)" }],
      { duration: MARQUEE_DURATION, iterations: Infinity, easing: "linear" }
    );
    marqueeAnim.currentTime = MARQUEE_BASE_CYCLE;
    marqueeAnim.playbackRate = marqueeDir;
    syncPlayback();
  };

  const setMarqueeDirection = (nextDir: 1 | -1) => {
    if (nextDir === marqueeDir) return;
    marqueeDir = nextDir;
    if (!marqueeAnim) return;
    const ct = Number(marqueeAnim.currentTime) || 0;
    const phase = ((ct % MARQUEE_DURATION) + MARQUEE_DURATION) % MARQUEE_DURATION;
    marqueeAnim.currentTime = MARQUEE_BASE_CYCLE + phase;
    marqueeAnim.playbackRate = marqueeDir;
  };

  const onScrollDirection = (delta: number) => {
    if (Math.abs(delta) < 2) return;
    const scrollDir: 1 | -1 = delta > 0 ? 1 : -1;
    if (scrollDir === lastScrollDir) return;
    lastScrollDir = scrollDir;
    setMarqueeDirection(marqueeDir === 1 ? -1 : 1);
  };

  window.addEventListener("scroll", () => {
    const sy = window.scrollY;
    onScrollDirection(sy - prevScrollY);
    prevScrollY = sy;
  }, { passive: true });

  window.addEventListener("wheel", event => {
    if (Math.abs(event.deltaY) > Math.abs(event.deltaX)) onScrollDirection(event.deltaY);
  }, { passive: true });

  window.addEventListener("touchstart", event => {
    if (event.touches.length) lastTouchY = event.touches[0].clientY;
  }, { passive: true });

  window.addEventListener("touchmove", event => {
    if (event.touches.length && lastTouchY !== null) {
      const y = event.touches[0].clientY;
      onScrollDirection(lastTouchY - y);
      lastTouchY = y;
    }
  }, { passive: true });

  if ("IntersectionObserver" in window) {
    new IntersectionObserver(entries => {
      visible = entries[entries.length - 1].isIntersecting;
      syncPlayback();
    }, { rootMargin: "120px 0px" }).observe(journey);
  }

  document.addEventListener("visibilitychange", syncPlayback);
  motionPreference.addEventListener("change", initMarquee);
  new MutationObserver(initMarquee).observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["data-reduced"]
  });

  document.documentElement.classList.add("motion-ready");
  initMarquee();
}
