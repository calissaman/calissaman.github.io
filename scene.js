import {
  prepareFoliage,
  drawFoliage,
} from "./foliage-clarity.js?v=20260915-100";
import { drawHydrangeas } from "./hydrangea.js?v=20260915-93";
import { prepareStreetScene } from "./street-scene.js?v=20260914-72";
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
} from "./scene-model.js?v=20261026-153";
import {
  createRenderer,
  drawWaterFallback,
} from "./scene-renderer.js?v=20260923-139";
import {
  createSceneLighting,
  lightButtonRect,
  prepareLightPatches,
  SCENE_LIGHTS,
} from "./scene-lighting.js?v=20261214-161";
import { createYellowWindows } from "./yellow-windows.js?v=20261024-150";
import { createFlowers } from "./scene-flowers.js?v=20260913-67";
import {
  BLUE_MOON_TRACK,
  MERLION_TRACK,
  MONOGRAM_TRACK,
  MORNING_GLORY_TRACK,
  setupAudio,
  TAN_HUA_TRACK,
} from "./audio.js?v=20261214-160";
import { setupTimeScroller } from "./time-scroller.js?v=20261026-152";
import {
  createWindows,
  prepareMerlionImage,
} from "./scene-windows.js?v=20261021-148";
import {
  prepareFacadeScene,
  prepareWhiteWindowGlass,
} from "./scene-facade.js?v=20260923-140";
import { createGardenVisitor } from "./garden-visitor.js?v=20260913-57";
import { prepareBistroScene } from "./bistro-scene.js?v=20260914-77";
import {
  createDaylightEffects,
  daylightAt,
} from "./daylight-effects.js?v=20260916-106";
import { createSceneDetails } from "./scene-details.js?v=20260919-134";
import { createWaterSurface } from "./water-surface.js?v=20260912-29";
import { createSceneResolution } from "./scene-resolution.js?v=20260913-40";
import {
  morningGloryAt,
  drawMorningGlory,
  MORNING_GLORY_BLOOMS,
} from "./morning-glory.js?v=20260914-75";
import {
  drawTableSetting,
  NIGHT_TABLE_RECT,
  prepareTableImage,
  prepareDinnerSprite,
} from "./scene-table.js?v=20260915-84";

import {
  createTreeBlooms,
  TREE_HOTSPOTS,
} from "./tree-blooms.js?v=20260919-128";
import { prepareTreeScene } from "./tree-art.js?v=20260913-71";

const TAN_HUA_BLOOMS = Object.freeze([
  { x: 701, y: 690, angle: -0.24 },
  { x: 744, y: 681, angle: 0.18 },
]);

const BISTRO_TABLE_BOTTOM = 793;

function loadImage(src, retries = src.includes("green-bookshop-") ? 2 : 0) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => {
      if (retries > 0) loadImage(src, retries - 1).then(resolve, reject);
      else reject(new Error(`Could not load ${src}`));
    };
    if (src.includes("green-bookshop-")) img.fetchPriority = "high";
    img.src = src;
  });
}

