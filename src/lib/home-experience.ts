import { globeLocations } from "../config/globe-locations";
import { projectGlobe, unprojectGlobe, INITIAL_TILT, createGlobeProjection, prepareGlobePolygons, coastStep } from "./globe-projection";
import { geoPath } from "d3-geo";
import type { Polygon, MultiPolygon, MultiLineString } from "geojson";
type GeoFeature = { geometry: Polygon | MultiPolygon };

const stage = document.querySelector<HTMLElement>("[data-stage]")!;
const opening = document.querySelector<HTMLElement>("[data-opening]")!;
const worldStage = document.querySelector<HTMLElement>("[data-world-stage]")!;
const earth = document.querySelector<HTMLCanvasElement>("[data-earth]")!;
const globeInput = document.querySelector<HTMLElement>("[data-globe-input]")!;
const identityName = document.querySelector<HTMLElement>("[data-identity-name]")!;
const latitudeOutput = document.querySelector<HTMLElement>("[data-hover-lat]")!;
const longitudeOutput = document.querySelector<HTMLElement>("[data-hover-lon]")!;
const mapStatus = document.querySelector<HTMLElement>("[data-map-status]")!;
const globeTrigger = document.querySelector<HTMLButtonElement>("[data-globe-trigger]")!;
const globeOrbit = document.querySelector<HTMLElement>("[data-hero-globe-orbit]")!;
const globeMeridians = document.querySelector<SVGGElement>("[data-hero-globe-meridians]")!;
const marqueeContainer = document.querySelector<HTMLElement>("[data-hero-marquee]")!;
const marqueeTrack = document.querySelector<HTMLElement>("[data-hero-marquee-track]")!;
const marqueeGroup = document.querySelector<HTMLElement>("[data-hero-marquee-group]")!;

const compactRendering = window.matchMedia("(max-width: 759px), (pointer: coarse)");
const motionPreference = window.matchMedia("(prefers-reduced-motion: reduce)");
const motion = { get matches() { return motionPreference.matches || new URLSearchParams(location.search).get("motion") === "reduce"; } };
const globe = earth.getContext("2d");
const clamp = (n: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, n));

let width = 0, height = 0, ratio = 1;
let longitude = -105, tilt = INITIAL_TILT, paused = false;
let drag = false, pointerX = 0, pointerY = 0, dragDistance = 0;
let velocityLon = 0, velocityTilt = 0, pointerTime = 0, autoDirection = 1;
let activePointer: number | null = null;
let hover: { x: number; y: number } | null = null;
let lastHovered: { lat: number; lon: number } | null = null;
let lastClicked: { lat: number; lon: number } | null = null;
let selectedPlace = -1, photoIndex = 0;
let focusTarget: { longitude: number; tilt: number } | null = null;

const pins = [...document.querySelectorAll<HTMLButtonElement>("[data-pin]")];
const locationButtons = [...document.querySelectorAll<HTMLButtonElement>("[data-location]")];
const gallery = document.querySelector<HTMLElement>("[data-gallery]")!;
const intro = document.querySelector<HTMLElement>("[data-world-intro]")!;
const galleryClose = document.querySelector<HTMLButtonElement>("[data-gallery-close]")!;
const photoFront = document.querySelector<HTMLElement>("[data-photo-front]")!;
const galleryImage = document.querySelector<HTMLImageElement>("[data-gallery-image]")!;
const photoPlaceholder = document.querySelector<HTMLElement>("[data-photo-placeholder]")!;

let galleryAnimation: Animation | null = null, galleryGeneration = 0;
let returnFocus: HTMLElement | null = null;
let pinPositions: { x: number; y: number; z: number }[] = [];
let land: MultiPolygon | null = null;

const mapProjection = createGlobeProjection();
const mapPath = geoPath(mapProjection, globe);
const gridBatches: { geometry: MultiLineString; alpha: number }[] = [];
{
  const byAlpha = new Map<number, number[][][]>();
  const addLine = (coords: number[][], alpha: number) => {
    let list = byAlpha.get(alpha);
    if (!list) { list = []; byAlpha.set(alpha, list); }
    list.push(coords);
  };
  for (let lat = -75; lat <= 75; lat += 15) {
    const coords: number[][] = [];
    for (let lon = -180; lon <= 180; lon += 5) coords.push([lon, lat]);
    addLine(coords, lat === 0 ? .75 : .45);
  }
  for (let lon = -180; lon < 180; lon += 15) {
    const coords: number[][] = [];
    for (let lat = -90; lat <= 90; lat += 5) coords.push([lon, lat]);
    addLine(coords, lon % 45 === 0 ? .7 : .4);
  }
  byAlpha.forEach((coordinates, alpha) => {
    gridBatches.push({ geometry: { type: "MultiLineString", coordinates }, alpha });
  });
}

