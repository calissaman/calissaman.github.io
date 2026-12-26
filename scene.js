import {
  nightAt,
  bloomAt,
  minutesInZone,
  formatMinutes,
  pairedClockMinutes,
  sceneLayout,
  inWaterSurface,
  inOpenSky,
  createSimulation,
  addRipple,
  stepSimulation,
} from "./scene-model.js?v=20260919-128";
import {
  createRenderer,
  drawWaterFallback,
} from "./scene-renderer.js?v=20261226-169";
import {
  createSceneLighting,
  lightButtonRect,
  SCENE_LIGHTS,
} from "./scene-lighting.js?v=20261215-165";
import { createYellowWindows } from "./yellow-windows.js?v=20261215-165";
import { createFlowers } from "./scene-flowers.js?v=20261227-170";
import {
  BLUE_MOON_TRACK,
  MERLION_TRACK,
  MONOGRAM_TRACK,
  MORNING_GLORY_TRACK,
  setupAudio,
  TAN_HUA_TRACK,
} from "./audio.js?v=20261215-166";
import { setupTimeScroller } from "./time-scroller.js?v=20261215-166";
import {
  createWindows,
  prepareMerlionImage,
} from "./scene-windows.js?v=20261215-166";
import { createGardenVisitor } from "./garden-visitor.js?v=20260913-57";
import {
  createDaylightEffects,
  daylightAt,
} from "./daylight-effects.js?v=20261226-169";
import { createAfterRain } from "./after-rain.js?v=20261226-169";
import { createWaterSurface } from "./water-surface.js?v=20261226-169";
import { createSceneResolution } from "./scene-resolution.js?v=20260913-40";
import {
  morningGloryAt,
  drawMorningGlory,
  MORNING_GLORY_BLOOMS,
} from "./morning-glory.js?v=20260914-75";
import {
  drawTableSetting,
  tableSettingAt,
  NIGHT_TABLE_RECT,
  prepareTableImage,
  prepareDinnerSprite,
} from "./scene-table.js?v=20260915-84";

import {
  createTreeBlooms,
  TREE_HOTSPOTS,
} from "./tree-blooms.js?v=20261226-168";

const TAN_HUA_BLOOMS = Object.freeze([
  { x: 701, y: 690, angle: -0.24 },
  { x: 744, y: 681, angle: 0.18 },
]);

const BISTRO_TABLE_BOTTOM = 793;

const SCENE_ART = "assets/scene/";

function fetchArt(file, priority) {
  return new Promise((resolve) => {
    const image = new Image();
    image.fetchPriority = priority;
    image.onload = () => resolve(image);
    image.onerror = () => resolve(null);
    image.src = SCENE_ART + file;
  });
}

// Each light has one unlit patch, followed by its optional glow, in atlas order.
function readLightAtlas(image) {
  let y = 0;
  function crop([, , width, height]) {
    const patch = document.createElement("canvas");
    patch.width = width;
    patch.height = height;
    patch.getContext("2d").drawImage(
      image, 0, y, width, height, 0, 0, width, height,
    );
    y += height;
    return patch;
  }
  return SCENE_LIGHTS.map(({ rect, glowRect }) => [
    crop(rect),
    glowRect ? crop(glowRect) : null,
  ]);
}

