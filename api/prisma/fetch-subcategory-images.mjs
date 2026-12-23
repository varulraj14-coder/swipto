import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const sharp = require('../../web/node_modules/sharp');

const TAXONOMY_PATH = path.resolve(import.meta.dirname, 'grocery-taxonomy.json');
const SUB_OUT_ROOT = path.resolve(import.meta.dirname, '../../web/public/images/subcategories');
const AUDIT_JSON_PATH = path.resolve(import.meta.dirname, 'image-audit.json');

const USER_AGENT = 'SwiptoGroceryStore/1.0 (https://swipto.local; image-audit@swipto.local)';

const ALLOWED_LICENSE_RE = /^(public domain|pd|cc0|cc-zero|cc by(?:-sa)?\s*[0-9.]+)/i;
const FORBIDDEN_TITLE_RE =
  /(logo|icon|map|flag|chart|graph|diagram|drawing|sketch|illustration|cartoon|vector|stamp|coat of arms|emblem|wiki|portrait|person|man |woman |boy |girl |child|vendor|seller|shop|store|market|supermarket|building|street|road|factory|field|farm|harvest|plantation|tree|flower|leaf only|book|cover|poster|banner|menu|sign)/i;

function isAllowedLicense(raw) {
  if (!raw) return false;
  const s = raw.replace(/<[^>]+>/g, '').trim();
  if (/\b(nc|nd|non-commercial|noderivs|fair use|copyrighted)\b/i.test(s)) return false;
  return ALLOWED_LICENSE_RE.test(s) || /^pd-/i.test(s) || /public domain/i.test(s);
}