const globeSprite = document.createElement("canvas");
const globeSpriteCtx = globeSprite.getContext("2d");
const spritePath = geoPath(mapProjection, globeSpriteCtx);
const SPRITE_PAD = 4;
let spriteR = 0;
let spriteDim = 0;
let lastSpriteKey = "";

function settledGlobeRadius(w: number, h: number) {
  const mobile = w < 600, compact = w < 1100;
  return Math.min(w * (mobile ? .44 : compact ? .265 : .26), h * (mobile ? .245 : compact ? .32 : .365));
}

function renderGlobeSprite(targetR: number) {
  if (!globeSpriteCtx || targetR < 1) return false;
  const nextSpriteR = Math.max(60, Math.round(targetR));
  const nextSpriteDim = (nextSpriteR + SPRITE_PAD) * 2;
  const lonBucket = (Math.round(longitude * 3) / 3).toFixed(2);
  const spriteKey = `${nextSpriteR}:${ratio}:${lonBucket}:${tilt.toFixed(4)}:${land ? 1 : 0}`;
  if (spriteKey === lastSpriteKey) return true;
  lastSpriteKey = spriteKey;
  spriteR = nextSpriteR;
  spriteDim = nextSpriteDim;

  const pxSize = Math.round(spriteDim * ratio);
  if (globeSprite.width !== pxSize || globeSprite.height !== pxSize) {
    globeSprite.width = pxSize;
    globeSprite.height = pxSize;
  }
  globeSpriteCtx.setTransform(ratio, 0, 0, ratio, 0, 0);
  globeSpriteCtx.clearRect(0, 0, spriteDim, spriteDim);

  const sc = spriteR + SPRITE_PAD;
  globeSpriteCtx.save();
  globeSpriteCtx.beginPath();
  globeSpriteCtx.arc(sc, sc, spriteR, 0, Math.PI * 2);
  globeSpriteCtx.fillStyle = "#fdfdfd";
  globeSpriteCtx.fill();
  globeSpriteCtx.clip();

  mapProjection.rotate([longitude, -tilt * 180 / Math.PI, 0]).scale(spriteR).translate([sc, sc]);
  if (land) {
    globeSpriteCtx.fillStyle = "#dddddd";
    globeSpriteCtx.strokeStyle = "#909090";
    globeSpriteCtx.lineWidth = .8;
    globeSpriteCtx.beginPath();
    spritePath(land);
    globeSpriteCtx.fill();
    globeSpriteCtx.stroke();
  }
  globeSpriteCtx.lineWidth = 1;
  globeSpriteCtx.strokeStyle = "#909090";
  for (let i = 0; i < gridBatches.length; i += 1) {
    const batch = gridBatches[i];
    globeSpriteCtx.globalAlpha = batch.alpha;
    globeSpriteCtx.beginPath();
    spritePath(batch.geometry);
    globeSpriteCtx.stroke();
  }
  globeSpriteCtx.restore();

  globeSpriteCtx.save();
  globeSpriteCtx.strokeStyle = "#909090";
  globeSpriteCtx.lineWidth = 1;
  globeSpriteCtx.beginPath();
  globeSpriteCtx.arc(sc, sc, spriteR, 0, Math.PI * 2);
  globeSpriteCtx.stroke();
  globeSpriteCtx.restore();
  return true;
}

// Seamless infinite marquee state: clones phrase groups so the track never
// runs short on ultrawide screens, and wraps strictly modulo groupWidth.
let groupWidth = 0;
let marqueeOffset = 0;
let marqueeDir = -1; // -1 = left (default resting drift), +1 = right
let scrollBoost = 0;
let lastScrollY = window.scrollY;
let lastHeroStep = 0;
let miniGlobeAngle = 0;

