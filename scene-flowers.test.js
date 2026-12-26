import test from "node:test";
import assert from "node:assert/strict";
import { createFlowers, prepareFlowerImage, tintPetals } from "./scene-flowers.js";
import { addFlower, createSimulation, stepSimulation } from "./scene-model.js";

function imageFixture(id, alphas = [0, 128, 252, 253]) {
  return {
    id,
    naturalWidth: alphas.length,
    naturalHeight: 1,
    width: alphas.length * 10,
    height: 10,
    pixels: new Uint8ClampedArray(
      alphas.flatMap((alpha) => [17, 82, 190, alpha]),
    ),
  };
}

function preparationCanvas(stats) {
  stats.allocations++;
  let image;
  const canvas = {
    getContext() {
      return {
        canvas,
        drawImage(source) {
          image = source;
          canvas.pixels = source.pixels;
          if (this.globalCompositeOperation === "copy") canvas.tint = source;
          if (this.globalCompositeOperation === "destination-atop") canvas.base = source;
        },
        createRadialGradient(x, y, r0, x1, y1, radius) {
          assert.deepEqual([x1, y1, r0], [x, y, 0]);
          return { x, y, radius, addColorStop() {} };
        },
        fillRect(x, y, width, height) {
          assert.deepEqual([x, y, width, height], [0, 0, canvas.width, canvas.height]);
          assert.equal(this.globalCompositeOperation, "destination-in");
          canvas.mask = this.fillStyle;
        },
        getImageData(x, y, width, height) {
          stats.reads++;
          assert.deepEqual(
            [x, y, width, height],
            [0, 0, image.naturalWidth, image.naturalHeight],
          );
          return { data: image.pixels.slice(), width, height };
        },
        putImageData(pixels, x, y) {
          stats.writes++;
          assert.deepEqual([x, y], [0, 0]);
          canvas.pixels = pixels.data.slice();
        },
      };
    },
  };
  return canvas;
}

function fixture(t, reduced = false) {
  const originalDocument = globalThis.document;
  const stats = { allocations: 0, reads: 0, writes: 0 };
  const buttons = [];
  globalThis.document = {
    activeElement: null,
    createElement(tag) {
      if (tag === "canvas") return preparationCanvas(stats);
      assert.equal(tag, "button");
      const listeners = new Map();
      return {
        style: {},
        dataset: {},
        setAttribute() {},
        addEventListener(name, listener) {
          listeners.set(name, listener);
        },
        click() {
          listeners.get("click")({ detail: 0 });
        },
        tap(clientX, clientY) {
          const event = { pointerId: 1, button: 0, clientX, clientY, detail: 1 };
          listeners.get("pointerdown")(event);
          listeners.get("pointerup")(event);
          listeners.get("click")(event);
        },
        setPointerCapture() {},
        hasPointerCapture() { return false; },
      };
    },
  };
  t.after(() => {
    if (originalDocument === undefined) delete globalThis.document;
    else globalThis.document = originalDocument;
  });
  const sim = createSimulation();
  const images = [imageFixture("front"), imageFixture("side")];
  const flowers = createFlowers({
    stage: {
      append(button) {
        buttons.push(button);
      },
    },
    sim,
    sprites: images.map((image) => ({
      image,
      view: image.id,
      crop: [0, 0, image.naturalWidth, image.naturalHeight],
      origin: [0.5, 0.5],
      petalLengths: [0.5, 0.5, 0.5, 0.5, 0.5],
      edges: Array.from({ length: 6 }, (_, i) => (i * Math.PI * 2) / 5),
    })),
    sourcePoint: (event) => ({ x: event.clientX, y: event.clientY }),
    getLayout: () => ({ x: 0, y: 0, scale: 1 }),
    isReduced: () => reduced,
    announce() {},
  });
  return { sim, flowers, images, buttons, stats };
}

function recorder() {
  const draws = [],
    saved = [];
  return {
    draws,
    globalAlpha: 0.37,
    filter: "none",
    save() {
      saved.push({ globalAlpha: this.globalAlpha, filter: this.filter });
    },
    restore() {
      Object.assign(this, saved.pop());
    },
    translate() {},
    rotate() {},
    scale() {},
    beginPath() {},
    moveTo() {},
    lineTo() {},
    quadraticCurveTo() {},
    arc() {},
    closePath() {},
    clip() {},
    drawImage(image) {
      draws.push({ image, alpha: this.globalAlpha, filter: this.filter });
    },
  };
}

test("preparation makes body pixels opaque while preserving source data, RGB and antialiased edges", () => {
  const image = imageFixture("flower", [0, 1, 128, 239, 240, 252, 253, 255]);
  const original = image.pixels.slice();
  const stats = { allocations: 0, reads: 0, writes: 0 };
  const prepared = prepareFlowerImage(image, () => preparationCanvas(stats));
  assert.notEqual(prepared, image);
  assert.deepEqual([prepared.width, prepared.height], [8, 1]);
  assert.deepEqual(image.pixels, original);
  assert.deepEqual(
    [...prepared.pixels].filter((_, i) => i % 4 === 3),
    [0, 1, 128, 239, 255, 255, 255, 255],
  );
  for (let i = 0; i < original.length; i++)
    if (i % 4 !== 3) assert.equal(prepared.pixels[i], original[i]);
});

