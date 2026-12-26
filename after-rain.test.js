import test from "node:test";
import assert from "node:assert/strict";
import {
  createSimulation, addRipple, inWaterSurface, sceneLayout, stepSimulation,
} from "./scene-model.js";
import { createWaterSurface } from "./water-surface.js";
import {
  createPetalDrift, overWater, petalAt, reflectionSlope, waveRadius,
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