function measureMarquee() {
  if (!marqueeTrack || !marqueeGroup) return;
  const clones = marqueeTrack.querySelectorAll<HTMLElement>("[data-marquee-clone]");
  clones.forEach((node) => node.remove());

  const singleWidth = marqueeGroup.getBoundingClientRect().width;
  if (singleWidth < 10) return;

  const viewportW = marqueeContainer?.clientWidth || window.innerWidth || 1200;
  // Duplicate until total width is at least 3x viewport so a half-loop wrap
  // always has full offscreen phrases on both sides without ever showing a gap.
  const copiesNeeded = Math.max(3, Math.ceil((viewportW * 3) / singleWidth));
  for (let i = 1; i < copiesNeeded; i += 1) {
    const clone = marqueeGroup.cloneNode(true) as HTMLElement;
    clone.setAttribute("data-marquee-clone", "");
    clone.setAttribute("aria-hidden", "true");
    marqueeTrack.appendChild(clone);
  }
  groupWidth = singleWidth;
  if (marqueeOffset === 0) marqueeOffset = -groupWidth;
}

function stepHeroMotion(now: number, dtSec: number) {
  const isReduced = motion.matches;
  const openingH = opening.offsetHeight || window.innerHeight || 1;
  const ratioScroll = clamp(window.scrollY / openingH, 0, 1.4);
  const past = window.scrollY > openingH * 0.92;
  opening.classList.toggle("is-scrolled-past", past);

  // Subtle depth parallax on the portrait and down arrow as user scrolls down.
  const portraitShift = isReduced ? 0 : Math.round(ratioScroll * 44);
  const arrowShift = isReduced ? 0 : Math.round(ratioScroll * 18);
  opening.style.setProperty("--hero-portrait-y", `${portraitShift}px`);
  opening.style.setProperty("--hero-arrow-y", `${arrowShift}px`);

  // Keep brand label visible on the hero portrait with a smooth settle.
  identityName.style.opacity = "1";

  // 3D globe icon in bottom-right: gently spins in 3D space (orbit tilt +
  // meridian phase) and reacts slightly to scroll velocity.
  if (!isReduced) {
    const spinSpeed = 34 + scrollBoost * 95; // deg per second
    miniGlobeAngle = (miniGlobeAngle + spinSpeed * dtSec) % 360;
  }
  if (globeOrbit) {
    const tiltDeg = isReduced ? 0 : Math.sin((miniGlobeAngle * Math.PI) / 180) * 14;
    globeOrbit.style.transform = `rotateY(${miniGlobeAngle.toFixed(1)}deg) rotateZ(${tiltDeg.toFixed(1)}deg)`;
  }
  if (globeMeridians) {
    const meridianScaleX = isReduced ? 1 : 0.72 + 0.28 * Math.cos((miniGlobeAngle * Math.PI) / 90);
    globeMeridians.style.transform = `scaleX(${meridianScaleX.toFixed(3)})`;
  }

  // Smooth horizontal marquee driven by real elapsed time; scroll reverses
  // direction and adds a short boost, then smoothly decays back to base speed.
  if (groupWidth > 0 && marqueeTrack) {
    if (!isReduced) {
      const baseSpeed = compactRendering.matches ? 68 : 96; // px per second
      const speed = baseSpeed * (1 + scrollBoost * 2.1);
      marqueeOffset += marqueeDir * speed * dtSec;
      while (marqueeOffset <= -groupWidth * 2) marqueeOffset += groupWidth;
      while (marqueeOffset > -groupWidth) marqueeOffset -= groupWidth;
    }
    scrollBoost = Math.max(0, scrollBoost - dtSec * 3.4);
    marqueeTrack.style.transform = `translate3d(${marqueeOffset.toFixed(2)}px, 0, 0)`;
  }

  void now;
}

let raf = 0, previous = 0, dirty = true;
let openingVisible = true;
let worldVisible = true;
let lastGlobeKey = "";
let lastScrollAt = -Infinity;
let lastGeometry = "";
const pinShown = pins.map(() => null as boolean | null);
const pinCoords = pins.map(() => ({ x: NaN, y: NaN }));

function globeGeometry() {
  const mobile = width < 600;
  const r = settledGlobeRadius(width, height);
  const centerY = mobile ? .475 : width < 1100 ? .47 : .485;
  return { r, x: width / 2, y: height * centerY };
}

function positionGlobeInput() {
  const bounds = globeGeometry();
  globeInput.style.left = `${bounds.x - bounds.r}px`;
  globeInput.style.top = `${bounds.y - bounds.r}px`;
  globeInput.style.width = `${bounds.r * 2}px`;
  globeInput.style.height = `${bounds.r * 2}px`;
  globeInput.style.pointerEvents = "auto";
  globeInput.tabIndex = 0;
}