test("the ombré follows each petal's length and preserves vein shading and transparency", () => {
  const width = 48;
  const data = new Uint8ClampedArray(width * 2 * 4).fill(174);
  const at = (x, y = 1) => (y * width + x) * 4;
  data.set([10, 40, 90, 0], 0);
  data.set([140, 140, 140, 127], at(34, 0));
  data[at(14) + 3] = 255;
  const alphas = () => data.filter((_, i) => i % 4 === 3);
  const before = alphas();
  tintPetals({ data, width }, {
    crop: [0, 0, width, 2],
    origin: [0.5, 0.5],
    edges: Array.from({ length: 6 }, (_, i) => (i * Math.PI * 2) / 5),
    petalLengths: [0.5, 0.5, 0.25, 0.5, 0.5],
  });
  // Equal distances from the throat reach the pink of a long petal
  // and the turquoise tip of a shorter one.
  const pink = at(34), teal = at(14);
  assert.ok(data[pink] > data[pink + 2] && data[pink + 2] > data[pink + 1]);
  assert.ok(data[teal + 1] > 180 && data[teal + 2] > 180 && data[teal] < 100);
  assert.ok(data[at(34, 0) + 2] < data[pink + 2] - 20);
  assert.deepEqual(alphas(), before);
  assert.deepEqual([...data.slice(0, 4)], [10, 40, 90, 0]);
});

test("both sprite views are prepared once and reused across successive frames", (t) => {
  const f = fixture(t);
  const original = f.images.map((image) => image.pixels.slice());
  addFlower(f.sim, 755, 910);
  addFlower(f.sim, 935, 976);
  const first = recorder();
  f.flowers.draw(first, 0);
  const prepared = new Set(first.draws.map((draw) => draw.image));
  assert.equal(prepared.size, 2);
  for (const image of prepared) {
    assert.ok(!f.images.includes(image));
    assert.equal(image.pixels[11], 255);
  }
  for (let frame = 0; frame < 12; frame++) {
    stepSimulation(f.sim, 1 / 60);
    const ctx = recorder();
    f.flowers.draw(ctx, frame % 2);
    assert.ok(ctx.draws.every((draw) => prepared.has(draw.image)));
  }
  assert.deepEqual(f.stats, { allocations: 4, reads: 2, writes: 2 });
  f.images.forEach((image, i) => assert.deepEqual(image.pixels, original[i]));
});

test("flowers added after the renderer starts get working controls beyond the old pool size", (t) => {
  const f = fixture(t);
  assert.equal(f.buttons.length, 0);
  for (let i = 0; i < 300; i++) addFlower(f.sim, 700, 920);
  f.flowers.draw(recorder(), 0);
  assert.equal(f.buttons.length, 300);
  assert.ok(f.buttons.every((button) => !button.hidden));
  f.buttons[299].click();
  assert.equal(f.sim.flowers[299].breaking, true);
  const firstButton = f.buttons[0];
  f.sim.flowers[0].active = false;
  const reused = addFlower(f.sim, 650, 930);
  f.flowers.draw(recorder(), 0);
  assert.equal(reused.id, 0);
  assert.equal(f.buttons.length, 300);
  assert.equal(f.buttons[0], firstButton);
});

test("whole flowers remain opaque at birth and maturity, falling or floating, day or night", (t) => {
  const f = fixture(t);
  const flower = addFlower(f.sim, 755, 910);
  flower.appearedAt = 10;
  for (const time of [10, 10.3, 20]) {
    f.sim.time = time;
    for (const falling of [true, false]) {
      flower.falling = falling;
      for (const night of [0, 1]) {
        const ctx = recorder();
        f.flowers.draw(ctx, night);
        assert.deepEqual(
          ctx.draws.map((draw) => draw.alpha),
          falling ? [1] : [0.16, 1],
        );
        assert.equal(
          ctx.globalAlpha,
          0.37,
          "drawing must restore the caller's alpha",
        );
        assert.equal(ctx.filter, "none");
      }
    }
  }
});

