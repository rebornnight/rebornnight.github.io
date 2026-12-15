import { globeLocations } from "../config/globe-locations";
import { projectGlobe, unprojectGlobe, INITIAL_TILT, createGlobeProjection, prepareGlobePolygons, coastStep } from "./globe-projection";
import { geoPath } from "d3-geo";
import type { Polygon, MultiPolygon, MultiLineString } from "geojson";
type GeoFeature = { geometry: Polygon | MultiPolygon };
const journey = document.querySelector<HTMLElement>("[data-journey]")!;
const stage = document.querySelector<HTMLElement>("[data-stage]")!;
const opening = document.querySelector<HTMLElement>("[data-opening]")!;
const marqueeTrack = document.querySelector<HTMLElement>("[data-marquee-track]");
const earth = document.querySelector<HTMLCanvasElement>("[data-earth]")!;
const globeInput = document.querySelector<HTMLElement>("[data-globe-input]")!;
const copy = document.querySelector<HTMLElement>("[data-world-copy]")!;
const identityName = document.querySelector<HTMLElement>("[data-identity-name]")!;
const latitudeOutput = document.querySelector<HTMLElement>("[data-hover-lat]")!;
const longitudeOutput = document.querySelector<HTMLElement>("[data-hover-lon]")!;
const mapStatus = document.querySelector<HTMLElement>("[data-map-status]")!;
const compactRendering = window.matchMedia("(max-width: 759px), (pointer: coarse)");
const motionPreference = window.matchMedia("(prefers-reduced-motion: reduce)");
const motion = { get matches() { return motionPreference.matches || new URLSearchParams(location.search).get("motion") === "reduce"; } };
const globe = earth.getContext("2d");
const clamp = (n: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, n));
const smooth = (n: number) => { const t = clamp(n); return t * t * (3 - 2 * t); };
const range = (n: number, a: number, b: number) => smooth((n - a) / (b - a));
// Ease-in with unit exit slope (f'(0) = 0, f'(1) = 1) so the globe accelerates
// smoothly into view and arrives at progress = 1 with matching scroll velocity
// instead of braking to a halt right before the sticky stage unpins.
const riseEase = (n: number) => { const t = clamp(n); return t * t * (2 - t); };

// GPU-composited marquee via Web Animations API (120Hz native refresh rate)
// with seamless direction reversal whenever scroll direction flips.
const MARQUEE_DURATION = 30000;
const MARQUEE_BASE_CYCLE = MARQUEE_DURATION * 1000;
let marqueeAnim: Animation | null = null;
let marqueeDir: 1 | -1 = 1;
let lastScrollDir: -1 | 0 | 1 = 0;
let prevScrollY = window.scrollY;
let lastTouchY: number | null = null;
let heroOffscreen = false;

function syncMarqueePlayback() {
  if (!marqueeAnim) return;
  const shouldPlay = visible && !document.hidden && !heroOffscreen && !motion.matches;
  if (shouldPlay && marqueeAnim.playState !== "running") marqueeAnim.play();
  else if (!shouldPlay && marqueeAnim.playState === "running") marqueeAnim.pause();
}

