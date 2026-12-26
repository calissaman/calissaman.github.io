import test from "node:test";
import assert from "node:assert/strict";
import {
  createSimulation, addRipple, inWaterSurface, sceneLayout, stepSimulation,
} from "./scene-model.js";
import { createWaterSurface } from "./water-surface.js";
import {
  createPetalDrift, overWater, petalAt, reflectionSlope, lightPoolsAt, waveLight, waveRadius,
} from "./after-rain.js";

test("a petal touches the canal once and the same ripple slot can serve a later tap", () => {
  const sim = createSimulation();
  const drift = createPetalDrift(sim);
  for (let i = 0; i < 120; i++) {
    stepSimulation(sim, 1 / 30);
    drift.step(false);
  }
  assert.equal(sim.rippleCursor, 1);
  assert.equal(drift.isLanding(0), true);
  const r = sim.ripples[0];
  assert.ok(r.active && Math.abs(r.x - 598) < 1 && Math.abs(r.y - 909) < 1);
  for (let i = 0; i < 10; i++) drift.step(false);
  assert.equal(sim.rippleCursor, 1);
  for (let i = 0; i < sim.ripples.length; i++) addRipple(sim, 935, 948);
  assert.equal(drift.isLanding(sim.rippleCursor - 1), false);
  assert.equal(r.x, 935);
});

test("reduced motion suppresses all falls and resuming never replays a landing", () => {
  const sim = createSimulation();
  const drift = createPetalDrift(sim);
  for (let i = 0; i < 160; i++) {
    stepSimulation(sim, 0.05, true);
    drift.step(true);
    assert.ok(drift.petals.every((p) => !p));
  }
  drift.step(false);
  assert.equal(sim.rippleCursor, 0);
  assert.ok(drift.petals.some(Boolean));
});

test("drifting petals finish on water, fade and repeat without growing the pool", () => {
  const sim = createSimulation();
  const drift = createPetalDrift(sim);
  const count = drift.petals.length;
  const landed = new Set();
  for (let frame = 0; frame < 3600; frame++) {
    stepSimulation(sim, 1 / 30);
    drift.step(false);
    for (let i = 0; i < count; i++) {
      const p = drift.petals[i];
      if (!p) continue;
      assert.ok(p.opacity >= 0 && p.opacity <= 1);
      if (p.afloat >= 0) {
        landed.add(i);
        assert.ok(overWater(p.x, p.y, 13, 5));
      }
    }
  }
  assert.equal(landed.size, count);
  assert.equal(drift.petals.length, count);
  assert.equal(sim.flowers.length, 0);
  assert.ok(sim.rippleCursor > sim.ripples.length);
  assert.equal(petalAt(0, 9), null);
});

test("the shoreline excludes glints reaching onto the path or a bank", () => {
  assert.ok(inWaterSurface(700, 885));
  assert.equal(overWater(700, 885, 20, 16), false);
  assert.equal(overWater(935, 948, 32, 19), true);
  assert.equal(overWater(266, 935, 15, 8), false);
  assert.equal(overWater(1340, 980, 30, 12), false);
  assert.equal(overWater(766, 1200, 24, 12), true);
});

test("the wave follows the solver speed across portrait, desktop and HD", () => {
  for (const [width, height] of [[390, 591], [1440, 935], [3072, 2048]]) {
    const layout = sceneLayout(width, height);
    const surface = createWaterSurface();
    surface.resize({ width, height, layout });
    const { frame } = surface;
    const radius = (age) => waveRadius(age, frame, layout.scale);
    const speed = (radius(0.001) - radius(0)) / 0.001;
    assert.ok(Math.abs(speed * layout.scale * frame.width / width - frame.waveSpeed) < 0.01);
    assert.ok(radius(0.1) < radius(1) && radius(1) < radius(2.5));
    assert.equal(reflectionSlope(frame, layout, 935, 948), 0);
    assert.equal(reflectionSlope(frame, layout, 800, 100), 0);
    const sim = createSimulation();
    addRipple(sim, 935, 948);
    surface.update(sim);
    const response = [-25, -12, 0, 12, 25].map((dx) =>
      reflectionSlope(frame, layout, 935 + dx, 948),
    );
    assert.ok(Math.max(...response) - Math.min(...response) > 0.01);
  }
});

test("untouched water has overlapping patches of reflected light, with stronger light at night", () => {
  const layout = sceneLayout(1536, 1024);
  const field = { top: 780, spanHeight: 244 };
  const sides = new Set();
  for (let i = 0; i < 6000; i++) {
    const time = i / 30;
    const day = lightPoolsAt(time, 0, layout, field);
    const night = lightPoolsAt(time, 1, layout, field);
    assert.ok(night.length <= 2);
    assert.ok(night.some((r) => r.strength > 0.26));
    night.forEach(({ x, y, strength }, j) => {
      sides.add(x > 768 ? "blue" : "green");
      const d = day[j];
      assert.deepEqual([x, y], [d.x, d.y]);
      assert.ok(strength >= d.strength * 2 && strength < 1);
      assert.ok(overWater(x, y, 16, 8));
    });
  }
  assert.equal(sides.size, 2);
});

test("the night shimmer stays within the canal on portrait, landscape and HD screens", () => {
  for (const [width, height] of [[320, 540], [390, 591], [600, 560], [768, 672],
    [1280, 825], [1440, 960], [3072, 2048]]) {
    const layout = sceneLayout(width, height);
    const surface = createWaterSurface();
    surface.resize({ width, height, layout });
    for (let time = 0; time < 80; time += 0.2) {
      const pools = lightPoolsAt(time, 1, layout, surface.frame);
      for (const { x, y } of pools) {
        assert.ok(inWaterSurface(x, y));
        const px = layout.x + x * layout.scale;
        const py = layout.y + y * layout.scale;
        assert.ok(px > 0 && px < width && py > 0 && py < height);
      }
    }
  }
});

test("the fast water check agrees with all four corners across the banks and extension", () => {
  for (let x = 0; x <= 1536; x += 9) {
    for (let y = 770; y <= 1130; y += 3) {
      for (const [w, h] of [[3, 3], [41, 18]]) {
        const expected = inWaterSurface(x - w, y - h) && inWaterSurface(x + w, y - h) &&
          inWaterSurface(x - w, y + h) && inWaterSurface(x + w, y + h);
        assert.equal(overWater(x, y, w, h), expected);
      }
    }
  }
});

test("reflected light rolls across the surface smoothly and responds to wave slope", () => {
  let peak = 0, low = 1, previous = 0, response = 0;
  for (let frame = 0; frame < 1200; frame++) {
    const time = frame / 60;
    const glint = waveLight(531, 901, time, 1.9, 0);
    assert.ok(glint >= 0 && glint <= 1);
    if (frame) assert.ok(Math.abs(glint - previous) < 0.08);
    peak = Math.max(peak, glint);
    low = Math.min(low, glint);
    previous = glint;
    response += Math.abs(glint - waveLight(531, 901, time, 1.9, 0.15));
  }
  assert.ok(peak > 0.65 && low < 0.05);
  assert.ok(response > 60);
});
