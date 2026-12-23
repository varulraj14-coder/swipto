import * as fs from 'node:fs';
import * as path from 'node:path';
import sharp from 'sharp';

/**
 * Slices a contact sheet image into individual 1000x1000 square WebP product images
 * under web/public/images/products/<categorySlug>/<SKU>-<slug>.webp.
 *
 * Usage (from api/):
 *   npx tsx prisma/seeds/catalogue/slice-sheet.ts <sheetId> <sourceImagePath> [cols=3] [rows]
 */
async function main() {
  const [sheetId, srcPath, colsArg, rowsArg] = process.argv.slice(2);
  if (!sheetId || !srcPath) {
    console.error('Usage: npx tsx prisma/seeds/catalogue/slice-sheet.ts <sheetId> <sourceImagePath> [cols=3] [rows]');
    process.exit(1);
  }
  const manifestPath =
    'C:/Users/varul/.gemini/antigravity/brain/78a60dd3-253b-4709-818e-eb02cfda478d/scratch/image_sheets.json';
  const sheets = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  const sheet = sheets.find((s: any) => s.sheetId === sheetId);
  if (!sheet) {
    console.error(`Sheet not found: ${sheetId}`);
    process.exit(1);
  }

  const cols = Number(colsArg) || 3;
  const rows = Number(rowsArg) || Math.ceil(sheet.items.length / cols);

  const outDir = path.resolve(
    process.cwd(),
    '..',
    'web',
    'public',
    'images',
    'products',
    sheet.categorySlug,
  );
  fs.mkdirSync(outDir, { recursive: true });

  const meta = await sharp(srcPath).metadata();
  if (!meta.width || !meta.height) {
    throw new Error(`Could not read dimensions of ${srcPath}`);
  }

  const cellW = Math.floor(meta.width / cols);
  const cellH = Math.floor(meta.height / rows);
  const insetX = Math.round(cellW * 0.015);
  const insetY = Math.round(cellH * 0.015);

  console.log(`Slicing ${sheetId} (${meta.width}x${meta.height}, ${cols}x${rows}) -> ${sheet.items.length} products`);
  for (let i = 0; i < sheet.items.length; i++) {
    const item = sheet.items[i];
    const col = i % cols;
    const row = Math.floor(i / cols);

    const left = Math.max(0, col * cellW + insetX);
    const top = Math.max(0, row * cellH + insetY);
    const width = Math.min(meta.width - left, cellW - insetX * 2);
    const height = Math.min(meta.height - top, cellH - insetY * 2);

    const outFile = path.join(outDir, item.filename);

    const rawTile = await sharp(srcPath)
      .extract({ left, top, width, height })
      .flatten({ background: { r: 255, g: 255, b: 255 } })
      .toBuffer();

    let trimmed: Buffer;
    try {
      trimmed = await sharp(rawTile)
        .trim({ background: { r: 255, g: 255, b: 255 }, threshold: 16 })
        .toBuffer();
    } catch {
      trimmed = rawTile;
    }

    const resized = await sharp(trimmed)
      .resize(860, 860, {
        fit: 'contain',
        background: { r: 255, g: 255, b: 255, alpha: 1 },
      })
      .toBuffer();

    await sharp({
      create: {
        width: 1000,
        height: 1000,
        channels: 4,
        background: { r: 255, g: 255, b: 255, alpha: 1 },
      },
    })
      .composite([{ input: resized, gravity: 'center' }])
      .webp({ quality: 86 })
      .toFile(outFile);

    const stat = fs.statSync(outFile);
    console.log(`  [${i + 1}/${sheet.items.length}] ${item.filename} (${Math.round(stat.size / 1024)} KB)`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
