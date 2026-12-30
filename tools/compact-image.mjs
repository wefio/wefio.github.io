import sharp from "sharp";
import { buffer } from "node:stream/consumers";

// One new Obsidian attachment per invocation. Avoid converting animations.
const input = await buffer(process.stdin);
const image = sharp(input);
const { format, pages } = await image.metadata();
let best = input;
if (
  format === "jpeg" ||
  (format === "png" && !input.includes(Buffer.from("acTL")) && !(pages > 1))
) {
  const resized = image.autoOrient().resize({
    width: 2560,
    height: 8192,
    fit: "inside",
    withoutEnlargement: true,
  });
  const lossy = await resized
    .clone()
    .webp({ quality: 90, smartSubsample: true })
    .toBuffer();
  if (lossy.length < best.length) best = lossy;
  if (format === "png") {
    const lossless = await resized
      .clone()
      .webp({ lossless: true, effort: 5 })
      .toBuffer();
    if (lossless.length <= best.length) best = lossless;
  }
}
process.stdout.write(best);
