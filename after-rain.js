import { SCENE, WATER, addRipple, inWaterSurface, shoreline, smooth } from "./scene-model.js?v=20260919-128";

const TAU = 2 * Math.PI;

// Origins in the trumpet tree and angsana, then the point of contact on the canal.
// The last column offsets each fall so that the street starts mid-breeze.
const FALLS = [
  [337, 124, 598, 909, 11.6, 19, 8.1],
  [1195, 103, 1048, 955, 10.3, 22, 2.8],
  [185, 159, 529, 942, 12.9, 24, 0.6],
  [527, 36, 820, 924, 10.8, 21, 17],
  [1080, 41, 912, 962, 13.2, 29, 18],
];

export function petalAt(index, time) {
  const [x, y, endX, endY, duration, cycle, start] = FALLS[index];
  const age = (time + start) % cycle;
  const afloat = age - duration;
  if (afloat > 5) return null;
  const phase = index * 2.4;
  const progress = Math.min(1, age / duration);
  const breeze = Math.sin(time * 0.92) + 0.4 * Math.sin(time * 1.57 + phase);
  const sway = Math.sin(progress * Math.PI);
  const turn = age * (1.44 + index * 0.13) + phase;
  const roll = Math.sin(turn);
  const drift = Math.max(0, afloat);
  const settle = smooth(-0.06, 0.33, afloat);
  const rotation = 0.6 * breeze + 0.86 * roll + phase;
  const restAngle = Math.round(phase / Math.PI) * Math.PI;
  const tilt = 0.18 + 0.82 * Math.abs(Math.cos(turn * 0.8));
  return {
    x: x + (endX - x) * progress + sway * (42 * breeze + 24 * roll) + drift * 5,
    y: y + (endY - y) * Math.pow(progress, 1.16) + 13 * sway * Math.cos(turn) + drift * 3,
    angle: rotation + settle * (restAngle + 0.1 * roll - rotation),
    tilt: tilt + settle * (0.35 - tilt),
    opacity: smooth(0, 0.55, age) * (1 - smooth(2, 5, afloat)),
    afloat,
  };
}

// Three overhanging tips, registered to the trumpet tree. The stems bend
// together, with a little lag at the end of each individual leaflet.
const TIPS = [
  [222, 147, -0.58, 0.9],
  [450, 80, -0.41, 1.08],
  [560, 12, -0.29, 0.8],
];

function drawBreeze(ctx, t, night) {
  ctx.save();
  const color = ctx.createLinearGradient(-5, 4, 6, 27);
  color.addColorStop(0, "#303514");
  color.addColorStop(0.45, "#75601a");
  color.addColorStop(0.7, "#ae8d23");
  color.addColorStop(1, "#e0bd45");
  for (const [x, y, angle, length] of TIPS) {
    const phase = t - x * 0.002;
    const wind = Math.sin(phase * 0.92) + 0.4 * Math.sin(phase * 1.57);
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(length, length);
    ctx.rotate(angle - wind * 0.14);
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = "#574023";
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(6, 16, -5, 43);
    ctx.stroke();
    for (let i = 0; i < 5; i++) {
      const side = i % 2 ? 1 : -1;
      const twist = Math.sin(phase * 1.82 - i * 0.64);
      ctx.save();
      ctx.translate(1 - i * i * 0.33, 17 + i * 6);
      ctx.rotate(side * (1.12 - 0.1 * i) + 0.23 - wind * 0.07 + twist * 0.12);
      ctx.scale(0.9 + twist * 0.19, 1 - i * 0.06);
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.bezierCurveTo(-15, 8, -3, 22, 3, 31);
      ctx.bezierCurveTo(4, 23, 16, 6, 0, 0);
      ctx.fill();
      ctx.fillStyle = "#111b0f";
      ctx.globalAlpha = 0.09 + 0.39 * night + 0.08 * twist;
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.strokeStyle = "#fbe38d63";
      ctx.lineWidth = 0.7;
      ctx.beginPath();
      ctx.moveTo(0, 2);
      ctx.quadraticCurveTo(3, 11, 3, 29);
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }
  ctx.restore();
}

function drawPetal(ctx, p, index, night) {
  const yellow = index === 1 || index === 4;
  const size = yellow ? 0.78 : index === 2 ? 1.22 : 1;
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(p.angle);
  ctx.scale(size, size * p.tilt);
  ctx.globalAlpha = p.opacity * (0.98 - night * 0.12);
  const tint = ctx.createLinearGradient(-9, 2, 6, -6);
  tint.addColorStop(0, yellow ? "#a55212" : "#ad4051");
  tint.addColorStop(0.46, yellow ? "#f4a332" : "#f594ac");
  tint.addColorStop(1, yellow ? "#fff3a2" : "#ffefe2");
  ctx.fillStyle = tint;
  ctx.beginPath();
  ctx.moveTo(-11, 3);
  ctx.bezierCurveTo(-5, 1, 1, -11, 8, -6);
  ctx.quadraticCurveTo(8, -4, 11, -4);
  ctx.bezierCurveTo(10, 5, 2, 8, -11, 3);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-8, 3);
  ctx.quadraticCurveTo(3, 1, 7, -4);
  ctx.strokeStyle = "#fff2bd99";
  ctx.lineWidth = 0.9;
  ctx.stroke();
  ctx.restore();
}

