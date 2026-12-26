import test from "node:test";
import assert from "node:assert/strict";
import { streetLightsAt } from "./street-scene.js";
import { createRenderer } from "./scene-renderer.js";

test("street lamps light at 17:30 and switch off at 04:00", () => {
  for (const [minute, lit] of [
    [0, true],
    [239, true],
    [240, false],
    [720, false],
    [1049, false],
    [1050, true],
    [1439, true],
  ]) {
    assert.equal(streetLightsAt(minute), lit, `minute ${minute}`);
  }
});

function textureRecorder() {
  const uploads = [];
  const bound = [];
  const sources = new Map();
  let unit = 0;
  const gl = new Proxy(
    {
      TEXTURE0: 0,
      TEXTURE2: 2,
      createTexture() {
        return Symbol("texture");
      },
      activeTexture(index) {
        unit = index;
      },
      bindTexture(target, texture) {
        bound[unit] = texture;
      },
      deleteTexture(texture) {
        sources.delete(texture);
      },
      texImage2D(...args) {
        if (args.length === 6) {
          sources.set(bound[unit], args[5]);
          uploads.push(args[5]);
        }
      },
    },
    {
      get(target, key) {
        if (key in target) return target[key];
        if (/^[A-Z_0-9]+$/.test(key)) return 1;
        return () => true;
      },
    },
  );
  return {
    canvas: { getContext: () => gl, width: 100, height: 100 },
    uploads,
    bound,
    sources,
  };
}

test("shared street images upload once and later day/night images bind to the correct units", () => {
  const day = { name: "day" };
  const night = { name: "night" };
  for (const first of [day, night]) {
    const { canvas, uploads, bound, sources } = textureRecorder();
    const renderer = createRenderer(canvas, first, first);
    const [initial, , water] = bound;
    assert.deepEqual(uploads, [first]);
    assert.equal(bound[1], initial);
    assert.equal(sources.get(initial), first);

    renderer.setStreetImages(day, night);
    renderer.setStreetImages(day, night);
    assert.deepEqual(uploads, [first, first === day ? night : day]);
    assert.equal(bound[first === day ? 0 : 1], initial);
    assert.equal(sources.get(bound[0]), day);
    assert.equal(sources.get(bound[1]), night);

    const newDay = { name: "new day" };
    const newNight = { name: "new night" };
    renderer.setStreetImages(newDay, newNight);
    assert.deepEqual(uploads.slice(2), [newDay, newNight]);
    assert.equal(sources.size, 2, "release superseded textures");
    assert.equal(sources.get(bound[0]), newDay);
    assert.equal(sources.get(bound[1]), newNight);
    assert.equal(bound[2], water);
  }
});

test("renderer swaps lamp textures both ways without replacing images with the night amount", () => {
  const day = { name: "day off" },
    night = { name: "night off" };
  const dayOn = { name: "day on" },
    nightOn = { name: "night on" };
  const { canvas, uploads } = textureRecorder();
  const renderer = createRenderer(canvas, day, night, { dayOn, nightOn });
  const frame = {
    width: 100,
    height: 100,
    layout: { x: 0, y: 0, scale: 1 },
    time: 0,
    night: 0.8,
    reduced: false,
    lights: [1, 1],
    waterField: {
      width: 1,
      height: 1,
      revision: 0,
      pixels: new Uint8Array(4),
      left: 0,
      top: 0,
      spanWidth: 100,
      spanHeight: 100,
    },
  };
  renderer.render({ ...frame, streetLights: true });
  renderer.render({ ...frame, streetLights: false });
  renderer.render({ ...frame, streetLights: false });
  const expected = [day, night, dayOn, nightOn, day, night];
  assert.equal(uploads.length, expected.length);
  expected.forEach((image, i) => assert.equal(uploads[i], image));
});
