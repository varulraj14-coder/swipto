import 'dotenv/config';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  const webPub = path.resolve(process.cwd(), '..', 'web', 'public');
  const prefixes = ['RG', 'AF', 'DP', 'OG', 'SM', 'SS', 'DF', 'BF', 'SB', 'TC', 'PS', 'CE'];
  const prods = await prisma.product.findMany({
    where: { OR: prefixes.map((p) => ({ sku: { startsWith: p } })) },
    include: {
      images: { orderBy: { sortOrder: 'asc' } },
      variants: { where: { isDefault: true } },
    },
  });

  let broken = 0;
  let missing = 0;
  let dupUrls = 0;
  let variantMissing = 0;
  const seen = new Map<string, string>();
  const sampleByCat = new Map<string, { sku: string; id: string; url: string }>();

  for (const p of prods) {
    const sku = p.sku || '';
    const u = p.images[0]?.url || '';
    if (!u) {
      missing++;
      console.log('MISSING:', sku);
      continue;
    }
    if (!p.variants[0]?.image) variantMissing++;
    if (seen.has(u)) {
      dupUrls++;
      console.log('DUP URL:', sku, 'vs', seen.get(u), u);
    } else {
      seen.set(u, sku);
    }
    if (u.startsWith('/')) {
      const f = path.join(webPub, u.replace(/^\//, ''));
      if (!fs.existsSync(f) || fs.statSync(f).size < 1000) {
        broken++;
        console.log('BROKEN/TINY:', sku, u);
      }
    }
    const pref = sku.slice(0, 2);
    if (!sampleByCat.has(pref)) sampleByCat.set(pref, { sku, id: p.id, url: u });
  }

  console.log('=== ALL 299 DB + DISK AUDIT ===');
  console.log({ total: prods.length, missing, broken, dupUrls, variantMissing });

  const checkUrls = [
    'http://localhost:3000/',
    'http://localhost:3000/category/rice-grains',
    'http://localhost:3000/category/atta-flour-rava',
    'http://localhost:3000/category/dal-pulses',
    'http://localhost:3000/category/cooking-oil-ghee',
    'http://localhost:3000/category/spices-masala',
    'http://localhost:3000/category/salt-sugar-jaggery',
    'http://localhost:3000/category/dry-fruits-nuts',
    'http://localhost:3000/category/breakfast-instant-foods',
    'http://localhost:3000/category/snacks-biscuits',
    'http://localhost:3000/category/tea-coffee-beverages',
    'http://localhost:3000/category/pickles-sauces-spreads',
    'http://localhost:3000/category/cooking-essentials',
    'http://localhost:3000/cart',
    'http://localhost:3000/admin/products',
  ];
  for (const [, v] of sampleByCat) {
    checkUrls.push('http://localhost:3000/product/' + v.id);
    if (v.url.startsWith('/')) checkUrls.push('http://localhost:3000' + v.url);
  }
  for (const sku of ['OG002', 'OG006', 'OG007', 'OG008', 'OG012', 'OG017']) {
    const p = prods.find((x) => x.sku === sku);
    if (p && p.images[0]?.url.startsWith('/')) {
      checkUrls.push('http://localhost:3000' + p.images[0].url);
    }
  }

  let ok = 0;
  let fail = 0;
  for (const u of checkUrls) {
    try {
      const r = await fetch(u);
      if (r.status === 200) ok++;
      else {
        fail++;
        console.log('HTTP FAIL:', r.status, u);
      }
    } catch (e: any) {
      fail++;
      console.log('FETCH ERR:', u, e.message);
    }
  }
  console.log('HTTP CHECK:', { checked: checkUrls.length, ok, fail });

  // API checks for OG017 (replaced defective oil), SM001 (newly added), and RG001 (untouched)
  for (const sku of ['RG001', 'OG017', 'SM001', 'SB002', 'CE024']) {
    const j: any = await (await fetch(`http://localhost:4000/api/v1/products?limit=3&search=${sku}`)).json();
    const hit = j.products?.find((x: any) => x.sku === sku);
    console.log(`API [${sku}] ->`, hit ? `${hit.name} | img=${hit.images?.[0]} | variantImg=${hit.variants?.[0]?.image}` : 'NOT FOUND');
  }

  await prisma.$disconnect();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
