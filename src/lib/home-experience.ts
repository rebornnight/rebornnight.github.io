import { globeLocations } from "../config/globe-locations";
import { createOriginalHeroField } from "./original-hero-field";
import { projectGlobe, unprojectGlobe, INITIAL_TILT, createGlobeProjection, prepareGlobePolygons, coastStep } from "./globe-projection";
import { geoPath } from "d3-geo";
import type { Polygon, MultiPolygon, MultiLineString } from "geojson";
type GeoFeature = { geometry: Polygon | MultiPolygon };
const journey = document.querySelector<HTMLElement>("[data-journey]")!;
const stage = document.querySelector<HTMLElement>("[data-stage]")!;
const opening = document.querySelector<HTMLElement>("[data-opening]")!;
const hero = document.querySelector<HTMLElement>("[data-hero]")!;
const fluidHero = document.querySelector<HTMLElement>("[data-fluid-hero]")!;
const fluidCanvas = document.querySelector<HTMLCanvasElement>("[data-fluid-field]")!;
const overprint = document.querySelector<HTMLElement>("[data-field-overprint]")!;
const earth = document.querySelector<HTMLCanvasElement>("[data-earth]")!;
const globeInput = document.querySelector<HTMLElement>("[data-globe-input]")!;
const copy = document.querySelector<HTMLElement>("[data-world-copy]")!;
const worldTitle = copy.querySelector<HTMLElement>(".world-title")!;
const worldTime = copy.querySelector<HTMLElement>(".world-time")!;
const worldIntro = copy.querySelector<HTMLElement>("[data-world-intro]")!;
const readout = copy.querySelector<HTMLElement>("[data-readout]")!;
const hoverLat = copy.querySelector<HTMLElement>("[data-hover-lat]")!;
const hoverLon = copy.querySelector<HTMLElement>("[data-hover-lon]")!;
const mapStatus = copy.querySelector<HTMLElement>("[data-map-status]")!;
const pins = [...copy.querySelectorAll<HTMLElement>("[data-pin]")];
const locationButtons = [...copy.querySelectorAll<HTMLElement>("[data-location]")];
const gallery = copy.querySelector<HTMLElement>("[data-gallery]")!;
const galleryClose = copy.querySelector<HTMLElement>("[data-gallery-close]")!;
const galleryEnglish = copy.querySelector<HTMLElement>("[data-gallery-english]")!;
const galleryTitle = copy.querySelector<HTMLElement>("[data-gallery-title]")!;
const photoDeck = copy.querySelector<HTMLElement>("[data-photo-deck]")!;
const photoBackTwo = photoDeck.querySelector<HTMLElement>(".photo-back.back-two")!;
const photoBackOne = photoDeck.querySelector<HTMLElement>(".photo-back.back-one")!;
const photoFront = photoDeck.querySelector<HTMLElement>("[data-photo-front]")!;
const galleryImage = copy.querySelector<HTMLImageElement>("[data-gallery-image]")!;
const photoPlaceholder = copy.querySelector<HTMLElement>("[data-photo-placeholder]")!;
const photoCity = copy.querySelector<HTMLElement>("[data-photo-city]")!;
const placeCoordinates = copy.querySelector<HTMLElement>("[data-place-coordinates]")!;
const photoCount = copy.querySelector<HTMLElement>("[data-photo-count]")!;
const photoPrev = copy.querySelector<HTMLElement>("[data-photo-prev]")!;
const photoNext = copy.querySelector<HTMLElement>("[data-photo-next]")!;
const motion = matchMedia("(prefers-reduced-motion: reduce)");
const compactRendering = matchMedia("(max-width: 760px)");
const globe = earth.getContext("2d");
const range = (v: number, a: number, b: number) => Math.max(0, Math.min(1, (v - a) / (b - a)));
const ease = (t: number) => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
const heroWords = [...document.querySelectorAll<HTMLElement>("[data-hero-words] .hero-word")];
const wordOffsets = [.14, .09, .06, .04, .11, .08, .05];
const heroField = createOriginalHeroField(fluidHero, fluidCanvas, heroWords, overprint);
let width = 0, canvasTop = 0, height = 0, ratio = 1, journeyTop = 0, journeyHeight = 1, scrollY = 0;
let longitude = -112, tilt = INITIAL_TILT, drag = false, pointerId: number | null = null, dragMoved = false, lastX = 0, lastY = 0, velocityLon = 0, velocityTilt = 0;
let hover: {lat:number;lon:number} | null = null, focusTarget: {lon:number;lat:number} | null = null;
let selectedPlace = -1, photoIndex = 0, galleryOpen = false;
let galleryAnimation: Animation | null = null, galleryGeneration = 0;
let returnFocus: HTMLElement | null = null;
let pinPositions: {x:number;y:number;z:number}[] = [];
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
let raf = 0, previous = 0, dirty = true, visible = true;
let sceneDirty = true;
let globeCleared = false;
let cachedEarthRect: DOMRect | null = null;
let lastPaint = -Infinity;
let lastGeometry = "";
const copyControls = [...copy.querySelectorAll<HTMLElement>("a,button")];
let lastCopyPointer = "";
const pinShown = pins.map(() => null as boolean | null);
const pinCoords = pins.map(() => ({ x: NaN, y: NaN }));
// Cache non-layout styles so scroll/pointer updates only touch active transforms/opacity.
const pinBasePointerEvents = pins.map((pin) => getComputedStyle(pin).pointerEvents || "auto");
const pinBaseTabIndex = pins.map((pin) => pin.tabIndex);
let lastEnterBucket = -1;
let lastWorldVisBucket = -1;
let lastTitleShift = NaN;
let lastIntroShift = NaN;
let lastCopyTransform = "";
let lastHeroTransform = "";
let lastHeroOpacity = "";
let lastOpeningTransform = "";
let lastWordTransforms: string[] = [];
let lastWordOpacities: string[] = [];


