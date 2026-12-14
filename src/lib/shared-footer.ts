export function initSharedFooter() {
  const footer = document.querySelector<HTMLElement>(".about-contact");
  if (!footer) return;
  const arrow = footer.querySelector<HTMLElement>(".about-contact-arrow");
  const contact = footer.querySelector<HTMLElement>(".about-contact-ball");
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const reduced = () => motion.matches || document.documentElement.hasAttribute("data-reduced");
  let frame = 0;
  let near = true;
  let settledFar = false;
  let isDarkFooter = false;
  if ("IntersectionObserver" in window) {
    new IntersectionObserver(entries => {
      near = entries[entries.length - 1].isIntersecting;
      if (near) settledFar = false;
      schedule();
    }, { rootMargin: "300px 0px" }).observe(footer);
  }
  let arrowAngle = "";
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
    const progress = Math.max(0, Math.min(1, (innerHeight - bounds.top) / Math.min(innerHeight, bounds.height)));
    footer.style.setProperty("--about-curve-scale", String(reduced() ? 0 : (1 - progress)));
    footer.style.setProperty("--about-footer-drift", `${reduced() ? 0 : (1 - progress) * -65}px`);
    const nextDark = bounds.top < innerHeight - 40;
    if (nextDark !== isDarkFooter) {
      isDarkFooter = nextDark;
      document.body.classList.toggle("about-dark-footer", nextDark);
    }
  };
  function schedule() { if (!frame) frame = requestAnimationFrame(render); }
  addEventListener("scroll", schedule, { passive: true });
  addEventListener("resize", () => { settledFar = false; updateArrowAngle(); schedule(); });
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
  const tick = () => { if (clock && !document.hidden) clock.textContent = formatter.format(new Date()); };
  tick();
  setInterval(tick, 1000);
}
