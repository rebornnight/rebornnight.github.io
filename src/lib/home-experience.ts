import { globeLocations } from "../config/globe-locations";
import { createOriginalHeroField } from "./original-hero-field";
import { projectGlobe, unprojectGlobe, INITIAL_TILT, createGlobeProjection, prepareGlobePolygons, coastStep } from "./globe-projection";
import { geoPath } from "d3-geo";
import type { Polygon, MultiPolygon, MultiLineString } from "geojson";
type GeoFeature = { geometry: Polygon | MultiPolygon };
const journey = document.querySelector<HTMLElement>("[data-journey]")!;
const stage = document.querySelector<HTMLElement>("[data-stage]")!;
const hero = journey.querySelector<HTMLElement>("[data-hero]")!;
const heroMeta = hero.querySelector<HTMLElement>(".hero-meta")!;
const heroClock = hero.querySelector<HTMLElement>("[data-hero-clock]")!;
const brand = document.querySelector<HTMLElement>(".brand")!;
const brandAvatar = brand?.querySelector<HTMLElement>(".brand-avatar") ?? null;
const brandName = brand?.querySelector<HTMLElement>(".brand-name") ?? null;
const heroField = createOriginalHeroField(hero, journey.querySelector<HTMLCanvasElement>("[data-field]")!);
const earth = journey.querySelector<HTMLCanvasElement>("[data-earth]")!;
const globeInput = journey.querySelector<HTMLElement>("[data-globe-input]")!;
const copy = journey.querySelector<HTMLElement>("[data-world-copy]")!;
const titleEn = copy.querySelector<HTMLElement>(".world-title-en")!;
const titleZh = copy.querySelector<HTMLElement>(".world-title-zh")!;
const worldTime = copy.querySelector<HTMLElement>(".world-time")!;
const worldIntro = copy.querySelector<HTMLElement>("[data-world-intro]")!;
const readout = journey.querySelector<HTMLElement>("[data-readout]")!;
const hoverLat = readout.querySelector<HTMLElement>("[data-hover-lat]")!;
const hoverLon = readout.querySelector<HTMLElement>("[data-hover-lon]")!;
const mapStatus = journey.querySelector<HTMLElement>("[data-map-status]")!;
const pins = [...journey.querySelectorAll<HTMLButtonElement>("[data-pin]")];
const locationButtons = [...journey.querySelectorAll<HTMLButtonElement>("[data-location]")];
const gallery = journey.querySelector<HTMLElement>("[data-gallery]")!;
const galleryClose = gallery.querySelector<HTMLButtonElement>("[data-gallery-close]")!;
const galleryEnglish = gallery.querySelector<HTMLElement>("[data-gallery-english]")!;
const galleryTitle = gallery.querySelector<HTMLElement>("[data-gallery-title]")!;
const photoDeck = gallery.querySelector<HTMLElement>("[data-photo-deck]")!;
const photoFront = gallery.querySelector<HTMLElement>("[data-photo-front]")!;
const photoBackOne = gallery.querySelector<HTMLElement>(".photo-back.back-one")!;
const photoBackTwo = gallery.querySelector<HTMLElement>(".photo-back.back-two")!;
const galleryImage = gallery.querySelector<HTMLImageElement>("[data-gallery-image]")!;
const photoPlaceholder = gallery.querySelector<HTMLElement>("[data-photo-placeholder]")!;
const photoCity = gallery.querySelector<HTMLElement>("[data-photo-city]")!;
const placeCoordinates = gallery.querySelector<HTMLElement>("[data-place-coordinates]")!;
const photoCount = gallery.querySelector<HTMLElement>("[data-photo-count]")!;
const photoPrev = gallery.querySelector<HTMLButtonElement>("[data-photo-prev]")!;
const photoNext = gallery.querySelector<HTMLButtonElement>("[data-photo-next]")!;
const globe = earth.getContext("2d")!;
const words = [...hero.querySelectorAll<HTMLElement>(".hero-word")];
const motion = matchMedia("(prefers-reduced-motion: reduce)");
const compactRendering = matchMedia("(max-width: 767px), (pointer: coarse)");
const wordSpec = [
  {x:22, y:18, s:1.25, o:1, r:0, z:1}, {x:52, y:32, s:1.15, o:1, r:0, z:1}, {x:19, y:56, s:1.22, o:1, r:0, z:1},
  {x:72, y:68, s:1.18, o:1, r:0, z:1}, {x:28, y:82, s:1.2, o:1, r:0, z:1}
];
const clamp = (v: number, min = 0, max = 1) => Math.max(min, Math.min(max, v));
const range = (v: number, start: number, end: number) => clamp((v - start) / (end - start));
const smooth = (t: number) => t * t * (3 - 2 * t);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
let galleryAnimation: Animation | null = null, galleryGeneration = 0;
let returnFocus: HTMLElement | null = null;
let pinPositions: {x:number;y:number;z:number}[] = [];
let land: MultiPolygon | null = null;
let coarseLand: MultiPolygon | null = null;
const mapProjection = createGlobeProjection();
const mapPath = geoPath(mapProjection, globe);
const gridBatches: { geometry: MultiLineString; alpha: number }[] = [];
const coarseGridBatches: { geometry: MultiLineString; alpha: number }[] = [];
{
  const byAlpha = new Map<number, number[][][]>();
  const coarseByAlpha = new Map<number, number[][][]>();
  const addLine = (target: Map<number, number[][][]>, coords: number[][], alpha: number) => {
    let list = target.get(alpha);
    if (!list) { list = []; target.set(alpha, list); }
    list.push(coords);
  };
  for (let lat = -75; lat <= 75; lat += 15) {
    const coords: number[][] = [];
    for (let lon = -180; lon <= 180; lon += 5) coords.push([lon, lat]);
    addLine(byAlpha, coords, lat === 0 ? .75 : .45);
    if (lat % 30 === 0) {
      const coarseCoords: number[][] = [];
      for (let lon = -180; lon <= 180; lon += 10) coarseCoords.push([lon, lat]);
      addLine(coarseByAlpha, coarseCoords, lat === 0 ? .75 : .45);
    }
  }
  for (let lon = -180; lon < 180; lon += 15) {
    const coords: number[][] = [];
    for (let lat = -90; lat <= 90; lat += 5) coords.push([lon, lat]);
    addLine(byAlpha, coords, lon % 45 === 0 ? .7 : .4);
    if (lon % 30 === 0) {
      const coarseCoords: number[][] = [];
      for (let lat = -90; lat <= 90; lat += 10) coarseCoords.push([lon, lat]);
      addLine(coarseByAlpha, coarseCoords, lon % 45 === 0 ? .7 : .4);
    }
  }
  byAlpha.forEach((coordinates, alpha) => {
    gridBatches.push({ geometry: { type: "MultiLineString", coordinates }, alpha });
  });
  coarseByAlpha.forEach((coordinates, alpha) => {
    coarseGridBatches.push({ geometry: { type: "MultiLineString", coordinates }, alpha });
  });
}
let raf = 0, previous = 0, dirty = true, visible = true;
let sceneDirty = true;
let globeCleared = false;
let lastGlobeKey = "";
let cachedEarthRect: DOMRect | null = null;
let lastPaint = -Infinity;
let lastGeometry = "";
const copyControls = [...copy.querySelectorAll<HTMLElement>("a,button")];
let lastCopyPointer = "";
const pinShown = pins.map(() => null as boolean | null);
const pinCoords = pins.map(() => ({ x: NaN, y: NaN }));
let lastBrandNameText = "";
let lastBrandAvatarHidden: boolean | null = null;
let lastBrandNameHidden: boolean | null = null;
let lastBrandTransform = "";
let lastHeroMetaHidden: boolean | null = null;
let lastHeroClockHidden: boolean | null = null;
let lastHeroTransform = "";
let lastEarthTransform = "";
let lastCopyTransform = "";
let lastCopyOpacity = "";
let lastReadoutOpacity = "";
let lastReadoutTransform = "";
let lastTitleEnTransform = "";
let lastTitleZhTransform = "";
let lastWorldTimeTransform = "";
let lastWorldIntroTransform = "";


