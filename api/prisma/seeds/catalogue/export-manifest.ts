import * as fs from 'node:fs';
import * as path from 'node:path';
import { slugifyFilename } from './shared';
import { attaFlourRavaCatalogue } from './02-atta-flour-rava';
import { dalPulsesCatalogue } from './03-dal-pulses';
import { cookingOilGheeCatalogue } from './04-cooking-oil-ghee';
import { spicesMasalaCatalogue } from './05-spices-masala';
import { saltSugarJaggeryCatalogue } from './06-salt-sugar-jaggery';
import { dryFruitsNutsCatalogue } from './07-dry-fruits-nuts';
import { breakfastInstantFoodsCatalogue } from './08-breakfast-instant-foods';
import { snacksBiscuitsCatalogue } from './09-snacks-biscuits';
import { teaCoffeeBeveragesCatalogue } from './10-tea-coffee-beverages';
import { picklesSaucesSpreadsCatalogue } from './11-pickles-sauces-spreads';
import { cookingEssentialsCatalogue } from './12-cooking-essentials';

const ALL = [
  attaFlourRavaCatalogue,
  dalPulsesCatalogue,
  cookingOilGheeCatalogue,
  spicesMasalaCatalogue,
  saltSugarJaggeryCatalogue,
  dryFruitsNutsCatalogue,
  breakfastInstantFoodsCatalogue,
  snacksBiscuitsCatalogue,
  teaCoffeeBeveragesCatalogue,
  picklesSaucesSpreadsCatalogue,
  cookingEssentialsCatalogue,
];

const sheets: any[] = [];
for (const cat of ALL) {
  for (let i = 0; i < cat.products.length; i += 9) {
    const chunk = cat.products.slice(i, i + 9);
    sheets.push({
      sheetId: `${cat.skuPrefix}_${Math.floor(i / 9) + 1}`,
      categorySlug: cat.categorySlug,
      categoryName: cat.categoryName,
      batchLabel: cat.batchLabel,
      items: chunk.map((p) => ({
        sku: p.sku,
        name: p.name,
        brand: p.brand,
        packSize: p.packSize,
        productType: p.productType,
        packagingType: p.packagingType,
        filename: `${p.sku}-${slugifyFilename(`${p.name}-${p.packSize}`)}.webp`,
      })),
    });
  }
}

const outPath =
  'C:/Users/varul/.gemini/antigravity/brain/78a60dd3-253b-4709-818e-eb02cfda478d/scratch/image_sheets.json';
fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, JSON.stringify(sheets, null, 2), 'utf8');
console.log(`Total sheets: ${sheets.length} | Total products: ${sheets.reduce((s, x) => s + x.items.length, 0)}`);
for (const s of sheets) {
  console.log(`${s.sheetId} | ${s.batchLabel} | ${s.categorySlug} | ${s.items.length} items`);
}