function resize() {
  const rect = journey.getBoundingClientRect();
  const stageRect = stage.getBoundingClientRect();
  const nextWidth = Math.max(1, Math.round(stageRect.width));
  const nextTop = Math.round(stageRect.top - rect.top);
  const nextHeight = Math.max(1, Math.round(stageRect.height));
  const nextRatio = Math.min(window.devicePixelRatio || 1, 1.5);
  const nextJourneyTop = Math.round(rect.top + window.scrollY);
  const nextJourneyHeight = Math.max(1, Math.round(rect.height - innerHeight));
  const geometry = `${nextWidth}x${nextTop}x${nextHeight}x${nextRatio}x${nextJourneyTop}x${nextJourneyHeight}`;
  journeyTop = nextJourneyTop;
  journeyHeight = nextJourneyHeight;
  if (geometry === lastGeometry) {
    dirty = true;
    start();
    return;
  }
  lastGeometry = geometry;
  width = nextWidth; canvasTop = nextTop; height = nextHeight; ratio = nextRatio;
  sceneDirty = true;
  cachedEarthRect = null;
  globeCleared = false;
  lastEnterBucket = -1;
  lastWorldVisBucket = -1;
  lastTitleShift = NaN;
  lastIntroShift = NaN;
  lastCopyTransform = "";
  lastHeroTransform = "";
  lastHeroOpacity = "";
  lastOpeningTransform = "";
  lastWordTransforms = [];
  lastWordOpacities = [];
  for (const canvas of [earth]) {
    canvas.width = Math.round(width * ratio); canvas.height = Math.round(height * ratio);
    canvas.getContext("2d")?.setTransform(ratio, 0, 0, ratio, 0, 0);
  }
  heroField.resize(width, height, ratio);
  dirty = true;
  start();
}

function globeGeometry() {
  const p = range(scrollY - journeyTop, journeyHeight * .22, journeyHeight * .52);
  const r = Math.min(width * (width < 760 ? .45 : .31), height * .34);
  const x = width * (width < 760 ? .5 : .63);
  const y = canvasTop + height * (width < 760 ? .53 : .52) + (1 - ease(p)) * height * .35;
  return {r, x, y, enter:ease(p)};
}