function resize() {
  const nextWidth = Math.max(1, Math.round(journey.clientWidth || innerWidth));
  const nextHeight = Math.max(1, Math.round(stage.clientHeight || innerHeight));
  const nextTop = journey.offsetTop;
  const nextRatio = Math.min(devicePixelRatio || 1, compactRendering.matches ? 1.25 : 1.5);
  const geometry = `${nextWidth}x${nextHeight}@${nextTop}:${nextRatio}`;
  if (geometry === lastGeometry) return;
  lastGeometry = geometry;
  width = nextWidth; canvasTop = nextTop; height = nextHeight; ratio = nextRatio;
  sceneDirty = true;
  cachedEarthRect = null;
  globeCleared = false;
  lastGlobeKey = "";
  for (const canvas of [earth]) {
    canvas.width = Math.round(width * ratio); canvas.height = Math.round(height * ratio);
    canvas.getContext("2d")?.setTransform(ratio, 0, 0, ratio, 0, 0);
  }
  heroField.measure();
  lastBrandNameText = "";
  lastBrandAvatarHidden = null;
  lastBrandNameHidden = null;
  lastBrandTransform = "";
  lastHeroMetaHidden = null;
  lastHeroClockHidden = null;
  lastHeroTransform = "";
  lastEarthTransform = "";
  lastCopyTransform = "";
  lastCopyOpacity = "";
  lastReadoutOpacity = "";
  lastReadoutTransform = "";
  lastTitleEnTransform = "";
  lastTitleZhTransform = "";
  lastWorldTimeTransform = "";
  lastWorldIntroTransform = "";
  dirty = true;
}
let width = 1440, height = 900, canvasTop = 0, ratio = Math.min(devicePixelRatio || 1, 1.5);