function resize() {
  const nextWidth = worldStage.clientWidth;
  const nextHeight = worldStage.clientHeight;
  const nextRatio = Math.min(devicePixelRatio || 1, compactRendering.matches ? 1.25 : 2);
  measureMarquee();
  const geometry = `${nextWidth}:${nextHeight}:${nextRatio}:${motion.matches}`;
  if (geometry === lastGeometry) { dirty = true; start(); return; }
  lastGeometry = geometry;
  width = nextWidth; height = nextHeight; ratio = nextRatio;
  lastGlobeKey = "";
  lastSpriteKey = "";
  earth.width = Math.round(width * ratio);
  earth.height = Math.round(height * ratio);
  earth.getContext("2d")?.setTransform(ratio, 0, 0, ratio, 0, 0);
  positionGlobeInput();
  renderGlobeSprite(settledGlobeRadius(width, height));
  document.documentElement.classList.add("has-field");
  stepHeroMotion(performance.now(), 0);
  dirty = true;
  start();
}

function drawGlobe() {
  if (!globe || width < 2 || height < 2) return;
  const { r, x: cx, y: cy } = globeGeometry();
  const activeInteraction = drag || focusTarget !== null || Math.abs(velocityLon) > 0.01;
  const lonKey = activeInteraction ? longitude.toFixed(2) : (Math.round(longitude * 3) / 3).toFixed(2);
  const globeKey = `${lonKey}:${tilt.toFixed(4)}:${r.toFixed(1)}:${cy.toFixed(1)}:${land ? 1 : 0}`;
  if (globeKey === lastGlobeKey) return;
  lastGlobeKey = globeKey;
  globe.clearRect(0, 0, width, height);
  const project = (lat: number, lon: number) => {
    const p = projectGlobe(lat, lon, longitude, tilt);
    return { x: cx + p.x * r, y: cy - p.y * r, z: p.z };
  };

  if (!activeInteraction && renderGlobeSprite(r)) {
    const scale = r / spriteR;
    const drawSize = spriteDim * scale;
    globe.drawImage(globeSprite, cx - drawSize * .5, cy - drawSize * .5, drawSize, drawSize);
  } else {
    globe.save();
    globe.beginPath(); globe.arc(cx, cy, r, 0, Math.PI * 2); globe.fillStyle = "#fdfdfd"; globe.fill();
    globe.clip();
    mapProjection.rotate([longitude, -tilt * 180 / Math.PI, 0]).scale(r).translate([cx, cy]);
    if (land) {
      globe.fillStyle = "#dddddd"; globe.strokeStyle = "#909090"; globe.lineWidth = .8;
      globe.beginPath(); mapPath(land); globe.fill(); globe.stroke();
    }
    globe.lineWidth = 1; globe.strokeStyle = "#909090";
    for (let i = 0; i < gridBatches.length; i += 1) {
      const batch = gridBatches[i];
      globe.globalAlpha = batch.alpha;
      globe.beginPath(); mapPath(batch.geometry); globe.stroke();
    }
    globe.restore();
    globe.save();
    globe.strokeStyle = "#909090"; globe.lineWidth = 1;
    globe.beginPath(); globe.arc(cx, cy, r, 0, Math.PI * 2); globe.stroke();
    globe.restore();
  }

  globe.save();
  globe.strokeStyle = "#909090";
  globe.lineWidth = 1;
  const edge = r * 1.04, corner = width < 600 ? 7 : 9;
  globe.beginPath();
  globe.moveTo(cx + edge - corner, cy - edge);
  globe.lineTo(cx + edge, cy - edge);
  globe.lineTo(cx + edge, cy - edge + corner);
  globe.moveTo(cx - edge, cy + edge - corner);
  globe.lineTo(cx - edge, cy + edge);
  globe.lineTo(cx - edge + corner, cy + edge);
  globe.stroke();
  globe.restore();

  pinPositions = globeLocations.map((place, i) => {
    const p = project(place.lat, place.lon);
    const shown = p.z >= 0;
    if (shown && (Number.isNaN(pinCoords[i].x) || Math.abs(pinCoords[i].x - p.x) >= .1 || Math.abs(pinCoords[i].y - p.y) >= .1)) {
      pinCoords[i].x = p.x;
      pinCoords[i].y = p.y;
      pins[i].style.left = `${p.x.toFixed(1)}px`;
      pins[i].style.top = `${p.y.toFixed(1)}px`;
    }
    if (pinShown[i] !== shown) {
      pinShown[i] = shown;
      pins[i].style.visibility = shown ? "visible" : "hidden";
      pins[i].style.pointerEvents = shown ? "auto" : "none";
      pins[i].tabIndex = shown ? 0 : -1;
    }
    return p;
  });
}