function drawGlobe() {
  if (!globe) return;
  const {r, x: cx, y: cy, enter} = globeGeometry();
  if (enter === 0) {
    if (!globeCleared) {
      globe.clearRect(0, 0, width, height);
      globeCleared = true;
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
  globeCleared = false;
  globe.clearRect(0, 0, width, height);
  const project = (lat: number, lon: number) => {
    const p = projectGlobe(lat, lon, longitude, tilt);
    return {x:cx + p.x * r, y:cy - p.y * r, z:p.z};
  };
  const enterAlpha = range(enter, 0, .25);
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
  // Two short registration corners frame the globe, without intercepting pointers.
  const mark = Math.max(12, Math.min(20, r * .085));
  const pad = Math.max(10, Math.min(18, r * .075));
  const left = cx - r - pad;
  const right = cx + r + pad;
  const top = cy - r - pad;
  const bottom = cy + r + pad;
  globe.strokeStyle = "#8f8f8f";
  globe.lineWidth = 1;
  globe.beginPath();
  globe.moveTo(right - mark, top); globe.lineTo(right, top); globe.lineTo(right, top + mark);
  globe.moveTo(left + mark, bottom); globe.lineTo(left, bottom); globe.lineTo(left, bottom - mark);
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
      pins[i].style.pointerEvents = shown ? pinBasePointerEvents[i] : "none";
      pins[i].tabIndex = shown ? pinBaseTabIndex[i] : -1;
    }
    pins[i].style.opacity = shown ? ((p.z - .08) / .18).toFixed(3) : "0";
    pins[i].classList.toggle("is-active", selectedPlace === i);
    return p;
  });
}

function updateScene() {
  const y = Math.max(0, scrollY - journeyTop);
  const exit = range(y, journeyHeight * .06, journeyHeight * .32);
  const heroTransform = `translate3d(0,${(-y * .14).toFixed(1)}px,0)`;
  if (heroTransform !== lastHeroTransform) {
    lastHeroTransform = heroTransform;
    hero.style.transform = heroTransform;
  }
  const heroOpacity = String(1 - range(y, journeyHeight * .18, journeyHeight * .36));
  if (heroOpacity !== lastHeroOpacity) {
    lastHeroOpacity = heroOpacity;
    hero.style.opacity = heroOpacity;
  }
  for (let i = 0; i < heroWords.length; i += 1) {
    const word = heroWords[i];
    const nextTransform = `translate3d(0,${(-y * wordOffsets[i]).toFixed(1)}px,0)`;
    if (lastWordTransforms[i] !== nextTransform) {
      lastWordTransforms[i] = nextTransform;
      word.style.transform = nextTransform;
    }
    const nextOpacity = String(1 - range(y, journeyHeight * (.05 + i * .018), journeyHeight * (.24 + i * .022)));
    if (lastWordOpacities[i] !== nextOpacity) {
      lastWordOpacities[i] = nextOpacity;
      word.style.opacity = nextOpacity;
    }
  }
  const openingTransform = `translate3d(0,${(-range(y, journeyHeight * .22, journeyHeight * .46) * 44).toFixed(1)}px,0)`;
  if (openingTransform !== lastOpeningTransform) {
    lastOpeningTransform = openingTransform;
    opening.style.transform = openingTransform;
  }
  const worldVis = range(y, journeyHeight * .38, journeyHeight * .54);
  const worldVisBucket = Math.round(worldVis * 1000);
  if (worldVisBucket !== lastWorldVisBucket) {
    lastWorldVisBucket = worldVisBucket;
    copy.style.setProperty("--world-vis", String(worldVis));
  }
  const titleShift = ((1 - ease(worldVis)) * 28).toFixed(1);
  if (titleShift !== String(lastTitleShift)) {
    lastTitleShift = Number(titleShift);
    worldTitle.style.setProperty("--title-shift", `${titleShift}px`);
  }
  const introShift = ((1 - ease(worldVis)) * 20).toFixed(1);
  if (introShift !== String(lastIntroShift)) {
    lastIntroShift = Number(introShift);
    worldIntro.style.setProperty("--intro-shift", `${introShift}px`);
  }
  const copyPointer = worldVis > .45 ? "auto" : "none";
  if (copyPointer !== lastCopyPointer) {
    lastCopyPointer = copyPointer;
    copy.style.pointerEvents = copyPointer;
    for (const control of copyControls) control.tabIndex = worldVis > .45 ? 0 : -1;
  }
  const copyTransform = `translate3d(0,${((1 - ease(worldVis)) * 24).toFixed(1)}px,0)`;
  if (copyTransform !== lastCopyTransform) {
    lastCopyTransform = copyTransform;
    copy.style.transform = copyTransform;
  }
  const {enter} = globeGeometry();
  const enterBucket = Math.round(enter * 1000);
  if (enterBucket !== lastEnterBucket) {
    lastEnterBucket = enterBucket;
    stage.style.setProperty("--globe-enter", String(enter));
    worldTime.style.opacity = String(range(enter, .55, .95));
    readout.style.opacity = String(range(enter, .65, 1));
  }
  drawGlobe();
  return exit;
}

