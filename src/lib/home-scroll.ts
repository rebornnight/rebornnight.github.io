import type Lenis from "lenis";

/* Free-flowing smooth scroll on desktop without magnetic chapter-edge snapping. */
export function pickScreenStop(position: number, stops: number[], height: number, direction = 0) {
  const reach = Math.min(160, Math.max(90, height * .17));
  const overshoot = Math.min(56, reach * .4);
  return stops
    .map(top => ({ top, delta: top - position }))
    .filter(({ delta }) => Math.abs(delta) > 2 && Math.abs(delta) <= reach)
    .filter(({ delta }) => !direction || delta * direction >= -overshoot)
    .sort((a, b) => Math.abs(a.delta) - Math.abs(b.delta))[0]?.top ?? null;
}

if (typeof window !== 'undefined') {
  const root = document.documentElement;
  const desktop = matchMedia('(min-width: 900px) and (min-height: 620px) and (hover: hover) and (pointer: fine)');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let engine: Lenis | undefined;
  let frame = 0, generation = 0;
  const disabled = () => !desktop.matches || reduced.matches || root.hasAttribute('data-reduced') || new URLSearchParams(location.search).get('motion') === 'reduce';

  function destroy() {
    cancelAnimationFrame(frame);
    frame = 0;
    engine?.destroy();
    engine = undefined;
    root.removeAttribute('data-screen-scroll');
  }

  async function sync() {
    const version = ++generation;
    if (disabled()) return destroy();
    if (engine) return;
    const { default: Lenis } = await import("lenis");
    if (version !== generation || disabled()) return;
    engine = new Lenis({ lerp: .095, anchors: false, smoothWheel: true, syncTouch: false });
    root.setAttribute('data-screen-scroll', 'soft');
    const animate = (time: number) => {
      if (!engine || document.hidden) { frame = 0; return; }
      engine.raf(time);
      frame = requestAnimationFrame(animate);
    };
    if (!document.hidden) frame = requestAnimationFrame(animate);
  }

  document.addEventListener("click", event => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const link = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>("a[href]") : null;
    if (!link || link.target || link.hasAttribute("download") || link.closest("dialog")) return;
    const url = new URL(link.href);
    if (url.origin !== location.origin || url.pathname !== location.pathname || url.search !== location.search || !url.hash) return;
    let target: HTMLElement | null;
    try { target = document.getElementById(decodeURIComponent(url.hash.slice(1))); } catch { return; }
    if (!target) return;
    event.preventDefault();
    if (location.hash !== url.hash) history.pushState(null, "", url.hash);
    if (engine) engine.scrollTo(target);
    else target.scrollIntoView({ behavior: reduced.matches || root.hasAttribute("data-reduced") ? "instant" : "smooth" });
  });

  window.addEventListener('pagehide', () => { generation++; destroy(); });
  window.addEventListener('pageshow', () => { void sync().catch(destroy); });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      cancelAnimationFrame(frame);
      frame = 0;
    } else if (engine && !frame) {
      const animate = (time: number) => {
        if (!engine || document.hidden) { frame = 0; return; }
        engine.raf(time);
        frame = requestAnimationFrame(animate);
      };
      frame = requestAnimationFrame(animate);
    }
  });
  desktop.addEventListener('change', () => { void sync().catch(destroy); });
  reduced.addEventListener('change', () => { void sync().catch(destroy); });
  new MutationObserver(() => { void sync().catch(destroy); }).observe(root, { attributes: true, attributeFilter: ['data-reduced'] });
  void sync().catch(destroy);
}
