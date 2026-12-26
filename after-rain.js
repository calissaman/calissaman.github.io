import { SCENE, WATER, addRipple, clamp, inWaterSurface, shoreline, smooth } from "./scene-model.js?v=20260919-128";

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

// Prepaint the soft halo and the much rarer four-point reflection.
function makeHighlight(star, color) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 96;
  const ctx = canvas.getContext("2d");
  ctx.translate(48, 48);
  const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, 46);
  glow.addColorStop(0, "#ffffff");
  glow.addColorStop(star ? 0.05 : 0.16, "#fffde8");
  glow.addColorStop(star ? 0.15 : 0.32, color + "ac");
  glow.addColorStop(0.46, color + "39");
  glow.addColorStop(1, color + "00");
  ctx.fillStyle = glow;
  ctx.fillRect(-48, -48, 96, 96);
  if (star) {
    const ray = ctx.createLinearGradient(0, 0, 46, 0);
    ray.addColorStop(0, "#ffffff");
    ray.addColorStop(0.32, "#fffef5c8");
    ray.addColorStop(1, "#fffef500");
    ctx.fillStyle = ray;
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.moveTo(0, -5);
      ctx.bezierCurveTo(4, -1.4, 11, -1.2, 46, -0.45);
      ctx.lineTo(46, 0.45);
      ctx.bezierCurveTo(11, 1.2, 4, 1.4, 0, 5);
      ctx.fill();
      ctx.rotate(Math.PI / 2);
    }
  }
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
  // Narrow, broken paths under the lamps, widening toward the viewer.
  for (const source of [345, 508, 649, 881, 1094]) {
    for (let n = 0; n < 75; n++) {
      const depth = 38 + 225 * random();
      const x = source + (random() + random() - 1) * (18 + 0.46 * depth);
      const y = shoreline(source) + depth;
      if (overWater(x, y, 17, 10)) {
        points.push({ x, y, phase: TAU * random(), speed: 0.8 + random(),
          size: 5 + 12 * random(), star: n % 11 === 0 });
      }
    }
  }
  const stars = Array.from({ length: 192 }, (_, i) => ({
    x: 330 + 893 * random(),
    offset: (random() + random() - 1) * 53,
    phase: random() * TAU,
    speed: 1.1 + random() * 2.1,
    size: i % 7 ? 3 + random() * 7 : 11 + random() * 8,
    ray: i % 7 === 0,
    gold: i % 4 === 0,
  }));
  return { points, stars };
}

export function waveRadius(age, field, scale) {
  // Match the solver's horizontal speed (22 cells/s) at contact. Let the
  // bright crest slow and dissolve before the refracted waves settle.
  const speed = field.waveSpeed * field.spanWidth / (field.width * scale);
  return 6 + speed * age / (1 + 0.27 * age);
}

const N = 96;
const circle = Array.from({ length: N + 1 }, (_, i) => {
  const a = TAU * i / N;
  return { x: Math.cos(a), y: Math.sin(a), a };
});

function drawCrest(ctx, r, radius, age, strength, light, scale, band) {
  const weight = Math.max(1, 0.76 / scale);
  const phase = r.x * 0.07 + age * 1.8 + band;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  // The two faces of a wave catch different amounts of light. Interrupt
  // the contour at the bank and where it turns away from the light.
  const face = new Path2D(), rim = new Path2D();
  let onFace = false, onRim = false;
  for (const { x: dx, y: dy, a } of circle) {
    const crest = Math.sin(a * 5 + phase) + 0.58 * Math.sin(a * 11 - phase * 1.4);
    const x = r.x + (radius + crest * 1.8) * dx;
    const y = r.y + radius * 0.27 * dy + Math.sin(0.12 * x + phase) * 0.95 + crest * 0.65;
    if (!overWater(x, y, 3 * weight, 3 * weight)) {
      onFace = onRim = false;
      continue;
    }
    if (onFace) face.lineTo(x, y);
    else face.moveTo(x, y);
    onFace = crest > -1.06;
    if (onRim) rim.lineTo(x, y);
    else rim.moveTo(x, y);
    onRim = crest > 0.34;
    // The glancing edges break into horizontal streaks and flecks.
    const gleam = strength * smooth(0.24, 1.4, crest) * Math.abs(dy);
    if (gleam > 0.04 && overWater(x, y, 16 * weight, 7 * weight)) {
      const scatter = Math.sin(a * 35 + phase);
      const offset = scatter * weight;
      shine(ctx, light.soft, x, y, (24 + 8 * scatter) * weight, 6 * weight, gleam * 0.6);
      shine(ctx, light.soft, x + 4 * offset, y + 4 * offset, 9 * weight, 4 * weight, gleam);
    }
  }
  ctx.globalAlpha = strength;
  ctx.strokeStyle = "#06223753";
  ctx.lineWidth = 3.1 * weight;
  ctx.stroke(face);
  ctx.strokeStyle = light.edge;
  ctx.lineWidth = 0.94 * weight;
  ctx.stroke(face);
  ctx.strokeStyle = "#fffff5";
  ctx.lineWidth = 1.28 * weight;
  ctx.stroke(rim);
  // Small travelling pinpoints on opposing sides of the leading wave.
  if (band === 0) {
    for (let i = 0; i < 5; i++) {
      const a = i * 2.4 + phase * 0.14;
      const x = r.x + radius * Math.cos(a);
      const y = r.y + radius * 0.27 * Math.sin(a);
      const flash = Math.max(0, Math.sin(age * 4.2 + 2.5 * i));
      const size = (17 + 41 * flash ** 3) * Math.max(1, 0.69 / scale);
      if (!overWater(x, y, size * 0.55, size * 0.42)) continue;
      shine(ctx, light.star, x, y, size, size * 0.84, strength * flash);
      shine(ctx, light.soft, x, y, size, 5 * weight, strength * flash);
    }
  }
}