function frame(now: number) {
  raf = 0;
  if (!visible || document.hidden || (!dirty && motion.matches && !focusTarget)) return;
  // Keep touch scrolling responsive while preserving the same time-based motion.
  // Scroll/input dirtiness still paints at the next animation frame.
  const idleInterval = compactRendering.matches ? 1000 / 30 - 1 : 1000 / 60 - 1;
  if (!dirty && !drag && !focusTarget && !sceneDirty && now - lastPaint < idleInterval) { start(); return; }
  lastPaint = now;
  const elapsed = Math.min(50, now - (previous || now));
  previous = now;
  // Read layout before this frame's style writes, so the browser never has to
  // recalculate layout mid-frame. Scene writes never move the earth canvas.
  if (sceneDirty) {
    cachedEarthRect = hover ? earth.getBoundingClientRect() : null;
  }
  const earthRect = hover ? (cachedEarthRect ?? (cachedEarthRect = earth.getBoundingClientRect())) : null;
  const cursor = drag ? "grabbing" : "grab";
  if (globeInput.style.cursor !== cursor) globeInput.style.cursor = cursor;
  if (focusTarget) {
    const dl = ((focusTarget.lon - longitude + 540) % 360) - 180;
    const dt = focusTarget.lat - tilt;
    longitude += dl * Math.min(1, elapsed * .0065);
    tilt += dt * Math.min(1, elapsed * .0065);
    if (Math.abs(dl) < .15 && Math.abs(dt) < .15) { longitude = focusTarget.lon; tilt = focusTarget.lat; focusTarget = null; }
    sceneDirty = true;
  } else if (!drag && !motion.matches) {
    if (Math.abs(velocityLon) > .001 || Math.abs(velocityTilt) > .001) {
      longitude += velocityLon * elapsed;
      tilt = Math.max(-1.15, Math.min(1.15, tilt + velocityTilt * elapsed));
      const damping = Math.pow(.04, elapsed / 1000);
      velocityLon *= damping;
      velocityTilt *= damping;
      sceneDirty = true;
    } else if (!hover && !galleryOpen && globeGeometry().enter > .02) {
      longitude += elapsed * .006;
      sceneDirty = true;
    }
  }
  const exit = sceneDirty ? updateScene() : range(Math.max(0, scrollY - journeyTop), journeyHeight * .06, journeyHeight * .32);
  sceneDirty = false;
  heroField.draw(now, exit, motion.matches);
  if (hover && earthRect) {
    const {r, x: cx, y: cy} = globeGeometry();
    const loc = unprojectGlobe((hover.lon - cx) / r, (cy - hover.lat) / r, longitude, tilt);
    if (loc) {
      hoverLat.textContent = `${Math.abs(loc.lat).toFixed(4)}° ${loc.lat >= 0 ? "N" : "S"}`;
      hoverLon.textContent = `${Math.abs(loc.lon).toFixed(4)}° ${loc.lon >= 0 ? "E" : "W"}`;
    }
  } else { hoverLat.textContent = "—"; hoverLon.textContent = "—"; }
  dirty = false;
  if (!motion.matches || focusTarget) start();
}

function start() {
  if (!raf && visible && !document.hidden) {
    previous = 0;
    raf = requestAnimationFrame(frame);
  }
}

function syncScroll() {
  scrollY = window.scrollY;
  dirty = true;
  sceneDirty = true;
  start();
}

function onScroll() {
  syncScroll();
}