function initMarquee() {
  marqueeAnim?.cancel();
  marqueeAnim = null;
  if (!marqueeTrack) return;
  if (motion.matches) {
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
  syncMarqueePlayback();
}

function setMarqueeDirection(nextDir: 1 | -1) {
  if (nextDir === marqueeDir) return;
  marqueeDir = nextDir;
  if (!marqueeAnim) return;
  const ct = Number(marqueeAnim.currentTime) || 0;
  const phase = ((ct % MARQUEE_DURATION) + MARQUEE_DURATION) % MARQUEE_DURATION;
  marqueeAnim.currentTime = MARQUEE_BASE_CYCLE + phase;
  marqueeAnim.playbackRate = marqueeDir;
}

function onScrollDirection(delta: number) {
  if (Math.abs(delta) < 2) return;
  const scrollDir: 1 | -1 = delta > 0 ? 1 : -1;
  if (scrollDir === lastScrollDir) return;
  lastScrollDir = scrollDir;
  setMarqueeDirection(marqueeDir === 1 ? -1 : 1);
}

let canvasTop = 0;
let width = 0, height = 0, ratio = 1, progress = 0, journeyScrollRange = 1;
let longitude = -105, tilt = INITIAL_TILT, paused = false;
let drag = false, pointerX = 0, pointerY = 0, dragDistance = 0;
let velocityLon = 0, velocityTilt = 0, pointerTime = 0, autoDirection = 1;
let activePointer: number | null = null;
let hover: {x:number;y:number} | null = null;
let lastHovered: {lat:number;lon:number} | null = null;
let lastClicked: {lat:number;lon:number} | null = null;
let selectedPlace = -1, photoIndex = 0;
let focusTarget: {longitude:number;tilt:number} | null = null;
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
let pinPositions: {x:number;y:number;z:number}[] = [];
let land: MultiPolygon | null = null;
const mapProjection = createGlobeProjection(compactRendering.matches ? 1.0 : .75);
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
    for (let lon = -180; lon <= 180; lon += 10) coords.push([lon, lat]);
    addLine(coords, lat === 0 ? .75 : .45);
  }
  for (let lon = -180; lon < 180; lon += 15) {
    const coords: number[][] = [];
    for (let lat = -90; lat <= 90; lat += 10) coords.push([lon, lat]);
    addLine(coords, lon % 45 === 0 ? .7 : .4);
  }
  byAlpha.forEach((coordinates, alpha) => {
    gridBatches.push({ geometry: { type: "MultiLineString", coordinates }, alpha });
  });
}

// Offscreen sprite rasterized once at the settled radius so the scroll-driven
// rise blits in 1 GPU drawImage call with zero d3-geo projection cost.
// Once settled, the globe renders directly to the canvas at full native FPS.
const globeSprite = document.createElement("canvas");
const globeSpriteCtx = globeSprite.getContext("2d");
const spritePath = geoPath(mapProjection, globeSpriteCtx);
const SPRITE_PAD = 4;
let spriteR = 0;
let spriteDim = 0;
let lastSpriteKey = "";
let lastClearBox: { x: number; y: number; w: number; h: number } | null = null;

function settledGlobeRadius(w: number, h: number) {
  const mobile = w < 600, compact = w < 1100;
  const endR = Math.min(w * (mobile ? .44 : compact ? .265 : .26), h * (mobile ? .245 : compact ? .32 : .365));
  return w < 600 && motion.matches ? endR * .84 : endR;
}

