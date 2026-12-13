/** The same footer motion, clock and magnetic controls on every page. */
export function initSharedFooter() {
  const footer = document.querySelector<HTMLElement>(".about-contact");
  if (!footer) return;
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const reduced = () => motion.matches || document.documentElement.hasAttribute("data-reduced") || new URLSearchParams(location.search).get("motion") === "reduce";
  const arrow = footer.querySelector<HTMLElement>(".about-contact-arrow");
  const contact = footer.querySelector<HTMLElement>(".about-contact-ball");
  let frame = 0;
  // While the footer is well below the viewport its progress is a constant 0,
  // so skip the per-scroll layout reads; the margin re-arms it before it shows.
  let near = true;
  let settledFar = false;
  if ("IntersectionObserver" in window) {
    new IntersectionObserver(entries => {
      near = entries[entries.length - 1].isIntersecting;
      settledFar = false;
      schedule();
    }, { rootMargin: "300px 0px" }).observe(footer);
  }
  let arrowAngle = "";
  // Mobile browsers show/hide their URL bar as scrolling stops, which changes
  // innerHeight in one jump and made the curve snap. Keep a stable viewport
  // height: only re-measure on width changes (rotation) or large jumps.
  let stableHeight = innerHeight;
  let stableWidth = innerWidth;
  let shownProgress: number | null = null;
  const updateArrowAngle = () => {
    if (!arrow || !contact) return;
    // Measure the unrotated wrapper so aiming does not affect its own origin.
    const origin = arrow.getBoundingClientRect();
    const target = contact.getBoundingClientRect();
    const angle = Math.atan2(target.top + target.height / 2 - origin.top - origin.height / 2, target.left + target.width / 2 - origin.left - origin.width / 2) * 180 / Math.PI;
    const next = `${angle}deg`;
    if (next !== arrowAngle) {
      arrowAngle = next;
      arrow.style.setProperty("--contact-arrow-angle", next);
    }
  };
  const render = () => {
    frame = 0;
    if (!near) { if (settledFar) return; settledFar = true; }
    const bounds = footer.getBoundingClientRect();
    const target = Math.max(0, Math.min(1, (stableHeight - bounds.top) / Math.min(stableHeight, bounds.height)));
    // Ease the shown progress toward the target so any remaining viewport
    // jump (URL bar, overscroll settle) glides instead of snapping.
    if (shownProgress === null || reduced()) shownProgress = target;
    else shownProgress += (target - shownProgress) * 0.2;
    if (Math.abs(target - shownProgress) < 0.0005) shownProgress = target;
    else schedule();
    const progress = shownProgress;
    footer.style.setProperty("--about-curve-scale", String(reduced() ? 0 : (1 - progress)));
    footer.style.setProperty("--about-footer-drift", `${reduced() ? 0 : (1 - progress) * -65}px`);
    document.body.classList.toggle("about-dark-footer", bounds.top < stableHeight - 40);
  };
  function schedule() { if (!frame) frame = requestAnimationFrame(render); }
  addEventListener("scroll", schedule, { passive: true });
  addEventListener("resize", () => {
    if (innerWidth !== stableWidth || Math.abs(innerHeight - stableHeight) > 160) {
      stableWidth = innerWidth;
      stableHeight = innerHeight;
    }
    settledFar = false; updateArrowAngle(); schedule();
  });
  addEventListener("pageshow", () => { updateArrowAngle(); schedule(); });
  motion.addEventListener("change", schedule);
  if ("ResizeObserver" in window) {
    const observer = new ResizeObserver(() => { updateArrowAngle(); schedule(); });
    observer.observe(footer);
    if (arrow?.parentElement) observer.observe(arrow.parentElement);
  }
  updateArrowAngle();
  render();
  const clock = footer.querySelector<HTMLElement>("[data-about-time]");
  const formatter = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Shanghai", hour: "2-digit", minute: "2-digit", hour12: false });
  const tick = () => { const now = new Date(); if (clock) { clock.textContent = formatter.format(now); clock.setAttribute("datetime", now.toISOString()); } };
  tick();
  const timer = setInterval(tick, 30000);
  addEventListener("pagehide", () => clearInterval(timer), { once: true });
  // Reference behavior: an anchored circle grows near the pointer instead of translating.
  if (contact) {
    let feedbackFrame = 0;
    let pointer: { x: number; y: number } | null = null;
    const reset = () => {
      cancelAnimationFrame(feedbackFrame); feedbackFrame = 0; pointer = null;
      contact.style.removeProperty("--contact-scale");
    };
    const paint = () => {
      feedbackFrame = 0;
      if (!pointer || reduced()) return reset();
      const rail = contact.parentElement!.getBoundingClientRect();
      const x = rail.left + contact.offsetLeft + contact.offsetWidth / 2;
      const y = rail.top + rail.height / 2;
      const distance = Math.hypot(pointer.x - x, pointer.y - y);
      const radius = contact.offsetWidth / 2;
      const near = Math.max(0, Math.min(1, 1 - (distance - radius) / 110));
      contact.style.setProperty("--contact-scale", (1 + .07 * near * near * (3 - 2 * near)).toFixed(4));
    };
    footer.addEventListener("pointermove", event => {
      if (reduced() || event.pointerType !== "mouse" || !matchMedia("(hover:hover) and (pointer:fine)").matches) return;
      pointer = { x: event.clientX, y: event.clientY };
      if (!feedbackFrame) feedbackFrame = requestAnimationFrame(paint);
    }, { passive: true });
    footer.addEventListener("pointerleave", reset);
    addEventListener("scroll", reset, { passive: true });
    addEventListener("pagehide", reset);
    motion.addEventListener("change", reset);
  }
}