function renderGallery() {
  const place = globeLocations[selectedPlace] || globeLocations[0];
  const photos = place.photos || [];
  const hasPhotos = photos.length > 0;
  if (hasPhotos && photoIndex >= photos.length) photoIndex = 0;
  galleryEnglish.textContent = place.english;
  galleryTitle.textContent = place.name;
  photoCity.textContent = place.english.toUpperCase();
  placeCoordinates.textContent = `${Math.abs(place.lat).toFixed(2)}° ${place.lat >= 0 ? "N" : "S"} · ${Math.abs(place.lon).toFixed(2)}° ${place.lon >= 0 ? "E" : "W"}`;
  photoFront.classList.toggle("is-empty", !hasPhotos);
  photoBackOne.classList.toggle("is-empty", !hasPhotos);
  photoBackTwo.classList.toggle("is-empty", !hasPhotos);
  galleryImage.hidden = !hasPhotos;
  photoPlaceholder.hidden = hasPhotos;
  if (hasPhotos) {
    const current = photos[photoIndex];
    galleryImage.src = current.src;
    galleryImage.alt = current.alt || `${place.name} photo ${photoIndex + 1}`;
    photoCount.textContent = `${photoIndex + 1} / ${photos.length}`;
  } else {
    galleryImage.removeAttribute("src");
    galleryImage.alt = "";
    photoCount.textContent = "NO PHOTOS";
  }
  const multiple = photos.length > 1;
  photoPrev.hidden = !multiple;
  photoNext.hidden = !multiple;
  photoPrev.disabled = !multiple;
  photoNext.disabled = !multiple;
  pins.forEach((pin, i) => pin.classList.toggle("is-active", i === selectedPlace));
  copy.querySelectorAll<HTMLElement>("[data-location]").forEach((btn) => {
    const active = Number(btn.dataset.location) === selectedPlace;
    btn.classList.toggle("is-active", active);
    if (btn.hasAttribute("aria-pressed")) btn.setAttribute("aria-pressed", String(active));
  });
}

function animateGallery(direction = 1) {
  renderGallery();
  if (motion.matches || !photoDeck.animate) return;
  const generation = ++galleryGeneration;
  galleryAnimation?.cancel();
  const outgoing = photoFront.cloneNode(true) as HTMLElement;
  outgoing.classList.add("photo-outgoing");
  outgoing.style.pointerEvents = "none";
  photoDeck.appendChild(outgoing);
  const shiftX = direction >= 0 ? -42 : 42;
  const rotate = direction >= 0 ? -4.5 : 4.5;
  const outAnim = outgoing.animate([
    { transform: "translate3d(0,0,0) rotate(0deg)", opacity: 1 },
    { transform: `translate3d(${shiftX}px,-10px,0) rotate(${rotate}deg)`, opacity: 0 }
  ], { duration: 280, easing: "cubic-bezier(.22,1,.36,1)", fill: "forwards" });
  const inAnim = photoFront.animate([
    { transform: "translate3d(0,14px,0) scale(.985)", opacity: .72 },
    { transform: "translate3d(0,0,0) scale(1)", opacity: 1 }
  ], { duration: 320, easing: "cubic-bezier(.22,1,.36,1)" });
  const cleanup = () => {
    if (generation !== galleryGeneration) return;
    outgoing.remove();
    galleryAnimation = null;
  };
  galleryAnimation = outAnim;
  outAnim.onfinish = cleanup;
  outAnim.oncancel = cleanup;
  inAnim.onfinish = () => { if (generation === galleryGeneration) galleryAnimation = null; };
}

function openPlace(index: number, trigger?: HTMLElement | null) {
  const safeIndex = ((index % globeLocations.length) + globeLocations.length) % globeLocations.length;
  const place = globeLocations[safeIndex];
  const alreadyOpen = galleryOpen && selectedPlace === safeIndex;
  selectedPlace = safeIndex;
  photoIndex = 0;
  if (trigger) returnFocus = trigger;
  focusTarget = {lon:-place.lon, lat:place.lat * .7};
  galleryOpen = true;
  gallery.hidden = false;
  pins.forEach((pin) => pin.setAttribute("aria-expanded", String(Number(pin.dataset.pin) === safeIndex)));
  if (!alreadyOpen) animateGallery(1);
  else renderGallery();
  dirty = true; start();
}