function updateReadout(rect: DOMRect | null) {
  const geometry = globeGeometry();
  const coords = rect && hover ? unprojectGlobe(
    (hover.x - rect.left - geometry.x) / geometry.r,
    -(hover.y - rect.top - geometry.y) / geometry.r, longitude, tilt
  ) : null;
  if (coords) lastHovered = coords;
  const displayed = coords ?? lastClicked ?? lastHovered;
  const latitudeText = displayed ? `${Math.abs(displayed.lat).toFixed(4)}° ${displayed.lat >= 0 ? "N" : "S"}` : "—";
  const longitudeText = displayed ? `${Math.abs(displayed.lon).toFixed(4)}° ${displayed.lon >= 0 ? "E" : "W"}` : "—";
  if (latitudeOutput.textContent !== latitudeText) latitudeOutput.textContent = latitudeText;
  if (longitudeOutput.textContent !== longitudeText) longitudeOutput.textContent = longitudeText;
}

function frame(now: number) {
  raf = 0;
  const anyVisible = openingVisible || worldVisible;
  if (!anyVisible || document.hidden) return;
  const elapsed = Math.min(50, now - (previous || now));
  const dtSec = elapsed / 1000;
  previous = now;
  const activelyScrolling = now - lastScrollAt < 180;

  if (openingVisible) {
    stepHeroMotion(now, dtSec);
  }

  if (worldVisible) {
    const cursor = drag ? "grabbing" : "grab";
    if (globeInput.style.cursor !== cursor) globeInput.style.cursor = cursor;
    if (focusTarget) {
      const amount = motion.matches ? 1 : 1 - Math.exp(-elapsed / 140);
      longitude += (focusTarget.longitude - longitude) * amount;
      tilt += (focusTarget.tilt - tilt) * amount;
      if (Math.abs(focusTarget.longitude - longitude) < .02 && Math.abs(focusTarget.tilt - tilt) < .001) {
        longitude = focusTarget.longitude;
        tilt = focusTarget.tilt;
        focusTarget = null;
      }
    }
    if (!focusTarget && !drag && !motion.matches) {
      const horizontal = coastStep(velocityLon, elapsed), vertical = coastStep(velocityTilt, elapsed);
      longitude += horizontal.distance;
      tilt = clamp(tilt + vertical.distance, -1.2, 1.2);
      velocityLon = Math.abs(horizontal.velocity) < .0001 ? 0 : horizontal.velocity;
      velocityTilt = Math.abs(vertical.velocity) < .000001 || Math.abs(tilt) >= 1.2 ? 0 : vertical.velocity;
      if (!paused && gallery.hidden && !activelyScrolling) longitude += elapsed * .0025 * autoDirection;
    }
    drawGlobe();
    if (hover && !activelyScrolling) {
      updateReadout(earth.getBoundingClientRect());
    }
  }

  dirty = false;
  const keepRunning = openingVisible || (worldVisible && (!motion.matches || focusTarget !== null));
  if (keepRunning) start();
}

function start() {
  if (!raf && (openingVisible || worldVisible) && !document.hidden) {
    lastHeroStep = performance.now();
    raf = requestAnimationFrame(frame);
  }
}

function stop() {
  cancelAnimationFrame(raf);
  raf = 0;
  previous = 0;
}

globeTrigger?.addEventListener("click", () => {
  worldStage.scrollIntoView({ behavior: motion.matches ? "auto" : "smooth" });
});

