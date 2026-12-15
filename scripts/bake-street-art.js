// Run on the local development site after changing the facade, foliage, or fixtures:
// const { bakeStreetArt } = await import("/scripts/bake-street-art.js");
// const directory = await showDirectoryPicker({ mode: "readwrite" }); // choose assets/scene
// await bakeStreetArt(async (name, blob) => {
//   const file = await directory.getFileHandle(name, { create: true });
//   const stream = await file.createWritable();
//   await stream.write(blob);
//   await stream.close();
// });
import { prepareTreeScene } from "../tree-art.js";
import { prepareWhiteWindowGlass, prepareFacadeScene } from "../scene-facade.js";
import { prepareBistroScene } from "../bistro-scene.js";
import { prepareStreetScene } from "../street-scene.js";
import { createSceneDetails } from "../scene-details.js";
import { prepareFoliage, drawFoliage } from "../foliage-clarity.js";
import { drawHydrangeas } from "../hydrangea.js";
import { prepareLightPatches, SCENE_LIGHTS } from "../scene-lighting.js";

async function image(filename) {
  const art = new Image();
  art.src = new URL("../assets/scene/" + filename, import.meta.url);
  await art.decode();
  return art;
}

function canvas(width, height) {
  const element = document.createElement("canvas");
  element.width = width;
  element.height = height;
  return element;
}

export async function bakeStreetArt(save) {
  async function write(name, source) {
    let pixels = source;
    if (source instanceof HTMLImageElement) {
      pixels = canvas(source.width, source.height);
      pixels.getContext("2d").drawImage(source, 0, 0);
    }
    const type = name.endsWith(".png") ? "image/png" : "image/webp";
    const blob = await new Promise(resolve => pixels.toBlob(resolve, type, 0.93));
    if (!blob || blob.type !== type) throw new Error("Could not encode " + name);
    await save(name, blob);
  }
  const [green, cream, blue, bistro, whiteSill, blueBorder, railings] = await Promise.all([
    "panel-white-turquoise.png", "panel-pink-rosette.png", "panel-blue-turquoise-reference.png",
    "bistro-room-omakase.webp", "white-sill-night-clean.png", "blue-border-cream-turquoise.png",
    "street-night-no-railings.png",
  ].map(image));
  const panels = { green, cream, blue };
  const modes = ["day", "night"];
  const artwork = await Promise.all(modes.map(async (mode) => {
    const night = mode === "night";
    const [base, canopy, park, exterior, bookshop, wallLamp, clarity, greenRoof,
      planter, blueShutter, blueTrim, pinkTrim, bistroPatch, pillar, vine, pinkVineJoin,
      streetPatch, foliage, hydrangeas] = await Promise.all([
      mode + "-v13.png", "canopy-" + mode + "-v3.png", "park-camellia-" + mode + ".png",
      "white-exterior-" + mode + ".png", "green-bookshop-" + mode + ".png",
      "wall-lamp-" + mode + "-removed.png", "facades-crisp-" + mode + ".png",
      "green-roof-" + mode + "-v3.png", "planter-" + mode + "-clean.png",
      "blue-shutter-" + mode + "-matched.png", "blue-window-trim-" + mode + ".png",
      "pink-window-trim-" + mode + ".png", "bistro-" + mode + "-patch.png",
      "pillar-" + mode + "-blue.png", "morning-glory-vine-" + mode + ".png",
      "pink-vine-join-" + mode + ".png", "street-" + mode + "-patch.jpg",
      "foliage-crisp-" + mode + ".png", "hydrangea-natural-" + mode + ".png",
    ].map(image));
    const floral = prepareWhiteWindowGlass(exterior, bookshop);
    const tree = await prepareTreeScene(base, canopy, park);
    const facade = await prepareFacadeScene(tree, {
      night, floral, wallLamp, clarity, greenRoof, panels, planter, blueShutter,
      blueTrim, pinkTrim, whiteSill: night ? whiteSill : null,
    });
    const exteriorWithCafe = await prepareBistroScene(facade, bistroPatch, {
      night, shared: bistro, pillar, vine, pinkVineJoin,
    });
    const [lit, unlit] = await Promise.all([true, false].map(lit =>
      prepareStreetScene(exteriorWithCafe, streetPatch, { lit, night, railings: night ? railings : null })
    ));
    await write("street-" + mode + "-lit.webp", lit);
    const leaves = canvas(1536, 1024);
    const ctx = leaves.getContext("2d");
    drawFoliage(ctx, [prepareFoliage(foliage)], 0);
    drawHydrangeas(ctx, [hydrangeas], 0);
    await write("street-foliage-" + mode + ".webp", leaves);
    return { lit, unlit, floral, clarity, greenRoof, pillar, vine, blueTrim, pinkTrim, blueShutter, pinkVineJoin };
  }));
  const both = key => artwork.map(mode => mode[key]);
  const [day, night] = both("lit");
  const [dayOff, nightOff] = both("unlit");
  const stage = document.createElement("div");
  const details = createSceneDetails({
    stage, day, night, bistro, panels, whiteSill, blueBorder, pillars: both("pillar"),
    vines: both("vine"), whiteFacades: both("floral"), clarity: both("clarity"),
    blueShutters: both("blueShutter"), blueTrim: both("blueTrim"), pinkTrim: both("pinkTrim"),
    greenRoofs: both("greenRoof"), pinkVineJoins: both("pinkVineJoin"),
  });
  details.resize({ x: 0, y: 0, scale: 1 }, 2);
  const patches = prepareLightPatches({ day, night, dayOff, nightOff });
  for (const [index, mode] of modes.entries()) {
    details.draw(index);
    await write("facade-detail-" + mode + ".webp", stage.querySelector("canvas"));
    const lights = SCENE_LIGHTS.flatMap(light => {
      const frames = patches.get(light.id);
      return light.glowRect ? [frames[index], frames[index + 2]] : [frames[index]];
    });
    const strip = canvas(Math.max(...lights.map(light => light.width)), lights.reduce((sum, light) => sum + light.height, 0));
    const ctx = strip.getContext("2d");
    let y = 0;
    for (const light of lights) {
      ctx.drawImage(light, 0, y);
      y += light.height;
    }
    await write("street-lights-" + mode + ".png", strip);
  }
}
