import {
  clamp,
  constrainToWater,
  addRipple,
  breakFlower,
  flowerSize,
  smooth,
} from "./scene-model.js?v=20260919-128";

export function prepareFlowerImage(
  image,
  createCanvas = () => document.createElement("canvas"),
  retainPixels,
) {
  const canvas = createCanvas();
  canvas.width = image.naturalWidth;
  canvas.height = image.naturalHeight;
  const ctx = canvas.getContext("2d");
  ctx.drawImage(image, 0, 0);
  const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
  for (let alpha = 3; alpha < pixels.data.length; alpha += 4) {
    if (pixels.data[alpha] >= 240) pixels.data[alpha] = 255;
  }
  ctx.putImageData(pixels, 0, 0);
  retainPixels?.(pixels);
  return canvas;
}

// Distances are measured along each petal, from the throat to its own tip.
// Preserve the veins and original alpha while moving through pink, pearl and teal.
const OMBRE = [
  [0, 255, 242, 222],
  [0.17, 255, 112, 164],
  [0.43, 255, 75, 151],
  [0.55, 255, 153, 201],
  [0.63, 255, 237, 250],
  [0.72, 125, 247, 236],
  [0.87, 12, 218, 208],
  [1, 0, 164, 163],
];

export function tintPetals({ data, width }, { crop, origin, edges, petalLengths }) {
  const [left, top, w, h] = crop;
  const cx = left + origin[0] * w;
  const cy = top + origin[1] * h;
  for (let i = 0; i < data.length; i += 4) {
    if (!data[i + 3]) continue;
    const x = (i / 4) % width - cx;
    const y = Math.floor(i / 4 / width) - cy;
    let angle = Math.atan2(y, x);
    if (angle < edges[0]) angle += Math.PI * 2;
    let petal = 0;
    while (angle > edges[petal + 1]) petal++;
    const distance = Math.min(1, Math.sqrt(x * x + y * y) / (w * petalLengths[petal]));
    let stop = 1;
    while (distance > OMBRE[stop][0]) stop++;
    const a = OMBRE[stop - 1], b = OMBRE[stop];
    const mix = (distance - a[0]) / (b[0] - a[0]);
    const shade = (data[i] + 2 * data[i + 1] + data[i + 2]) / 4 - 174;
    for (let c = 0; c < 3; c++) {
      data[i + c] = a[c + 1] + mix * (b[c + 1] - a[c + 1]) + shade;
    }
  }
}

// Store the point at contact in the rotating flower's own coordinates.
// The 44px touch target extends well beyond the artwork on small screens.
function inkOrigin(point, flower, size, sprite) {
  const [left, top, w, h] = sprite.crop;
  let [u, v] = sprite.origin;
  if (point) {
    const dx = (point.x - flower.x) / size, dy = (point.y - flower.y) / size;
    const cos = Math.cos(flower.angle), sin = Math.sin(flower.angle);
    u = clamp(0.5 + dx * cos + dy * sin, 0.12, 0.88);
    v = clamp(0.5 + (dy * cos - dx * sin) * w / h, 0.12, 0.88);
  }
  return {
    x: left + u * w,
    y: top + v * h,
    radius: Math.hypot(Math.max(u, 1 - u) * w, Math.max(v, 1 - v) * h),
  };
}

// One ink front travels across the still-connected texture, so the same wave
// reaches all five moving pieces. The finished texture is shared by every bloom.
function revealInk(sprite, ink, progress) {
  const { x, y, radius } = ink;
  const ctx = ink.ctx;
  const { width, height } = ctx.canvas;
  // The solid part of the feathered mask reaches the farthest corner at 0.95s.
  const outer = radius * smooth(0, 1, progress) / 0.73 + 1;
  const mask = ctx.createRadialGradient(x, y, 0, x, y, outer);
  mask.addColorStop(0, "#fff");
  mask.addColorStop(0.73, "#fff");
  mask.addColorStop(1, "#fff0");
  ctx.globalCompositeOperation = "copy";
  ctx.drawImage(sprite.ombre, 0, 0);
  ctx.globalCompositeOperation = "destination-in";
  ctx.fillStyle = mask;
  ctx.fillRect(0, 0, width, height);
  // Keep the source alpha along the translucent, scalloped edges.
  ctx.globalCompositeOperation = "destination-atop";
  ctx.drawImage(sprite.image, 0, 0);
  return ctx.canvas;
}