function renderGlobeSprite(targetR: number) {
  if (!globeSpriteCtx || targetR < 1) return false;
  const nextSpriteR = Math.max(60, Math.round(targetR));
  const nextSpriteDim = (nextSpriteR + SPRITE_PAD) * 2;
  const spriteKey = `${nextSpriteR}:${ratio}:${longitude.toFixed(3)}:${tilt.toFixed(4)}:${land ? 1 : 0}`;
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

let raf = 0, previous = 0, dirty = true, visible = true;
let sceneDirty = true;
let globeCleared = false;
let lastGlobeKey = "";
let cachedEarthRect: DOMRect | null = null;
let lastGeometry = "";
const copyControls = [...copy.querySelectorAll<HTMLElement>("a,button")];
let lastCopyPointer = "";
let lastOpeningY = 0;
let lastGlobeInputBox = "";
const pinShown = pins.map(() => null as boolean | null);
const pinCoords = pins.map(() => ({ x: NaN, y: NaN }));


function resize() {
  const nextWidth = stage.clientWidth;
  const nextTop = earth.offsetTop;
  const nextHeight = motion.matches ? earth.clientHeight : stage.clientHeight;
  const nextRatio = Math.min(devicePixelRatio || 1, compactRendering.matches ? 1.5 : 2);
  journeyScrollRange = Math.max(1, journey.offsetHeight - stage.offsetHeight);
  mapProjection.precision(compactRendering.matches ? 1.0 : .75);
  const geometry = `${nextWidth}:${nextHeight}:${nextTop}:${nextRatio}:${motion.matches}`;
  // Mobile browser chrome can fire resize without changing the stable stage.
  // Avoid reallocating every canvas and rebuilding the glyph mask in that case.
  if (geometry === lastGeometry) { sceneDirty = true; dirty = true; start(); return; }
  lastGeometry = geometry;
  width = nextWidth; canvasTop = nextTop; height = nextHeight; ratio = nextRatio;
  sceneDirty = true;
  cachedEarthRect = null;
  globeCleared = false;
  lastGlobeKey = "";
  lastSpriteKey = "";
  lastClearBox = null;
  earth.width = Math.round(width * ratio);
  earth.height = Math.round(height * ratio);
  globe?.setTransform(ratio, 0, 0, ratio, 0, 0);
  renderGlobeSprite(settledGlobeRadius(width, height));
  dirty = true; start();
}

function globeGeometry() {
  const enter = motion.matches ? 1 : riseEase((progress - .04) / .96);
  const mobile = width < 600;
  const settledR = settledGlobeRadius(width, height);
  const centerY = mobile ? (motion.matches ? .49 : .475) : width < 1100 ? .47 : .485;
  const radius = settledR + (Math.min(width * .85, height * .94) - settledR) * (1 - enter);
  return {r:radius, settledR, x:width / 2, y:height * centerY + (1 - enter) * height * 1.05, enter};
}

function drawGlobe() {
  if (!globe) return;
  const {r, settledR, x: cx, y: cy, enter} = globeGeometry();
  if (enter === 0) {
    if (!globeCleared) {
      globe.clearRect(0, 0, width, height);
      lastClearBox = null;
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
  const activeInteraction = drag || focusTarget !== null || Math.abs(velocityLon) > 0.001 || Math.abs(velocityTilt) > 0.0001;
  const settled = enter >= .999;
  const globeKey = `${longitude.toFixed(3)}:${tilt.toFixed(4)}:${r.toFixed(1)}:${cy.toFixed(1)}:${enter.toFixed(3)}:${land ? 1 : 0}`;
  if (globeKey === lastGlobeKey) return;
  lastGlobeKey = globeKey;
  globeCleared = false;

  if (lastClearBox) {
    globe.clearRect(lastClearBox.x, lastClearBox.y, lastClearBox.w, lastClearBox.h);
  } else {
    globe.clearRect(0, 0, width, height);
  }
  const clearPad = Math.ceil(r * 1.06 + 10);
  const clearX = Math.max(0, Math.floor(cx - clearPad));
  const clearY = Math.max(0, Math.floor(cy - clearPad));
  const clearRight = Math.min(width, Math.ceil(cx + clearPad));
  const clearBottom = Math.min(height, Math.ceil(cy + clearPad));
  lastClearBox = {
    x: clearX,
    y: clearY,
    w: Math.max(0, clearRight - clearX),
    h: Math.max(0, clearBottom - clearY)
  };

  const project = (lat: number, lon: number) => {
    const p = projectGlobe(lat, lon, longitude, tilt);
    return {x:cx + p.x * r, y:cy - p.y * r, z:p.z};
  };
  const enterAlpha = range(enter, 0, .22);

  if (!settled && !activeInteraction && renderGlobeSprite(settledR)) {
    const scale = r / spriteR;
    const drawSize = spriteDim * scale;
    globe.save();
    globe.globalAlpha = enterAlpha;
    globe.drawImage(globeSprite, cx - drawSize * .5, cy - drawSize * .5, drawSize, drawSize);
    globe.restore();
  } else {
    globe.save();
    globe.globalAlpha = enterAlpha;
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
      globe.globalAlpha = enterAlpha * batch.alpha;
      globe.beginPath(); mapPath(batch.geometry); globe.stroke();
    }
    globe.restore();
    // Outline is painted last so neither land nor clipping can soften its inner half.
    globe.save();
    globe.globalAlpha = enterAlpha;
    globe.strokeStyle = "#909090"; globe.lineWidth = 1;
    globe.beginPath(); globe.arc(cx, cy, r, 0, Math.PI * 2); globe.stroke();
    globe.restore();
  }

  // Two short registration corners frame the globe, without intercepting pointers.
  const cornerAlpha = range(enter, .82, 1);
  if (cornerAlpha > 0) {
    globe.save();
    globe.globalAlpha = cornerAlpha;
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
  }

  pinPositions = globeLocations.map((place, i) => {
    const p = project(place.lat, place.lon);
    const target = p;
    const shown = enter > .94 && p.z >= 0;
    if (shown && (Number.isNaN(pinCoords[i].x) || Math.abs(pinCoords[i].x - target.x) >= .05 || Math.abs(pinCoords[i].y - target.y) >= .05)) {
      pinCoords[i].x = target.x;
      pinCoords[i].y = target.y;
      pins[i].style.transform = `translate3d(${target.x.toFixed(2)}px, ${target.y.toFixed(2)}px, 0) translate(-50%, -50%)`;
    }
    if (pinShown[i] !== shown) {
      pinShown[i] = shown;
      pins[i].style.visibility = shown ? "visible" : "hidden";
      pins[i].style.pointerEvents = shown ? "auto" : "none";
      pins[i].tabIndex = shown ? 0 : -1;
    }
    return target;
  });
}

function updateReadout(rect: DOMRect | null) {
  const geometry = globeGeometry();
  const coords = rect && hover && geometry.enter > .9 ? unprojectGlobe(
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

function updateScene() {
  progress = motion.matches ? 1 : clamp(-journey.getBoundingClientRect().top / journeyScrollRange);
  // Dennis-style opening: the portrait panel slides up and away as the
  // globe rises beneath it; the brand name fades in as the panel leaves.
  const openingLeave = motion.matches ? 0 : range(progress, 0, .55);
  const openingY = Math.round(-openingLeave * height);
  const nextHeroOffscreen = openingLeave >= 1;
  if (openingY !== lastOpeningY || nextHeroOffscreen !== heroOffscreen) {
    lastOpeningY = openingY;
    heroOffscreen = nextHeroOffscreen;
    opening.style.transform = openingY ? `translate3d(0, ${openingY}px, 0)` : "";
    opening.style.visibility = heroOffscreen ? "hidden" : "";
    opening.classList.toggle("is-offscreen", heroOffscreen);
    syncMarqueePlayback();
  }
  const identityOpacity = String(motion.matches ? 1 : range(progress, .3, .5));
  if (identityName.style.opacity !== identityOpacity) identityName.style.opacity = identityOpacity;
  const worldOpacity = motion.matches ? 1 : range(progress, .44, .88);
  const copyOpacity = String(worldOpacity);
  if (copy.style.opacity !== copyOpacity) copy.style.opacity = copyOpacity;
  copy.style.pointerEvents = "none";
  copy.inert = worldOpacity < .9;
  // Only controls intercept pointers; the middle remains a draggable globe.
  const copyPointer = worldOpacity > .9 ? "auto" : "none";
  if (copyPointer !== lastCopyPointer) { lastCopyPointer = copyPointer; copyControls.forEach(e => e.style.pointerEvents = copyPointer); }
  // Enable the visible globe as it settles, independently of the later copy fade.
  const bounds = globeGeometry(), globeReady = bounds.enter > .9;
  if (globeReady) {
    const globeInputBox = `${Math.round(bounds.x - bounds.r)}:${Math.round(canvasTop + bounds.y - bounds.r)}:${Math.round(bounds.r * 2)}`;
    if (globeInputBox !== lastGlobeInputBox) {
      lastGlobeInputBox = globeInputBox;
      globeInput.style.left = `${bounds.x - bounds.r}px`;
      globeInput.style.top = `${canvasTop + bounds.y - bounds.r}px`;
      globeInput.style.width = `${bounds.r * 2}px`;
      globeInput.style.height = `${bounds.r * 2}px`;
    }
  }
  globeInput.style.pointerEvents = globeReady ? "auto" : "none";
  globeInput.tabIndex = globeReady ? 0 : -1;
}

function frame(now: number) {
  raf = 0;
  if (!visible || document.hidden || (!dirty && !sceneDirty && motion.matches && !focusTarget)) return;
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
    const amount = motion.matches ? 1 : 1 - Math.exp(-elapsed / 140);
    longitude += (focusTarget.longitude - longitude) * amount;
    tilt += (focusTarget.tilt - tilt) * amount;
    if (Math.abs(focusTarget.longitude - longitude) < .02 && Math.abs(focusTarget.tilt - tilt) < .001) {
      longitude = focusTarget.longitude;
      tilt = focusTarget.tilt;
      focusTarget = null;
    }
  }
  if (!focusTarget && !drag && !motion.matches && progress > .90) {
    const horizontal = coastStep(velocityLon, elapsed), vertical = coastStep(velocityTilt, elapsed);
    longitude += horizontal.distance;
    tilt = clamp(tilt + vertical.distance, -1.2, 1.2);
    velocityLon = Math.abs(horizontal.velocity) < .0001 ? 0 : horizontal.velocity;
    velocityTilt = Math.abs(vertical.velocity) < .000001 || Math.abs(tilt) >= 1.2 ? 0 : vertical.velocity;
    if (!paused && gallery.hidden) longitude += elapsed * .0025 * autoDirection;
  }
  drawGlobe();
  updateReadout(earthRect);
  dirty = false;
  const globeAnimating =
    !motion.matches &&
    (focusTarget !== null ||
      drag ||
      (progress > .90 &&
        (Math.abs(velocityLon) > 0 ||
          Math.abs(velocityTilt) > 0 ||
          (!paused && gallery.hidden))));
  if (sceneDirty || dirty || globeAnimating || (motion.matches && focusTarget !== null)) {
    start();
  } else {
    previous = 0;
  }
}
function start() { if (!raf && visible && !document.hidden) raf = requestAnimationFrame(frame); }
function stop() { cancelAnimationFrame(raf); raf = 0; previous = 0; }

globeInput.style.touchAction = "pan-y";
function coordinatesAt(clientX: number, clientY: number) {
  const rect = earth.getBoundingClientRect(), g = globeGeometry();
  return unprojectGlobe((clientX-rect.left-g.x)/g.r, -(clientY-rect.top-g.y)/g.r, longitude, tilt);
}
globeInput.addEventListener("pointerdown", e => {
  if (!e.isPrimary || e.button !== 0 || activePointer !== null) return;
  hover = {x:e.clientX,y:e.clientY};
  const clicked = coordinatesAt(e.clientX,e.clientY);
  if (!clicked) return;
  // A drag begins with a deliberate point too, including touch and pen input.
  lastClicked=clicked; lastHovered=clicked;
  focusTarget=null; velocityLon=0; velocityTilt=0;
  dragDistance=0; drag=true; activePointer=e.pointerId;
  pointerX=e.clientX; pointerY=e.clientY; pointerTime=e.timeStamp;
  globeInput.setPointerCapture(e.pointerId); dirty=true; start();
});
globeInput.addEventListener("pointermove", e => {
  if (activePointer !== null && activePointer !== e.pointerId) return;
  hover={x:e.clientX,y:e.clientY};
  if (drag && !coordinatesAt(e.clientX,e.clientY)) {
    // Capture guarantees release delivery, but must never extend the drag area.
    finishDrag(e); hover=null;
    return;
  }
  if (drag) {
    const dx=e.clientX-pointerX, dy=e.clientY-pointerY;
    const dt=clamp(e.timeStamp-pointerTime, 4, 50);
    dragDistance+=Math.abs(dx)+Math.abs(dy);
    const turn=dx*.22, pitch=e.pointerType === "mouse" ? dy*.0025 : 0;
    longitude+=turn; tilt=clamp(tilt+pitch,-1.2,1.2);
    if (dx !== 0 || dy !== 0) {
      velocityLon=velocityLon*.45+clamp(turn/dt,-.18,.18)*.55;
      velocityTilt=velocityTilt*.45+clamp(pitch/dt,-.002,.002)*.55;
      pointerTime=e.timeStamp;
    }
    if (Math.abs(dx)>.5) autoDirection=dx>0 ? 1 : -1;
    pointerX=e.clientX; pointerY=e.clientY;
  }
  dirty=true; start();
});
function finishDrag(e: PointerEvent, cancelled = false) {
  if (e.pointerId !== activePointer) return;
  if (!cancelled && dragDistance < 6) lastClicked=coordinatesAt(e.clientX,e.clientY) ?? lastClicked;
  // A brief pause eases the release velocity down instead of an abrupt cutoff.
  const releaseDecay = Math.exp(-Math.max(0,e.timeStamp-pointerTime-40)/160);
  velocityLon*=releaseDecay; velocityTilt*=releaseDecay;
  if (cancelled || motion.matches || dragDistance < 6) {velocityLon=0;velocityTilt=0;}
  drag=false; activePointer=null;
  if (e.pointerType !== "mouse" || cancelled) hover=null;
  if (globeInput.hasPointerCapture(e.pointerId)) globeInput.releasePointerCapture(e.pointerId);
  dirty=true; start();
}
globeInput.addEventListener("pointerup", e => finishDrag(e));
globeInput.addEventListener("pointercancel", e => finishDrag(e,true));
globeInput.addEventListener("lostpointercapture", e => {if (activePointer === e.pointerId) finishDrag(e,true);});
globeInput.addEventListener("pointerleave", e => {
  if (drag) finishDrag(e);
  hover=null;dirty=true;start();
});
window.addEventListener("blur", () => {
  const pointer=activePointer; activePointer=null; drag=false; hover=null;
  if (pointer !== null) {velocityLon=0;velocityTilt=0;}
  if (pointer !== null && globeInput.hasPointerCapture(pointer)) globeInput.releasePointerCapture(pointer);
  dirty=true;start();
});
globeInput.addEventListener("focus", () => {
  if (hover) return;
  const rect=earth.getBoundingClientRect(), g=globeGeometry();
  hover={x:rect.left+g.x,y:rect.top+g.y}; dirty=true; start();
});
globeInput.addEventListener("blur", () => { paused=false; hover=null; dirty=true; start(); });
globeInput.addEventListener("keydown", e => {
  if (!["ArrowLeft","ArrowRight","ArrowUp","ArrowDown"].includes(e.key)) return;
  e.preventDefault(); paused=true; velocityLon=0;velocityTilt=0;
  const rect=earth.getBoundingClientRect(), g=globeGeometry();
  hover={x:rect.left+g.x,y:rect.top+g.y};
  if (e.key==="ArrowLeft") longitude-=3;
  if (e.key==="ArrowRight") longitude+=3;
  if (e.key==="ArrowUp") tilt=clamp(tilt-.05,-1.2,1.2);
  if (e.key==="ArrowDown") tilt=clamp(tilt+.05,-1.2,1.2);
  dirty=true; start();
});
window.addEventListener("pointermove", e => {
  if (e.pointerType !== "mouse" || drag) return;
  const target = e.target;
  if (target instanceof Element && target.closest("button,a,[data-gallery]")) return;
  hover = {x:e.clientX,y:e.clientY}; dirty=true; start();
}, {passive:true});
document.documentElement.addEventListener("pointerleave", () => {hover=null;dirty=true;start();});
window.addEventListener("scroll", () => {
  const nextScrollY = window.scrollY;
  onScrollDirection(nextScrollY - prevScrollY);
  prevScrollY = nextScrollY;
  sceneDirty = true;
  dirty = true;
  start();
}, {passive:true});
window.addEventListener("wheel", e => {
  if (!e.ctrlKey && Math.abs(e.deltaY) > 4 && Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
    onScrollDirection(e.deltaY);
  }
}, {passive:true});
window.addEventListener("touchstart", e => {
  if (e.touches.length === 1) lastTouchY = e.touches[0].clientY;
}, {passive:true});
window.addEventListener("touchmove", e => {
  if (e.touches.length !== 1 || lastTouchY === null) return;
  const y = e.touches[0].clientY;
  const dy = lastTouchY - y;
  if (Math.abs(dy) >= 6) {
    lastTouchY = y;
    onScrollDirection(dy);
  }
}, {passive:true});
window.addEventListener("touchend", () => { lastTouchY = null; }, {passive:true});
let resizeTimer = 0;
window.addEventListener("resize", () => { clearTimeout(resizeTimer); resizeTimer = window.setTimeout(resize,100); });
motionPreference.addEventListener("change", () => { document.documentElement.toggleAttribute("data-reduced", motion.matches); initMarquee(); resize(); });
document.addEventListener("visibilitychange", () => {
  syncMarqueePlayback();
  if (document.hidden) stop();
  else { dirty = true; start(); }
});
new IntersectionObserver(entries => {
  visible = entries[0].isIntersecting;
  syncMarqueePlayback();
  if (visible) { dirty = true; start(); }
  else stop();
}).observe(journey);

function updateClock() {
  document.querySelector<HTMLElement>("[data-world-clock]")!.textContent = new Date().toLocaleTimeString("en-GB",{timeZone:globeLocations[Math.max(0,selectedPlace)].timeZone,hour12:false}); }
updateClock(); window.setInterval(() => { if (!document.hidden) updateClock(); },1000);
fetch("/data/countries.json").then(r => {if (!r.ok) throw new Error("Map unavailable"); return r.json();}).then((data: {features:GeoFeature[]}) => {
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
    galleryImage.src=photo.src; galleryImage.alt=photo.alt;
    galleryImage.width=photo.width; galleryImage.height=photo.height;
    gallery.querySelector<HTMLElement>("[data-photo-deck]")!.style.aspectRatio=`${photo.width} / ${photo.height}`;
  }
  else { galleryImage.removeAttribute("src"); galleryImage.alt=""; }
  document.querySelector<HTMLElement>("[data-photo-city]")!.textContent=place.english.toUpperCase();
  document.querySelector<HTMLElement>("[data-place-coordinates]")!.textContent=`${place.lat.toFixed(4)}° N / ${place.lon.toFixed(4)}° E`;
  document.querySelector<HTMLElement>("[data-photo-count]")!.textContent=`${String(photoIndex+1).padStart(2,"0")} / ${String(count).padStart(2,"0")}`;
  photoFront.getAnimations().forEach(a=>a.cancel());
  if (!motion.matches && direction && count > 0) photoFront.animate([
    {transform:`translateX(${direction*38}px) rotate(${direction*7}deg)`,opacity:0},
    {transform:"translateX(0) rotate(-1deg)",opacity:1}
  ],{duration:420,easing:"cubic-bezier(.22,1,.36,1)"});
}

function openPlace(index:number, trigger:HTMLElement) {
  const alreadyOpen=!gallery.hidden;
  const place=globeLocations[index];
  const from=pinPositions[index];
  const rect=earth.getBoundingClientRect();
  const source=from && from.z>=0 ? {x:rect.left+from.x,y:rect.top+from.y} : {x:trigger.getBoundingClientRect().left,y:trigger.getBoundingClientRect().top};
  velocityLon=0;velocityTilt=0;
  selectedPlace=index; photoIndex=0; hover=null; lastClicked={lat:place.lat,lon:place.lon}; returnFocus=trigger;
  const target=longitude+((( -place.lon-longitude+180)%360+360)%360)-180;
  focusTarget={longitude:target,tilt:INITIAL_TILT};
  document.querySelector<HTMLElement>("[data-gallery-title]")!.textContent=place.name;
  document.querySelector<HTMLElement>("[data-gallery-english]")!.textContent=place.english;
  pins.forEach((pin,i)=>pin.setAttribute("aria-expanded",String(i===index)));
  locationButtons.forEach(button=>button.setAttribute("aria-pressed",String(Number(button.dataset.location)===index)));
  intro.hidden=true; gallery.hidden=false; stage.classList.add("gallery-open");
  galleryGeneration++; galleryAnimation?.cancel(); galleryAnimation=null;
  renderPhoto(alreadyOpen ? 1 : 0);
  if (!motion.matches && !alreadyOpen) {
    const destination=gallery.getBoundingClientRect();
    galleryAnimation=gallery.animate([
      {transform:`translate(${source.x-destination.left}px,${source.y-destination.top}px) scale(.03)`,opacity:0},
      {transform:"translate(0,0) scale(1)",opacity:1}
    ],{duration:620,easing:"cubic-bezier(.22,1,.36,1)"});
    const deck=gallery.querySelector<HTMLElement>(".photo-deck")!;
    deck.animate([{transform:"rotate(7deg) scale(.93)"},{transform:"rotate(0) scale(1)"}],{duration:750,easing:"cubic-bezier(.22,1,.36,1)"});
  }
  if (!alreadyOpen && trigger.matches(":focus-visible")) galleryClose.focus({preventScroll:true});
  dirty=true;start();updateClock();
}

function closeGallery() {
  if(gallery.hidden)return;
  const generation=++galleryGeneration;
  galleryAnimation?.cancel();
  const finish=()=>{
    if(generation!==galleryGeneration)return;
    gallery.hidden=true; intro.hidden=false; stage.classList.remove("gallery-open");
    pins.forEach(pin=>pin.setAttribute("aria-expanded","false"));
    const focus=returnFocus;
    if(focus && focus.getClientRects().length && getComputedStyle(focus).visibility!=="hidden")focus.focus({preventScroll:true});
    else locationButtons[selectedPlace]?.focus({preventScroll:true});
    hover=null; dirty=true;start();
  };
  if(motion.matches){finish();return;}
  galleryAnimation=gallery.animate([{opacity:1,transform:"translateY(0) scale(1)"},{opacity:0,transform:"translateY(15px) scale(.95)"}],{duration:180,easing:"ease-in",fill:"forwards"});
  galleryAnimation.finished.then(finish).catch(()=>{});
}

pins.forEach((pin,i)=>{
  pin.addEventListener("click",()=>openPlace(i,pin));
  pin.addEventListener("pointerenter",()=>{hover=null;dirty=true;start();});
});
locationButtons.forEach(button=>button.addEventListener("click",()=>openPlace(Number(button.dataset.location),button)));
galleryClose.addEventListener("click",closeGallery);
document.querySelector("[data-photo-next]")!.addEventListener("click",()=>{photoIndex++;renderPhoto(1);});
document.querySelector("[data-photo-prev]")!.addEventListener("click",()=>{photoIndex--;renderPhoto(-1);});
gallery.addEventListener("keydown",e=>{
  if(e.key==="Escape"){e.preventDefault();closeGallery();}
  if(e.key==="ArrowRight"||e.key==="ArrowLeft"){e.preventDefault();const direction=e.key==="ArrowRight"?1:-1;photoIndex+=direction;renderPhoto(direction);}
});
gallery.addEventListener("pointerenter",()=>{hover=null;dirty=true;start();});

document.documentElement.toggleAttribute("data-reduced", motion.matches);
document.documentElement.classList.add("motion-ready");
initMarquee();
resize();
Promise.all([document.fonts.load('800 100px Poppins'),document.fonts.load('12px "Space Mono"')]).then(() => { lastGeometry = ""; resize(); }).catch(() => {dirty = true; start();});


document.documentElement.classList.add("js");