// A shallow arc through the reflections, clear of the banks and the centre label.
// On phones the extra depth places the stars below the brightest window reflections.
function streamY(x, time, depth) {
  return 916 + 0.069 * (x - 740) + depth +
    22 * Math.sin((x - 315) * 0.011 + 0.42 * Math.sin(time * 0.48)) +
    6 * Math.sin(x * 0.021 - time * 0.73);
}

export function starlightAt(time, night, layout, field) {
  const bottom = (field.top + field.spanHeight - layout.y) / layout.scale;
  const depth = 137 * smooth(1050, 1570, bottom);
  const darkness = smooth(0.08, 0.97, night);
  // Successive reflections open alternately under the green and blue houses.
  // Derive them from scene time alone so they never consume a flower or tap slot.
  const beat = (time + 2.6) / 4.4;
  const cycle = Math.floor(beat);
  const rings = [];
  for (let offset = 0; offset <= 1; offset++) {
    const age = (beat - cycle + offset) * 4.4;
    if (age >= 6.4) continue;
    const index = cycle - offset;
    const x = (index % 2 ? 1004 - depth * 0.25 : 531 + depth * 0.42) +
      23 * Math.sin(2.36 * index);
    const y = (index % 2 ? 949 : 918) + depth + 7 * Math.cos(1.7 * index);
    const strength = smooth(0, 1.45, age) * (1 - smooth(3.5, 6.4, age));
    rings.push({ x, y, age, strength: strength * (0.43 + 0.49 * darkness) });
  }
  return { rings, darkness, depth };
}

function clearOfLabel(label, x, y) {
  if (!label) return 1;
  const margin = Math.max(label.left - x, x - label.right, label.top - y, y - label.bottom);
  return 0.06 + 0.94 * smooth(-6, 26, margin);
}