export function createFlowers({
  stage,
  sim,
  sprites,
  sourcePoint,
  getLayout,
  isReduced,
  announce,
}) {
  const preparedSprites = sprites.map((sprite) => {
    let source;
    const opaque = prepareFlowerImage(sprite.image, undefined, (pixels) => {
      source = pixels;
    });
    const image = document.createElement("canvas");
    image.width = opaque.width;
    image.height = opaque.height;
    const ctx = image.getContext("2d");
    ctx.filter = "contrast(1.12) saturate(1.2)";
    ctx.drawImage(opaque, 0, 0);
    // Reuse the pixels already read for the opacity fix. Only pay for the
    // coloured version once, when this view of the flower is first touched.
    const prepared = { ...sprite, image, ombre: null };
    prepared.loadInk = () => {
      if (prepared.ombre) return;
      const canvas = document.createElement("canvas");
      canvas.width = image.width;
      canvas.height = image.height;
      tintPetals(source, sprite);
      canvas.getContext("2d").putImageData(source, 0, 0);
      prepared.ombre = canvas;
      source = null;
    };
    return prepared;
  });
  const inks = new Map();
  const spriteFor = (flower) => preparedSprites[flower.variant % preparedSprites.length];
  const cancelGestures = [];
  const buttons = [];
  function createButton(flower) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "floating-flower";
    button.hidden = true;
    stage.append(button);
    let gesture = null;
    let suppressClick = false;
    let contact = null;

    button.addEventListener("pointerdown", (event) => {
      if (event.button !== 0 || gesture || !flower.active || flower.breaking)
        return;
      suppressClick = false;
      contact = inkOrigin(
        sourcePoint(event), flower, flowerSize(sim, flower), spriteFor(flower),
      );
      gesture = {
        id: event.pointerId,
        x: event.clientX,
        y: event.clientY,
        previous: { x: flower.x, y: flower.y, time: event.timeStamp },
        falling: flower.falling,
      };
      flower.dragged = !flower.falling;
      button.setPointerCapture(event.pointerId);
    });
    button.addEventListener("pointermove", (event) => {
      if (!gesture || event.pointerId !== gesture.id) return;
      if (Math.hypot(event.clientX - gesture.x, event.clientY - gesture.y) >= 8)
        suppressClick = true;
      if (gesture.falling || !suppressClick) return;
      const point = constrainToWater(sourcePoint(event), 25);
      const dt = Math.max(
        (event.timeStamp - gesture.previous.time) / 1000,
        0.016,
      );
      flower.vx = clamp((point.x - gesture.previous.x) / dt, -35, 35);
      flower.vy = clamp((point.y - gesture.previous.y) / dt, -12, 12);
      flower.x = point.x;
      flower.y = point.y;
      gesture.previous = { ...point, time: event.timeStamp };
    });
    const finish = (event, canceled) => {
      if (!gesture || event.pointerId !== gesture.id) return;
      suppressClick ||=
        canceled ||
        Math.hypot(event.clientX - gesture.x, event.clientY - gesture.y) >= 8;
      if (flower.dragged && suppressClick && !canceled)
        addRipple(sim, flower.x, flower.y);
      flower.dragged = false;
      gesture = null;
      if (button.hasPointerCapture(event.pointerId))
        button.releasePointerCapture(event.pointerId);
    };
    button.addEventListener("pointerup", (event) => finish(event, false));
    button.addEventListener("pointercancel", (event) => finish(event, true));
    button.addEventListener("lostpointercapture", (event) =>
      finish(event, true),
    );
    cancelGestures.push(() => {
      if (gesture) finish({ pointerId: gesture.id }, true);
    });
    button.addEventListener("click", (event) => {
      if (suppressClick && event.detail !== 0) {
        suppressClick = false;
        return;
      }
      const reduced = isReduced();
      if (!breakFlower(sim, flower, reduced)) return;
      const sprite = spriteFor(flower);
      sprite.loadInk();
      if (!reduced) {
        const canvas = document.createElement("canvas");
        canvas.width = sprite.image.width;
        canvas.height = sprite.image.height;
        const from = event.detail && contact
          ? contact
          : inkOrigin(null, flower, flower.fragmentSize, sprite);
        inks.set(flower, { ...from, ctx: canvas.getContext("2d") });
      }
      contact = null;
      if (document.activeElement === button)
        stage.querySelector(".branch-hotspot").focus({ preventScroll: true });
      button.hidden = true;
      announce("The trumpet flower separates into five soft petals, pink fading to turquoise.");
    });
    button.addEventListener("keydown", (event) => {
      const moves = {
        ArrowLeft: [-15, 0],
        ArrowRight: [15, 0],
        ArrowUp: [0, -10],
        ArrowDown: [0, 10],
      };
      if (!moves[event.key] || flower.falling || flower.breaking) return;
      event.preventDefault();
      const [x, y] = moves[event.key];
      Object.assign(
        flower,
        constrainToWater({ x: flower.x + x, y: flower.y + y }, 25),
      );
      addRipple(sim, flower.x, flower.y);
    });
    return button;
  }

  function paintFlower(ctx, size, sprite, texture = sprite.image) {
    const [x, y, width, height] = sprite.crop;
    const drawnHeight = (size * height) / width;
    ctx.drawImage(
      texture,
      x,
      y,
      width,
      height,
      -size / 2,
      -drawnHeight / 2,
      size,
      drawnHeight,
    );
  }

  return {
    cancel() {
      cancelGestures.forEach((cancel) => cancel());
    },
    draw(ctx, night) {
      const layout = getLayout();
      for (const flower of sim.flowers) {
        const button = (buttons[flower.id] ??= createButton(flower));
        const appeared = flower.active && !(sim.time < flower.startsAt);
        const state = !appeared
          ? "inactive"
          : flower.breaking
            ? "petals"
            : flower.falling
              ? "falling"
              : "floating";
        if (button.dataset.state !== state) {
          if (state !== "petals") inks.delete(flower);
          button.dataset.state = state;
          button.hidden = !appeared || flower.breaking;
          button.setAttribute(
            "aria-label",
            `${flower.falling ? "Falling" : "Floating"} trumpet flower ${flower.id + 1}. Click to separate its petals.${flower.falling ? "" : " Drag or use arrow keys to move."}`,
          );
        }
        if (!appeared) continue;
        const sprite = spriteFor(flower);
        if (button.dataset.view !== sprite.view)
          button.dataset.view = sprite.view;
        ctx.save();
        ctx.globalCompositeOperation = "source-over";
        ctx.filter = "none";
        if (flower.breaking) {
          const size = flower.fragmentSize;
          const ink = inks.get(flower);
          let texture = sprite.ombre || sprite.image;
          if (ink) {
            const progress = flower.petals[0].age / 0.95;
            if (flower.breakReduced || progress >= 1) inks.delete(flower);
            else texture = revealInk(sprite, ink, progress);
          }
          for (const petal of flower.petals) {
            if (!petal.active) continue;
            ctx.save();
            ctx.translate(petal.x, petal.y);
            ctx.rotate(petal.angle);
            ctx.globalAlpha = petal.opacity;
            ctx.beginPath();
            const originX = (sprite.origin[0] - 0.5) * size;
            const originY =
              ((sprite.origin[1] - 0.5) * size * sprite.crop[3]) /
              sprite.crop[2];
            ctx.moveTo(originX, originY);
            ctx.arc(
              originX,
              originY,
              size * 2,
              sprite.edges[petal.index],
              sprite.edges[petal.index + 1],
            );
            ctx.closePath();
            ctx.clip();
            paintFlower(ctx, size, sprite, texture);
            ctx.restore();
          }
        } else {
          const size = flowerSize(sim, flower);
          ctx.translate(flower.x, flower.y);
          ctx.rotate(flower.angle);
          if (!flower.falling) {
            ctx.save();
            ctx.translate(0, size * 0.2);
            ctx.scale(1, 0.25);
            ctx.globalAlpha = 0.16;
            paintFlower(ctx, size, sprite);
            ctx.restore();
          }
          ctx.globalAlpha = 1;
          ctx.shadowColor = night > 0.5 ? "#03101999" : "#40223566";
          ctx.shadowBlur = 2;
          ctx.shadowOffsetY = 1;
          paintFlower(ctx, size, sprite);
          button.style.transform = `translate(${layout.x + flower.x * layout.scale - 22}px,${layout.y + flower.y * layout.scale - 22}px)`;
        }
        ctx.restore();
      }
    },
  };
}
