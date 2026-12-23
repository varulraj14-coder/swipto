import 'dotenv/config';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { PrismaClient } from '@prisma/client';
import { findExistingProductImage } from './shared';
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

const ALL_CATALOGUES = [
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

function csvEscape(val: string | number | boolean | null | undefined): string {
  const s = val == null ? '' : String(val);
  if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

function htmlEscape(val: string | number | null | undefined): string {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// Defective labels were replaced via integrate-192-images.ts (metadata preserved in catalogue-progress.json).
const LABEL_REVIEW_NOTES: Record<string, string> = {};

async function main() {
  const prisma = new PrismaClient();
  const rootDir = path.resolve(process.cwd(), '..');
  const progressPath = path.join(rootDir, 'catalogue-progress.json');
  const existingProgress: Record<string, any> = fs.existsSync(progressPath)
    ? JSON.parse(fs.readFileSync(progressPath, 'utf8'))
    : {};
  const imageMeta: Record<string, any> = existingProgress.imageMeta ?? {};

  let newlyAttached = 0;
  let alreadyHasImage = 0;
  let missingCount = 0;
  let aiMockupCount = 0;

  try {
    const defBySku = new Map<string, { catSlug: string; catName: string; def: any }>();
    for (const cat of ALL_CATALOGUES) {
      for (const def of cat.products) {
        defBySku.set(def.sku, { catSlug: cat.categorySlug, catName: cat.categoryName, def });
      }
    }

    const allSkus = Array.from(defBySku.keys());
    const products = await prisma.product.findMany({
      where: { sku: { in: allSkus } },
      include: {
        category: { select: { name: true, slug: true } },
        subCategoryRef: { select: { name: true, slug: true } },
        images: { orderBy: { sortOrder: 'asc' } },
      },
      orderBy: [{ sku: 'asc' }],
    });

    for (const prod of products) {
      const sku = prod.sku ?? '';
      const info = defBySku.get(sku);
      if (!info) continue;

      const diskImg = findExistingProductImage(info.catSlug, sku);
      const hasDbImg = prod.images.length > 0;

      if (!hasDbImg && diskImg) {
        await prisma.productImage.create({
          data: { productId: prod.id, url: diskImg, sortOrder: 0 },
        });
        await prisma.productVariant.updateMany({
          where: { productId: prod.id, isDefault: true, image: null },
          data: { image: diskImg },
        });
        prod.images = [{ id: 'new', productId: prod.id, url: diskImg, sortOrder: 0, altText: null, createdAt: new Date() } as any];
        newlyAttached++;
      } else if (hasDbImg) {
        alreadyHasImage++;
      }

      const activeUrl = prod.images[0]?.url ?? '';
      if (activeUrl) {
        const isLocalGenerated = activeUrl.startsWith('/images/products/');
        if (!imageMeta[sku]) {
          imageMeta[sku] = {
            sourceType: isLocalGenerated ? 'AI_MOCKUP' : 'MANUAL_OR_UPLOADED',
            aiGenerated: isLocalGenerated,
            status: LABEL_REVIEW_NOTES[sku]
              ? 'AI_MOCKUP_NEEDS_LABEL_FIX'
              : isLocalGenerated
                ? 'AI_MOCKUP_PENDING_APPROVAL'
                : 'VERIFIED_UPLOADED',
            approvalStatus: isLocalGenerated ? 'PENDING_APPROVAL' : 'APPROVED',
            reviewNote: LABEL_REVIEW_NOTES[sku] ?? null,
            url: activeUrl,
            updatedAt: new Date().toISOString(),
          };
        } else {
          imageMeta[sku].url = activeUrl;
          if (LABEL_REVIEW_NOTES[sku]) {
            imageMeta[sku].reviewNote = LABEL_REVIEW_NOTES[sku];
            imageMeta[sku].status = 'AI_MOCKUP_NEEDS_LABEL_FIX';
          }
        }
        if (imageMeta[sku].aiGenerated) aiMockupCount++;
      } else {
        missingCount++;
      }
    }

    const rgCount = await prisma.product.count({ where: { sku: { startsWith: 'RG' } } });

    const batchSummaries = ALL_CATALOGUES.map((cat) => {
      const catSkus = cat.products.map((p) => p.sku);
      const catProds = products.filter((p) => catSkus.includes(p.sku ?? ''));
      const attached = catProds.filter((p) => p.images.length > 0).length;
      const missingSkus = catProds.filter((p) => p.images.length === 0).map((p) => p.sku ?? '');
      const verifyFlagged = cat.products
        .filter((p) => p.verifyPackSize || p.verifyPricing || p.verifyCategory)
        .map((p) => p.sku);
      return {
        batchLabel: cat.batchLabel,
        categorySlug: cat.categorySlug,
        categoryName: cat.categoryName,
        totalDefined: cat.products.length,
        inDb: catProds.length,
        imagesAttached: attached,
        imagesMissing: missingSkus.length,
        missingImageSkus: missingSkus,
        verifyFlaggedSkus: verifyFlagged,
        imageStatus:
          missingSkus.length === 0 ? 'AI_MOCKUPS_ATTACHED_PENDING_APPROVAL' : 'PARTIAL_OR_PENDING_IMAGES',
      };
    });

    const totalWithImages = products.filter((p) => p.images.length > 0).length;

      const progressData = {
      ...existingProgress,
      updatedAt: new Date().toISOString(),
      riceAndGrainsUntouchedCount: rgCount,
      summary: {
        categoriesTotal: ALL_CATALOGUES.length,
        productsInDb: products.length,
        imagesAttached: totalWithImages,
        imagesMissing: missingCount,
        aiMockupsPendingApproval: aiMockupCount,
        correctedOgCount: Object.values(imageMeta).filter((m: any) => m?.replacedDefective).length,
        unknownSizeFlaggedCount: Object.values(imageMeta).filter((m: any) => m?.unknownSizeInManifest).length,
        verifyFlaggedCount: batchSummaries.reduce((s, b) => s + b.verifyFlaggedSkus.length, 0),
      },
      batches: batchSummaries,
      imageMeta,
    };
    fs.writeFileSync(progressPath, JSON.stringify(progressData, null, 2), 'utf8');

    // CSV Report
    const csvHeader = [
      'SKU',
      'Product Name',
      'Brand',
      'Category',
      'Subcategory',
      'Pack Size',
      'MRP (INR)',
      'Selling Price (INR)',
      'Discount %',
      'Stock',
      'Status',
      'Image Path',
      'Image Source Type',
      'Image Approval Status',
      'Verify Pack Size',
      'Verify Pricing',
      'Verify Category',
    ];
    const csvLines = [csvHeader.join(',')];
    for (const prod of products) {
      const sku = prod.sku ?? '';
      const def = defBySku.get(sku)?.def;
      const url = prod.images[0]?.url ?? '';
      const meta = imageMeta[sku];
      csvLines.push(
        [
          sku,
          prod.name,
          prod.brand,
          prod.category?.name ?? '',
          prod.subCategoryRef?.name ?? prod.subCategory ?? '',
          prod.packSize ?? '',
          (prod.mrpPaise / 100).toFixed(2),
          (prod.pricePaise / 100).toFixed(2),
          prod.discountPercent,
          prod.stock,
          prod.status,
          url,
          url ? meta?.sourceType ?? 'UNKNOWN' : 'MISSING',
          url ? meta?.approvalStatus ?? 'PENDING_APPROVAL' : 'MISSING',
          Boolean(def?.verifyPackSize),
          Boolean(def?.verifyPricing),
          Boolean(def?.verifyCategory),
        ]
          .map(csvEscape)
          .join(','),
      );
    }
    fs.writeFileSync(path.join(rootDir, 'catalogue-report.csv'), csvLines.join('\n'), 'utf8');

    // HTML Review Gallery
    const cardsHtml = products
      .map((prod) => {
        const sku = prod.sku ?? '';
        const def = defBySku.get(sku)?.def;
        const url = prod.images[0]?.url ?? '';
        const relImg = url ? `./web/public${url}` : '';
        const meta = imageMeta[sku];
        const statusBadge = !url
          ? '<span class="badge missing">Missing Image</span>'
          : meta?.aiGenerated
            ? '<span class="badge pending">AI Mockup · Pending Approval</span>'
            : '<span class="badge verified">Verified / Uploaded</span>';
        const flags: string[] = [];
        if (meta?.replacedDefective) flags.push('Corrected OG');
        if (meta?.unknownSizeInManifest) flags.push('Verify Pack Size');
        else if (def?.verifyPackSize) flags.push('Verify Pack Size');
        if (meta?.subsetNameMatch) flags.push('Subset Name Match');
        if (def?.verifyPricing) flags.push('Verify Price');
        if (def?.verifyCategory) flags.push('Verify Category');
        const noteText = meta?.reviewNote || LABEL_REVIEW_NOTES[sku] || '';
        const flagHtml = flags.length
          ? `<div class="flags">${flags.map((f) => `<span class="flag" title="${htmlEscape(noteText)}">${htmlEscape(f)}</span>`).join('')}</div>`
          : '';
        const catSlug = prod.category?.slug ?? '';
        const filterStatus = !url ? 'missing' : meta?.aiGenerated ? 'ai_pending' : 'verified';
        return `
        <article class="card" data-cat="${htmlEscape(catSlug)}" data-status="${filterStatus}" data-search="${htmlEscape(`${sku} ${prod.name} ${prod.brand} ${prod.category?.name ?? ''} ${prod.subCategoryRef?.name ?? ''}`.toLowerCase())}">
          <div class="thumb">
            ${
              relImg
                ? `<img src="${htmlEscape(relImg)}" alt="${htmlEscape(prod.name)}" loading="lazy" onerror="this.parentElement.innerHTML='<div class=noimg>Broken Path</div>'" />`
                : '<div class="noimg">No Image Yet</div>'
            }
          </div>
          <div class="meta">
            <div class="sku-row"><span class="sku">${htmlEscape(sku)}</span>${statusBadge}</div>
            <h3>${htmlEscape(prod.name)}</h3>
            <p class="sub">${htmlEscape(prod.category?.name)} &rsaquo; ${htmlEscape(prod.subCategoryRef?.name ?? prod.subCategory)}</p>
            <div class="price-row">
              <span>${htmlEscape(prod.packSize)}</span>
              <strong>&#8377;${(prod.pricePaise / 100).toFixed(0)} <small>MRP &#8377;${(prod.mrpPaise / 100).toFixed(0)}</small></strong>
            </div>
            ${flagHtml}
          </div>
        </article>`;
      })
      .join('\n');

    const catOptions = ALL_CATALOGUES.map(
      (c) => `<option value="${htmlEscape(c.categorySlug)}">${htmlEscape(c.categoryName)}</option>`,
    ).join('');

    const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>Swipto Catalogue Image Review Gallery</title>
<link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;600;700;800&display=swap" rel="stylesheet" />
<style>
  :root { --green:#008749; --dark:#006B39; --yellow:#FFD600; --bg:#f7f9f8; --border:#e2e8e4; --text:#132018; }
  * { box-sizing:border-box; }
  body { margin:0; font-family:'Plus Jakarta Sans',system-ui,sans-serif; background:var(--bg); color:var(--text); }
  header { background:#fff; border-bottom:1px solid var(--border); padding:20px 24px; position:sticky; top:0; z-index:10; }
  .header-in { max-width:1360px; margin:0 auto; display:flex; flex-wrap:wrap; gap:14px; align-items:center; justify-content:space-between; }
  h1 { margin:0; font-size:20px; font-weight:800; color:var(--dark); }
  .subtitle { font-size:12px; color:#526058; margin-top:2px; }
  .stats { display:flex; gap:10px; flex-wrap:wrap; font-size:12px; font-weight:700; }
  .pill { background:#eef7f1; color:var(--dark); padding:6px 12px; border-radius:999px; border:1px solid #cce7d6; }
  .pill.warn { background:#fff9db; color:#7a5a00; border-color:#ffe57f; }
  .pill.err { background:#fef2f2; color:#b91c1c; border-color:#fecaca; }
  .controls { max-width:1360px; margin:16px auto 0; padding:0 24px; display:flex; flex-wrap:wrap; gap:10px; }
  .controls input, .controls select { padding:9px 12px; border-radius:10px; border:1px solid var(--border); background:#fff; font:inherit; font-size:13px; }
  .controls input { flex:1; min-width:220px; }
  main { max-width:1360px; margin:16px auto 48px; padding:0 24px; display:grid; grid-template-columns:repeat(auto-fill,minmax(230px,1fr)); gap:14px; }
  .card { background:#fff; border:1px solid var(--border); border-radius:14px; overflow:hidden; display:flex; flex-direction:column; }
  .thumb { aspect-ratio:1/1; background:#fff; display:flex; align-items:center; justify-content:center; padding:12px; border-bottom:1px solid #f0f3f1; }
  .thumb img { width:100%; height:100%; object-fit:contain; }
  .noimg { width:100%; height:100%; display:flex; align-items:center; justify-content:center; background:#f5f6f5; color:#7f8c84; font-size:12px; font-weight:700; border-radius:10px; border:1px dashed #d3dcd6; }
  .meta { padding:12px; display:flex; flex-direction:column; gap:6px; flex:1; }
  .sku-row { display:flex; align-items:center; justify-content:space-between; gap:6px; flex-wrap:wrap; }
  .sku { font-size:11px; font-weight:800; color:#4b5c52; background:#f1f5f3; padding:2px 7px; border-radius:6px; }
  .badge { font-size:10px; font-weight:700; padding:2px 7px; border-radius:999px; }
  .badge.pending { background:#fff6cc; color:#7a5a00; }
  .badge.verified { background:#e6f6ee; color:var(--dark); }
  .badge.missing { background:#fee2e2; color:#b91c1c; }
  h3 { margin:0; font-size:13px; line-height:1.3; font-weight:700; }
  .sub { margin:0; font-size:11px; color:#5e6f65; }
  .price-row { margin-top:auto; display:flex; justify-content:space-between; align-items:baseline; font-size:12px; padding-top:4px; }
  .price-row small { color:#85948c; text-decoration:line-through; font-weight:400; margin-left:4px; }
  .flags { display:flex; flex-wrap:wrap; gap:4px; margin-top:4px; }
  .flag { font-size:10px; font-weight:700; background:#fff3e0; color:#9a4a00; padding:2px 6px; border-radius:5px; }
</style>
</head>
<body>
<header>
  <div class="header-in">
    <div>
      <h1>Swipto Grocery Catalogue — Image Review Gallery</h1>
      <div class="subtitle">Updated ${new Date().toLocaleString('en-IN')} · Rice &amp; Grains untouched (${rgCount} RG* SKUs)</div>
    </div>
    <div class="stats">
      <span class="pill">Total: ${products.length}</span>
      <span class="pill">With Images: ${totalWithImages}</span>
      <span class="pill warn">AI Pending Approval: ${aiMockupCount}</span>
      <span class="pill err">Missing: ${missingCount}</span>
    </div>
  </div>
</header>
<div class="controls">
  <input id="q" placeholder="Search SKU, product name, brand, or subcategory..." />
  <select id="cat"><option value="">All 11 Categories</option>${catOptions}</select>
  <select id="st">
    <option value="">All Image Statuses</option>
    <option value="ai_pending">AI Mockup (Pending Approval)</option>
    <option value="verified">Verified / Uploaded</option>
    <option value="missing">Missing Image</option>
  </select>
</div>
<main id="grid">${cardsHtml}</main>
<script>
const q = document.getElementById('q'), cat = document.getElementById('cat'), st = document.getElementById('st');
function apply() {
  const qs = q.value.trim().toLowerCase(), cv = cat.value, sv = st.value;
  document.querySelectorAll('#grid .card').forEach(el => {
    const okQ = !qs || el.dataset.search.includes(qs);
    const okC = !cv || el.dataset.cat === cv;
    const okS = !sv || el.dataset.status === sv;
    el.style.display = (okQ && okC && okS) ? '' : 'none';
  });
}
q.addEventListener('input', apply); cat.addEventListener('change', apply); st.addEventListener('change', apply);
</script>
</body>
</html>`;

    fs.writeFileSync(path.join(rootDir, 'catalogue-image-review.html'), html, 'utf8');
    console.log(
      `Synced DB & reports: newlyAttached=${newlyAttached}, alreadyHasImage=${alreadyHasImage}, ` +
        `aiMockups=${aiMockupCount}, missing=${missingCount}, riceGrainsIntact=${rgCount}`,
    );
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