function globeGeometry() {
  const enter = smooth(clamp(journeyProgress / .48));
  const compact = width < 900;
  const r = Math.min(width * (compact ? .42 : .245), height * (compact ? .36 : .43), compact ? 230 : 370);
  const x = compact ? width * .5 : width * (1 - .285);
  const y = compact ? height * (.49 + (1 - enter) * .12) : height * .52;
  return {r, x, y, enter};
}

function drawGlobe() {
  if (!globe) return;
  const {r, x: cx, y: cy, enter} = globeGeometry();
  const useCoarse = compactRendering.matches && (drag || enter < .995);
  const activeLand = useCoarse && coarseLand ? coarseLand : land;
  const activeGrid = useCoarse ? coarseGridBatches : gridBatches;
  const enterAlpha = range(enter, 0, .25);
  const lonQuantized = longitude.toFixed(2);
  const tiltQuantized = tilt.toFixed(4);
  const alphaQuantized = enterAlpha.toFixed(3);
  const globeKey = `${cx.toFixed(1)}:${cy.toFixed(1)}:${r.toFixed(1)}:${enter.toFixed(4)}:${lonQuantized}:${tiltQuantized}:${alphaQuantized}:${useCoarse ? 1 : 0}:${activeLand ? 1 : 0}`;
  if (enter === 0) {
    if (!globeCleared) {
      globe.clearRect(0, 0, width, height);
      globeCleared = true;
      lastGlobeKey = "";
      for (let i = 0; i < pins.length; i += 1) {
        if (pinShown[i] !== false) {
          pinShown[i] = false;
          pins[i].style.visibility = "hidden";
          pins[i].style.pointerEvents = "none";
          pins[i].tabIndex = -1;
        }
      }
    }
    return;
  }
  if (globeKey === lastGlobeKey) return;
  lastGlobeKey = globeKey;
  globeCleared = false;
  globe.clearRect(0, 0, width, height);
  const project = (lat: number, lon: number) => {
    const p = projectGlobe(lat, lon, longitude, tilt);
    return {x:cx + p.x * r, y:cy - p.y * r, z:p.z};
  };
  globe.save();
  globe.globalAlpha = enterAlpha;
  globe.beginPath(); globe.arc(cx, cy, r, 0, Math.PI * 2); globe.fillStyle = "#fdfdfd"; globe.fill();
  globe.clip();
  mapProjection.rotate([longitude, -tilt * 180 / Math.PI, 0]).scale(r).translate([cx, cy]);
  if (activeLand) {
    globe.fillStyle = "#dddddd"; globe.strokeStyle = "#909090"; globe.lineWidth = .8;
    globe.beginPath(); mapPath(activeLand); globe.fill(); globe.stroke();
  }
  globe.lineWidth = 1; globe.strokeStyle = "#909090";
  for (let i = 0; i < activeGrid.length; i += 1) {
    const batch = activeGrid[i];
    globe.globalAlpha = enterAlpha * batch.alpha;
    globe.beginPath(); mapPath(batch.geometry); globe.stroke();
  }
  globe.restore();
  globe.save();
  globe.globalAlpha = enterAlpha;
  globe.strokeStyle = "#909090"; globe.lineWidth = 1;
  globe.beginPath(); globe.arc(cx, cy, r, 0, Math.PI * 2); globe.stroke();
  const tick = Math.max(10, Math.min(18, r * .065)), pad = Math.max(10, Math.min(18, r * .06));
  const trX = cx + r + pad, trY = cy - r - pad, blX = cx - r - pad, blY = cy + r + pad;
  globe.strokeStyle = "rgba(15, 15, 15, .28)";
  globe.beginPath();
  globe.moveTo(trX - tick, trY); globe.lineTo(trX, trY); globe.lineTo(trX, trY + tick);
  globe.moveTo(blX + tick, blY); globe.lineTo(blX, blY); globe.lineTo(blX, blY - tick);
  globe.stroke(); globe.restore();
  pinPositions = globeLocations.map((place, i) => {
    const p = project(place.lat, place.lon);
    const target = p;
    const shown = enter > .97 && p.z >= 0;
    if (shown && (Number.isNaN(pinCoords[i].x) || Math.abs(pinCoords[i].x - target.x) >= .1 || Math.abs(pinCoords[i].y - target.y) >= .1)) {
      pinCoords[i].x = target.x;
      pinCoords[i].y = target.y;
      pins[i].style.left = `${target.x.toFixed(1)}px`;
      pins[i].style.top = `${target.y.toFixed(1)}px`;
    }
    if (pinShown[i] !== shown) {
      pinShown[i] = shown;
      pins[i].style.visibility=shown ? "visible" : "hidden";
      pins[i].style.pointerEvents=shown ? "auto" : "none";
      pins[i].tabIndex=shown ? 0 : -1;
    }
    return p;
  });
}