function stripHtml(val) {
  return String(val || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
}

async function searchWikimedia(query) {
  const url =
    'https://commons.wikimedia.org/w/api.php?action=query&generator=search' +
    `&gsrsearch=${encodeURIComponent(query + ' filetype:bitmap')}` +
    '&gsrnamespace=6&gsrlimit=8&prop=imageinfo' +
    '&iiprop=url|extmetadata|mime|size&iiurlwidth=480&format=json';

  const res = await fetch(url, {
    headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' },
    signal: AbortSignal.timeout(12000),
  });
  if (!res.ok) return [];
  const data = await res.json();
  const pages = Object.values(data?.query?.pages || {});
  return pages
    .map((p) => {
      const info = p.imageinfo?.[0];
      if (!info) return null;
      const mime = info.mime || '';
      if (!/^image\/(jpeg|png|webp)$/i.test(mime)) return null;
      const width = Number(info.width || 0);
      const height = Number(info.height || 0);
      if (width < 250 || height < 200) return null;
      const title = p.title || '';
      if (FORBIDDEN_TITLE_RE.test(title)) return null;
      const meta = info.extmetadata || {};
      const license = stripHtml(meta.LicenseShortName?.value || meta.UsageTerms?.value || '');
      if (!isAllowedLicense(license)) return null;
      const artist = stripHtml(meta.Artist?.value || 'Wikimedia Commons contributor');
      const thumbUrl = info.thumburl || info.url;
      if (!thumbUrl) return null;
      // Prefer moderately square aspect ratios (avoid extreme strips)
      const ratio = width / height;
      if (ratio > 2.2 || ratio < 0.45) return null;
      return {
        title,
        pageUrl: info.descriptionurl || `https://commons.wikimedia.org/wiki/${encodeURIComponent(title)}`,
        downloadUrl: thumbUrl,
        license,
        artist,
        width,
        height,
      };
    })
    .filter(Boolean);
}

async function downloadToWebp(downloadUrl, outPath) {
  const res = await fetch(downloadUrl, {
    headers: { 'User-Agent': USER_AGENT },
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length < 2500) throw new Error('Image too small / likely invalid');

  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  await sharp(buf)
    .resize(300, 300, { fit: 'cover', position: 'centre' })
    .webp({ quality: 82 })
    .toFile(outPath);
}

async function main() {
  const taxonomy = JSON.parse(fs.readFileSync(TAXONOMY_PATH, 'utf8'));
  const usedTitles = new Set();
  const existingAudit = fs.existsSync(AUDIT_JSON_PATH)
    ? JSON.parse(fs.readFileSync(AUDIT_JSON_PATH, 'utf8'))
    : { mainCategories: [], subcategories: [] };
  const prevByKey = new Map(
    (existingAudit.subcategories || []).map((r) => [`${r.parentSlug}/${r.slug}`, r]),
  );

  // Preserve already-assigned titles to keep zero duplicates across reruns
  for (const r of existingAudit.subcategories || []) {
    if (r.downloadStatus === 'DOWNLOADED' && r.sourceTitle) usedTitles.add(r.sourceTitle);
  }

  const tasks = [];
  for (const cat of taxonomy) {
    for (const sub of cat.subcategories) {
      tasks.push({ cat, sub });
    }
  }

  console.log(`Processing ${tasks.length} subcategories from Wikimedia Commons...`);
  const results = [];
  const CONCURRENCY = 5;
  let nextIdx = 0;

  async function worker() {
    while (true) {
      const idx = nextIdx++;
      if (idx >= tasks.length) break;
      const { cat, sub } = tasks[idx];
      const key = `${cat.slug}/${sub.slug}`;
      const relWebPath = `/images/subcategories/${cat.slug}/${sub.slug}.webp`;
      const absOutPath = path.join(SUB_OUT_ROOT, cat.slug, `${sub.slug}.webp`);

      const prev = prevByKey.get(key);
      if (prev && prev.downloadStatus === 'DOWNLOADED' && fs.existsSync(absOutPath)) {
        results[idx] = prev;
        continue;
      }

      let picked = null;
      let lastErr = '';
      for (const q of sub.queries) {
        try {
          const candidates = await searchWikimedia(q);
          for (const c of candidates) {
            if (usedTitles.has(c.title)) continue;
            usedTitles.add(c.title);
            try {
              await downloadToWebp(c.downloadUrl, absOutPath);
              picked = c;
              break;
            } catch (err) {
              usedTitles.delete(c.title);
              lastErr = String(err.message || err);
            }
          }
          if (picked) break;
        } catch (err) {
          lastErr = String(err.message || err);
        }
        await new Promise((r) => setTimeout(r, 120));
      }

      if (picked) {
        results[idx] = {
          parentCategory: cat.name,
          parentSlug: cat.slug,
          name: sub.name,
          slug: sub.slug,
          filename: relWebPath,
          source: 'Wikimedia Commons',
          sourceTitle: picked.title,
          sourceUrl: picked.pageUrl,
          artist: picked.artist,
          license: picked.license,
          downloadStatus: 'DOWNLOADED',
          visualVerification: 'AUTO_FILTERED_PENDING_SPOT_CHECK',
          needsManualUpload: false,
        };
        process.stdout.write(`✓ [${idx + 1}/${tasks.length}] ${cat.slug}/${sub.slug} (${picked.license})\n`);
      } else {
        results[idx] = {
          parentCategory: cat.name,
          parentSlug: cat.slug,
          name: sub.name,
          slug: sub.slug,
          filename: null,
          source: null,
          sourceTitle: null,
          sourceUrl: null,
          artist: null,
          license: null,
          downloadStatus: 'MISSING',
          reason: lastErr || 'No suitable commercially licensed image matched filters',
          visualVerification: 'MANUAL_UPLOAD_REQUIRED',
          needsManualUpload: true,
        };
        process.stdout.write(`✗ [${idx + 1}/${tasks.length}] ${cat.slug}/${sub.slug} -> MANUAL\n`);
      }
    }
  }

  await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()));

  const okCount = results.filter((r) => r.downloadStatus === 'DOWNLOADED').length;
  const missCount = results.length - okCount;
  const out = {
    generatedAt: new Date().toISOString(),
    mainCategories: existingAudit.mainCategories || [],
    subcategories: results,
    summary: {
      totalSubcategories: results.length,
      downloaded: okCount,
      missingManualUpload: missCount,
    },
  };
  fs.writeFileSync(AUDIT_JSON_PATH, JSON.stringify(out, null, 2));
  console.log(`\nDone! Downloaded: ${okCount}/${results.length}, Flagged for manual upload: ${missCount}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
