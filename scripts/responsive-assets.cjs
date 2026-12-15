// Run with Node and sharp to rebuild the web derivatives. Keep the master art.
const sharp = require('sharp');
const path = require('node:path');
const asset = name => path.join(__dirname, '..', 'assets', name);
function webp(name, source, width, quality = 91) {
  return sharp(asset(source)).resize({ width, withoutEnlargement: true })
    .webp({quality, alphaQuality: 100, effort: 6}).toFile(asset(name + '.webp'));
}
(async () => {
  await sharp(asset('site-monogram.png')).resize(64).png({compressionLevel:9})
    .toFile(asset('mark-64.png'));
  await webp('signature-360', 'footer-signature.png', 360);
  await webp('monogram-144', 'monogram-watermark.png', 144);
  // Four texture samples per street pixel, even at the closest zoom.
  await webp('scene/kopi-160', 'scene/kopi-cup-low-view.webp', 160, 94);
  await webp('scene/dinner-448', 'scene/tiffin-cocktails.webp', 448, 94);
  for (const side of ['front', 'side']) {
    await webp('scene/trumpet-' + side + '-256', 'scene/trumpet-' + side + '-v' +
      (side === 'front' ? 3 : 4) + '.webp', 256, 93);
  }
  // Unlit window patches need exact pixel matches along their edges.
  for (const tone of ['day', 'night']) {
    const name = asset('scene/street-lights-' + tone);
    await sharp(name + '.png').webp({lossless: true, effort: 6}).toFile(name + '.webp');
  }
  await webp('scene/time-breeze-336', 'scene/time-breeze-block.png', 336);
  await webp('evals/heritage-tiles', 'evals/heritage-floral-tiles-v1.jpg', 1024, 93);
  await webp('evals/peranakan-panel', 'evals/peranakan-panel.jpg', 600, 93);
  for (const card of ['sgsf-home', 'sgsf-banner', 'sgsf-postcard']) {
    await webp(card, card + '.png', 1654, 93);
    if (card !== 'sgsf-postcard') await webp(card + '-840', card + '.png', 840);
  }
})();