export async function createScene({ onThemeChange } = {}) {
  const hero = document.querySelector(".shophouse-hero");
  if (!hero) return null;
  const audio = setupAudio();
  const stage = hero.querySelector(".scene-stage"),
    canvas = hero.querySelector(".scene-canvas"),
    objects = hero.querySelector(".scene-objects"),
    ctx = objects.getContext("2d");
  let morningGlory = null;
  loadImage("assets/scene/morning-glory.png?v=20260912-31").then(
    (image) => {
      morningGlory = image;
    },
    () => {},
  );
  const tableAssets = {
    kopiCup: null,
    nightTable: null,
    dayTable: null,
    unlitTable: null,
  };
  for (const [key, file] of [
    ["kopiCup", "kopi-cup-low-view.png"],
    ["dinner", "tiffin-cocktails.png"],
  ]) {
    loadImage(
      `assets/scene/${file}?v=${key === "kopiCup" ? "20260913-66" : "20260913-55"}`,
    ).then(
      (image) => {
        if (key === "kopiCup") tableAssets.kopiCup = prepareTableImage(image);
        else {
          tableAssets.dayTable = prepareDinnerSprite(image);
          tableAssets.nightTable = prepareDinnerSprite(image, { night: true });
          tableAssets.unlitTable = prepareDinnerSprite(image, { unlit: true });
        }
      },
      () => {},
    );
  }
  const images = await Promise.allSettled(
    [
      "day-v13.png",
      "night-v13.png",
      "trumpet-front-v3.png",
      "trumpet-side-v4.png",
      "bud.png",
      "bloom.png",
      "green-shutters-closed.jpg",
      "otter-window.png",
      "merlion-plush.png",
      "bistro-day-patch.png",
      "bistro-night-patch.png",
      "white-exterior-day.png",
      "white-exterior-night.png",
      "wall-lamp-day-removed.png",
      "wall-lamp-night-removed.png",
      "panel-white-turquoise.png",
      "panel-pink-rosette.png",
      "panel-blue-turquoise-reference.png",
      "canopy-day-v3.png",
      "canopy-night-v3.png",
      "angsana-flower.png",
      "ceramics-gallery-interior-v2.png",
      "bistro-room-omakase.webp",
      "park-camellia-day.png",
      "park-camellia-night.png",
      "planter-day-clean.png",
      "planter-night-clean.png",
      "pillar-day-blue.png",
      "pillar-night-blue.png",
      "morning-glory-vine-day.png",
      "morning-glory-vine-night.png",
      "blue-shutter-day-matched.png",
      "blue-shutter-night-matched.png",
      "blue-window-trim-day.png",
      "blue-window-trim-night.png",
      "pink-window-trim-day.png",
      "pink-window-trim-night.png",
      "pink-vine-join-day.png",
      "pink-vine-join-night.png",
      "white-sill-night-clean.png",
      "green-bookshop-day.png",
      "green-bookshop-night.png",
      "hydrangea-natural-day.png",
      "hydrangea-natural-night.png",
      "facades-crisp-day.png",
      "facades-crisp-night.png",
      "foliage-crisp-day.png",
      "foliage-crisp-night.png",
      "blue-border-cream-turquoise.png",
      "green-roof-day-v3.png",
      "green-roof-night-v3.png",
      "floral-salon-interior.png",
    ].map((name, index) =>
      loadImage(
        `assets/scene/${name}?v=${index === 51 ? "20261024-150" : index >= 49 ? "20260919-134" : index === 21 ? "20260919-126" : index === 23 || index === 24 ? "20260916-104" : index === 48 ? "20260915-101" : index >= 46 ? "20260915-100" : index >= 44 ? "20260915-94" : index >= 42 ? "20260915-93" : index >= 40 ? "20260916-108" : index === 22 ? "20260915-84" : index === 17 ? "20260915-82" : index === 11 || index === 12 || index === 15 || index === 39 ? "20260914-78" : index >= 35 || index === 16 ? "20260914-77" : index >= 31 || index === 17 ? "20260914-76" : index >= 29 ? "20260914-75" : index >= 27 ? "20260914-74" : index >= 25 ? "20260914-73" : index >= 23 ? "20260913-71" : index === 3 || index === 18 || index === 19 ? "20260913-67" : index >= 22 ? "20260913-66" : index >= 21 ? "20260913-64" : index >= 18 ? "20260913-63" : index >= 15 ? "20260913-62" : index < 2 ? "20260918-123" : index >= 13 ? "20260913-59" : index >= 11 ? "20260913-58" : index >= 9 ? "20260913-55" : "20260912-27"}`,
      ),
    ),
  );
  const foliage = images
    .slice(46, 48)
    .map((result) =>
      prepareFoliage(result.status === "fulfilled" ? result.value : null),
    );
  const [
    originalDay,
    originalNight,
    flowerFront,
    flowerSide,
    bud,
    bloom,
    closedShutters,
    otter,
    merlion,
    bistroDayPatch,
    bistroNightPatch,
    facadeDayOriginal,
    facadeNightOriginal,
    wallLampDayPatch,
    wallLampNightPatch,
    panelGreen,
    panelCream,
    panelBlue,
    canopyDay,
    canopyNight,
    angsanaFlower,
    yellowInterior,
    bistroRoom,
    parkDay,
    parkNight,
    planterDay,
    planterNight,
    pillarDay,
    pillarNight,
    vineDay,
    vineNight,
    blueShutterDay,
    blueShutterNight,
    blueTrimDay,
    blueTrimNight,
    pinkTrimDay,
    pinkTrimNight,
    pinkVineJoinDay,
    pinkVineJoinNight,
    whiteSillNight,
    bookshopDay,
    bookshopNight,
    hydrangeaDay,
    hydrangeaNight,
    clarityDay,
    clarityNight,
  ] = images.map((result) =>
    result.status === "fulfilled" ? result.value : null,
  );
  const greenRoofDay =
    images[49].status === "fulfilled" ? images[49].value : null;
  const greenRoofNight =
    images[50].status === "fulfilled" ? images[50].value : null;
  const floralSalon =
    images[51].status === "fulfilled" ? images[51].value : null;
  const facadeDayPatch = prepareWhiteWindowGlass(
    facadeDayOriginal,
    bookshopDay || bookshopNight,
  );
  const facadeNightPatch = prepareWhiteWindowGlass(
    facadeNightOriginal,
    bookshopNight || bookshopDay,
  );
  const panels = { green: panelGreen, cream: panelCream, blue: panelBlue };
  let day = originalDay,
    night = originalNight;
  if (day && night) {
    [day, night] = await Promise.all([
      prepareTreeScene(day, canopyDay, parkDay),
      prepareTreeScene(night, canopyNight, parkNight),
    ]);
  }
  if (day && night) {
    try {
      [day, night] = await Promise.all([
        prepareFacadeScene(day, {
          floral: facadeDayPatch,
          clarity: clarityDay,
          greenRoof: greenRoofDay,
          wallLamp: wallLampDayPatch,
          panels,
          planter: planterDay,
          blueShutter: blueShutterDay,
          blueTrim: blueTrimDay,
          pinkTrim: pinkTrimDay,
        }),
        prepareFacadeScene(night, {
          floral: facadeNightPatch,
          clarity: clarityNight,
          greenRoof: greenRoofNight,
          wallLamp: wallLampNightPatch,
          panels,
          planter: planterNight,
          blueShutter: blueShutterNight,
          blueTrim: blueTrimNight,
          pinkTrim: pinkTrimNight,
          whiteSill: whiteSillNight,
          night: true,
        }),
      ]);
    } catch (error) {
      console.warn("Facade artwork could not load.", error);
    }
  }
  if (day && night && bistroDayPatch && bistroNightPatch) {
    try {
      [day, night] = await Promise.all([
        prepareBistroScene(day, bistroDayPatch, {
          shared: bistroRoom,
          pillar: pillarDay,
          vine: vineDay,
          pinkVineJoin: pinkVineJoinDay,
        }),
        prepareBistroScene(night, bistroNightPatch, {
          shared: bistroRoom,
          pillar: pillarNight,
          vine: vineNight,
          pinkVineJoin: pinkVineJoinNight,
          night: true,
        }),
      ]);
    } catch (error) {
      console.warn("Bistro artwork patches could not load.", error);
    }
  }
  let dayOn = day,
    nightOn = night;
  if (day && night) {
    try {
      const [dayPatch, nightPatch, nightRailings] = await Promise.all([
        loadImage("assets/scene/street-day-patch.jpg?v=20260913-43"),
        loadImage("assets/scene/street-night-patch.jpg?v=20260913-43"),
        loadImage("assets/scene/street-night-no-railings.png?v=20260914-72"),
      ]);
      [day, night, dayOn, nightOn] = await Promise.all([
        prepareStreetScene(day, dayPatch, { lit: false, night: false }),
        prepareStreetScene(night, nightPatch, {
          lit: false,
          night: true,
          railings: nightRailings,
        }),
        prepareStreetScene(day, dayPatch, { lit: true, night: false }),
        prepareStreetScene(night, nightPatch, {
          lit: true,
          night: true,
          railings: nightRailings,
        }),
      ]);
    } catch (error) {
      console.warn("Street artwork patches could not load.", error);
      day = night = null;
    }
  }
  const flower = flowerFront || flowerSide;
  const sprites = [
    {
      image: flowerFront,
      view: "front",
      crop: [16, 16, 480, 480],
      origin: [232 / 480, 300 / 480],
      edges: [-2.16, -0.78, 0.2, 1.58, 2.95, Math.PI * 2 - 2.16],
    },
    {
      image: flowerSide,
      view: "side",
      crop: [0, 0, 512, 512],
      origin: [0.57, 0.5],
      edges: [-2.7, -1.1, 0.2, 1.3, 2.9, Math.PI * 2 - 2.7],
    },
  ].filter((sprite) => sprite.image);
  const fallback = hero.querySelector(".scene-fallback");
  if (!day || !night) {
    const message =
      "Scene images could not load. Sound, music, and the rest of the site are available.";
    hero
      .querySelectorAll(
        ".scene-hotspot,.clock-toggle,.time-panel button,.time-panel input",
      )
      .forEach((button) => {
        button.disabled = true;
        button.title =
          "This control is unavailable because scene images could not load.";
        button.setAttribute("aria-label", button.title);
        button.removeAttribute("aria-pressed");
      });
    hero.querySelector(".clock-value").textContent = "Unavailable";
    hero.querySelector(".clock-hint").textContent =
      "Scene images could not load";
    const notice = document.createElement("p");
    notice.className = "scene-notice";
    notice.setAttribute("role", "status");
    notice.textContent = message;
    hero.append(notice);
    return null;
  }
  let renderer;
  try {
    renderer = createRenderer(canvas, day, night, { dayOn, nightOn });
  } catch (error) {
    console.warn("Using static scene fallback.", error);
  }
  const nightFallback = day.cloneNode();
  nightFallback.src = night.src;
  nightFallback.className = "scene-fallback";
  nightFallback.alt = "";
  nightFallback.setAttribute("aria-hidden", "true");
  stage.insertBefore(nightFallback, canvas);
  let greenBud = null;
  if (bud) {
    greenBud = document.createElement("canvas");
    greenBud.width = bud.width;
    greenBud.height = bud.height;
    const budContext = greenBud.getContext("2d");
    budContext.drawImage(bud, 0, 0);
    budContext.globalCompositeOperation = "source-atop";
    budContext.fillStyle = "rgba(91,119,39,.68)";
    budContext.fillRect(0, 0, bud.width, bud.height);
  }
  const sim = createSimulation();
  const waterSurface = createWaterSurface();
  const daylightEffects = createDaylightEffects();
  let down = null;
  const resolution = createSceneResolution();
  const media = matchMedia("(prefers-reduced-motion: reduce)");
  let reduced = media.matches,
    visible = true,
    frame = 0,
    last = 0,
    width = 0,
    height = 0,
    layout,
    pixelRatio = 1;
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
    lastClock = 0;
  const clockToggle = hero.querySelector(".clock-toggle"),
    clockValue = hero.querySelector(".clock-value"),
    clockCity = hero.querySelector(".clock-city"),
    timePanel = hero.querySelector(".time-panel"),
    range = hero.querySelector("#environment-time"),
    mode = hero.querySelector(".time-mode"),
    status = hero.querySelector(".scene-status");
  const details = createSceneDetails({
    stage,
    day: dayOn,
    night: nightOn,
    bistro: bistroRoom,
    pillars: [pillarDay, pillarNight],
    vines: [vineDay, vineNight],
    blueShutters: [blueShutterDay, blueShutterNight],
    blueTrim: [blueTrimDay, blueTrimNight],
    pinkTrim: [pinkTrimDay, pinkTrimNight],
    panels: { green: panelGreen, cream: panelCream, blue: panelBlue },
    whiteFacades: [facadeDayPatch, facadeNightPatch],
    clarity: [clarityDay, clarityNight],
    greenRoofs: [greenRoofDay, greenRoofNight],
    blueBorder: images[48].status === "fulfilled" ? images[48].value : null,
    whiteSill: whiteSillNight,
    pinkVineJoins: [pinkVineJoinDay, pinkVineJoinNight],
  });
  const lightPatches = prepareLightPatches({
    day: dayOn,
    night: nightOn,
    dayOff: day,
    nightOff: night,
  });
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
    day: dayOn,
    night: nightOn,
    interior: yellowInterior,
    groundInterior: floralSalon,
    lightPatches,
    lights: SCENE_LIGHTS,
    getLightAmount: (id) => lighting.amountFor(id),
    announce: (message) => {
      status.textContent = message;
    },
  });
  const windows = createWindows({
    stage,
    closedShutters,
    otter,
    merlion: merlion ? prepareMerlionImage(merlion) : null,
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
  loadImage("assets/scene/blonde-raccoon-cream.png?v=20260913-57").then(
    (image) => {
      gardenVisitor.setImage(image);
      draw();
    },
    () => {},
  );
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
  const musicSummary = musicMenu.querySelector("summary");
  musicMenu.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      musicMenu.open = false;
      musicSummary.focus();
    }
  });
  musicMenu.querySelector(".music-close")?.addEventListener("click", () => {
    musicMenu.open = false;
    musicSummary.focus();
  });
  function syncTime() {
    if (live) environmentTime = minutesInZone(new Date(), city);
    targetNight = nightAt(environmentTime);
    targetDaylight = daylightAt(environmentTime);
    targetBloom = bloomAt(environmentTime);
    targetMorningGlory = morningGloryAt(environmentTime);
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
    down = null;
    const geometryChanged =
      width !== stage.clientWidth || height !== stage.clientHeight;
    width = stage.clientWidth;
    height = stage.clientHeight;
    layout = sceneLayout(width, height);
    sim.waterExitY = (height - layout.y) / layout.scale;
    hero.style.setProperty(
      "--scene-art-bottom",
      `${layout.y + 1024 * layout.scale}px`,
    );
    details.resize(layout, window.devicePixelRatio || 1);
    if (geometryChanged) {
      waterSurface.resize({ width, height, layout });
      daylightEffects.resize({ width, height, layout });
    }
    pixelRatio = resolution.resize(
      { width, height, dpr: window.devicePixelRatio || 1 },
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
    if (tap && inWaterSurface(p.x, p.y)) {
      addRipple(sim, p.x, p.y);
      status.textContent = "Ripples spread across the water.";
    }
  });
  const flowers = createFlowers({
    stage,
    sim,
    sprites,
    sourcePoint,
    getLayout: () => layout,
    isReduced: () => reduced,
    announce: (message) => {
      status.textContent = message;
    },
  });
  const treeBlooms = createTreeBlooms(sim, {
    enabled: { trumpet: Boolean(flower), angsana: Boolean(angsanaFlower) },
    getBounds: () => ({
      left: -layout.x / layout.scale,
      right: (width - layout.x) / layout.scale,
    }),
  });
  for (const { kind, selector } of TREE_HOTSPOTS) {
    const button = hero.querySelector(selector);
    const name = kind === "trumpet" ? "trumpet" : "angsana";
    button.dataset.remaining = String(treeBlooms.remaining(kind));
    if (!(kind === "trumpet" ? flower : angsanaFlower)) {
      button.disabled = true;
      button.title = `${name} flower image could not load.`;
      button.setAttribute("aria-label", button.title);
      continue;
    }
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
    const streetDay = dayOn;
    const streetNight = nightOn;
    stage.dataset.streetLights = lighting.streetLights ? "on" : "off";
    if (renderer)
      renderer.render({
        width,
        height,
        layout,
        time: sim.time,
        night: displayNight,
        daylight: displayDaylight,
        reduced,
        streetLights: true,
        waterField: waterSurface.frame,
      });
    if (!renderer) {
      if (fallback.src !== streetDay.src) fallback.src = streetDay.src;
      if (nightFallback.src !== streetNight.src)
        nightFallback.src = streetNight.src;
      nightFallback.style.opacity = String(displayNight);
      stage.style.background = `rgb(${Math.round(79 - displayNight * 75)},${Math.round(163 - displayNight * 140)},${Math.round(212 - displayNight * 164)})`;
    }
    ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    ctx.clearRect(0, 0, width, height);
    ctx.translate(layout.x, layout.y);
    ctx.scale(layout.scale, layout.scale);
    if (!renderer)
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
    details.draw(displayNight);
    drawFoliage(ctx, foliage, displayNight);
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
    drawHydrangeas(ctx, [hydrangeaDay, hydrangeaNight], displayNight);
    gardenVisitor.draw(ctx, displayNight);
    drawMorningGlory(ctx, morningGlory, displayMorningGlory, displayNight);
    flowers.draw(ctx, displayNight);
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

  function tick(now) {
    frame = 0;
    if (document.hidden || !visible) return;
    const dt = last ? (now - last) / 1000 : 0;
    last = now;
    stepSimulation(sim, dt, reduced);
    treeBlooms.step(reduced);
    const easing = 1 - Math.exp(-Math.min(dt, 0.05) * (reduced ? 16 : 4));
    displayNight += (targetNight - displayNight) * easing;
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
    if (now - lastClock > 1000) {
      syncTime();
      lastClock = now;
    }
    const nextRatio = resolution.sample(now);
    if (nextRatio !== pixelRatio) {
      pixelRatio = nextRatio;
      resizeCanvasBuffers();
    }
    draw();
    frame = requestAnimationFrame(tick);
  }
  function resume() {
    if (document.hidden || !visible) return;
    hero.dataset.motion = reduced ? "reduced" : "running";
    last = 0;
    resolution.resume(performance.now());
    if (!frame) frame = requestAnimationFrame(tick);
  }
  function pause() {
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
    flowers.cancel();
  }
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
  new ResizeObserver(resize).observe(stage);
  window.addEventListener("resize", resize);
  media.addEventListener("change", () => {
    reduced = media.matches;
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
    try {
      renderer = createRenderer(canvas, day, night, { dayOn, nightOn });
    } catch (error) {
      renderer = null;
      console.warn(error);
    }
    canvas.classList.toggle("is-ready", Boolean(renderer));
    if (renderer)
      status.textContent = "Interactive lighting controls are available again.";
    resume();
  });
  window.addEventListener("pagehide", pause);
  window.addEventListener("pageshow", resume);
  syncTime();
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