function closePlace(restoreFocus = true) {
  const hadFocus = gallery.contains(document.activeElement);
  galleryGeneration++;
  galleryAnimation?.cancel();
  galleryAnimation = null;
  photoDeck.querySelectorAll(".photo-outgoing").forEach((el) => el.remove());
  galleryOpen = false;
  selectedPlace = -1;
  gallery.hidden = true;
  pins.forEach((pin) => { pin.classList.remove("is-active"); pin.setAttribute("aria-expanded", "false"); });
  copy.querySelectorAll<HTMLElement>("[data-location]").forEach((btn) => {
    btn.classList.remove("is-active");
    if (btn.hasAttribute("aria-pressed")) btn.setAttribute("aria-pressed", "false");
  });
  if (restoreFocus && (hadFocus || returnFocus)) (returnFocus || globeInput).focus({preventScroll:true});
  returnFocus = null;
  dirty = true; start();
}

function stepPhoto(delta: number) {
  const place = globeLocations[selectedPlace] || globeLocations[0];
  const count = place.photos?.length || 0;
  if (count <= 1) return;
  photoIndex = (photoIndex + delta + count) % count;
  animateGallery(delta);
}

globeInput.addEventListener("pointerdown", (e) => {
  if (e.button > 0) return;
  focusTarget = null;
  drag = true; dragMoved = false; pointerId = e.pointerId; lastX = e.clientX; lastY = e.clientY;
  velocityLon = 0; velocityTilt = 0;
  cachedEarthRect = earth.getBoundingClientRect();
  globeInput.setPointerCapture(e.pointerId);
  dirty = true; start();
});
globeInput.addEventListener("pointermove", (e) => {
  const rect = earth.getBoundingClientRect();
  cachedEarthRect = rect;
  hover = {lat:e.clientY - rect.top, lon:e.clientX - rect.left};
  if (!drag || e.pointerId !== pointerId) { dirty = true; start(); return; }
  const dx = e.clientX - lastX, dy = e.clientY - lastY;
  if (Math.hypot(dx, dy) > 3) dragMoved = true;
  lastX = e.clientX; lastY = e.clientY;
  const sensitivity = compactRendering.matches ? .36 : .28;
  const dLon = dx * sensitivity;
  const dTilt = dy * .005;
  longitude += dLon;
  tilt = Math.max(-1.15, Math.min(1.15, tilt + dTilt));
  velocityLon = dLon / 16;
  velocityTilt = dTilt / 16;
  sceneDirty = true;
  dirty = true; start();
});
const endDrag = (e: PointerEvent) => {
  if (!drag || e.pointerId !== pointerId) return;
  drag = false;
  if (globeInput.hasPointerCapture(e.pointerId)) globeInput.releasePointerCapture(e.pointerId);
  pointerId = null;
  dirty = true; start();
};
globeInput.addEventListener("pointerup", endDrag);
globeInput.addEventListener("pointercancel", endDrag);
globeInput.addEventListener("pointerleave", () => { hover = null; cachedEarthRect = null; dirty = true; start(); });
globeInput.addEventListener("keydown", (e) => {
  const step = e.shiftKey ? 15 : 5;
  const tiltStep = e.shiftKey ? .18 : .07;
  if (e.key === "ArrowLeft") { e.preventDefault(); focusTarget = null; longitude -= step; sceneDirty = true; dirty = true; start(); }
  else if (e.key === "ArrowRight") { e.preventDefault(); focusTarget = null; longitude += step; sceneDirty = true; dirty = true; start(); }
  else if (e.key === "ArrowUp") { e.preventDefault(); focusTarget = null; tilt = Math.max(-1.15, tilt - tiltStep); sceneDirty = true; dirty = true; start(); }
  else if (e.key === "ArrowDown") { e.preventDefault(); focusTarget = null; tilt = Math.min(1.15, tilt + tiltStep); sceneDirty = true; dirty = true; start(); }
});
globeInput.addEventListener("click", (e) => {
  if (dragMoved) { dragMoved = false; return; }
  const rect = earth.getBoundingClientRect();
  const {r, x: cx, y: cy} = globeGeometry();
  const clickX = e.clientX - rect.left, clickY = e.clientY - rect.top;
  let best = -1, bestDist = 28;
  pinPositions.forEach((p, i) => {
    if (p.z < 0) return;
    const d = Math.hypot(p.x - clickX, p.y - clickY);
    if (d < bestDist) { bestDist = d; best = i; }
  });
  if (best >= 0) { openPlace(best, globeInput); return; }
  const loc = unprojectGlobe((clickX - cx) / r, (cy - clickY) / r, longitude, tilt);
  if (!loc) return;
  let nearest = 0, nearestAngle = Infinity;
  globeLocations.forEach((place, i) => {
    const angle = Math.hypot(place.lat - loc.lat, place.lon - loc.lon);
    if (angle < nearestAngle) { nearestAngle = angle; nearest = i; }
  });
  if (nearestAngle < 28) openPlace(nearest, globeInput);
});
pins.forEach((pin, i) => pin.addEventListener("click", (e) => { e.stopPropagation(); openPlace(i, pin); }));
copy.querySelectorAll<HTMLElement>("[data-location]").forEach((btn) => {
  btn.addEventListener("click", () => {
    const index = Number(btn.dataset.location);
    if (galleryOpen && selectedPlace === index) closePlace(true);
    else openPlace(index, btn);
  });
});
galleryClose.addEventListener("click", () => closePlace(true));
photoPrev.addEventListener("click", () => stepPhoto(-1));
photoNext.addEventListener("click", () => stepPhoto(1));
document.addEventListener("keydown", (e) => {
  if (!galleryOpen) return;
  if (e.key === "Escape") { e.preventDefault(); closePlace(true); }
  else if (e.key === "ArrowLeft") { e.preventDefault(); stepPhoto(-1); }
  else if (e.key === "ArrowRight") { e.preventDefault(); stepPhoto(1); }
});
window.addEventListener("scroll", onScroll, {passive:true});
window.addEventListener("resize", resize, {passive:true});
window.addEventListener("pagehide", () => { visible = false; if (raf) { cancelAnimationFrame(raf); raf = 0; } }, {passive:true});
window.addEventListener("pageshow", () => { visible = true; syncScroll(); resize(); }, {passive:true});
document.addEventListener("visibilitychange", () => {
  visible = !document.hidden;
  if (visible) { syncScroll(); start(); }
  else if (raf) { cancelAnimationFrame(raf); raf = 0; }
}, {passive:true});
new IntersectionObserver((entries) => {
  visible = entries.some((entry) => entry.isIntersecting);
  if (visible) { syncScroll(); start(); }
  else if (raf) { cancelAnimationFrame(raf); raf = 0; }
}, {rootMargin: "120px 0px"}).observe(journey);