let journeyProgress = 0, longitude = -105, tilt = INITIAL_TILT, velocity = 0, drag = false, lastX = 0, lastY = 0;
let focusTarget: {lon:number;lat:number} | null = null;
let selectedPlace = -1, selectedPhoto = 0, hover: {lat:number;lon:number} | null = null;

function setStyleIfChanged(el: HTMLElement | null, prop: "transform" | "opacity", next: string, prev: string) {
  if (!el || next === prev) return next;
  el.style[prop] = next;
  return next;
}

function updateScene() {
  const exit = smooth(clamp(journeyProgress / .48));
  const worldProgress = smooth(range(journeyProgress, .18, .62));
  const stageTop = clamp(canvasTop - scrollY, -height, innerHeight);
  const heroShift = -exit * height * .45;
  const heroTransform = `translate3d(0, ${heroShift.toFixed(1)}px, 0)`;
  lastHeroTransform = setStyleIfChanged(hero, "transform", heroTransform, lastHeroTransform);
  const heroMetaHidden = exit > .65;
  if (lastHeroMetaHidden !== heroMetaHidden) {
    lastHeroMetaHidden = heroMetaHidden;
    heroMeta.style.visibility = heroMetaHidden ? "hidden" : "";
  }
  const heroClockHidden = exit > .82;
  if (lastHeroClockHidden !== heroClockHidden) {
    lastHeroClockHidden = heroClockHidden;
    heroClock.style.visibility = heroClockHidden ? "hidden" : "";
  }
  if (brand) {
    const avatarScale = mix(1, .84, exit);
    const avatarShift = -exit * 14;
    const avatarTransform = `translate3d(0, ${avatarShift.toFixed(1)}px, 0) scale(${avatarScale.toFixed(3)})`;
    if (brandAvatar) {
      lastBrandTransform = setStyleIfChanged(brandAvatar, "transform", avatarTransform, lastBrandTransform);
    }
    const avatarHidden = exit > .92;
    if (lastBrandAvatarHidden !== avatarHidden) {
      lastBrandAvatarHidden = avatarHidden;
      if (brandAvatar) brandAvatar.style.visibility = avatarHidden ? "hidden" : "";
    }
    const nameText = exit > .5 ? "rebornnight." : "";
    if (brandName && lastBrandNameText !== nameText) {
      lastBrandNameText = nameText;
      brandName.textContent = nameText;
    }
    const nameHidden = exit <= .5;
    if (lastBrandNameHidden !== nameHidden) {
      lastBrandNameHidden = nameHidden;
      if (brandName) brandName.style.visibility = nameHidden ? "hidden" : "";
    }
  }
  const wordSpread = width < 900 ? .45 : 1;
  words.forEach((word, i) => {
    const s = wordSpec[i];
    if (!s) return;
    const p = smooth(range(journeyProgress, .03 + i * .035, .42 + i * .035));
    const dx = (s.x - 50) * wordSpread * p * 1.1;
    const dy = (s.y - 50) * p * .9 - exit * height * .55;
    const sc = mix(1, s.s, p) * mix(1, .86, exit);
    const op = (1 - smooth(range(journeyProgress, .28 + i * .03, .5 + i * .03))) * (1 - range(exit, .55, .95));
    const nextTransform = `translate3d(${dx.toFixed(1)}%, ${dy.toFixed(1)}px, 0) scale(${sc.toFixed(3)}) rotate(${(s.r * p).toFixed(1)}deg)`;
    const nextOpacity = clamp(op).toFixed(3);
    if (word.dataset.lastTransform !== nextTransform) {
      word.dataset.lastTransform = nextTransform;
      word.style.transform = nextTransform;
    }
    if (word.dataset.lastOpacity !== nextOpacity) {
      word.dataset.lastOpacity = nextOpacity;
      word.style.opacity = nextOpacity;
    }
    const zIndex = String(p > .25 ? 24 : s.z);
    if (word.dataset.lastZ !== zIndex) {
      word.dataset.lastZ = zIndex;
      word.style.zIndex = zIndex;
    }
  });
  const earthTransform = `translate3d(0, ${stageTop.toFixed(1)}px, 0)`;
  lastEarthTransform = setStyleIfChanged(earth, "transform", earthTransform, lastEarthTransform);
  const copyShift = (1 - worldProgress) * 44 + stageTop;
  const copyTransform = `translate3d(0, ${copyShift.toFixed(1)}px, 0)`;
  lastCopyTransform = setStyleIfChanged(copy, "transform", copyTransform, lastCopyTransform);
  const copyOpacity = clamp(worldProgress * 1.25).toFixed(3);
  lastCopyOpacity = setStyleIfChanged(copy, "opacity", copyOpacity, lastCopyOpacity);
  const copyPointer = worldProgress > .25 ? "auto" : "none";
  if (copyPointer !== lastCopyPointer) {
    lastCopyPointer = copyPointer;
    copyControls.forEach((control) => { control.style.pointerEvents = copyPointer; });
  }
  const readoutOpacity = clamp(range(journeyProgress, .36, .62)).toFixed(3);
  lastReadoutOpacity = setStyleIfChanged(readout, "opacity", readoutOpacity, lastReadoutOpacity);
  const readoutTransform = `translate3d(0, ${stageTop.toFixed(1)}px, 0)`;
  lastReadoutTransform = setStyleIfChanged(readout, "transform", readoutTransform, lastReadoutTransform);
  const titleEnTransform = `translate3d(${((1 - worldProgress) * -28).toFixed(1)}px, 0, 0)`;
  lastTitleEnTransform = setStyleIfChanged(titleEn, "transform", titleEnTransform, lastTitleEnTransform);
  const titleZhTransform = `translate3d(${((1 - worldProgress) * 28).toFixed(1)}px, 0, 0)`;
  lastTitleZhTransform = setStyleIfChanged(titleZh, "transform", titleZhTransform, lastTitleZhTransform);
  const worldTimeTransform = `translate3d(0, ${((1 - worldProgress) * 18).toFixed(1)}px, 0)`;
  lastWorldTimeTransform = setStyleIfChanged(worldTime, "transform", worldTimeTransform, lastWorldTimeTransform);
  const worldIntroTransform = `translate3d(0, ${((1 - worldProgress) * 26).toFixed(1)}px, 0)`;
  lastWorldIntroTransform = setStyleIfChanged(worldIntro, "transform", worldIntroTransform, lastWorldIntroTransform);
}