// A reflection is a thin patch of light on a wave face. Its soft edges
// taper along the water, even when the scene is scaled down to a phone.
function makeHighlight(color) {
  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 16;
  const ctx = canvas.getContext("2d");
  ctx.translate(32, 8);
  ctx.scale(1, 0.25);
  const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, 32);
  glow.addColorStop(0, color);
  glow.addColorStop(0.29, color + "da");
  glow.addColorStop(0.65, color + "6a");
  glow.addColorStop(1, color + "00");
  ctx.fillStyle = glow;
  ctx.fillRect(-32, -32, 64, 64);
  return canvas;
}

function shine(ctx, image, x, y, width, height, alpha) {
  if (alpha < 0.015) return;
  ctx.globalAlpha = alpha;
  ctx.drawImage(image, x - width / 2, y - height / 2, width, height);
}

// The inner edges converge at the bottom of the artwork. Most highlights
// stay in this fully wet middle strip and need no four-corner fade tests.
const bankDepth = SCENE.height - WATER.bankStartY;
const innerLeft = WATER.leftInner + bankDepth * WATER.leftSlope;
const innerRight = WATER.rightInner - bankDepth * WATER.rightSlope;

// Keep both the specular core and the short streaks inside the water.
export function overWater(x, y, w, h) {
  if (y - h >= WATER.surfaceFadeEnd ||
      (x - w >= innerLeft && x + w <= innerRight &&
       y - h >= shoreline(x + w) + WATER.shoreFadeEnd)) return true;
  return inWaterSurface(x - w, y - h) && inWaterSurface(x + w, y - h) &&
    inWaterSurface(x - w, y + h) && inWaterSurface(x + w, y + h);
}

// Read the same normal map the renderer uses to refract the street lights.
export function reflectionSlope(field, layout, x, y) {
  const u = (layout.x + x * layout.scale - field.left) / field.spanWidth;
  const v = (layout.y + y * layout.scale - field.top) / field.spanHeight;
  if (!(u >= 0 && u < 1 && v >= 0 && v < 1)) return 0;
  const pixel = (Math.floor(v * field.height) * field.width + Math.floor(u * field.width)) * 4;
  return ((128 - field.data[pixel]) * 0.65 + 128 - field.data[pixel + 1]) / 127;
}