test("the first tap spreads one gradient across five petals without new frame buffers", (t) => {
  const f = fixture(t);
  const flower = addFlower(f.sim, 755, 420, true);
  flower.angle = Math.PI / 2;
  const draw = () => {
    const ctx = recorder();
    f.flowers.draw(ctx, 1);
    return ctx.draws;
  };
  const whole = draw()[0].image;
  const original = whole.pixels.slice();
  f.buttons[0].tap(flower.x, flower.y + 10.5);
  assert.equal(flower.breaking, true);
  const stats = { ...f.stats };
  assert.equal(stats.reads, 2, "reuse the original pixel read");
  const wave = draw()[0].image;
  assert.equal(wave.base, whole);
  // A quarter-width tap below a quarter-turned flower is to the right in its texture.
  assert.ok(Math.abs(wave.mask.x - 3) < 1e-9);
  assert.ok(Math.abs(wave.mask.y - 0.5) < 1e-9);
  const start = wave.mask.radius;
  for (let i = 1; i <= 65; i++) {
    stepSimulation(f.sim, 1 / 60);
    const pieces = draw();
    assert.equal(pieces.length, 5);
    const expected = i < 57 ? wave : wave.tint;
    assert.ok(pieces.every(({ image }) => image === expected));
    assert.deepEqual(f.stats, stats);
  }
  assert.ok(wave.mask.radius > start);
  assert.notDeepEqual(wave.tint.pixels, original);
  assert.deepEqual(whole.pixels, original);

  // The simulation recycles slots. A new flower starts with the original
  // texture but can reuse the finished tint after another first tap.
  flower.active = false;
  const next = addFlower(f.sim, 730, 430, true);
  assert.equal(next, flower);
  next.variant = 0;
  assert.equal(draw()[0].image, whole);
  f.buttons[0].click();
  const second = draw()[0].image;
  assert.equal(second.tint, wave.tint);
  assert.equal(second.mask.x, 2, "keyboard activation uses the flower's center");
  assert.equal(f.stats.writes, stats.writes);
});

test("clicked flowers begin with opaque petals and fade only as the breakup retires", async (t) => {
  for (const reduced of [false, true]) {
    await t.test(reduced ? "reduced motion" : "normal motion", (t) => {
      const f = fixture(t, reduced);
      f.sim.time = 10;
      const flower = addFlower(f.sim, 755, 910);
      flower.appearedAt = f.sim.time;
      const whole = recorder();
      f.flowers.draw(whole, 0);
      const original = whole.draws.at(-1).image;
      f.buttons[flower.id].click();
      assert.equal(f.buttons[flower.id].hidden, true);
      const initial = recorder();
      f.flowers.draw(initial, 0);
      assert.deepEqual(
        initial.draws.map((draw) => draw.alpha),
        [1, 1, 1, 1, 1],
      );
      const first = initial.draws[0].image;
      const finished = reduced ? first : first.tint;
      assert.notDeepEqual(finished.pixels, original.pixels);
      if (reduced) {
        assert.equal(first.mask, undefined);
        assert.equal(f.stats.allocations, 5, "only the final tint requires a canvas");
      }
      const halfLifetime = reduced ? 0.5 : 2.5;
      for (let i = 0; i < halfLifetime * 60; i++)
        stepSimulation(f.sim, 1 / 60, reduced);
      for (const night of [0, 1]) {
        const midway = recorder();
        f.flowers.draw(midway, night);
        assert.equal(midway.draws.length, 5);
        assert.ok(midway.draws.every(({ image }) => image === finished));
        assert.ok(
          midway.draws.every((draw) => Math.abs(draw.alpha - 0.5) < 1e-9),
        );
      }
      for (let i = 0; i < (halfLifetime + 0.1) * 60; i++)
        stepSimulation(f.sim, 1 / 60, reduced);
      const retired = recorder();
      f.flowers.draw(retired, 0);
      assert.deepEqual(retired.draws, []);
    });
  }
});

test("night mode preserves the solid flower's petal colours while falling and floating", (t) => {
  const f = fixture(t);
  const flower = addFlower(f.sim, 755, 910);
  for (const falling of [true, false]) {
    flower.falling = falling;
    const day = recorder();
    const night = recorder();
    f.flowers.draw(day, 0);
    f.flowers.draw(night, 1);
    assert.equal(night.draws.at(-1).filter, day.draws.at(-1).filter);
    assert.equal(night.draws.at(-1).alpha, 1);
    assert.equal(day.draws.at(-1).alpha, 1);
  }
});

test("side-on trumpets open into five curved lobes with the same wash as the front view", (t) => {
  const f = fixture(t);
  const front = addFlower(f.sim, 420, 350, true);
  const side = addFlower(f.sim, 880, 360, true);
  const initial = recorder();
  f.flowers.draw(initial, 1);
  assert.notEqual(initial.draws[0].image, initial.draws[1].image);
  f.buttons[side.id].tap(side.x, side.y);
  f.buttons[front.id].tap(front.x, front.y);
  for (let i = 0; i < 70; i++) stepSimulation(f.sim, 1 / 60);
  const pieces = recorder();
  let curves = 0;
  pieces.quadraticCurveTo = () => { curves++; };
  f.flowers.draw(pieces, 1);
  assert.equal(pieces.draws.length, 10);
  assert.equal(new Set(pieces.draws.map(({ image }) => image)).size, 1);
  assert.ok(curves >= 10);
  assert.equal(f.stats.writes, 3, "only one extra pixel buffer for both views");
});