globeInput.style.touchAction = "pan-y";
function coordinatesAt(clientX: number, clientY: number) {
  const rect = earth.getBoundingClientRect(), g = globeGeometry();
  return unprojectGlobe((clientX - rect.left - g.x) / g.r, -(clientY - rect.top - g.y) / g.r, longitude, tilt);
}
globeInput.addEventListener("pointerdown", e => {
  if (!e.isPrimary || e.button !== 0 || activePointer !== null) return;
  hover = { x: e.clientX, y: e.clientY };
  const clicked = coordinatesAt(e.clientX, e.clientY);
  if (!clicked) return;
  lastClicked = clicked; lastHovered = clicked;
  focusTarget = null; velocityLon = 0; velocityTilt = 0;
  dragDistance = 0; drag = true; activePointer = e.pointerId;
  pointerX = e.clientX; pointerY = e.clientY; pointerTime = e.timeStamp;
  globeInput.setPointerCapture(e.pointerId); dirty = true; start();
});
globeInput.addEventListener("pointermove", e => {
  if (activePointer !== null && activePointer !== e.pointerId) return;
  hover = { x: e.clientX, y: e.clientY };
  if (drag && !coordinatesAt(e.clientX, e.clientY)) {
    finishDrag(e); hover = null;
    return;
  }
  if (drag) {
    const dx = e.clientX - pointerX, dy = e.clientY - pointerY;
    const dt = clamp(e.timeStamp - pointerTime, 4, 50);
    dragDistance += Math.abs(dx) + Math.abs(dy);
    const turn = dx * .22, pitch = e.pointerType === "mouse" ? dy * .0025 : 0;
    longitude += turn; tilt = clamp(tilt + pitch, -1.2, 1.2);
    if (dx !== 0 || dy !== 0) {
      velocityLon = velocityLon * .45 + clamp(turn / dt, -.18, .18) * .55;
      velocityTilt = velocityTilt * .45 + clamp(pitch / dt, -.002, .002) * .55;
      pointerTime = e.timeStamp;
    }
    if (Math.abs(dx) > .5) autoDirection = dx > 0 ? 1 : -1;
    pointerX = e.clientX; pointerY = e.clientY;
  }
  dirty = true; start();
});
function finishDrag(e: PointerEvent, cancelled = false) {
  if (e.pointerId !== activePointer) return;
  if (!cancelled && dragDistance < 6) lastClicked = coordinatesAt(e.clientX, e.clientY) ?? lastClicked;
  const releaseDecay = Math.exp(-Math.max(0, e.timeStamp - pointerTime - 40) / 160);
  velocityLon *= releaseDecay; velocityTilt *= releaseDecay;
  if (cancelled || motion.matches || dragDistance < 6) { velocityLon = 0; velocityTilt = 0; }
  drag = false; activePointer = null;
  if (e.pointerType !== "mouse" || cancelled) hover = null;
  if (globeInput.hasPointerCapture(e.pointerId)) globeInput.releasePointerCapture(e.pointerId);
  dirty = true; start();
}
globeInput.addEventListener("pointerup", e => finishDrag(e));
globeInput.addEventListener("pointercancel", e => finishDrag(e, true));
globeInput.addEventListener("lostpointercapture", e => { if (activePointer === e.pointerId) finishDrag(e, true); });
globeInput.addEventListener("pointerleave", e => {
  if (drag) finishDrag(e);
  hover = null; dirty = true; start();
});
window.addEventListener("blur", () => {
  const pointer = activePointer; activePointer = null; drag = false; hover = null;
  if (pointer !== null) { velocityLon = 0; velocityTilt = 0; }
  if (pointer !== null && globeInput.hasPointerCapture(pointer)) globeInput.releasePointerCapture(pointer);
  dirty = true; start();
});
globeInput.addEventListener("focus", () => {
  if (hover) return;
  const rect = earth.getBoundingClientRect(), g = globeGeometry();
  hover = { x: rect.left + g.x, y: rect.top + g.y }; dirty = true; start();
});
globeInput.addEventListener("blur", () => { paused = false; hover = null; dirty = true; start(); });
globeInput.addEventListener("keydown", e => {
  if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(e.key)) return;
  e.preventDefault(); paused = true; velocityLon = 0; velocityTilt = 0;
  const rect = earth.getBoundingClientRect(), g = globeGeometry();
  hover = { x: rect.left + g.x, y: rect.top + g.y };
  if (e.key === "ArrowLeft") longitude -= 3;
  if (e.key === "ArrowRight") longitude += 3;
  if (e.key === "ArrowUp") tilt = clamp(tilt - .05, -1.2, 1.2);
  if (e.key === "ArrowDown") tilt = clamp(tilt + .05, -1.2, 1.2);
  dirty = true; start();
});
window.addEventListener("pointermove", e => {
  if (e.pointerType !== "mouse" || drag) return;
  const target = e.target;
  if (target instanceof Element && target.closest("button,a,[data-gallery]")) return;
  hover = { x: e.clientX, y: e.clientY }; dirty = true; start();
}, { passive: true });
document.documentElement.addEventListener("pointerleave", () => { hover = null; dirty = true; start(); });