function measureProgress() {
  const maxScroll = Math.max(1, journey.offsetHeight - innerHeight);
  const next = clamp((scrollY - canvasTop) / maxScroll);
  if (Math.abs(next - journeyProgress) > 1e-4) { journeyProgress = next; dirty = true; sceneDirty = true; }
  else if (Math.abs(canvasTop - scrollY) <= innerHeight) { sceneDirty = true; dirty = true; }
}

function step(elapsed: number) {
  const dt = elapsed / 16.667;
  let moved = false;
  if (focusTarget) {
    const dLon = ((focusTarget.lon - longitude + 540) % 360) - 180;
    const dLat = focusTarget.lat - tilt;
    longitude += dLon * Math.min(1, .12 * dt);
    tilt = clamp(tilt + dLat * Math.min(1, .12 * dt), -1.1, 1.1);
    velocity = 0; moved = true;
    if (Math.abs(dLon) < .08 && Math.abs(dLat) < .002) { longitude = focusTarget.lon; tilt = focusTarget.lat; focusTarget = null; }
  } else if (!drag) {
    if (Math.abs(velocity) > .004) { longitude += velocity * dt; velocity *= Math.pow(.94, dt); moved = true; }
    else if (velocity) { velocity = 0; }
    if (!motion.matches && journeyProgress > .12 && journeyProgress < .94) { longitude += .16 * dt; moved = true; }
  }
  if (moved) { dirty = true; cachedEarthRect = null; }
}