const mapRequest = fetch("/data/countries.json")
  .then((r) => { if (!r.ok) throw new Error("Map unavailable"); return r.json(); })
  .then((data: {features:GeoFeature[]}) => {
    land = {
      type: "MultiPolygon",
      coordinates: data.features.flatMap((f) => prepareGlobePolygons(f.geometry).map((p) => p.coordinates))
    };
    sceneDirty = true; dirty = true; start();
  })
  .catch(() => { mapStatus.hidden = false; mapStatus.textContent = "Map outlines could not load. Showing the coordinate grid."; });

function updateClock() {
  document.querySelector<HTMLElement>("[data-world-clock]")!.textContent = new Date().toLocaleTimeString("en-GB",{timeZone:globeLocations[Math.max(0,selectedPlace)].timeZone,hour12:false});
  document.querySelector<HTMLElement>("[data-hero-clock]")!.textContent = `LOCAL ${new Date().toLocaleTimeString("en-GB", {hour12:false,hour:"2-digit",minute:"2-digit"})}`;
}
updateClock();
const clockTimer = window.setInterval(() => { if (!document.hidden && visible) updateClock(); }, 1000);
window.addEventListener("pagehide", () => window.clearInterval(clockTimer), { passive: true });

resize();
const fontsReady = document.fonts?.ready ?? Promise.resolve();
Promise.all([fontsReady, mapRequest]).finally(() => {
  // Re-measure and redraw after fonts settle so hero mask metrics and globe layers match final layout.
  lastGeometry = "";
  resize();
  syncScroll();
});
locationButtons.forEach((btn, i) => { if (i === 0) btn.classList.remove("is-active"); });
coastStep();