window.addEventListener("scroll", () => {
  const now = performance.now();
  const dy = window.scrollY - lastScrollY;
  lastScrollY = window.scrollY;
  lastScrollAt = now;
  if (Math.abs(dy) > 0.5) {
    marqueeDir = dy > 0 ? 1 : -1;
    scrollBoost = Math.min(1.6, scrollBoost + Math.min(0.85, Math.abs(dy) / 140));
  }
  const dtSec = Math.min(0.05, Math.max(0.008, (now - lastHeroStep) / 1000));
  lastHeroStep = now;
  if (openingVisible) stepHeroMotion(now, dtSec);
  if (!raf) start();
}, { passive: true });

let resizeTimer = 0;
window.addEventListener("resize", () => { clearTimeout(resizeTimer); resizeTimer = window.setTimeout(resize, 100); });
motionPreference.addEventListener("change", () => { document.documentElement.toggleAttribute("data-reduced", motion.matches); resize(); });
document.addEventListener("visibilitychange", () => { if (document.hidden) stop(); else { dirty = true; start(); } });

new IntersectionObserver(entries => {
  openingVisible = entries[entries.length - 1].isIntersecting;
  if (openingVisible) { dirty = true; start(); }
  else if (!worldVisible) stop();
}, { rootMargin: "120px 0px" }).observe(opening);

new IntersectionObserver(entries => {
  worldVisible = entries[entries.length - 1].isIntersecting;
  if (worldVisible) { dirty = true; start(); }
  else if (!openingVisible) stop();
}, { rootMargin: "200px 0px" }).observe(worldStage);

function updateClock() {
  document.querySelector<HTMLElement>("[data-world-clock]")!.textContent = new Date().toLocaleTimeString("en-GB", { timeZone: globeLocations[Math.max(0, selectedPlace)].timeZone, hour12: false });
}
updateClock();
window.setInterval(() => { if (!document.hidden) updateClock(); }, 1000);
fetch("/data/countries.json").then(r => { if (!r.ok) throw new Error("Map unavailable"); return r.json(); }).then((data: { features: GeoFeature[] }) => {
  land = {
    type: "MultiPolygon",
    coordinates: data.features.flatMap(f => prepareGlobePolygons(f.geometry).map(p => p.coordinates))
  };
  lastGlobeKey = "";
  lastSpriteKey = "";
  renderGlobeSprite(settledGlobeRadius(width, height));
  dirty = true; start();
}).catch(() => { mapStatus.hidden = false; mapStatus.textContent = "Map outlines could not load. Showing the coordinate grid."; });

function renderPhoto(direction = 0) {
  const place = globeLocations[selectedPlace];
  const count = place.photos.length;
  photoIndex = count ? (photoIndex + count) % count : 0;
  gallery.classList.toggle("is-empty", count === 0);
  gallery.classList.toggle("is-single", count === 1);
  gallery.querySelector<HTMLElement>("[data-photo-footer]")!.hidden = count === 0;
  gallery.querySelector<HTMLElement>("[data-photo-controls]")!.hidden = count < 2;
  const photo = place.photos[photoIndex];
  galleryImage.hidden = !photo; photoPlaceholder.hidden = !!photo;
  if (photo) {
    galleryImage.src = photo.src; galleryImage.alt = photo.alt;
    galleryImage.width = photo.width; galleryImage.height = photo.height;
    gallery.querySelector<HTMLElement>("[data-photo-deck]")!.style.aspectRatio = `${photo.width} / ${photo.height}`;
  } else {
    galleryImage.removeAttribute("src"); galleryImage.alt = "";
  }
  document.querySelector<HTMLElement>("[data-photo-city]")!.textContent = place.english.toUpperCase();
  document.querySelector<HTMLElement>("[data-place-coordinates]")!.textContent = `${place.lat.toFixed(4)}° N / ${place.lon.toFixed(4)}° E`;
  document.querySelector<HTMLElement>("[data-photo-count]")!.textContent = `${String(photoIndex + 1).padStart(2, "0")} / ${String(count).padStart(2, "0")}`;
  photoFront.getAnimations().forEach(a => a.cancel());
  if (!motion.matches && direction && count > 0) photoFront.animate([
    { transform: `translateX(${direction * 38}px) rotate(${direction * 7}deg)`, opacity: 0 },
    { transform: "translateX(0) rotate(-1deg)", opacity: 1 }
  ], { duration: 420, easing: "cubic-bezier(.22,1,.36,1)" });
}