function frame(now: number) {
  raf = 0;
  if (!visible || document.hidden || (!dirty && motion.matches && !focusTarget)) return;
  const idleInterval = compactRendering.matches ? 1000 / 24 - 1 : 1000 / 60 - 1;
  if (!dirty && !drag && !focusTarget && !sceneDirty && now - lastPaint < idleInterval) { start(); return; }
  lastPaint = now;
  const elapsed = Math.min(50, now - (previous || now));
  previous = now;
  if (sceneDirty) {
    updateScene();
    cachedEarthRect = hover ? earth.getBoundingClientRect() : null;
    sceneDirty = false;
  }
  const earthRect = hover ? (cachedEarthRect ?? (cachedEarthRect = earth.getBoundingClientRect())) : null;
  const cursor = drag ? "grabbing" : "grab";
  if (globeInput.style.cursor !== cursor) globeInput.style.cursor = cursor;
  if (focusTarget) {
    step(elapsed);
  } else if (!motion.matches || dirty) {
    step(elapsed);
  }
  if (dirty) { heroField.draw(now, smooth(clamp(journeyProgress / .48)), motion.matches); drawGlobe(); dirty = false; }
  if (hover && earthRect) {
    const {r, x: cx, y: cy, enter} = globeGeometry();
    const hit = enter > 0 ? unprojectGlobe((hover.x - earthRect.left - cx) / r, (cy - (hover.y - earthRect.top)) / r, longitude, tilt) : null;
    hoverLat.textContent = hit ? `${Math.abs(hit.lat).toFixed(4)}° ${hit.lat >= 0 ? "N" : "S"}` : "—";
    hoverLon.textContent = hit ? `${Math.abs(hit.lon).toFixed(4)}° ${hit.lon >= 0 ? "E" : "W"}` : "—";
  }
  if (!motion.matches && journeyProgress < 1.02) start();
}

function start() { if (!raf && visible && !document.hidden) { previous = 0; raf = requestAnimationFrame(frame); } }

addEventListener("scroll", () => { measureProgress(); start(); }, {passive:true});
addEventListener("resize", () => { lastGeometry = ""; resize(); measureProgress(); start(); }, {passive:true});
addEventListener("pageshow", () => { lastGeometry = ""; resize(); measureProgress(); start(); });
motion.addEventListener("change", () => { dirty = true; sceneDirty = true; start(); });
new IntersectionObserver(entries => { visible = entries[0]?.isIntersecting ?? true; if (visible) { resize(); measureProgress(); start(); } }).observe(journey);
document.addEventListener("visibilitychange", () => { if (document.hidden) { cancelAnimationFrame(raf); raf = 0; } else { resize(); measureProgress(); start(); } });

