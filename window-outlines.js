export const GREEN_WINDOW_OPENINGS = Object.freeze([
  [
    [444, 307],
    [536, 290],
    [537, 420],
    [449, 435],
  ],
  [
    [559, 286],
    [638, 273],
    [640, 413],
    [559, 422],
  ],
]);

export function trace(ctx, points) {
  points.forEach(([x, y], index) =>
    index ? ctx.lineTo(x, y) : ctx.moveTo(x, y),
  );
  ctx.closePath();
}

export function traceGreenWindows(ctx) {
  GREEN_WINDOW_OPENINGS.forEach((points) => trace(ctx, points));
}
