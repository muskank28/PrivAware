import sharp from "sharp";

const sizes = [16, 48, 128];

for (const size of sizes) {
  await sharp("public/icons/source.svg")
    .resize(size, size)
    .png()
    .toFile(`public/icons/icon${size}.png`);
  console.log(`✓ icon${size}.png`);
}