globeInput.addEventListener("pointerdown", e => {
  drag = true; focusTarget = null; lastX = e.clientX; lastY = e.clientY; velocity = 0;
  globeInput.setPointerCapture(e.pointerId); start();
});
globeInput.addEventListener("pointermove", e => {
  hover = {x:e.clientX, y:e.clientY};
  if (!drag) { start(); return; }
  const dx = e.clientX - lastX, dy = e.clientY - lastY; lastX = e.clientX; lastY = e.clientY;
  const maxDim = Math.max(1, Math.min(width, height));
  longitude += dx / maxDim * 180;
  tilt = clamp(tilt + dy / maxDim * Math.PI, -1.1, 1.1);
  velocity = dx / maxDim * 36;
  cachedEarthRect = null;
  dirty = true; start();
});
const endDrag = () => { drag = false; start(); };
globeInput.addEventListener("pointerup", endDrag);
globeInput.addEventListener("pointercancel", endDrag);
globeInput.addEventListener("lostpointercapture", endDrag);
globeInput.addEventListener("pointerleave", () => { hover = null; hoverLat.textContent = "—"; hoverLon.textContent = "—"; });
globeInput.addEventListener("keydown", e => {
  const stepLon = e.shiftKey ? 30 : 10, stepLat = e.shiftKey ? .35 : .12;
  if (e.key === "ArrowLeft") { focusTarget = null; longitude -= stepLon; dirty = true; start(); e.preventDefault(); }
  if (e.key === "ArrowRight") { focusTarget = null; longitude += stepLon; dirty = true; start(); e.preventDefault(); }
  if (e.key === "ArrowUp") { focusTarget = null; tilt = clamp(tilt + stepLat, -1.1, 1.1); dirty = true; start(); e.preventDefault(); }
  if (e.key === "ArrowDown") { focusTarget = null; tilt = clamp(tilt - stepLat, -1.1, 1.1); dirty = true; start(); e.preventDefault(); }
});

function formatCoordinate(place: (typeof globeLocations)[number]) {
  return `${Math.abs(place.lat).toFixed(4)}° ${place.lat >= 0 ? "N" : "S"}, ${Math.abs(place.lon).toFixed(4)}° ${place.lon >= 0 ? "E" : "W"}`;
}

function renderPhoto(index: number, direction: -1 | 0 | 1 = 0) {
  const place = globeLocations[selectedPlace];
  if (!place) return;
  const photos = place.photos;
  const total = photos.length;
  selectedPhoto = total ? ((index % total) + total) % total : 0;
  galleryEnglish.textContent = place.english;
  galleryTitle.textContent = place.name;
  placeCoordinates.textContent = formatCoordinate(place);
  locationButtons.forEach((button, i) => {
    const active = i === selectedPlace && !gallery.hidden;
    button.setAttribute("aria-pressed", String(active));
    button.classList.toggle("is-active", active);
  });
  pins.forEach((pin, i) => pin.classList.toggle("is-active", i === selectedPlace && !gallery.hidden));
  photoDeck.classList.toggle("has-stack", total > 1);
  photoBackOne.classList.toggle("is-visible", total > 1);
  photoBackTwo.classList.toggle("is-visible", total > 2);
  galleryAnimation?.cancel();
  galleryAnimation = null;
  if (total) {
    const current = photos[selectedPhoto];
    const nextPhoto = photos[(selectedPhoto + 1) % total];
    galleryImage.hidden = false;
    galleryImage.src = current.src;
    galleryImage.alt = current.alt;
    photoPlaceholder.hidden = true;
    photoCount.textContent = `${selectedPhoto + 1} / ${total}`;
    photoPrev.disabled = photoNext.disabled = total < 2;
    if (total > 1 && nextPhoto) photoBackOne.style.backgroundImage = `url("${nextPhoto.src}")`;
    if (direction !== 0 && !motion.matches) {
      galleryAnimation = photoFront.animate([
        {transform:`translate3d(${direction * 28}px, 8px, 0) rotate(${direction * 2.2}deg)`, opacity:.45},
        {transform:"translate3d(0, 0, 0) rotate(0deg)", opacity:1}
      ], {duration:260, easing:"cubic-bezier(.22, 1, .36, 1)"});
    }
  } else {
    galleryImage.hidden = true;
    galleryImage.removeAttribute("src");
    photoPlaceholder.hidden = false;
    photoCity.textContent = place.english.toUpperCase();
    photoCount.textContent = "0 / 0";
    photoPrev.disabled = photoNext.disabled = true;
  }
}