function openPlace(index: number, trigger: HTMLElement) {
  const alreadyOpen = !gallery.hidden;
  const place = globeLocations[index];
  const from = pinPositions[index];
  const rect = earth.getBoundingClientRect();
  const source = from && from.z >= 0 ? { x: rect.left + from.x, y: rect.top + from.y } : { x: trigger.getBoundingClientRect().left, y: trigger.getBoundingClientRect().top };
  velocityLon = 0; velocityTilt = 0;
  selectedPlace = index; photoIndex = 0; hover = null; lastClicked = { lat: place.lat, lon: place.lon }; returnFocus = trigger;
  const target = longitude + (((-place.lon - longitude + 180) % 360 + 360) % 360) - 180;
  focusTarget = { longitude: target, tilt: INITIAL_TILT };
  document.querySelector<HTMLElement>("[data-gallery-title]")!.textContent = place.name;
  document.querySelector<HTMLElement>("[data-gallery-english]")!.textContent = place.english;
  pins.forEach((pin, i) => pin.setAttribute("aria-expanded", String(i === index)));
  locationButtons.forEach(button => button.setAttribute("aria-pressed", String(Number(button.dataset.location) === index)));
  intro.hidden = true; gallery.hidden = false; stage.classList.add("gallery-open");
  galleryGeneration++; galleryAnimation?.cancel(); galleryAnimation = null;
  renderPhoto(alreadyOpen ? 1 : 0);
  if (!motion.matches && !alreadyOpen) {
    const destination = gallery.getBoundingClientRect();
    galleryAnimation = gallery.animate([
      { transform: `translate(${source.x - destination.left}px,${source.y - destination.top}px) scale(.03)`, opacity: 0 },
      { transform: "translate(0,0) scale(1)", opacity: 1 }
    ], { duration: 620, easing: "cubic-bezier(.22,1,.36,1)" });
    const deck = gallery.querySelector<HTMLElement>(".photo-deck")!;
    deck.animate([{ transform: "rotate(7deg) scale(.93)" }, { transform: "rotate(0) scale(1)" }], { duration: 750, easing: "cubic-bezier(.22,1,.36,1)" });
  }
  if (!alreadyOpen && trigger.matches(":focus-visible")) galleryClose.focus({ preventScroll: true });
  dirty = true; start(); updateClock();
}

function closeGallery() {
  if (gallery.hidden) return;
  const generation = ++galleryGeneration;
  galleryAnimation?.cancel();
  const finish = () => {
    if (generation !== galleryGeneration) return;
    gallery.hidden = true; intro.hidden = false; stage.classList.remove("gallery-open");
    pins.forEach(pin => pin.setAttribute("aria-expanded", "false"));
    const focus = returnFocus;
    if (focus && focus.getClientRects().length && getComputedStyle(focus).visibility !== "hidden") focus.focus({ preventScroll: true });
    else locationButtons[selectedPlace]?.focus({ preventScroll: true });
    hover = null; dirty = true; start();
  };
  if (motion.matches) { finish(); return; }
  galleryAnimation = gallery.animate([{ opacity: 1, transform: "translateY(0) scale(1)" }, { opacity: 0, transform: "translateY(15px) scale(.95)" }], { duration: 180, easing: "ease-in", fill: "forwards" });
  galleryAnimation.finished.then(finish).catch(() => {});
}

pins.forEach((pin, i) => {
  pin.addEventListener("click", () => openPlace(i, pin));
  pin.addEventListener("pointerenter", () => { hover = null; dirty = true; start(); });
});
locationButtons.forEach(button => button.addEventListener("click", () => openPlace(Number(button.dataset.location), button)));
galleryClose.addEventListener("click", closeGallery);
document.querySelector("[data-photo-next]")!.addEventListener("click", () => { photoIndex++; renderPhoto(1); });
document.querySelector("[data-photo-prev]")!.addEventListener("click", () => { photoIndex--; renderPhoto(-1); });
gallery.addEventListener("keydown", e => {
  if (e.key === "Escape") { e.preventDefault(); closeGallery(); }
  if (e.key === "ArrowRight" || e.key === "ArrowLeft") { e.preventDefault(); const direction = e.key === "ArrowRight" ? 1 : -1; photoIndex += direction; renderPhoto(direction); }
});
gallery.addEventListener("pointerenter", () => { hover = null; dirty = true; start(); });

document.documentElement.toggleAttribute("data-reduced", motion.matches);
document.documentElement.classList.add("motion-ready");
resize();
Promise.all([document.fonts.load('800 100px Poppins'), document.fonts.load('12px "Space Mono"')]).then(() => { lastGeometry = ""; resize(); }).catch(() => { dirty = true; start(); });
document.documentElement.classList.add("js");