export function createScene({ onThemeChange } = {}) {
  const hero = document.querySelector(".shophouse-hero");
  if (!hero) return null;
  const audio = setupAudio();
  const stage = hero.querySelector(".scene-stage"),
    canvas = hero.querySelector(".scene-canvas"),
    objects = hero.querySelector(".scene-objects"),
    ctx = objects.getContext("2d");
  const fallback = hero.querySelector(".scene-fallback");
  const nightFallback = document.createElement("img");
  nightFallback.className = "scene-fallback";
  nightFallback.alt = "";
  nightFallback.style.opacity = "0";
  stage.insertBefore(nightFallback, canvas);

  const streets = [null, null];
  const foliage = [null, null];
  const atlases = [null, null];
  const lightPatches = new Map();
  const requestedTones = new Set();
  const facades = Array.from({ length: 2 }, () => {
    const image = document.createElement("img");
    image.className = "scene-details";
    image.alt = "";
    image.hidden = true;
    stage.append(image);
    return image;
  });
  let renderer = null;
  let triedRenderer = false;
  let seenStreet = false;
  let bloom = null,
    greenBud = null,
    morningGlory = null,
    angsanaFlower = null;
  let flowers = null;
  const tableAssets = {};
  const enabledBlooms = { trumpet: false, angsana: false };
  const windowLoads = new Set();

  // A single queued frame picks up any art that finished between paints.
  function loadImage(file, priority = "auto") {
    return fetchArt(file, priority).then((image) => {
      if (image) requestDraw();
      return image;
    });
  }

  function loadWindowImage(key) {
    if (windowLoads.has(key)) return;
    const files = {
      gallery: "ceramics-gallery-interior-v2.webp",
      ground: "floral-salon-interior.webp",
      shutters: "green-shutters-closed.jpg",
      otter: "otter-window.webp",
      merlion: "merlion-plush.webp",
    };
    windowLoads.add(key);
    loadImage(files[key], "high").then((image) => {
      if (!image) {
        windowLoads.delete(key);
        status.textContent = "This window's artwork could not load. Try opening it again.";
        return;
      }
      if (key === "gallery" || key === "ground") {
        yellowWindows.setInterior(key, image);
      } else {
        const sprite = key === "merlion" ? prepareMerlionImage(image) : image;
        windows.setImage(key, sprite);
      }
    });
  }

  async function loadTone(index) {
    if (requestedTones.has(index)) return;
    requestedTones.add(index);
    const tone = index ? "night" : "day";
    let base = await loadImage(`street-${tone}-lit.webp`, "high");
    if (!base) {
      base = await loadImage(`${tone}-v13.png?v=20260918-123`);
    }
    if (!base) {
      if (!seenStreet) loadTone(1 - index);
      return;
    }
    streets[index] = base;
    const day = streets[0] || base;
    const night = streets[1] || base;
    if (fallback.src !== day.src) fallback.src = day.src;
    if (nightFallback.src !== night.src) nightFallback.src = night.src;
    yellowWindows.setStreetImages(day, night);
    renderer?.setStreetImages(day, night);
    if (!seenStreet) {
      seenStreet = true;
      // Start the renderer after the shutter controls and the scene are in place.
      requestAnimationFrame(() => {
        initializeRenderer();
        draw();
        startSceneSprites();
      });
    }
    const facade = facades[index];
    facade.onload = () => {
      facade.hidden = false;
      requestDraw();
    };
    facade.decoding = "async";
    facade.src = SCENE_ART + `facade-detail-${tone}.webp`;
    loadImage(`street-foliage-${tone}.webp`).then((image) => {
      foliage[index] = image;
    });
    const atlas = await loadImage(`street-lights-${tone}.webp`);
    if (atlas) {
      atlases[index] = readLightAtlas(atlas);
      const dayAtlas = atlases[0] || atlases[1];
      const nightAtlas = atlases[1] || atlases[0];
      SCENE_LIGHTS.forEach((light, i) => {
        lightPatches.set(light.id, [
          dayAtlas[i][0], nightAtlas[i][0], dayAtlas[i][1], nightAtlas[i][1],
        ]);
      });
    }
  }

  function initializeRenderer() {
    if (triedRenderer || !seenStreet) return;
    triedRenderer = true;
    try {
      renderer = createRenderer(
        canvas,
        streets[0] || streets[1],
        streets[1] || streets[0],
      );
    } catch (error) {
      console.warn("Using static scene fallback.", error);
    }
    canvas.classList.toggle("is-ready", Boolean(renderer));
  }
  const seasonalArt = new Set();
  function whenNeeded(file, accept) {
    if (seasonalArt.has(file)) return;
    seasonalArt.add(file);
    loadImage(file).then((image) => {
      if (image) accept(image);
      else seasonalArt.delete(file);
    });
  }
  function loadSeasonalArt() {
    if (targetMorningGlory > 0) whenNeeded("morning-glory.webp", (image) => {
      morningGlory = image;
      updateFlowerTargets();
    });
    if (targetBloom > 0) whenNeeded("bloom.webp", (image) => {
      bloom = image;
      updateFlowerTargets();
    });
    if (tableSettingAt(environmentTime) === "coffee") {
      whenNeeded("kopi-160.webp", (image) => {
        tableAssets.kopiCup = prepareTableImage(image);
      });
    } else {
      whenNeeded("dinner-448.webp", (image) => {
        tableAssets.dayTable = prepareDinnerSprite(image);
        tableAssets.nightTable = prepareDinnerSprite(image, { night: true });
        tableAssets.unlitTable = prepareDinnerSprite(image, { unlit: true });
      });
    }
  }

  function startSceneSprites() {
    loadImage("blonde-raccoon-cream.webp").then((image) => {
      gardenVisitor.setImage(image);
    });
    loadSeasonalArt();
    loadImage("bud.webp").then((bud) => {
      if (!bud) return;
      greenBud = document.createElement("canvas");
      greenBud.width = bud.width;
      greenBud.height = bud.height;
      const paint = greenBud.getContext("2d");
      paint.drawImage(bud, 0, 0);
      paint.globalCompositeOperation = "source-atop";
      paint.fillStyle = "rgba(91,119,39,.68)";
      paint.fillRect(0, 0, bud.width, bud.height);
    });
    loadImage("angsana-flower.webp").then((image) => {
      angsanaFlower = image;
      enableTree("angsana", Boolean(image));
    });
    Promise.all([
      loadImage("trumpet-front-256.webp"),
      loadImage("trumpet-side-256.webp"),
    ]).then(([front, side]) => {
      const sprites = [
        {
          image: front,
          view: "front",
          crop: [8, 8, 240, 240],
          origin: [232 / 480, 300 / 480],
          petalLengths: [0.61, 0.53, 0.42, 0.38, 0.53],
          edges: [-2.16, -0.78, 0.2, 1.58, 2.95, Math.PI * 2 - 2.16],
        },
        {
          image: side,
          view: "side",
          crop: [0, 0, 256, 256],
          origin: [0.57, 0.5],
          // Share the long trumpet between the two lower petals so both
          // pieces retain a readable pink-to-turquoise edge at phone size.
          petalLengths: [0.43, 0.4, 0.48, 0.34, 0.4],
          edges: [-2.55, -1.1, 0.2, 1.3, 2.36, Math.PI * 2 - 2.55],
        },
      ].filter((sprite) => sprite.image);
      if (sprites.length) {
        flowers = createFlowers({
          stage,
          sim,
          sprites,
          sourcePoint,
          getLayout: () => layout,
          isReduced: () => reduced,
          announce(message) {
            status.textContent = message;
          },
        });
      }
      enableTree("trumpet", Boolean(flowers));
    });
  }
  const sim = createSimulation();
  const afterRain = createAfterRain(sim);
  const scrollLink = hero.querySelector(".scene-scroll");
  let scrollLabel = null;
  const waterSurface = createWaterSurface();
  const rippleButton = document.createElement("button");
  rippleButton.type = "button";
  rippleButton.className = "make-ripples";
  rippleButton.textContent = "Make ripples";
  stage.querySelector(".angsana-hotspot").after(rippleButton);
  function rippleAt(x, y) {
    addRipple(sim, x, y);
    status.textContent = "Ripples spread across the water.";
    if (reduced) manualMotion = true;
    requestDraw();
  }
  // Keep the wave clear of the focus label, even on the portrait crop.
  rippleButton.addEventListener("click", () => rippleAt(935, 948));
  const daylightEffects = createDaylightEffects();
  let down = null;
  const resolution = createSceneResolution();
  const media = matchMedia("(prefers-reduced-motion: reduce)");
  const touchScreen = matchMedia("(pointer: coarse)");
  const saveData = Boolean(navigator.connection?.saveData);
  let movingUntil = 0, nextAmbient = 0, manualMotion = false;
  let reduced = media.matches,
    visible = true,
    frame = 0,
    last = 0,
    width = 0,
    height = 0,
    layout,
    pixelRatio = 1,
    requestedRatio = 0;
  let city = "singapore",
    live = true,
    environmentTime = minutesInZone(new Date(), city),
    targetNight = nightAt(environmentTime),
    displayNight = targetNight,
    targetDaylight = daylightAt(environmentTime),
    displayDaylight = targetDaylight,
    targetBloom = bloomAt(environmentTime),
    displayBloom = targetBloom,
    targetMorningGlory = morningGloryAt(environmentTime),
    displayMorningGlory = targetMorningGlory;
  let displayedTheme = "",
    minuteTimer;
  const clockToggle = hero.querySelector(".clock-toggle"),
    clockValue = hero.querySelector(".clock-value"),
    clockCity = hero.querySelector(".clock-city"),
    timePanel = hero.querySelector(".time-panel"),
    range = hero.querySelector("#environment-time"),
    mode = hero.querySelector(".time-mode"),
    status = hero.querySelector(".scene-status");
  const lighting = createSceneLighting({
    stage,
    patches: lightPatches,
    announce(message) {
      status.textContent = message;
    },
  });
  const pinkDoorButton = document.createElement("button");
  pinkDoorButton.type = "button";
  pinkDoorButton.className = "scene-hotspot scene-light-switch";
  pinkDoorButton.setAttribute("aria-label", "Play Ain't In LA by ADÉLA");
  pinkDoorButton.title = "Play Ain't In LA by ADÉLA";
  pinkDoorButton.addEventListener("click", () => {
    audio?.playHiddenTrack();
    status.textContent = "Playing Ain't In LA by ADÉLA.";
  });
  stage.append(pinkDoorButton);
  const bistroTableLink = document.createElement("a");
  bistroTableLink.href = "https://aiomakase.live/";
  bistroTableLink.className = "scene-hotspot bistro-table-hotspot";
  bistroTableLink.setAttribute(
    "aria-label",
    "Visit AI Omakase from the dining table",
  );
  bistroTableLink.title = "Visit AI Omakase";
  stage.append(bistroTableLink);
  const omakaseNote = hero.querySelector(".omakase-note");
  const offMenu = omakaseNote.querySelector(".omakase-off-menu");
  const omakaseSign = document.createElement("button");
  omakaseSign.type = "button";
  omakaseSign.className = "scene-hotspot omakase-sign";
  omakaseSign.setAttribute("aria-haspopup", "dialog");
  omakaseSign.setAttribute("aria-label", "Open the AI Omakase speakeasy note");
  const tubes = document.createElement("span");
  tubes.textContent = "AI OMAKASE";
  tubes.setAttribute("aria-hidden", "true");
  omakaseSign.append(tubes);
  omakaseSign.addEventListener("click", () => {
    offMenu.open = false;
    omakaseNote.showModal();
  });
  stage.append(omakaseSign);
  const monogramButton = document.querySelector(".footer-monogram");
  monogramButton?.addEventListener("click", () => {
    audio?.playHiddenTrack(MONOGRAM_TRACK);
    status.textContent = "Playing Finest Thing by RESCENE.";
  });
  function createFlowerTrackButton({ className, label, track }) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = `scene-hotspot flower-song-hotspot ${className}`;
    button.setAttribute("aria-label", label);
    button.title = label;
    button.addEventListener("click", () => {
      audio?.playHiddenTrack(track);
      status.textContent = `Playing ${track.title} by ${track.artist}.`;
    });
    stage.append(button);
    return button;
  }
  const tanHuaButtons = TAN_HUA_BLOOMS.map((_, index) =>
    createFlowerTrackButton({
      className: "tan-hua-song-hotspot",
      label: `Play A Rainy Morning Extended by Kashiwa Daisuke from tan hua ${index + 1}`,
      track: TAN_HUA_TRACK,
    }),
  );
  const morningGloryButtons = MORNING_GLORY_BLOOMS.map((_, index) =>
    createFlowerTrackButton({
      className: "morning-glory-song-hotspot",
      label: `Play Greenery Rain by Kashiwa Daisuke from morning glory ${index + 1}`,
      track: MORNING_GLORY_TRACK,
    }),
  );
  lighting.update(environmentTime);
  lighting.step(1);
  const yellowWindows = createYellowWindows({
    stage,
    loadInterior: loadWindowImage,
    lightPatches,
    lights: SCENE_LIGHTS,
    getLightAmount: (id) => lighting.amountFor(id),
    announce: (message) => {
      status.textContent = message;
    },
  });
  const windows = createWindows({
    stage,
    loadImage: loadWindowImage,
    announce(message) {
      status.textContent = message;
    },
    onMerlionClick() {
      audio?.playHiddenTrack(MERLION_TRACK);
      status.textContent = "Playing Blue Night by Michael Learns To Rock.";
    },
  });
  const gardenVisitor = createGardenVisitor({
    stage,
    announce(message) {
      status.textContent = message;
    },
  });
  const timeScroller = setupTimeScroller({
    panel: timePanel,
    onTimeChange(minutes) {
      environmentTime = minutes;
      live = false;
      syncTime();
    },
  });
  const names = {
    singapore: "Singapore",
    san_francisco: "San Francisco",
    local: "Local time",
  };
  const musicMenu = hero.querySelector(".music-menu");
  function syncTime() {
    if (!live) movingUntil = performance.now() + 1400;
    clearTimeout(minuteTimer);
    if (live && visible && !document.hidden)
      minuteTimer = setTimeout(syncTime, 60020 - Date.now() % 60000);
    if (live) environmentTime = minutesInZone(new Date(), city);
    targetNight = nightAt(environmentTime);
    if (targetNight < 1) loadTone(0);
    if (targetNight > 0) loadTone(1);
    targetDaylight = daylightAt(environmentTime);
    targetBloom = bloomAt(environmentTime);
    targetMorningGlory = morningGloryAt(environmentTime);
    if (seenStreet) loadSeasonalArt();
    updateFlowerTargets();
    requestDraw();
    updateClock();
  }
  function updateFlowerTargets() {
    const tanHuaVisible = Boolean(bloom && targetBloom > 0.1);
    const morningGloryVisible = Boolean(
      morningGlory && targetMorningGlory > 0.1,
    );
    tanHuaButtons.forEach((button) => {
      button.hidden = !tanHuaVisible;
    });
    morningGloryButtons.forEach((button) => {
      button.hidden = !morningGloryVisible;
    });
  }
  function updateClock() {
    clockValue.textContent = formatMinutes(environmentTime);
    clockCity.textContent = names[city];
    range.value = String(environmentTime);
    range.setAttribute("aria-valuetext", formatMinutes(environmentTime));
    mode.textContent = live
      ? `Live ${names[city].toLowerCase()}`
      : `Exploring ${formatMinutes(environmentTime)}`;
    const paired = pairedClockMinutes(environmentTime, city);
    hero.querySelector("#sg-clock").textContent = formatMinutes(
      paired.singapore,
    );
    hero.querySelector("#sf-clock").textContent = formatMinutes(
      paired.san_francisco,
    );
    timeScroller.update({
      minutes: environmentTime,
      city,
      live,
      sgMinutes: paired.singapore,
      sfMinutes: paired.san_francisco,
    });
    windows.update(environmentTime);
    lighting.update(environmentTime);
    const theme = targetNight > 0.45 ? "dark" : "light";
    if (displayedTheme !== theme) {
      displayedTheme = theme;
      onThemeChange?.(theme);
    }
  }
  function openTime(open) {
    if (!open) timeScroller.cancel();
    timePanel.hidden = !open;
    clockToggle.setAttribute("aria-expanded", String(open));
    if (open) timeScroller.focus();
    else clockToggle.focus();
  }
  clockToggle.addEventListener("click", () => openTime(timePanel.hidden));
  hero
    .querySelector(".time-close")
    .addEventListener("click", () => openTime(false));
  document.addEventListener("pointerdown", (e) => {
    if (musicMenu.open && !e.target.closest(".scene-sound"))
      musicMenu.open = false;
    if (!timePanel.hidden && !e.target.closest(".scene-clock")) {
      timeScroller.cancel();
      timePanel.hidden = true;
      clockToggle.setAttribute("aria-expanded", "false");
    }
  });
  timePanel.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      e.stopPropagation();
      openTime(false);
    }
  });
  range.addEventListener("input", () => {
    environmentTime = Number(range.value);
    live = false;
    syncTime();
  });
  hero.querySelectorAll("[data-city]").forEach((button) =>
    button.addEventListener("click", () => {
      timeScroller.cancel();
      city = button.dataset.city;
      live = true;
      hero
        .querySelectorAll("[data-city]")
        .forEach((b) => b.setAttribute("aria-pressed", String(b === button)));
      syncTime();
    }),
  );
  hero.querySelector(".return-local").addEventListener("click", () => {
    timeScroller.cancel();
    city = "singapore";
    live = true;
    hero
      .querySelectorAll("[data-city]")
      .forEach((b) =>
        b.setAttribute("aria-pressed", String(b.dataset.city === city)),
      );
    syncTime();
  });
  const hotspots = TREE_HOTSPOTS;
  function resizeCanvasBuffers() {
    const bufferWidth = Math.round(width * pixelRatio);
    const bufferHeight = Math.round(height * pixelRatio);
    for (const c of [canvas, objects]) {
      if (c.width !== bufferWidth || c.height !== bufferHeight) {
        c.width = bufferWidth;
        c.height = bufferHeight;
      }
    }
  }
  function resize() {
    const nextWidth = stage.clientWidth;
    const nextHeight = stage.clientHeight;
    if (!nextWidth || !nextHeight) return;
    const geometryChanged = width !== nextWidth || height !== nextHeight;
    const native = window.devicePixelRatio || 1;
    // Zooming enlarges the stage itself. Keep the moving layers close to
    // their source resolution on phones. The façades retain the 2x art.
    const hd = stage.closest(".hd-view");
    const dpr = hd
      ? Math.max(1, Math.min(Math.max(native, 1.5), 3072 / nextWidth))
      : Math.max(native, 1.25);
    if (!geometryChanged && requestedRatio === dpr) return;
    requestedRatio = dpr;
    down = null;
    width = nextWidth;
    height = nextHeight;
    layout = sceneLayout(width, height);
    // Cache the text bounds on resize so the brightest reflections pass behind it.
    scrollLabel = null;
    if (scrollLink && !hd) {
      const link = scrollLink.getBoundingClientRect();
      const bounds = stage.getBoundingClientRect();
      scrollLabel = {
        left: (link.left - bounds.left - layout.x) / layout.scale,
        right: (link.right - bounds.left - layout.x) / layout.scale,
        top: (link.top - bounds.top - layout.y) / layout.scale,
        bottom: (link.bottom - bounds.top - layout.y) / layout.scale,
      };
    }
    sim.waterExitY = (height - layout.y) / layout.scale;
    hero.style.setProperty(
      "--scene-art-bottom",
      `${layout.y + 1024 * layout.scale}px`,
    );
    for (const facade of facades) {
      Object.assign(facade.style, {
        left: `${layout.x + 410 * layout.scale}px`,
        top: `${layout.y}px`,
        width: `${860 * layout.scale}px`,
        height: `${832 * layout.scale}px`,
      });
    }
    if (geometryChanged) {
      waterSurface.resize({ width, height, layout });
      daylightEffects.resize({ width, height, layout });
    }
    pixelRatio = resolution.resize(
      { width, height, dpr },
      performance.now(),
    );
    resizeCanvasBuffers();
    for (const img of [fallback, nightFallback]) {
      Object.assign(img.style, {
        width: `${1536 * layout.scale}px`,
        maxWidth: "none",
        height: `${1024 * layout.scale}px`,
        left: `${layout.x}px`,
        top: `${layout.y}px`,
        objectFit: "fill",
        maskImage: "none",
      });
    }
    for (const {
      selector,
      clip,
      rect: [x, y, w, h],
    } of hotspots) {
      Object.assign(hero.querySelector(selector).style, {
        clipPath: clip,
        left: `${layout.x + x * layout.scale}px`,
        top: `${layout.y + y * layout.scale}px`,
        width: `${w * layout.scale}px`,
        height: `${h * layout.scale}px`,
      });
    }
    rippleButton.style.left = `${layout.x + 620 * layout.scale}px`;
    rippleButton.style.top = `${layout.y + 888 * layout.scale}px`;
    windows.resize(layout);
    lighting.resize(layout);
    Object.assign(
      pinkDoorButton.style,
      lightButtonRect({ rect: [792, 558, 90, 193] }, layout),
    );
    Object.assign(
      omakaseSign.style,
      lightButtonRect({ rect: [1129, 601, 65, 23] }, layout, 44),
    );
    omakaseSign.style.setProperty("--sign-width", `${62 * layout.scale}px`);
    Object.assign(
      bistroTableLink.style,
      lightButtonRect(
        {
          rect: [
            NIGHT_TABLE_RECT.x,
            NIGHT_TABLE_RECT.y,
            NIGHT_TABLE_RECT.width,
            BISTRO_TABLE_BOTTOM - NIGHT_TABLE_RECT.y,
          ],
        },
        layout,
        44,
      ),
    );
    TAN_HUA_BLOOMS.forEach(({ x, y }, index) => {
      Object.assign(
        tanHuaButtons[index].style,
        lightButtonRect({ rect: [x - 18, y - 18, 36, 36] }, layout, 44),
      );
    });
    MORNING_GLORY_BLOOMS.forEach(({ x, y, size }, index) => {
      Object.assign(
        morningGloryButtons[index].style,
        lightButtonRect(
          { rect: [x - size / 2, y - size / 2, size, size] },
          layout,
          44,
        ),
      );
    });
    yellowWindows.resize(layout);
    gardenVisitor.resize(layout);
    draw();
  }
  function sourcePoint(e) {
    const rect = stage.getBoundingClientRect();
    return {
      x: (e.clientX - rect.left - layout.x) / layout.scale,
      y: (e.clientY - rect.top - layout.y) / layout.scale,
    };
  }
  stage.addEventListener("pointerdown", (e) => {
    if (e.button !== 0 || !e.isPrimary || e.target.closest("button, a")) return;
    down = { x: e.clientX, y: e.clientY, id: e.pointerId };
  });
  stage.addEventListener("pointercancel", (e) => {
    if (down?.id === e.pointerId) down = null;
  });
  stage.addEventListener("pointerup", (e) => {
    if (!down || down.id !== e.pointerId) return;
    const tap = Math.hypot(e.clientX - down.x, e.clientY - down.y) < 8;
    down = null;
    const p = sourcePoint(e);
    if (tap && displayNight > 0.55 && inOpenSky(p.x, p.y)) {
      audio?.playHiddenTrack(BLUE_MOON_TRACK);
      status.textContent = "Playing Blue Moon by Zara Larsson.";
      return;
    }
    if (tap && inWaterSurface(p.x, p.y)) rippleAt(p.x, p.y);
  });
  function enableTree(kind, available) {
    enabledBlooms[kind] = available;
    const { selector } = TREE_HOTSPOTS.find((tree) => tree.kind === kind);
    const button = hero.querySelector(selector);
    button.disabled = !available;
    if (!available) button.title = `The ${kind} flower artwork could not load.`;
  }
  const treeBlooms = createTreeBlooms(sim, {
    enabled: enabledBlooms,
    getBounds: () => ({
      left: -layout.x / layout.scale,
      right: (width - layout.x) / layout.scale,
    }),
  });
  for (const { kind, selector } of TREE_HOTSPOTS) {
    const button = hero.querySelector(selector);
    const name = kind === "trumpet" ? "trumpet" : "angsana";
    button.dataset.remaining = String(treeBlooms.remaining(kind));
    button.disabled = true;
    button.addEventListener("click", () => {
      const result = treeBlooms.release(kind, { reduced });
      button.dataset.remaining = String(result.remaining);
      button.disabled = result.remaining === 0;
      button.style.pointerEvents = result.remaining === 0 ? "none" : "";
      button.setAttribute(
        "aria-label",
        `Release ${name} flowers. ${result.remaining} clicks remaining.`,
      );
      status.textContent =
        kind === "trumpet"
          ? `${result.count} trumpet ${result.count === 1 ? "flower drifts" : "flowers drift"} toward the water. ${result.remaining} clicks remaining.`
          : `An angsana bloom falls onto the ground. ${result.remaining} clicks remaining.`;
    });
  }
  function draw() {
    if (!layout) return;
    waterSurface.update({
      time: sim.time,
      reduced,
      ripples: sim.ripples,
      rippleCursor: sim.rippleCursor,
    });
    const streetDay = streets[0] || streets[1];
    const streetNight = streets[1] || streets[0];
    const lights = lighting.streetLights ? "on" : "off";
    if (stage.dataset.streetLights !== lights) stage.dataset.streetLights = lights;
    if (renderer)
      renderer.render({
        width,
        height,
        layout,
        time: sim.time,
        night: displayNight,
        daylight: displayDaylight,
        reduced,
        waterField: waterSurface.frame,
      });
    if (!renderer) {
      nightFallback.style.opacity = String(streetNight ? displayNight : 0);
      stage.style.background = `rgb(${Math.round(79 - displayNight * 75)},${Math.round(163 - displayNight * 140)},${Math.round(212 - displayNight * 164)})`;
    }
    ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    ctx.clearRect(0, 0, width, height);
    ctx.translate(layout.x, layout.y);
    ctx.scale(layout.scale, layout.scale);
    if (!renderer && streetDay)
      drawWaterFallback(ctx, {
        day: streetDay,
        nightImage: streetNight,
        layout,
        width,
        height,
        time: sim.time,
        night: displayNight,
        daylight: displayDaylight,
        reduced,
        waterField: waterSurface.frame,
      });
    const facadeOpacity = String(facades[0].hidden ? 1 : displayNight);
    if (facades[1].style.opacity !== facadeOpacity)
      facades[1].style.opacity = facadeOpacity;
    for (const [index, image] of foliage.entries()) {
      if (!image) continue;
      ctx.globalAlpha = index && foliage[0] ? displayNight : 1;
      // The baked foliage is transparent outside these two groups. Leave
      // four pixels around the leaves for filtering at fractional scales.
      if (ctx.globalAlpha) {
        ctx.drawImage(image, 319, 611, 105, 137, 319, 611, 105, 137);
        ctx.drawImage(image, 1166, 0, 370, 854, 1166, 0, 370, 854);
      }
    }
    ctx.globalAlpha = 1;
    daylightEffects.draw(ctx, {
      time: sim.time,
      night: displayNight,
      daylight: displayDaylight,
      reduced,
      waterField: waterSurface.frame,
    });
    lighting.draw(ctx, displayNight, { time: sim.time, reduced });
    yellowWindows.draw(ctx, displayNight);
    windows.draw(ctx, displayNight);
    drawTableSetting(ctx, tableAssets, {
      night: displayNight,
      bistroLight: lighting.bistroLight,
      minutes: environmentTime,
      time: sim.time,
      reduced,
    });
    gardenVisitor.draw(ctx, displayNight);
    drawMorningGlory(ctx, morningGlory, displayMorningGlory, displayNight);
    afterRain.draw(ctx, {
      label: scrollLabel,
      night: displayNight,
      reduced,
      layout,
      waterField: waterSurface.frame,
    });
    flowers?.draw(ctx, displayNight);
    treeBlooms.draw(ctx, angsanaFlower, displayNight);
    for (const { x, y, angle } of TAN_HUA_BLOOMS) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(angle);
      if (greenBud && displayBloom < 0.999) {
        ctx.globalAlpha = 1 - displayBloom;
        ctx.drawImage(greenBud, -4, -13, 8, 22);
      }
      if (bloom && displayBloom > 0.001) {
        ctx.globalAlpha = displayBloom;
        const size = 12 + displayBloom * 24;
        ctx.drawImage(bloom, -size / 2, -size / 2, size, size);
      }
      ctx.restore();
    }
  }

  function requestDraw() {
    if (!frame && visible && !document.hidden) frame = requestAnimationFrame(tick);
  }
  // No idle animation loop with reduced motion. User-initiated ripples and
  // blossoms still get time to land, then leave the last frame on screen.
  function inFlight() {
    return sim.ripples.some((r) => r.active) ||
      sim.flowers.some((f) => f.active && (f.falling || f.breaking)) ||
      treeBlooms.yellow.some((f) => !f.landed);
  }
  // Sample display intervals before skipping ambient frames. Our own
  // pacing must never be mistaken for a device struggling to render.
  function tick(now) {
    frame = 0;
    if (document.hidden || !visible) return;
    const nextRatio = reduced ? pixelRatio : resolution.sample(now);
    const ambient = !reduced && (saveData || touchScreen.matches) && now > movingUntil;
    if (last && (now - last < 14 || (ambient && now + 0.5 < nextAmbient))) {
      requestDraw();
      return;
    }
    const period = 1000 / (saveData ? 24 : 30);
    nextAmbient = ambient ? (Math.abs(now - nextAmbient) < period ? nextAmbient : now) + period : 0;
    const dt = last ? (now - last) / 1000 : 0;
    last = now;
    stepSimulation(sim, dt, reduced);
    treeBlooms.step(reduced);
    afterRain.step(reduced);
    const easing = reduced ? 1 : 1 - Math.exp(-Math.min(dt, 0.05) * 4);
    displayNight += (targetNight - displayNight) * easing;
    if (Math.abs(targetNight - displayNight) < 1e-6) displayNight = targetNight;
    displayDaylight += (targetDaylight - displayDaylight) * easing;
    displayBloom += (targetBloom - displayBloom) * easing;
    displayMorningGlory = reduced
      ? targetMorningGlory
      : displayMorningGlory +
        (targetMorningGlory - displayMorningGlory) * easing;
    windows.step(easing);
    gardenVisitor.step(dt, reduced);
    lighting.step(easing);
    yellowWindows.step(easing, reduced);
    if (nextRatio !== pixelRatio) {
      pixelRatio = nextRatio;
      resizeCanvasBuffers();
    }
    draw();
    if (!reduced || (manualMotion && inFlight())) requestDraw();
    else {
      last = 0;
      manualMotion = false;
    }
  }
  function resume() {
    if (document.hidden || !visible) return;
    hero.dataset.motion = reduced ? "reduced" : "running";
    last = 0;
    resolution.resume(performance.now());
    if (live) syncTime();
    requestDraw();
  }
  function pause() {
    clearTimeout(minuteTimer);
    down = null;
    hero.dataset.motion = "paused";
    if (!visible) {
      musicMenu.open = false;
      timeScroller.cancel();
      timePanel.hidden = true;
      clockToggle.setAttribute("aria-expanded", "false");
    }
    cancelAnimationFrame(frame);
    frame = 0;
    last = 0;
    flowers?.cancel();
  }
  for (const type of ["click", "pointerup", "pointercancel", "keydown"]) {
    stage.addEventListener(type, (event) => {
      movingUntil = performance.now() + 1900;
      if (reduced && (event.target.closest(".branch-hotspot,.angsana-hotspot,.floating-flower") ||
          (type === "pointerup" && down))) manualMotion = true;
      requestDraw();
    }, true);
  }
  stage.addEventListener("pointermove", (event) => {
    if (event.buttons) {
      movingUntil = performance.now() + 500;
      requestDraw();
    }
  }, {capture: true, passive: true});
  document.addEventListener("visibilitychange", () =>
    document.hidden ? pause() : resume(),
  );
  new IntersectionObserver(
    (entries) => {
      visible = entries[0].isIntersecting;
      visible ? resume() : pause();
    },
    { threshold: 0 },
  ).observe(hero);
  stage.addEventListener("viewresize", resize);
  stage.addEventListener("togglemotion", () => {
    reduced = !reduced;
    manualMotion = false;
    resume();
  });
  new ResizeObserver(resize).observe(stage);
  window.addEventListener("resize", resize);
  media.addEventListener("change", () => {
    reduced = media.matches;
    manualMotion = false;
    resume();
  });
  canvas.addEventListener("webglcontextlost", (e) => {
    e.preventDefault();
    renderer = null;
    canvas.classList.remove("is-ready");
    status.textContent =
      "Using image mode. Lights, windows, flowers and time remain interactive.";
  });
  canvas.addEventListener("webglcontextrestored", () => {
    triedRenderer = false;
    initializeRenderer();
    if (renderer)
      status.textContent = "Interactive lighting controls are available again.";
    resume();
  });
  window.addEventListener("pagehide", pause);
  window.addEventListener("pageshow", resume);
  resize();
  if (renderer) canvas.classList.add("is-ready");
  resume();
  return {
    setTheme(theme) {
      timeScroller.cancel();
      live = false;
      environmentTime = theme === "dark" ? 22 * 60 : 12 * 60;
      syncTime();
    },
  };
}
