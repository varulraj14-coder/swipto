import 'dotenv/config';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  const slugs = [
    'atta-flour-rava',
    'dal-pulses',
    'cooking-oil-ghee',
    'spices-masala',
    'salt-sugar-jaggery',
    'dry-fruits-nuts',
    'breakfast-instant-foods',
    'snacks-biscuits',
    'tea-coffee-beverages',
    'pickles-sauces-spreads',
    'cooking-essentials',
  ];
  let totalSubs = 0;
  let totalProds = 0;
  let totalImgs = 0;
  let minSub = 999;
  let maxSub = 0;
  let missingHighlights = 0;
  let missingDesc = 0;
  let missingVariants = 0;

  for (const slug of slugs) {
    const c = await prisma.category.findUnique({ where: { slug }, include: { subCategories: true } });
    if (!c) {
      console.log('MISSING CAT:', slug);
      continue;
    }
    const prods = await prisma.product.findMany({
      where: { categoryId: c.id, sku: { not: null } },
      include: { images: true, highlightItems: true, variants: true },
    });
    const newProds = prods.filter((p) => /^(AF|DP|OG|SM|SS|DF|BF|SB|TC|PS|CE)\d{3}$/.test(p.sku || ''));
    const imgs = newProds.filter((p) => p.images.length > 0).length;
    totalSubs += c.subCategories.length;
    totalProds += newProds.length;
    totalImgs += imgs;
    for (const sc of c.subCategories) {
      const cnt = newProds.filter((p) => p.subCategoryId === sc.id).length;
      if (cnt < minSub) minSub = cnt;
      if (cnt > maxSub) maxSub = cnt;
      if (cnt < 2) console.log('LOW SUB:', slug, sc.slug, cnt);
    }
    missingHighlights += newProds.filter((p) => p.highlightItems.length !== 4).length;
    missingDesc += newProds.filter((p) => !p.shortDescription || !p.description).length;
    missingVariants += newProds.filter((p) => p.variants.length < 1).length;
    console.log(
      `${slug.padEnd(26)} subs=${String(c.subCategories.length).padStart(2)} prods=${String(newProds.length).padStart(2)} imgs=${imgs}/${newProds.length}`,
    );
  }
  const rg = await prisma.product.count({ where: { sku: { startsWith: 'RG' } } });
  const totalOrders = await prisma.order.count();
  console.log('--- TOTALS ---');
  console.log({
    totalCategories: slugs.length,
    totalSubs,
    totalProds,
    totalImgs,
    missingImgs: totalProds - totalImgs,
    minPerSub: minSub,
    maxPerSub: maxSub,
    missingHighlights,
    missingDesc,
    missingVariants,
    riceGrainsRG: rg,
    ordersIntact: totalOrders,
  });

  // Also test exact API category + Tamil search queries via fetch
  const catRes = await fetch('http://localhost:4000/api/v1/categories');
  const catJson: any = await catRes.json();
  const dpCat = (catJson.categories || []).find((x: any) => x.slug === 'dal-pulses');
  const dpSub = dpCat?.subCategories?.find((x: any) => x.slug === 'toor-dal');
  console.log('API dal-pulses cat:', dpCat?.id, 'subs:', dpCat?.subCategories?.length, 'toor-dal:', dpSub?.id);

  if (dpCat) {
    const r1: any = await (await fetch(`http://localhost:4000/api/v1/products?category=${dpCat.id}&limit=50`)).json();
    const r2: any = await (await fetch(`http://localhost:4000/api/v1/products?category=dal-pulses&limit=50`)).json();
    const r3: any = await (await fetch(`http://localhost:4000/api/v1/products?category=${dpCat.id}&subCategoryId=${dpSub?.id}&limit=50`)).json();
    console.log('API products by id:', r1.total, '| by slug:', r2.total, '| by subCategoryId:', r3.total);
  }

  for (const tw of ['துவரம் பருப்பு', 'நல்லெண்ணெய்', 'மஞ்சள் தூள்', 'வெல்லம்', 'வேர்க்கடலை', 'பெருங்காயம்']) {
    const r: any = await (
      await fetch(`http://localhost:4000/api/v1/products?search=${encodeURIComponent(tw)}&limit=10`)
    ).json();
    console.log(`Tamil [${tw}] -> ${r.products?.length ?? 0} hits:`, (r.products || []).map((p: any) => p.sku).join(','));
  }

  await prisma.$disconnect();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