function drawStarlight(ctx, sim, view, warm, pearl, stars, isLanding) {
  const { night, layout, waterField: field, label } = view;
  const t = sim.time;
  const { rings, darkness, depth } = starlightAt(t, night, layout, field);
  const size = Math.max(1, 0.68 / layout.scale);
  // Give the nearest touch visual priority as its own rings expand.
  for (let serial = Math.max(0, sim.rippleCursor - 4); serial < sim.rippleCursor; serial++) {
    const r = sim.ripples[serial % sim.ripples.length];
    if (!r.active || r.age >= 2.6) continue;
    for (const ring of rings) {
      const distance = Math.hypot(r.x - ring.x, (r.y - ring.y) * 2);
      const nearby = 1 - smooth(120, 350, distance);
      const envelope = smooth(0, 0.22, r.age) * (1 - smooth(1.2, 2.6, r.age));
      ring.strength *= 1 - nearby * envelope * (isLanding(serial) ? 0.45 : 0.9);
    }
  }
  for (const ring of rings) {
    for (let band = 0; band < 3; band++) {
      const age = ring.age - band * 0.93;
      const power = ring.strength * smooth(0, 0.7, age) * (1 - smooth(2.7, 5.1, age));
      if (power < 0.025) continue;
      const radius = (14 + 186 * (1 - Math.exp(-0.38 * age))) *
        (0.79 + 0.21 * darkness) * (1 - band * 0.18);
      drawCrest(ctx, ring, radius, age, power, pearl, layout.scale, band);
    }
  }

  // A moving glint lights a path through the smaller reflections at night.
  const progress = ((t + 1.55) % 8.8) / 4.9;
  const head = 358 + 838 * progress;
  const glow = darkness * smooth(0, 0.14, progress) * (1 - smooth(0.86, 1, progress));
  for (const star of stars) {
    const x = star.x + 5 * Math.sin(t * 0.57 + star.phase);
    const y = streamY(x, t, depth) + star.offset;
    const pulse = 0.5 + 0.5 * Math.sin(t * star.speed + star.phase);
    const flicker = pulse * pulse * pulse * pulse;
    const wake = glow * (1 - smooth(0, 123, Math.abs(head - 45 - x)));
    const alpha = ((0.32 + 0.68 * darkness) * (0.12 + 0.86 * flicker) + wake * 0.45) *
      clearOfLabel(label, x, y);
    if (alpha < 0.1) continue;
    const slope = reflectionSlope(field, layout, x, y);
    const w = size * star.size * (1 + 0.34 * wake + clamp(slope, -0.24, 0.35));
    const light = star.gold ? warm : pearl;
    const starWidth = star.ray ? w * (1 + flicker * 1.7) : w;
    if (!overWater(x, y, starWidth * 0.57, starWidth * 0.47)) continue;
    shine(ctx, light.soft, x, y, w, w * 0.73, Math.min(1, alpha));
    if (star.ray) {
      shine(ctx, light.star, x, y, starWidth, starWidth * 0.82, Math.min(1, alpha) * darkness);
    }
  }
  if (glow > 0.01) {
    for (let i = 22; i >= 0; i--) {
      const x = head - i * 4;
      const y = streamY(x, t, depth) + Math.sin(x * 0.28 + t) * i * 0.15;
      if (!overWater(x, y, 10 * size, 4 * size)) continue;
      const fade = clearOfLabel(label, x, y) * (1 - i / 23) ** 2;
      shine(ctx, pearl.soft, x, y, 17 * size, 5 * size, glow * fade);
    }
    const y = streamY(head, t, depth);
    const w = Math.min(size * (54 + 10 * Math.sin(t * 4)), 1.72 * (y - shoreline(head) - 31));
    if (w > 0 && overWater(head, y, w / 2, w / 2)) {
      const intensity = glow * clearOfLabel(label, head, y);
      shine(ctx, pearl.star, head, y, w, w, intensity);
      shine(ctx, pearl.soft, head, y, w, 7 * size, intensity);
    }
  }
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
  const warm = {
    star: makeHighlight(true, "#ffc378"),
    soft: makeHighlight(false, "#ffbc64"),
    edge: "#ffe1a9bc",
  };
  const pearl = {
    star: makeHighlight(true, "#bcedff"),
    soft: makeHighlight(false, "#d6fcff"),
    edge: "#e0faffba",
  };
  const { points: glints, stars } = reflections();
  const fall = createPetalDrift(sim);

  function draw(ctx, view) {
    const { night, reduced, layout, waterField } = view;
    const { scale } = layout;
    if (reduced) return;
    const t = sim.time;
    drawBreeze(ctx, t, night);
    const light = night > 0.5 ? warm : pearl;
    const size = Math.max(1, 0.65 / scale);
    ctx.save();
    for (const g of glints) {
      const pulse = Math.max(0, Math.sin(g.phase + t * g.speed));
      const peak = pulse * pulse * pulse;
      const flicker = peak * peak;
      if (flicker < 0.025) continue;
      const slope = reflectionSlope(waterField, layout, g.x, g.y);
      const x = g.x + 2.8 * Math.sin(t + g.y * 0.11) + 5 * slope;
      const y = g.y + 0.85 * Math.sin(t * 1.3 + g.x * 0.05) + 2 * slope;
      const w = size * g.size * clamp(1.12 + slope * 3, 0.5, 1.8);
      if (!overWater(x, y, w * 0.7, w * 0.45)) continue;
      const alpha = flicker * (1 - smooth(986, 1120, y)) * (0.94 - night * 0.19);
      shine(ctx, light.soft, x, y, w * 1.38, w * 0.56, alpha);
      if (g.star && overWater(x, y, w * 1.4, w * 1.2)) {
        shine(ctx, light.star, x, y, w * 2.8, w * 2.4, alpha);
      }
    }
    drawStarlight(ctx, sim, view, warm, pearl, stars, fall.isLanding);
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