function openPlaceGallery(index: number, trigger?: HTMLElement | null) {
  const place = globeLocations[index];
  if (!place) return;
  if (gallery.hidden && trigger instanceof HTMLElement) returnFocus = trigger;
  selectedPlace = index;
  selectedPhoto = 0;
  focusTarget = {lon:-place.lon, lat:place.lat * Math.PI / 180};
  gallery.hidden = false;
  renderPhoto(0, 0);
  if (!motion.matches) {
    galleryAnimation?.cancel();
    galleryAnimation = gallery.animate([
      {opacity:0, transform:"translate3d(0, 14px, 0) scale(.985)"},
      {opacity:1, transform:"translate3d(0, 0, 0) scale(1)"}
    ], {duration:280, easing:"cubic-bezier(.22, 1, .36, 1)"});
  }
  start();
}

function closePlaceGallery() {
  if (gallery.hidden) return;
  const finish = () => {
    gallery.hidden = true;
    galleryAnimation = null;
    locationButtons.forEach(button => { button.setAttribute("aria-pressed", "false"); button.classList.remove("is-active"); });
    pins.forEach(pin => pin.classList.remove("is-active"));
    if (returnFocus?.isConnected) returnFocus.focus();
    returnFocus = null;
  };
  if (motion.matches) { finish(); return; }
  galleryAnimation?.cancel();
  galleryAnimation = gallery.animate([
    {opacity:1, transform:"translate3d(0, 0, 0) scale(1)"},
    {opacity:0, transform:"translate3d(0, 10px, 0) scale(.99)"}
  ], {duration:180, easing:"cubic-bezier(.4, 0, 1, 1)"});
  galleryAnimation.onfinish = finish;
}

pins.forEach((pin, i) => pin.addEventListener("click", () => openPlaceGallery(i, pin)));
locationButtons.forEach(button => {
  const index = Number(button.dataset.location);
  if (Number.isInteger(index)) button.addEventListener("click", () => openPlaceGallery(index, button));
});
galleryClose.addEventListener("click", closePlaceGallery);
photoPrev.addEventListener("click", () => renderPhoto(selectedPhoto - 1, -1));
photoNext.addEventListener("click", () => renderPhoto(selectedPhoto + 1, 1));
addEventListener("keydown", e => { if (e.key === "Escape" && !gallery.hidden) closePlaceGallery(); });
const formatClock = (timeZone: string) => new Date().toLocaleTimeString("en-GB", {timeZone, hour12:false});
function updateClock() {
  document.querySelector<HTMLElement>("[data-world-clock]")!.textContent = formatClock(globeLocations[Math.max(0, selectedPlace)].timeZone);
  document.querySelector<HTMLElement>("[data-hero-clock]")!.textContent = `LOCAL ${new Date().toLocaleTimeString("en-GB", {hour12:false, hour:"2-digit", minute:"2-digit"})}`;
}
updateClock();
window.setInterval(() => { if (!document.hidden) updateClock(); }, 1000);
fetch("/data/countries.json").then(r => { if (!r.ok) throw new Error("Map unavailable"); return r.json(); }).then((data: {features:GeoFeature[]}) => {
  const prepared = data.features.flatMap(f => prepareGlobePolygons(f.geometry));
  land = {
    type: "MultiPolygon",
    coordinates: prepared.map(p => p.coordinates)
  };
  const simplified = data.features.flatMap(f => prepareGlobePolygons(f.geometry, coastStep(f.geometry) * 2));
  coarseLand = {
    type: "MultiPolygon",
    coordinates: simplified.map(p => p.coordinates)
  };
  dirty = true; start();
}).catch(() => { mapStatus.hidden = false; mapStatus.textContent = "Map outlines could not load. Showing the coordinate grid."; });

lastGeometry = "";
resize();
measureProgress();
updateScene();
start();