function reflections() {
  const points = [];
  let seed = 471;
  const random = () => {
    seed = (1664525 * seed + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  // The warm columns line up with the lamps. Blue and rose reflections
  // sit under the shutters and the doorway. Each widens toward the viewer.
  for (const [source, tint] of [
    [345, 0], [508, 0], [649, 0], [808, 1], [962, 2], [1094, 0], [1164, 2],
  ]) {
    for (let n = 0; n < 65; n++) {
      const depth = 38 + 292 * random();
      const x = source + (random() + random() - 1) * (18 + 0.34 * depth);
      const y = shoreline(source) + depth;
      if (overWater(x, y, 18, 6)) {
        points.push({ x, y, tint, phase: TAU * random(), size: 5 + 19 * random() });
      }
    }
  }
  return points;
}

export function waveRadius(age, field, scale) {
  // Match the solver's horizontal speed (22 cells/s) at contact. Let the
  // bright crest slow and dissolve before the refracted waves settle.
  const speed = field.waveSpeed * field.spanWidth / (field.width * scale);
  return 6 + speed * age / (1 + 0.27 * age);
}

// The normal map already bends the reflected image. On contact, only the
// facets facing a light catch an extra glint. Leave the rest of the wave dark.
const facets = Array.from({ length: 80 }, (_, i) => {
  const a = TAU * i / 80;
  return { x: Math.cos(a), y: Math.sin(a), phase: a * 7 };
});

function drawCrest(ctx, r, radius, age, strength, light, scale, band) {
  const weight = Math.max(1, 0.58 / scale);
  const phase = r.x * 0.07 + age * 1.45 + band;
  for (const facet of facets) {
    const facing = Math.sin(facet.phase + phase) +
      0.6 * Math.sin(facet.phase * 2.43 - phase * 1.4);
    const gleam = strength * smooth(-0.4, 1.5, facing) * Math.abs(facet.y);
    if (gleam < 0.05) continue;
    const x = r.x + (radius + facing * 1.6) * facet.x;
    const y = r.y + radius * 0.37 * facet.y + 1.1 * Math.sin(0.12 * x + phase);
    const width = Math.min(21, 4 + radius * 0.12) * weight;
    if (!overWater(x, y, width * 0.5, 2 * weight)) continue;
    shine(ctx, light, x, y, width, 3.3 * weight, gleam * 0.9);
  }
}

export function lightPoolsAt(time, night, layout, field) {
  const bottom = (field.top + field.spanHeight - layout.y) / layout.scale;
  const depth = 137 * smooth(1050, 1570, bottom);
  const darkness = smooth(0.08, 0.97, night);
  // Successive reflections open alternately under the green and blue houses.
  // Derive them from scene time alone so they never consume a flower or tap slot.
  const beat = (time + 2.6) / 4.4;
  const cycle = Math.floor(beat);
  const pools = [];
  for (let offset = 0; offset <= 1; offset++) {
    const age = (beat - cycle + offset) * 4.4;
    if (age >= 6.4) continue;
    const index = cycle - offset;
    const x = (index % 2 ? 1004 - depth * 0.25 : 531 + depth * 0.42) +
      23 * Math.sin(2.36 * index);
    const y = (index % 2 ? 949 : 918) + depth + 7 * Math.cos(1.7 * index);
    const strength = smooth(0, 1.45, age) * (1 - smooth(3.5, 6.4, age));
    pools.push({ x, y, strength: strength * (0.43 + 0.49 * darkness) });
  }
  return pools;
}

function clearOfLabel(label, x, y) {
  if (!label) return 1;
  const margin = Math.max(label.left - x, x - label.right, label.top - y, y - label.bottom);
  return 0.06 + 0.94 * smooth(-6, 26, margin);
}

// Nearby wave faces brighten together. The shorter cross-wave breaks a
// long reflection into uneven lengths, with no isolated star-shaped flares.
export function waveLight(x, y, time, phase, slope) {
  const swell = Math.sin(y * 0.148 + x * 0.009 - time * 0.92);
  const crest = Math.sin(y * 0.262 + x * 0.005 + 1.25 * time +
    0.9 * swell + slope * 5 + 0.42 * Math.sin(phase));
  const cross = Math.sin(x * 0.052 + y * 0.37 - time * 1.41 + phase);
  return smooth(0.34, 1, crest) * (0.48 + 0.45 * cross) * (0.8 + 0.2 * swell);
}

function drawReflections(ctx, points, lights, time, view) {
  const { night, layout, waterField, label } = view;
  const pools = lightPoolsAt(time, night, layout, waterField);
  const weight = Math.max(1, 0.64 / layout.scale);
  ctx.save();
  ctx.globalCompositeOperation = "screen";
  for (const g of points) {
    const slope = reflectionSlope(waterField, layout, g.x, g.y);
    const flash = waveLight(g.x, g.y, time, g.phase, slope);
    if (flash < 0.035) continue;
    const x = g.x + 4.1 * Math.sin(time * 1.1 + g.y * 0.21) + 5 * slope;
    const y = g.y + 1.3 * Math.sin(time * 0.8 + g.x * 0.04) + 2 * slope;
    const w = g.size * (0.58 + 0.72 * flash) * Math.sqrt(weight);
    if (!overWater(x, y, w * 0.5, weight * 2)) continue;
    let intensity = 0.27 + 0.39 * night;
    for (const pool of pools) {
      const dx = (x - pool.x) / 172, dy = (y - pool.y) / 88;
      intensity += pool.strength * (1 - smooth(0, 1, dx * dx + dy * dy)) * 0.5;
    }
    const fade = (1 - smooth(1032, 1200, y)) * clearOfLabel(label, x, y);
    const light = night < 0.5 ? lights[3] : lights[g.tint];
    const alpha = flash * intensity * fade;
    shine(ctx, light, x, y, w, (1.8 + 2.6 * flash) * weight, alpha);
    // The most luminous fragments pick up a little reflected haze.
    if (alpha > 0.4 && overWater(x, y, w, weight * 6)) {
      shine(ctx, light, x, y, w * 2, weight * 12, (alpha - 0.4) * 0.35);
    }
  }
  ctx.restore();
}

export function createPetalDrift(sim) {
  const petals = FALLS.map(() => null);
  // Tag by serial number because the simulation reuses the same ripple objects.
  const landingSerials = new Array(sim.ripples.length);
  function step(reduced) {
    for (let i = 0; i < petals.length; i++) {
      const previous = petals[i];
      const p = reduced ? null : petalAt(i, sim.time);
      petals[i] = p;
      if (p && p.afloat >= 0 && previous && previous.afloat < 0) {
        const slot = sim.rippleCursor % sim.ripples.length;
        landingSerials[slot] = sim.rippleCursor;
        addRipple(sim, p.x, p.y);
      }
    }
  }

  return {
    step,
    petals,
    isLanding: (serial) => landingSerials[serial % landingSerials.length] === serial,
  };
}

export function createAfterRain(sim) {
  const lights = ["#ffdfac", "#ffb69c", "#addafa", "#fffee1"].map(makeHighlight);
  const glints = reflections();
  const fall = createPetalDrift(sim);

  function draw(ctx, view) {
    const { night, reduced, layout, waterField } = view;
    const { scale } = layout;
    if (reduced) return;
    const t = sim.time;
    drawBreeze(ctx, t, night);
    drawReflections(ctx, glints, lights, t, view);
    const light = lights[night > 0.5 ? 0 : 3];
    ctx.save();
    // Keep rapid taps light. The solver continues all twelve waves.
    const first = Math.max(0, sim.rippleCursor - 4);
    for (let serial = first; serial < sim.rippleCursor; serial++) {
      const slot = serial % sim.ripples.length;
      const r = sim.ripples[slot];
      if (!r.active || r.age >= 2.6) continue;
      const small = fall.isLanding(serial);
      for (let band = 0; band < (small ? 2 : 3); band++) {
        const age = r.age - band * 0.245;
        if (age < 0) continue;
        const power = (small ? 0.71 : 1) * (1 - band * 0.24) *
          smooth(0, 0.11, age) * (1 - smooth(0.54, small ? 1.75 : 2.6, r.age));
        if (power < 0.015) continue;
        const radius = waveRadius(age, waterField, scale) * (small ? 0.63 : 1);
        drawCrest(ctx, r, radius, age, power, light, scale, band);
      }
    }
    for (let i = 0; i < fall.petals.length; i++) {
      if (fall.petals[i]) drawPetal(ctx, fall.petals[i], i, night);
    }
    ctx.restore();
  }

  return { step: fall.step, draw };
}
