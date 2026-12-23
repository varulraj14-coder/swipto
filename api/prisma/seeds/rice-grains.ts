import 'dotenv/config';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

interface RiceGrainProductSeed {
  sku: string;
  name: string;
  brand: string;
  subSlug: string;
  packSize: string;
  weight: string;
  unit: string;
  mrp: number;
  price: number;
  stock: number;
  variety: string;
  grainSize: string;
  processing: string;
  suitableDishes: string;
  shortDescription: string;
  description: string;
  highlights: Array<{ icon: string; label: string; value: string }>;
  tags: string[];
  needsOrganicReview?: boolean;
}

const COMMON_STORAGE = 'Store in a cool, dry, airtight container away from moisture and sunlight.';
const COMMON_DISCLAIMER =
  'Development sample listing. Verify final packaging, MRP, stock, shelf life, manufacturer details, and any certification claims before live production publishing.';

const PRODUCTS: RiceGrainProductSeed[] = [
  // ── 01. BASMATI RICE (RG001–RG005) ─────────────────────────────────────────
  {
    sku: 'RG001',
    name: 'India Gate Classic Basmati Rice',
    brand: 'India Gate',
    subSlug: 'basmati-rice',
    packSize: '1 kg',
    weight: '1',
    unit: 'kg',
    mrp: 250,
    price: 220,
    stock: 50,
    variety: 'Classic Basmati',
    grainSize: 'Extra Long Grain',
    processing: 'Aged Raw Basmati',
    suitableDishes: 'Biryani, Pulao, Jeera Rice, Festive Rice Dishes',
    shortDescription: 'Classic extra-long grain aromatic basmati rice crafted for fluffy biryanis, fragrant pulao, and festive family meals.',
    description:
      'India Gate Classic Basmati Rice features slender, aromatic long grains that cook separate and fluffy without clumping. Suited for Hyderabadi biryani, vegetable pulao, jeera rice, and special occasion spreads where distinct grain length and fragrance matter. Rinse gently before soaking briefly to achieve even texture. Store in a clean, dry, airtight container away from direct moisture.',
    highlights: [
      { icon: 'verified', label: 'Brand', value: 'India Gate' },
      { icon: 'eco', label: 'Rice Type', value: 'Basmati' },
      { icon: 'inventory_2', label: 'Net Quantity', value: '1 kg' },
      { icon: 'sparkles', label: 'Grain Type', value: 'Extra Long Grain' },
    ],
    tags: ['rg001', 'rice', 'arisi', 'அரிசி', 'basmati', 'india gate', 'classic', 'biryani', 'pulao', 'long grain', 'பாஸ்மதி அரிசி'],
  },
  {
    sku: 'RG002',
    name: 'Daawat Traditional Basmati Rice',
    brand: 'Daawat',
    subSlug: 'basmati-rice',
    packSize: '1 kg',
    weight: '1',
    unit: 'kg',
    mrp: 230,
    price: 199,
    stock: 45,
    variety: 'Traditional Basmati',
    grainSize: 'Long Grain',
    processing: 'Raw Basmati',
    suitableDishes: 'Dum Biryani, Ghee Rice, Kashmiri Pulao, Fried Rice',
    shortDescription: 'Fragrant traditional basmati rice with slender grains suited for aromatic dum biryani, ghee rice, and celebratory cooking.',
    description:
      'Daawat Traditional Basmati Rice brings classic aroma and delicate elongated grains to everyday and festive Indian kitchens. Ideal for dum biryani, ghee rice, saffron pulao, and stir-fried rice dishes where grains remain light and distinct. Wash gently in cool water and drain before cooking. Keep sealed in a dry, airtight jar to preserve aroma.',
    highlights: [
      { icon: 'verified', label: 'Brand', value: 'Daawat' },
      { icon: 'eco', label: 'Rice Type', value: 'Basmati' },
      { icon: 'inventory_2', label: 'Net Quantity', value: '1 kg' },
      { icon: 'sparkles', label: 'Grain Type', value: 'Long Grain' },
    ],
    tags: ['rg002', 'rice', 'arisi', 'அரிசி', 'basmati', 'daawat', 'traditional', 'biryani', 'pulao', 'பாஸ்மதி அரிசி'],
  },
  {
    sku: 'RG003',
    name: 'Kohinoor Extra Long Basmati Rice',
    brand: 'Kohinoor',
    subSlug: 'basmati-rice',
    packSize: '1 kg',
    weight: '1',
    unit: 'kg',
    mrp: 220,
    price: 189,
    stock: 40,
    variety: 'Extra Long Basmati',
    grainSize: 'Extra Long Grain',
    processing: 'Raw Basmati',
    suitableDishes: 'Biryani, Mughlai Pulao, Fried Rice, Jeera Rice',
    shortDescription: 'Slender extra-long basmati rice offering light, fluffy cooked texture ideal for biryani, pulao, and restaurant-style rice dishes.',
    description:
      'Kohinoor Extra Long Basmati Rice is selected for slender, elongated grains that stay airy and non-sticky after cooking. It pairs effortlessly with rich gravies, dum biryanis, Mughlai pulao, and Indo-Chinese fried rice preparations. Rinse gently and cook with measured water for crisp separation. Keep stored inside a cool, dry, airtight container after opening.',
    highlights: [
      { icon: 'verified', label: 'Brand', value: 'Kohinoor' },
      { icon: 'eco', label: 'Rice Type', value: 'Basmati' },
      { icon: 'inventory_2', label: 'Net Quantity', value: '1 kg' },
      { icon: 'sparkles', label: 'Grain Type', value: 'Extra Long' },
    ],
    tags: ['rg003', 'rice', 'arisi', 'அரிசி', 'basmati', 'kohinoor', 'extra long', 'biryani', 'fried rice', 'பாஸ்மதி அரிசி'],
  },
  {
    sku: 'RG004',
    name: 'Fortune Everyday Basmati Rice',
    brand: 'Fortune',
    subSlug: 'basmati-rice',
    packSize: '1 kg',
    weight: '1',
    unit: 'kg',
    mrp: 160,
    price: 139,
    stock: 60,
    variety: 'Everyday Basmati',
    grainSize: 'Long Grain',
    processing: 'Raw Basmati',
    suitableDishes: 'Daily Pulao, Jeera Rice, Dal Chawal, Fried Rice',
    shortDescription: 'Balanced everyday basmati rice suited for daily pulao, jeera rice, steamed bowls, and light home-cooked meals.',
    description:
      'Fortune Everyday Basmati Rice combines subtle aroma and practical grain length for regular weekday cooking. Whether preparing simple jeera rice, vegetable pulao, dal chawal, or tiffin fried rice, the grains cook evenly with a light finish. Rinse thoroughly and soak briefly before boiling or pressure cooking. Transfer to an airtight dry container after opening.',
    highlights: [
      { icon: 'verified', label: 'Brand', value: 'Fortune' },
      { icon: 'eco', label: 'Rice Type', value: 'Basmati' },
      { icon: 'inventory_2', label: 'Net Quantity', value: '1 kg' },
      { icon: 'local_shipping', label: 'Usage', value: 'Everyday Meals' },
    ],
    tags: ['rg004', 'rice', 'arisi', 'அரிசி', 'basmati', 'fortune', 'everyday', 'jeera rice', 'daily rice', 'பாஸ்மதி அரிசி'],
  },
  {
    sku: 'RG005',
    name: 'India Gate Rozzana Basmati Rice',
    brand: 'India Gate',
    subSlug: 'basmati-rice',
    packSize: '1 kg',
    weight: '1',
    unit: 'kg',
    mrp: 150,
    price: 129,
    stock: 75,
    variety: 'Rozzana Basmati',
    grainSize: 'Medium-Long Grain',
    processing: 'Raw Basmati',
    suitableDishes: 'Steamed Rice, Khichdi, Lemon Rice, Weekday Pulao',
    shortDescription: 'Value-friendly everyday basmati rice ideal for daily steamed rice, weekday pulao, khichdi, and quick family lunches.',
    description:
      'India Gate Rozzana Basmati Rice is designed for regular home cooking, delivering pleasant aroma and consistent texture across everyday recipes. Ideal for steamed rice paired with dal or curry, light pulao, khichdi, and lunchbox fried rice. Rinse gently before cooking and fluff lightly with a fork once done. Keep tightly sealed away from kitchen humidity.',
    highlights: [
      { icon: 'verified', label: 'Brand', value: 'India Gate' },
      { icon: 'eco', label: 'Rice Type', value: 'Basmati' },
      { icon: 'inventory_2', label: 'Net Quantity', value: '1 kg' },
      { icon: 'local_shipping', label: 'Usage', value: 'Daily Cooking' },
    ],
    tags: ['rg005', 'rice', 'arisi', 'அரிசி', 'basmati', 'india gate', 'rozzana', 'daily rice', 'khichdi', 'பாஸ்மதி அரிசி'],
  },

  // ── 02. PONNI RICE (RG006–RG010) ───────────────────────────────────────────
  {
    sku: 'RG006',
    name: 'Premium Ponni Boiled Rice',
    brand: 'Swipto',
    subSlug: 'ponni-rice',
    packSize: '5 kg',
    weight: '5',
    unit: 'kg',
    mrp: 450,
    price: 399,
    stock: 50,
    variety: 'Ponni',
    grainSize: 'Medium Grain',
    processing: 'Parboiled (Puzhungal)',
    suitableDishes: 'Sambar Rice, Rasam Rice, Curd Rice, Everyday South Indian Meals',
    shortDescription: 'Everyday Tamil Nadu Ponni parboiled rice that cooks soft, light, and fluffy for sambar, rasam, and curd rice.',
    description:
      'Premium Ponni Boiled Rice is a staple South Indian parboiled rice variety prized for its soft, comforting finish and easy pairing with gravies. Well suited for everyday steamed rice served with sambar, rasam, kootu, poriyal, and curd rice. Wash twice before cooking in a rice cooker or pressure cooker. Store the 5 kg pack in a dry, airtight bin.',
    highlights: [
      { icon: 'eco', label: 'Variety', value: 'Ponni' },
      { icon: 'inventory_2', label: 'Processing', value: 'Parboiled' },
      { icon: 'inventory_2', label: 'Net Quantity', value: '5 kg' },
      { icon: 'local_shipping', label: 'Usage', value: 'Everyday Cooking' },
    ],
    tags: ['rg006', 'rice', 'arisi', 'அரிசி', 'ponni', 'ponni arisi', 'பொன்னி அரிசி', 'boiled rice', 'puzhungal arisi', 'புழுங்கல் அரிசி', 'south indian'],
  },
  {
    sku: 'RG007',
    name: 'Old Ponni Boiled Rice',
    brand: 'Swipto',
    subSlug: 'ponni-rice',
    packSize: '5 kg',
    weight: '5',
    unit: 'kg',
    mrp: 500,
    price: 449,
    stock: 35,
    variety: 'Old Ponni',
    grainSize: 'Medium Grain',
    processing: 'Aged Parboiled',
    suitableDishes: 'Steamed Meals, Sambar Sadam, Variety Rice, Lunchboxes',
    shortDescription: 'Naturally matured Ponni boiled rice that yields separate, non-sticky grains ideal for daily South Indian meals and variety rice.',
    description:
      'Old Ponni Boiled Rice is prized in South Indian households for its well-defined, non-sticky cooked grains and reliable volume yield. Great for daily steamed rice with sambar, kara kuzhambu, rasam, or lunchbox dishes like lemon and tamarind rice. Rinse thoroughly and adjust water slightly higher for a softer finish. Keep in a cool, dry storage container.',
    highlights: [
      { icon: 'eco', label: 'Variety', value: 'Old Ponni' },
      { icon: 'schedule', label: 'Processing', value: 'Aged Parboiled' },
      { icon: 'inventory_2', label: 'Net Quantity', value: '5 kg' },
      { icon: 'sparkles', label: 'Texture', value: 'Non-Sticky' },
    ],
    tags: ['rg007', 'rice', 'arisi', 'அரிசி', 'ponni', 'old ponni', 'pazhaya ponni', 'பொன்னி அரிசி', 'puzhungal', 'புழுங்கல் அரிசி', 'boiled rice'],
  },
  {
    sku: 'RG008',
    name: 'White Ponni Rice',
    brand: 'Swipto',
    subSlug: 'ponni-rice',
    packSize: '5 kg',
    weight: '5',
    unit: 'kg',
    mrp: 425,
    price: 379,
    stock: 40,
    variety: 'White Ponni',
    grainSize: 'Medium-Slender Grain',
    processing: 'Polished White',
    suitableDishes: 'Daily Meals, Curd Rice, Coconut Rice, Tomato Rice',
    shortDescription: 'Clean white Ponni medium-grain rice delivering tender texture for daily South Indian lunches, curd rice, and flavoured rice.',
    description:
      'White Ponni Rice offers bright, clean medium grains with a soft bite suited for traditional Tamil Nadu home cooking. It mixes smoothly for curd rice, coconut rice, tomato sadam, and everyday steamed bowls paired with dal or kuzhambu. Rinse gently before cooking and fluff softly after resting a few minutes. Store away from moisture in a closed rice drum.',
    highlights: [
      { icon: 'eco', label: 'Variety', value: 'White Ponni' },
      { icon: 'sparkles', label: 'Grain Size', value: 'Medium-Slender' },
      { icon: 'inventory_2', label: 'Net Quantity', value: '5 kg' },
      { icon: 'local_shipping', label: 'Usage', value: 'Daily Meals' },
    ],
    tags: ['rg008', 'rice', 'arisi', 'அரிசி', 'white ponni', 'ponni arisi', 'பொன்னி அரிசி', 'vellai ponni', 'curd rice'],
  },
  {
    sku: 'RG009',
    name: 'Organic Ponni Rice',
    brand: 'Swipto',
    subSlug: 'ponni-rice',
    packSize: '1 kg',
    weight: '1',
    unit: 'kg',
    mrp: 140,
    price: 119,
    stock: 30,
    variety: 'Ponni (Organic Pending Verification)',
    grainSize: 'Medium Grain',
    processing: 'Whole Milled Ponni',
    suitableDishes: 'Daily Steamed Rice, Rasam Rice, Vegetable Khichdi',
    shortDescription: 'Traditional Ponni rice pack prepared for everyday South Indian meals. Organic certification pending supplier verification prior to launch.',
    description:
      'Organic Ponni Rice offers classic South Indian Ponni grain texture suitable for daily steamed rice, rasam rice, sambar bowls, and gentle khichdi preparations. Rinse well in fresh water before cooking. Please note that organic labelling and certification documents are flagged for admin verification before final production publishing. Store in a clean, dry airtight container.',
    highlights: [
      { icon: 'eco', label: 'Variety', value: 'Ponni' },
      { icon: 'shield', label: 'Label Check', value: 'Pending Review' },
      { icon: 'inventory_2', label: 'Net Quantity', value: '1 kg' },
      { icon: 'local_shipping', label: 'Usage', value: 'Everyday Meals' },
    ],
    tags: ['rg009', 'rice', 'arisi', 'அரிசி', 'organic ponni', 'ponni arisi', 'பொன்னி அரிசி', 'needs-admin-review'],
    needsOrganicReview: true,
  },
  {
    sku: 'RG010',
    name: 'Traditional Ponni Raw Rice',
    brand: 'Swipto',
    subSlug: 'ponni-rice',
    packSize: '1 kg',
    weight: '1',
    unit: 'kg',
    mrp: 95,
    price: 85,
    stock: 55,
    variety: 'Ponni Raw (Pacharisi)',
    grainSize: 'Medium Grain',
    processing: 'Raw Milled',
    suitableDishes: 'Pongal, Lemon Rice, Puliyodarai, Payasam, Traditional Sweets',
    shortDescription: 'Classic unboiled Ponni raw rice ideal for creamy ven pongal, tangy puliyodarai, lemon rice, and festive sweets.',
    description:
      'Traditional Ponni Raw Rice (Pacharisi) is a versatile unboiled Tamil Nadu rice known for quick cooking and soft, aromatic texture. Commonly used for comforting ven pongal, sakkarai pongal, puliyodarai, lemon rice, and rice payasam. Rinse gently and cook with the right water ratio depending on whether you prefer fluffy or soft texture. Keep sealed and dry.',
    highlights: [
      { icon: 'eco', label: 'Variety', value: 'Ponni Raw' },
      { icon: 'inventory_2', label: 'Processing', value: 'Raw (Pacharisi)' },
      { icon: 'inventory_2', label: 'Net Quantity', value: '1 kg' },
      { icon: 'sparkles', label: 'Best For', value: 'Pongal & Variety Rice' },
    ],
    tags: ['rg010', 'rice', 'arisi', 'அரிசி', 'ponni raw', 'pacharisi', 'பச்சரிசி', 'பொன்னி பச்சரிசி', 'pongal'],
  },

  // ── 03. SONA MASOORI RICE (RG011–RG015) ────────────────────────────────────
  {
    sku: 'RG011',
    name: 'Premium Sona Masoori Rice',
    brand: 'Swipto',
    subSlug: 'sona-masoori-rice',
    packSize: '5 kg',
    weight: '5',
    unit: 'kg',
    mrp: 450,
    price: 399,
    stock: 45,
    variety: 'Sona Masoori',
    grainSize: 'Medium Grain',
    processing: 'Raw White',
    suitableDishes: 'Daily Meals, Pulao, Fried Rice, Pongal, Tamarind Rice',
    shortDescription: 'Lightweight medium-grain Sona Masoori rice that cooks soft, aromatic, and fluffy for everyday South Indian meals.',
    description:
      'Premium Sona Masoori Rice is a popular lightweight, medium-grain rice widely loved across South India for everyday cooking. It works beautifully for steamed rice with dal or sambar, vegetable pulao, lemon rice, fried rice, and comforting pongal. Rinse twice in clean water before cooking. Store the 5 kg pack tightly closed in a dry, cool cabinet.',
    highlights: [
      { icon: 'eco', label: 'Variety', value: 'Sona Masoori' },
      { icon: 'sparkles', label: 'Grain Size', value: 'Medium Grain' },
      { icon: 'inventory_2', label: 'Net Quantity', value: '5 kg' },
      { icon: 'local_shipping', label: 'Usage', value: 'Daily Cooking' },
    ],
    tags: ['rg011', 'rice', 'arisi', 'அரிசி', 'sona masoori', 'sona masuri', 'சோனா மசூரி', 'pulao', 'daily rice'],
  },
  {
    sku: 'RG012',
    name: 'Organic Sona Masoori Rice',
    brand: 'Swipto',
    subSlug: 'sona-masoori-rice',
    packSize: '1 kg',
    weight: '1',
    unit: 'kg',
    mrp: 150,
    price: 129,
    stock: 35,
    variety: 'Sona Masoori (Organic Pending Verification)',
    grainSize: 'Medium Grain',
    processing: 'Milled Medium Grain',
    suitableDishes: 'Steamed Rice, Dal Khichdi, Curd Rice, Light Pulao',
    shortDescription: 'Lightweight Sona Masoori rice pack suited for daily family meals. Organic claim flagged for supplier verification prior to launch.',
    description:
      'Organic Sona Masoori Rice offers delicate, medium-grain texture suited for everyday dal chawal, sambar bowls, khichdi, and curd rice. Rinse gently before pressure cooking or steaming. Organic certification and origin documentation must be verified by admin with the supplier prior to live publishing. Store in a clean, moisture-free airtight jar.',
    highlights: [
      { icon: 'eco', label: 'Variety', value: 'Sona Masoori' },
      { icon: 'shield', label: 'Label Check', value: 'Pending Review' },
      { icon: 'inventory_2', label: 'Net Quantity', value: '1 kg' },
      { icon: 'local_shipping', label: 'Usage', value: 'Daily Cooking' },
    ],
    tags: ['rg012', 'rice', 'arisi', 'அரிசி', 'organic sona masoori', 'சோனா மசூரி', 'needs-admin-review'],
    needsOrganicReview: true,
  },
  {
    sku: 'RG013',
    name: 'Sona Masoori Steam Rice',
    brand: 'Swipto',
    subSlug: 'sona-masoori-rice',
    packSize: '5 kg',
    weight: '5',
    unit: 'kg',
    mrp: 420,
    price: 369,
    stock: 50,
    variety: 'Sona Masoori',
    grainSize: 'Medium Grain',
    processing: 'Steam Processed',
    suitableDishes: 'Biryani Style Meals, Steamed Rice, Lemon Rice, Fried Rice',
    shortDescription: 'Steam-processed Sona Masoori rice that stays firm, separate, and fluffy for daily lunches, variety rice, and pulao.',
    description:
      'Sona Masoori Steam Rice undergoes gentle steam processing to help grains hold their shape during cooking without turning mushy. It is ideal for everyday steamed bowls, lunchbox variety rice, pulao, and quick stir-fried meals. Wash thoroughly before cooking and let rest briefly before fluffing. Keep stored in a dry airtight bin.',
    highlights: [
      { icon: 'eco', label: 'Variety', value: 'Sona Masoori' },
      { icon: 'inventory_2', label: 'Processing', value: 'Steam Rice' },
      { icon: 'inventory_2', label: 'Net Quantity', value: '5 kg' },
      { icon: 'sparkles', label: 'Texture', value: 'Fluffy & Separate' },
    ],
    tags: ['rg013', 'rice', 'arisi', 'அரிசி', 'sona masoori', 'steam rice', 'சோனா மசூரி', 'lunchbox rice'],
  },
  {
    sku: 'RG014',
    name: 'Sona Masoori Raw Rice',
    brand: 'Swipto',
    subSlug: 'sona-masoori-rice',
    packSize: '1 kg',
    weight: '1',
    unit: 'kg',
    mrp: 90,
    price: 79,
    stock: 60,
    variety: 'Sona Masoori Raw',
    grainSize: 'Medium Grain',
    processing: 'Raw Milled',
    suitableDishes: 'Pongal, Tamarind Rice, Steamed Rice, Sweet Payasam',
    shortDescription: 'Everyday unboiled Sona Masoori raw rice ideal for soft steamed bowls, pongal, variety rice, and traditional home recipes.',
    description:
      'Sona Masoori Raw Rice brings soft, tender texture and mild aroma to everyday home meals. Well suited for sweet and savoury pongal, tangy tamarind rice, coconut rice, and classic dal chawal. Rinse well in cool water before cooking on the stovetop or electric cooker. Keep sealed tightly in a dry pantry container.',
    highlights: [
      { icon: 'eco', label: 'Variety', value: 'Sona Masoori' },
      { icon: 'inventory_2', label: 'Processing', value: 'Raw Rice' },
      { icon: 'inventory_2', label: 'Net Quantity', value: '1 kg' },
      { icon: 'local_shipping', label: 'Usage', value: 'Daily & Pongal' },
    ],
    tags: ['rg014', 'rice', 'arisi', 'அரிசி', 'sona masoori raw', 'pacharisi', 'பச்சரிசி', 'சோனா மசூரி'],
  },
  {
    sku: 'RG015',
    name: 'Aged Sona Masoori Rice',
    brand: 'Swipto',
    subSlug: 'sona-masoori-rice',
    packSize: '5 kg',
    weight: '5',
    unit: 'kg',
    mrp: 520,
    price: 469,
    stock: 25,
    variety: 'Aged Sona Masoori',
    grainSize: 'Medium Grain',
    processing: 'Aged Raw Milled',
    suitableDishes: 'Bisi Bele Bath, Pulao, Steamed Rice, Fried Rice',
    shortDescription: 'Matured Sona Masoori rice crafted for extra fluffiness, distinct grain separation, and reliable texture across everyday dishes.',
    description:
      'Aged Sona Masoori Rice is rested before packing so cooked grains turn out noticeably lighter, drier, and well-separated. It excels in bisi bele bath, South Indian meals, vegetable pulao, fried rice, and festive variety rice platters. Soak briefly before cooking for even elongation. Store safely inside a cool, dry airtight container.',
    highlights: [
      { icon: 'eco', label: 'Variety', value: 'Sona Masoori' },
      { icon: 'schedule', label: 'Processing', value: 'Aged Grain' },
      { icon: 'inventory_2', label: 'Net Quantity', value: '5 kg' },
      { icon: 'sparkles', label: 'Finish', value: 'Light & Fluffy' },
    ],
    tags: ['rg015', 'rice', 'arisi', 'அரிசி', 'aged sona masoori', 'சோனா மசூரி', 'bisi bele bath', 'pulao'],
  },

  // ── 04. IDLI RICE (RG016–RG020) ────────────────────────────────────────────
  {
    sku: 'RG016',
    name: 'Premium Idli Rice',
    brand: 'Swipto',
    subSlug: 'idli-rice',
    packSize: '1 kg',
    weight: '1',
    unit: 'kg',
    mrp: 85,
    price: 75,
    stock: 80,
    variety: 'Short-Grain Idli Rice',
    grainSize: 'Short Bold Grain',
    processing: 'Parboiled for Batter',
    suitableDishes: 'Soft Idli, Crispy Dosa, Paniyaram, Uttapam',
    shortDescription: 'Short-grain parboiled idli rice selected to grind smoothly for soft, spongy idlis and crisp golden dosas.',
    description:
      'Premium Idli Rice features plump short parboiled grains that soak quickly and grind into a velvety fermented batter. Ideal for pillowy South Indian idlis, crisp dosas, kuzhi paniyaram, and thick uttapams. Pair with whole urad dal and a pinch of fenugreek seeds for classic fermentation. Keep dry and tightly sealed in an airtight jar.',
    highlights: [
      { icon: 'eco', label: 'Variety', value: 'Idli Rice' },
      { icon: 'inventory_2', label: 'Processing', value: 'Parboiled' },
      { icon: 'inventory_2', label: 'Net Quantity', value: '1 kg' },
      { icon: 'sparkles', label: 'Best For', value: 'Soft Idli & Dosa' },
    ],
    tags: ['rg016', 'rice', 'arisi', 'அரிசி', 'idli rice', 'idly rice', 'இட்லி அரிசி', 'dosa batter', 'paniyaram'],
  },
  {
    sku: 'RG017',
    name: 'Salem Idli Rice',
    brand: 'Swipto',
    subSlug: 'idli-rice',
    packSize: '5 kg',
    weight: '5',
    unit: 'kg',
    mrp: 390,
    price: 349,
    stock: 50,
    variety: 'Salem Idli Rice',
    grainSize: 'Short Round Grain',
    processing: 'Parboiled',
    suitableDishes: 'Family Batch Idli, Dosa, Appam, Uttapam',
    shortDescription: 'Family-pack Salem style idli rice tailored for smooth wet-grinding, airy fermentation, and soft morning idlis.',
    description:
      'Salem Idli Rice is a household favourite in Tamil Nadu for grinding generous weekly batches of idli and dosa batter. Its round parboiled grains absorb water steadily and produce a fluffy batter ideal for soft idlis, golden dosas, and savoury paniyaram. Rinse thoroughly before soaking with urad dal. Store the 5 kg pack in a cool, dry bin.',
    highlights: [
      { icon: 'eco', label: 'Variety', value: 'Salem Idli' },
      { icon: 'inventory_2', label: 'Processing', value: 'Parboiled' },
      { icon: 'inventory_2', label: 'Net Quantity', value: '5 kg' },
      { icon: 'sparkles', label: 'Best For', value: 'Weekly Batter' },
    ],
    tags: ['rg017', 'rice', 'arisi', 'அரிசி', 'salem idli rice', 'idly rice', 'இட்லி அரிசி', 'dosa', 'சேலம் இட்லி அரிசி'],
  },
  {
    sku: 'RG018',
    name: 'Kundu Idli Rice',
    brand: 'Swipto',
    subSlug: 'idli-rice',
    packSize: '1 kg',
    weight: '1',
    unit: 'kg',
    mrp: 90,
    price: 79,
    stock: 55,
    variety: 'Kundu (Round) Idli Rice',
    grainSize: 'Short Bold Round',
    processing: 'Parboiled',
    suitableDishes: 'Mallipoo Idli, Mini Idli, Crispy Dosa, Adai',
    shortDescription: 'Traditional round kundu idli rice designed for smooth batter grinding, natural fluffiness, and tender mallipoo-style idlis.',
    description:
      'Kundu Idli Rice is a plump, round parboiled grain prized for making soft, spongy mallipoo idlis, mini button idlis, and well-browned dosas. It soaks evenly and grinds smoothly in both wet grinders and mixer jars. Combine with urad dal and fenugreek for traditional South Indian breakfast batter. Store in a clean, dry airtight container.',
    highlights: [
      { icon: 'eco', label: 'Variety', value: 'Kundu Idli' },
      { icon: 'sparkles', label: 'Grain Shape', value: 'Short Round' },
      { icon: 'inventory_2', label: 'Net Quantity', value: '1 kg' },
      { icon: 'local_shipping', label: 'Best For', value: 'Idli & Dosa' },
    ],
    tags: ['rg018', 'rice', 'arisi', 'அரிசி', 'kundu idli rice', 'gundu arisi', 'idly rice', 'இட்லி அரிசி', 'குண்டு இட்லி அரிசி'],
  },
  {
    sku: 'RG019',
    name: 'Organic Idli Rice',
    brand: 'Swipto',
    subSlug: 'idli-rice',
    packSize: '1 kg',
    weight: '1',
    unit: 'kg',
    mrp: 135,
    price: 119,
    stock: 30,
    variety: 'Idli Rice (Organic Pending Verification)',
    grainSize: 'Short Bold Grain',
    processing: 'Parboiled',
    suitableDishes: 'Idli, Dosa, Uttapam, Paniyaram',
    shortDescription: 'Short-grain idli rice pack for traditional fermented breakfast batter. Organic certification pending supplier verification.',
    description:
      'Organic Idli Rice is a short parboiled grain suitable for soaking and grinding fresh idli, dosa, and uttapam batter at home. Rinse well before soaking with urad dal. Please note that organic certifications and supplier declarations are flagged for admin review before live publishing. Keep sealed in a dry container away from humidity.',
    highlights: [
      { icon: 'eco', label: 'Variety', value: 'Idli Rice' },
      { icon: 'shield', label: 'Label Check', value: 'Pending Review' },
      { icon: 'inventory_2', label: 'Net Quantity', value: '1 kg' },
      { icon: 'sparkles', label: 'Best For', value: 'Breakfast Batter' },
    ],
    tags: ['rg019', 'rice', 'arisi', 'அரிசி', 'organic idli rice', 'idly rice', 'இட்லி அரிசி', 'needs-admin-review'],
    needsOrganicReview: true,
  },
  {
    sku: 'RG020',
    name: 'Soft Idli & Dosa Rice',
    brand: 'Swipto',
    subSlug: 'idli-rice',
    packSize: '5 kg',
    weight: '5',
    unit: 'kg',
    mrp: 425,
    price: 379,
    stock: 45,
    variety: 'Idli & Dosa Blend',
    grainSize: 'Short Round Grain',
    processing: 'Parboiled',
    suitableDishes: 'Soft Idli, Roast Dosa, Kal Dosa, Uttapam',
    shortDescription: 'Versatile 5 kg idli and dosa rice pack crafted to yield smooth fermented batter for fluffy idlis and golden roast dosas.',
    description:
      'Soft Idli & Dosa Rice offers dependable soaking and grinding performance for everyday South Indian breakfasts. Suitable for soft steamed idlis, crisp roast dosas, pillowy kal dosas, and onion uttapams prepared from a single batch of batter. Rinse thoroughly before soaking and store the remaining rice safely in an airtight dry bin.',
    highlights: [
      { icon: 'eco', label: 'Variety', value: 'Idli & Dosa' },
      { icon: 'inventory_2', label: 'Processing', value: 'Parboiled' },
      { icon: 'inventory_2', label: 'Net Quantity', value: '5 kg' },
      { icon: 'sparkles', label: 'Best For', value: 'Idli & Roast Dosa' },
    ],
    tags: ['rg020', 'rice', 'arisi', 'அரிசி', 'idli dosa rice', 'idly rice', 'இட்லி அரிசி', 'தோசை அரிசி', 'dosa'],
  },

  // ── 05. RAW RICE (RG021–RG025) ─────────────────────────────────────────────
  {
    sku: 'RG021',
    name: 'Premium Raw Rice',
    brand: 'Swipto',
    subSlug: 'raw-rice',
    packSize: '1 kg',
    weight: '1',
    unit: 'kg',
    mrp: 85,
    price: 75,
    stock: 60,
    variety: 'Raw White Rice (Pacharisi)',
    grainSize: 'Medium Grain',
    processing: 'Unboiled Raw Milled',
    suitableDishes: 'Pongal, Payasam, Appam, Variety Rice, Rice Flour',
    shortDescription: 'Clean unboiled white raw rice ideal for everyday pacharisi recipes including pongal, sweet payasam, appam, and variety rice.',
    description:
      'Premium Raw Rice (Pacharisi) is a kitchen essential across Tamil Nadu for festive and daily dishes alike. Its tender unboiled grains cook quickly into creamy ven pongal, sakkarai pongal, puliyodarai, coconut rice, and classic rice payasam. It can also be soaked to prepare fresh appam or kozhukattai batter. Store sealed in a dry container.',
    highlights: [
      { icon: 'eco', label: 'Variety', value: 'Raw Rice' },
      { icon: 'inventory_2', label: 'Processing', value: 'Unboiled (Pacharisi)' },
      { icon: 'inventory_2', label: 'Net Quantity', value: '1 kg' },
      { icon: 'sparkles', label: 'Best For', value: 'Pongal & Appam' },
    ],
    tags: ['rg021', 'rice', 'arisi', 'அரிசி', 'raw rice', 'pacharisi', 'பச்சரிசி', 'pongal', 'payasam'],
  },
  {
    sku: 'RG022',
    name: 'IR 20 Raw Rice',
    brand: 'Swipto',
    subSlug: 'raw-rice',
    packSize: '1 kg',
    weight: '1',
    unit: 'kg',
    mrp: 75,
    price: 65,
    stock: 70,
    variety: 'IR 20 Raw',
    grainSize: 'Medium-Short Grain',
    processing: 'Raw Milled',
    suitableDishes: 'Daily Meals, Pongal, Rice Flour, Adai, Murukku Prep',
    shortDescription: 'Practical everyday IR 20 raw rice well suited for home grinding, pongal, variety rice, and economical daily cooking.',
    description:
      'IR 20 Raw Rice is a dependable everyday Tamil Nadu raw rice variety commonly used for pongal, steamed rice, homemade rice flour, and traditional savoury snacks like adai or murukku dough. Rinse cleanly before soaking or cooking according to your recipe needs. Keep the opened pack sealed tightly inside a cool, dry storage container.',
    highlights: [
      { icon: 'eco', label: 'Variety', value: 'IR 20' },
      { icon: 'inventory_2', label: 'Processing', value: 'Raw (Pacharisi)' },
      { icon: 'inventory_2', label: 'Net Quantity', value: '1 kg' },
      { icon: 'local_shipping', label: 'Usage', value: 'Everyday & Flour' },
    ],
    tags: ['rg022', 'rice', 'arisi', 'அரிசி', 'ir 20 raw', 'ir20', 'pacharisi', 'பச்சரிசி'],
  },
  {
    sku: 'RG023',
    name: 'Seeraga Samba Rice',
    brand: 'Swipto',
    subSlug: 'raw-rice',
    packSize: '1 kg',
    weight: '1',
    unit: 'kg',
    mrp: 180,
    price: 159,
    stock: 45,
    variety: 'Seeraga Samba',
    grainSize: 'Short Aromatic Grain',
    processing: 'Traditional Raw Milled',
    suitableDishes: 'Dindigul & Ambur Biryani, Ghee Rice, Pulao, Festive Rice',
    shortDescription: 'Small-grain aromatic rice traditionally used for South Indian biryani, pulao, ghee rice, and special rice dishes.',
    description:
      'Seeraga Samba Rice is a traditional small-grain rice variety commonly used in Tamil Nadu cooking. Its distinctive aroma and compact cumin-shaped grain size make it a popular choice for Dindigul-style biryani, pulao, ghee rice, and flavoured festive preparations. Rinse gently and soak briefly before cooking. Store in a clean, dry, airtight container away from moisture.',
    highlights: [
      { icon: 'sparkles', label: 'Variety', value: 'Seeraga Samba' },
      { icon: 'eco', label: 'Grain Size', value: 'Small Aromatic' },
      { icon: 'inventory_2', label: 'Net Quantity', value: '1 kg' },
      { icon: 'star', label: 'Best For', value: 'South Indian Biryani' },
    ],
    tags: ['rg023', 'rice', 'arisi', 'அரிசி', 'seeraga samba', 'jeeraga samba', 'சீரக சம்பா', 'biryani rice', 'pacharisi'],
  },
  {
    sku: 'RG024',
    name: 'Mappillai Samba Rice',
    brand: 'Swipto',
    subSlug: 'raw-rice',
    packSize: '1 kg',
    weight: '1',
    unit: 'kg',
    mrp: 160,
    price: 139,
    stock: 35,
    variety: 'Mappillai Samba',
    grainSize: 'Medium-Bold Red Grain',
    processing: 'Traditional Red Raw Rice',
    suitableDishes: 'Traditional Meals, Kanji, Idli, Dosa, Puttu',
    shortDescription: 'Traditional reddish heirloom Tamil Nadu rice variety with hearty texture suited for cooked rice, kanji, idli, and puttu.',
    description:
      'Mappillai Samba Rice is a heritage reddish-brown rice variety grown traditionally in Tamil Nadu. Known for its earthy flavour and firm, satisfying chew, it is commonly enjoyed as steamed rice with kuzhambu, hearty breakfast kanji, or soaked and ground into traditional red idli, dosa, and puttu. Soak well before cooking. Store in a dry airtight container.',
    highlights: [
      { icon: 'eco', label: 'Variety', value: 'Mappillai Samba' },
      { icon: 'sparkles', label: 'Colour', value: 'Traditional Red' },
      { icon: 'inventory_2', label: 'Net Quantity', value: '1 kg' },
      { icon: 'local_shipping', label: 'Best For', value: 'Meals & Kanji' },
    ],
    tags: ['rg024', 'rice', 'arisi', 'அரிசி', 'mappillai samba', 'மாப்பிள்ளை சம்பா', 'red rice', 'sigappu arisi', 'traditional rice'],
  },
  {
    sku: 'RG025',
    name: 'Kaikuthal Raw Rice',
    brand: 'Swipto',
    subSlug: 'raw-rice',
    packSize: '1 kg',
    weight: '1',
    unit: 'kg',
    mrp: 150,
    price: 129,
    stock: 40,
    variety: 'Kaikuthal (Hand-Pounded)',
    grainSize: 'Medium Grain',
    processing: 'Lightly Milled Raw',
    suitableDishes: 'Traditional Steamed Rice, Pongal, Kanji, Variety Rice',
    shortDescription: 'Minimally milled kaikuthal raw rice retaining light bran character for wholesome everyday meals, kanji, and traditional recipes.',
    description:
      'Kaikuthal Raw Rice is gently pounded and minimally polished to keep its authentic rustic look, pleasant nutty aroma, and satisfying bite. Popular for wholesome South Indian meals served with sambar or buttermilk kuzhambu, as well as comforting breakfast kanji and traditional pongal. Rinse lightly and soak briefly before pressure cooking. Keep sealed and dry.',
    highlights: [
      { icon: 'eco', label: 'Variety', value: 'Kaikuthal' },
      { icon: 'inventory_2', label: 'Processing', value: 'Lightly Milled' },
      { icon: 'inventory_2', label: 'Net Quantity', value: '1 kg' },
      { icon: 'sparkles', label: 'Texture', value: 'Rustic & Hearty' },
    ],
    tags: ['rg025', 'rice', 'arisi', 'அரிசி', 'kaikuthal', 'hand pounded', 'கைக்குத்தல் அரிசி', 'raw rice', 'pacharisi'],
  },

  // ── 06. BOILED RICE (RG026–RG030) ──────────────────────────────────────────
  {
    sku: 'RG026',
    name: 'Premium Boiled Rice',
    brand: 'Swipto',
    subSlug: 'boiled-rice',
    packSize: '5 kg',
    weight: '5',
    unit: 'kg',
    mrp: 420,
    price: 379,
    stock: 55,
    variety: 'Parboiled Rice',
    grainSize: 'Medium Grain',
    processing: 'Parboiled (Puzhungal)',
    suitableDishes: 'Daily Meals, Sambar Rice, Rasam Rice, Curd Rice',
    shortDescription: 'Reliable everyday parboiled rice that cooks soft and fluffy for daily South Indian family lunches and dinners.',
    description:
      'Premium Boiled Rice (Puzhungal Arisi) is parboiled before milling to offer sturdy, non-sticky grains suited for daily South Indian cooking. Enjoy it hot alongside sambar, rasam, vatha kuzhambu, and vegetable kootu, or mix into cooling curd rice. Wash twice and cook with sufficient water until tender. Store the 5 kg pack in a dry airtight bin.',
    highlights: [
      { icon: 'eco', label: 'Variety', value: 'Boiled Rice' },
      { icon: 'inventory_2', label: 'Processing', value: 'Parboiled' },
      { icon: 'inventory_2', label: 'Net Quantity', value: '5 kg' },
      { icon: 'local_shipping', label: 'Usage', value: 'Everyday Meals' },
    ],
    tags: ['rg026', 'rice', 'arisi', 'அரிசி', 'boiled rice', 'puzhungal arisi', 'புழுங்கல் அரிசி', 'parboiled rice'],
  },
  {
    sku: 'RG027',
    name: 'Deluxe Boiled Rice',
    brand: 'Swipto',
    subSlug: 'boiled-rice',
    packSize: '5 kg',
    weight: '5',
    unit: 'kg',
    mrp: 450,
    price: 399,
    stock: 40,
    variety: 'Deluxe Parboiled',
    grainSize: 'Medium-Fine Grain',
    processing: 'Parboiled (Puzhungal)',
    suitableDishes: 'Family Meals, Lunchboxes, Variety Rice, Sambar Sadam',
    shortDescription: 'Fine-grade deluxe parboiled rice offering clean, soft cooked grains ideal for daily Tamil Nadu meals and packed lunches.',
    description:
      'Deluxe Boiled Rice delivers clean, evenly milled parboiled grains that cook soft, light, and palatable across everyday recipes. Ideal for family lunches served with dal, sambar, fish or vegetable curries, and easy tiffin boxes. Rinse gently before pressure cooking or electric rice cooking. Keep tightly closed inside a cool, dry storage container.',
    highlights: [
      { icon: 'eco', label: 'Variety', value: 'Deluxe Boiled' },
      { icon: 'inventory_2', label: 'Processing', value: 'Parboiled' },
      { icon: 'inventory_2', label: 'Net Quantity', value: '5 kg' },
      { icon: 'sparkles', label: 'Texture', value: 'Soft & Clean' },
    ],
    tags: ['rg027', 'rice', 'arisi', 'அரிசி', 'deluxe boiled rice', 'puzhungal arisi', 'புழுங்கல் அரிசி'],
  },
  {
    sku: 'RG028',
    name: 'IR 20 Boiled Rice',
    brand: 'Swipto',
    subSlug: 'boiled-rice',
    packSize: '5 kg',
    weight: '5',
    unit: 'kg',
    mrp: 350,
    price: 319,
    stock: 60,
    variety: 'IR 20 Boiled',
    grainSize: 'Medium-Short Grain',
    processing: 'Parboiled',
    suitableDishes: 'Everyday Steamed Rice, Curd Rice, Idli Batter Blending',
    shortDescription: 'Economical IR 20 parboiled rice suited for daily steamed bowls, family meals, and traditional home kitchen staples.',
    description:
      'IR 20 Boiled Rice is an everyday South Indian favourite known for dependable yield and comfortable soft texture after cooking. Suitable for simple steamed meals with sambar, rasam, and poriyal, as well as cooling curd rice or occasional batter blending. Rinse cleanly before cooking and store the 5 kg pack in a dry airtight rice drum.',
    highlights: [
      { icon: 'eco', label: 'Variety', value: 'IR 20' },
      { icon: 'inventory_2', label: 'Processing', value: 'Parboiled' },
      { icon: 'inventory_2', label: 'Net Quantity', value: '5 kg' },
      { icon: 'local_shipping', label: 'Usage', value: 'Daily Staple' },
    ],
    tags: ['rg028', 'rice', 'arisi', 'அரிசி', 'ir 20 boiled', 'ir20', 'puzhungal arisi', 'புழுங்கல் அரிசி'],
  },
  {
    sku: 'RG029',
    name: 'Kerala Matta Rice',
    brand: 'Swipto',
    subSlug: 'boiled-rice',
    packSize: '1 kg',
    weight: '1',
    unit: 'kg',
    mrp: 120,
    price: 99,
    stock: 45,
    variety: 'Palakkadan Matta',
    grainSize: 'Short Bold Red Grain',
    processing: 'Parboiled Red Rice',
    suitableDishes: 'Kerala Sadya, Fish Curry, Thoran, Avial, Moru Curry',
    shortDescription: 'Authentic reddish parboiled Kerala matta rice with earthy flavour and hearty bite for curries, avial, and thoran.',
    description:
      'Kerala Matta Rice (Rosematta) is a bold, reddish parboiled rice celebrated across Kerala and Tamil Nadu kitchens for its robust, earthy taste and firm chew. It holds up wonderfully alongside spicy fish curries, tangy moru curry, coconut thoran, and sadya dishes. Rinse and soak before boiling longer than white rice. Store sealed and dry.',
    highlights: [
      { icon: 'eco', label: 'Variety', value: 'Matta (Rosematta)' },
      { icon: 'sparkles', label: 'Colour', value: 'Natural Red' },
      { icon: 'inventory_2', label: 'Net Quantity', value: '1 kg' },
      { icon: 'star', label: 'Best For', value: 'Kerala Meals' },
    ],
    tags: ['rg029', 'rice', 'arisi', 'அரிசி', 'kerala matta', 'rosematta', 'palakkadan matta', 'red boiled rice', 'மட்ட அரிசி'],
  },
  {
    sku: 'RG030',
    name: 'Red Boiled Rice',
    brand: 'Swipto',
    subSlug: 'boiled-rice',
    packSize: '1 kg',
    weight: '1',
    unit: 'kg',
    mrp: 110,
    price: 95,
    stock: 35,
    variety: 'Red Parboiled',
    grainSize: 'Medium Bold Red Grain',
    processing: 'Parboiled Red Rice',
    suitableDishes: 'Daily Meals, Kanji, Puttu, Red Rice Porridge',
    shortDescription: 'Wholesome red parboiled rice with pleasant nutty chew suited for hearty daily lunches, kanji, and traditional South Indian meals.',
    description:
      'Red Boiled Rice is parboiled to preserve the natural reddish outer grain layer, delivering a pleasant nutty aroma and satisfying texture. Great paired with sambar, lentil dals, coconut chutneys, stir-fried vegetables, or served warm as comforting breakfast kanji. Rinse well and allow slightly extra cooking time. Store in a dry, airtight container.',
    highlights: [
      { icon: 'eco', label: 'Variety', value: 'Red Boiled' },
      { icon: 'sparkles', label: 'Colour', value: 'Reddish Grain' },
      { icon: 'inventory_2', label: 'Net Quantity', value: '1 kg' },
      { icon: 'local_shipping', label: 'Usage', value: 'Meals & Kanji' },
    ],
    tags: ['rg030', 'rice', 'arisi', 'அரிசி', 'red boiled rice', 'sigappu puzhungal', 'சிகப்பு புழுங்கல் அரிசி'],
  },

  // ── 07. BROWN RICE (RG031–RG035) ───────────────────────────────────────────
  {
    sku: 'RG031',
    name: 'India Gate Brown Basmati Rice',
    brand: 'India Gate',
    subSlug: 'brown-rice',
    packSize: '1 kg',
    weight: '1',
    unit: 'kg',
    mrp: 220,
    price: 189,
    stock: 40,
    variety: 'Brown Basmati',
    grainSize: 'Long Whole Grain',
    processing: 'Unpolished Whole Grain',
    suitableDishes: 'Grain Bowls, Stir-Fries, Light Pulao, Dal Meals',
    shortDescription: 'Long-grain whole brown basmati rice with nutty aroma, ideal for wholesome grain bowls, light pulao, and balanced daily plates.',
    description:
      'India Gate Brown Basmati Rice brings together the signature elongation and aroma of basmati with an unpolished whole-grain outer bran layer. Ideal for wholesome grain bowls, stir-fried vegetables, dal pairings, and light weekend pulao. Soak briefly before cooking with a higher water ratio than white basmati. Store tightly sealed in a cool, dry place.',
    highlights: [
      { icon: 'verified', label: 'Brand', value: 'India Gate' },
      { icon: 'eco', label: 'Rice Type', value: 'Brown Basmati' },
      { icon: 'inventory_2', label: 'Net Quantity', value: '1 kg' },
      { icon: 'sparkles', label: 'Form', value: 'Whole Grain' },
    ],
    tags: ['rg031', 'rice', 'arisi', 'அரிசி', 'brown rice', 'india gate', 'brown basmati', 'பழுப்பு அரிசி', 'whole grain'],
  },
  {
    sku: 'RG032',
    name: 'Daawat Brown Basmati Rice',
    brand: 'Daawat',
    subSlug: 'brown-rice',
    packSize: '1 kg',
    weight: '1',
    unit: 'kg',
    mrp: 210,
    price: 179,
    stock: 35,
    variety: 'Brown Basmati',
    grainSize: 'Long Whole Grain',
    processing: 'Unpolished Whole Grain',
    suitableDishes: 'Healthy Bowls, Vegetable Pulao, Curries, Salads',
    shortDescription: 'Aromatic whole-grain Daawat brown basmati rice offering nutty flavour and firm texture for grain bowls, curries, and pulao.',
    description:
      'Daawat Brown Basmati Rice retains the natural bran layer around long basmati grains, giving a distinct nutty bite and gentle aroma. It pairs well with roasted vegetables, lentil dals, light curries, and hearty salads. Rinse thoroughly and soak briefly before boiling until tender. Keep stored in a clean, dry, airtight container away from direct light.',
    highlights: [
      { icon: 'verified', label: 'Brand', value: 'Daawat' },
      { icon: 'eco', label: 'Rice Type', value: 'Brown Basmati' },
      { icon: 'inventory_2', label: 'Net Quantity', value: '1 kg' },
      { icon: 'sparkles', label: 'Form', value: 'Whole Grain' },
    ],
    tags: ['rg032', 'rice', 'arisi', 'அரிசி', 'brown rice', 'daawat', 'brown basmati', 'பழுப்பு அரிசி', 'whole grain'],
  },
  {
    sku: 'RG033',
    name: 'Organic Brown Rice',
    brand: 'Swipto',
    subSlug: 'brown-rice',
    packSize: '1 kg',
    weight: '1',
    unit: 'kg',
    mrp: 160,
    price: 139,
    stock: 30,
    variety: 'Brown Rice (Organic Pending Verification)',
    grainSize: 'Medium Whole Grain',
    processing: 'Unpolished Whole Grain',
    suitableDishes: 'Grain Bowls, Khichdi, Rasam Rice, Stir-Fries',
    shortDescription: 'Unpolished medium-grain brown rice pack for hearty everyday meals. Organic claim flagged for supplier verification prior to launch.',
    description:
      'Organic Brown Rice offers firm, nutty whole-grain texture suitable for everyday rasam rice, vegetable khichdi, stir-fries, and wholesome lunch bowls. Rinse well and soak before cooking longer than polished white rice. Organic certification documentation is flagged for admin verification prior to live publishing. Store in a dry, airtight jar away from sunlight.',
    highlights: [
      { icon: 'eco', label: 'Variety', value: 'Brown Rice' },
      { icon: 'shield', label: 'Label Check', value: 'Pending Review' },
      { icon: 'inventory_2', label: 'Net Quantity', value: '1 kg' },
      { icon: 'sparkles', label: 'Form', value: 'Whole Grain' },
    ],
    tags: ['rg033', 'rice', 'arisi', 'அரிசி', 'organic brown rice', 'பழுப்பு அரிசி', 'needs-admin-review'],
    needsOrganicReview: true,
  },
  {
    sku: 'RG034',
    name: 'Hand-Pounded Brown Rice',
    brand: 'Swipto',
    subSlug: 'brown-rice',
    packSize: '1 kg',
    weight: '1',
    unit: 'kg',
    mrp: 145,
    price: 129,
    stock: 45,
    variety: 'Hand-Pounded Brown',
    grainSize: 'Medium Whole Grain',
    processing: 'Minimally Hand-Pounded',
    suitableDishes: 'Traditional Meals, Dal Rice, Vegetable Khichdi, Kanji',
    shortDescription: 'Traditional hand-pounded brown rice with rustic texture and nutty flavour ideal for homestyle South Indian meals and kanji.',
    description:
      'Hand-Pounded Brown Rice is minimally processed to preserve a rustic appearance, gentle aroma, and firm whole-grain texture. Pair it with warm sambar, keerai kootu, dal fry, or comforting breakfast kanji. Rinse gently and soak briefly before pressure cooking until soft and chewable. Keep stored safely inside a cool, dry airtight container.',
    highlights: [
      { icon: 'eco', label: 'Variety', value: 'Brown Rice' },
      { icon: 'inventory_2', label: 'Processing', value: 'Hand-Pounded' },
      { icon: 'inventory_2', label: 'Net Quantity', value: '1 kg' },
      { icon: 'sparkles', label: 'Texture', value: 'Nutty & Rustic' },
    ],
    tags: ['rg034', 'rice', 'arisi', 'அரிசி', 'hand pounded brown rice', 'kaikuthal', 'கைக்குத்தல் அரிசி', 'பழுப்பு அரிசி'],
  },
  {
    sku: 'RG035',
    name: 'Sona Masoori Brown Rice',
    brand: 'Swipto',
    subSlug: 'brown-rice',
    packSize: '1 kg',
    weight: '1',
    unit: 'kg',
    mrp: 135,
    price: 119,
    stock: 50,
    variety: 'Sona Masoori Brown',
    grainSize: 'Medium Whole Grain',
    processing: 'Unpolished Whole Grain',
    suitableDishes: 'Daily Meals, Lemon Rice, Dal Khichdi, Pulao',
    shortDescription: 'Unpolished medium-grain Sona Masoori brown rice blending familiar South Indian taste with a light, nutty whole-grain bite.',
    description:
      'Sona Masoori Brown Rice retains the outer bran layer while delivering the familiar medium-grain feel loved across South Indian kitchens. Suitable for daily dal rice, sambar bowls, lemon rice, khichdi, and simple vegetable pulao. Soak for 20 to 30 minutes before cooking for softer texture. Store tightly sealed in a cool, dry pantry jar.',
    highlights: [
      { icon: 'eco', label: 'Variety', value: 'Sona Masoori' },
      { icon: 'sparkles', label: 'Type', value: 'Brown Whole Grain' },
      { icon: 'inventory_2', label: 'Net Quantity', value: '1 kg' },
      { icon: 'local_shipping', label: 'Usage', value: 'Everyday Meals' },
    ],
    tags: ['rg035', 'rice', 'arisi', 'அரிசி', 'sona masoori brown', 'brown rice', 'பழுப்பு அரிசி', 'சோனா மசூரி'],
  },

  // ── 08. MILLETS & SIRUDHANIYAM (RG036–RG040) ───────────────────────────────
  {
    sku: 'RG036',
    name: 'Foxtail Millet - Thinai',
    brand: 'Swipto',
    subSlug: 'millets-sirudhaniyam',
    packSize: '500 g',
    weight: '500',
    unit: 'g',
    mrp: 95,
    price: 79,
    stock: 50,
    variety: 'Foxtail Millet (Thinai)',
    grainSize: 'Tiny Golden Grain',
    processing: 'Dehusked Whole Grain',
    suitableDishes: 'Thinai Pongal, Upma, Khichdi, Pulao, Payasam',
    shortDescription: 'Traditional golden foxtail millet (thinai) ideal for wholesome upma, ven pongal, khichdi, rice replacement, and sweet payasam.',
    description:
      'Foxtail Millet (Thinai) is one of Tamil Nadu’s most widely cooked traditional sirudhaniyam grains. Its tiny golden grains cook quickly into fluffy rice alternatives, savoury ven pongal, vegetable upma, khichdi, and festive payasam. Rinse gently and soak briefly before boiling for best tenderness. Store in a clean, dry airtight container away from moisture.',
    highlights: [
      { icon: 'eco', label: 'Product Type', value: 'Millet' },
      { icon: 'sparkles', label: 'Local Name', value: 'Thinai' },
      { icon: 'inventory_2', label: 'Net Quantity', value: '500 g' },
      { icon: 'verified', label: 'Form', value: 'Whole Grain' },
    ],
    tags: ['rg036', 'millet', 'sirudhaniyam', 'சிறுதானியம்', 'foxtail millet', 'thinai', 'தினை', 'thinai pongal'],
  },
  {
    sku: 'RG037',
    name: 'Little Millet - Samai',
    brand: 'Swipto',
    subSlug: 'millets-sirudhaniyam',
    packSize: '500 g',
    weight: '500',
    unit: 'g',
    mrp: 110,
    price: 95,
    stock: 45,
    variety: 'Little Millet (Samai)',
    grainSize: 'Small Fine Grain',
    processing: 'Dehusked Whole Grain',
    suitableDishes: 'Samai Rice, Upma, Curd Rice, Bisi Bele Bath, Idli',
    shortDescription: 'Versatile little millet (samai) with delicate grain size suited for curd rice, upma, pulao, pongal, and daily millet meals.',
    description:
      'Little Millet (Samai) is a mild, quick-cooking sirudhaniyam grain that easily adapts to classic South Indian recipes. Use it in place of white rice for curd rice, lemon rice, vegetable upma, khichdi, or ferment it into soft idli and dosa batter. Rinse thoroughly and soak briefly before cooking. Keep sealed inside a dry airtight jar.',
    highlights: [
      { icon: 'eco', label: 'Product Type', value: 'Millet' },
      { icon: 'sparkles', label: 'Local Name', value: 'Samai' },
      { icon: 'inventory_2', label: 'Net Quantity', value: '500 g' },
      { icon: 'verified', label: 'Form', value: 'Whole Grain' },
    ],
    tags: ['rg037', 'millet', 'sirudhaniyam', 'சிறுதானியம்', 'little millet', 'samai', 'சாமை', 'saamai'],
  },
  {
    sku: 'RG038',
    name: 'Kodo Millet - Varagu',
    brand: 'Swipto',
    subSlug: 'millets-sirudhaniyam',
    packSize: '500 g',
    weight: '500',
    unit: 'g',
    mrp: 100,
    price: 85,
    stock: 40,
    variety: 'Kodo Millet (Varagu)',
    grainSize: 'Small Round Grain',
    processing: 'Dehusked Whole Grain',
    suitableDishes: 'Varagu Pongal, Pulao, Variety Rice, Upma, Khichdi',
    shortDescription: 'Traditional kodo millet (varagu) with pleasant earthy taste suited for savoury pongal, pulao, upma, and everyday millet bowls.',
    description:
      'Kodo Millet (Varagu) is a classic South Indian sirudhaniyam staple prized for its slightly earthy taste and satisfying cooked texture. Ideal for steamed rice substitutes, savoury ven pongal, tamarind or lemon variety rice, vegetable pulao, and soft khichdi. Rinse well and soak 15 to 20 minutes before cooking. Store tightly closed in a cool, dry place.',
    highlights: [
      { icon: 'eco', label: 'Product Type', value: 'Millet' },
      { icon: 'sparkles', label: 'Local Name', value: 'Varagu' },
      { icon: 'inventory_2', label: 'Net Quantity', value: '500 g' },
      { icon: 'verified', label: 'Form', value: 'Whole Grain' },
    ],
    tags: ['rg038', 'millet', 'sirudhaniyam', 'சிறுதானியம்', 'kodo millet', 'varagu', 'வரகு', 'varagu arisi'],
  },
  {
    sku: 'RG039',
    name: 'Barnyard Millet - Kuthiraivali',
    brand: 'Swipto',
    subSlug: 'millets-sirudhaniyam',
    packSize: '500 g',
    weight: '500',
    unit: 'g',
    mrp: 120,
    price: 99,
    stock: 35,
    variety: 'Barnyard Millet (Kuthiraivali)',
    grainSize: 'Tiny White Grain',
    processing: 'Dehusked Whole Grain',
    suitableDishes: 'Upma, Pongal, Khichdi, Curd Rice, Kheer',
    shortDescription: 'Light, fast-cooking barnyard millet (kuthiraivali) suited for fluffy upma, pongal, khichdi, curd rice, and traditional sweet kheer.',
    description:
      'Barnyard Millet (Kuthiraivali) is a light, fluffy sirudhaniyam grain beloved for quick breakfasts and comforting meals. It cooks cleanly into fragrant upma, pongal, khichdi, curd rice, and festive payasam or kheer. Wash thoroughly in cool water before cooking with gentle heat. Store in a clean, dry, airtight container away from kitchen humidity.',
    highlights: [
      { icon: 'eco', label: 'Product Type', value: 'Millet' },
      { icon: 'sparkles', label: 'Local Name', value: 'Kuthiraivali' },
      { icon: 'inventory_2', label: 'Net Quantity', value: '500 g' },
      { icon: 'verified', label: 'Form', value: 'Whole Grain' },
    ],
    tags: ['rg039', 'millet', 'sirudhaniyam', 'சிறுதானியம்', 'barnyard millet', 'kuthiraivali', 'குதிரைவாலி'],
  },
  {
    sku: 'RG040',
    name: 'Pearl Millet - Kambu',
    brand: 'Swipto',
    subSlug: 'millets-sirudhaniyam',
    packSize: '500 g',
    weight: '500',
    unit: 'g',
    mrp: 65,
    price: 55,
    stock: 60,
    variety: 'Pearl Millet (Kambu)',
    grainSize: 'Small Round Grey Grain',
    processing: 'Cleaned Whole Grain',
    suitableDishes: 'Kambu Koozh, Kambu Dosa, Roti, Traditional Porridge',
    shortDescription: 'Classic whole pearl millet (kambu / bajra) ideal for cooling summer kambu koozh, crispy dosa batter, and traditional flatbreads.',
    description:
      'Pearl Millet (Kambu / Bajra) is a time-honoured South Indian grain widely used in traditional kitchens. Soak and grind for authentic kambu koozh, mix into dosa or adai batter, or mill into flour for rustic flatbreads and hearty porridge. Clean and soak thoroughly before grinding or cooking. Store in a dry, airtight container away from moisture.',
    highlights: [
      { icon: 'eco', label: 'Product Type', value: 'Millet' },
      { icon: 'sparkles', label: 'Local Name', value: 'Kambu / Bajra' },
      { icon: 'inventory_2', label: 'Net Quantity', value: '500 g' },
      { icon: 'verified', label: 'Form', value: 'Whole Grain' },
    ],
    tags: ['rg040', 'millet', 'sirudhaniyam', 'சிறுதானியம்', 'pearl millet', 'kambu', 'கம்பு', 'bajra', 'kambu koozh'],
  },

  // ── 09. POHA & AVAL (RG041–RG045) ──────────────────────────────────────────
  {
    sku: 'RG041',
    name: 'Thick White Aval',
    brand: 'Swipto',
    subSlug: 'poha-aval',
    packSize: '500 g',
    weight: '500',
    unit: 'g',
    mrp: 65,
    price: 55,
    stock: 65,
    variety: 'Thick White Flattened Rice',
    grainSize: 'Thick Flakes',
    processing: 'Flattened Rice',
    suitableDishes: 'Kanda Poha, Aval Upma, Sweet Aval, Chivda Mixture',
    shortDescription: 'Sturdy thick white flattened rice flakes (aval / poha) that hold their shape for savoury poha, upma, and crunchy chivda.',
    description:
      'Thick White Aval (Getti Aval / Thick Poha) consists of firm flattened rice flakes that rinse easily without turning mushy. Ideal for classic onion-peanut poha, South Indian aval upma, tamarind aval, sweet jaggery aval, and toasted chivda snacks. Rinse briefly in a colander and drain thoroughly before cooking. Keep tightly sealed in a dry container.',
    highlights: [
      { icon: 'eco', label: 'Product Type', value: 'Flattened Rice' },
      { icon: 'sparkles', label: 'Thickness', value: 'Thick Flakes' },
      { icon: 'inventory_2', label: 'Net Quantity', value: '500 g' },
      { icon: 'local_shipping', label: 'Usage', value: 'Breakfast & Snacks' },
    ],
    tags: ['rg041', 'aval', 'அவல்', 'poha', 'thick aval', 'getti aval', 'white aval', 'vellai aval', 'breakfast'],
  },
  {
    sku: 'RG042',
    name: 'Thin White Aval',
    brand: 'Swipto',
    subSlug: 'poha-aval',
    packSize: '500 g',
    weight: '500',
    unit: 'g',
    mrp: 60,
    price: 49,
    stock: 70,
    variety: 'Thin White Flattened Rice',
    grainSize: 'Thin Delicate Flakes',
    processing: 'Flattened Rice',
    suitableDishes: 'Curd Aval, Sweet Jaggery Aval, Dry Chivda, Quick Snacks',
    shortDescription: 'Delicate thin white flattened rice flakes (poha / aval) perfect for quick curd aval, sweet jaggery mixes, and crisp dry chivda.',
    description:
      'Thin White Aval (Lesi / Thin Poha) features soft, papery flakes that absorb moisture within seconds, making them effortless for no-cook breakfasts and tea-time snacks. Enjoy mixed with jaggery and grated coconut, soaked gently in spiced curd, or lightly roasted into crunchy dry chivda mixture. Store dry and sealed tightly after opening.',
    highlights: [
      { icon: 'eco', label: 'Product Type', value: 'Flattened Rice' },
      { icon: 'sparkles', label: 'Thickness', value: 'Thin Flakes' },
      { icon: 'inventory_2', label: 'Net Quantity', value: '500 g' },
      { icon: 'local_shipping', label: 'Usage', value: 'Quick Snacks' },
    ],
    tags: ['rg042', 'aval', 'அவல்', 'poha', 'thin aval', 'mellisa aval', 'white aval', 'chivda'],
  },
  {
    sku: 'RG043',
    name: 'Red Rice Aval',
    brand: 'Swipto',
    subSlug: 'poha-aval',
    packSize: '500 g',
    weight: '500',
    unit: 'g',
    mrp: 85,
    price: 75,
    stock: 45,
    variety: 'Red Flattened Rice',
    grainSize: 'Medium-Thick Red Flakes',
    processing: 'Flattened Red Rice',
    suitableDishes: 'Sweet Red Aval, Aval Upma, Payasam, Traditional Prasadam',
    shortDescription: 'Traditional reddish flattened rice flakes (sigappu aval) suited for hearty breakfast upma, sweet jaggery aval, and payasam.',
    description:
      'Red Rice Aval (Sigappu Aval) is made from flattened red rice grains, giving a rustic reddish tint and pleasant nutty flavour. Popular across South Indian homes for jaggery-coconut sweet aval, savoury vegetable aval upma, temple-style prasadam, and wholesome afternoon snacks. Rinse and soften lightly before seasoning or sweetening. Store in a dry airtight container.',
    highlights: [
      { icon: 'eco', label: 'Product Type', value: 'Flattened Rice' },
      { icon: 'sparkles', label: 'Colour', value: 'Red' },
      { icon: 'inventory_2', label: 'Net Quantity', value: '500 g' },
      { icon: 'local_shipping', label: 'Usage', value: 'Breakfast & Snacks' },
    ],
    tags: ['rg043', 'aval', 'அவல்', 'poha', 'red aval', 'sigappu aval', 'சிகப்பு அவல்', 'red rice poha'],
  },
  {
    sku: 'RG044',
    name: 'Organic Red Aval',
    brand: 'Swipto',
    subSlug: 'poha-aval',
    packSize: '500 g',
    weight: '500',
    unit: 'g',
    mrp: 110,
    price: 95,
    stock: 30,
    variety: 'Red Flattened Rice (Organic Pending Verification)',
    grainSize: 'Medium-Thick Red Flakes',
    processing: 'Flattened Red Rice',
    suitableDishes: 'Aval Upma, Sweet Coconut Aval, Payasam, Tea-Time Snacks',
    shortDescription: 'Rustic red rice aval pack for breakfast upma and sweet mixes. Organic claim flagged for supplier verification prior to launch.',
    description:
      'Organic Red Aval delivers wholesome red flattened rice flakes well suited for savoury aval upma, jaggery-coconut breakfast bowls, and festive payasam. Rinse gently and rest briefly until soft. Note that organic labelling and certification records are flagged for admin verification prior to live production publishing. Keep sealed in a dry container.',
    highlights: [
      { icon: 'eco', label: 'Product Type', value: 'Flattened Rice' },
      { icon: 'shield', label: 'Label Check', value: 'Pending Review' },
      { icon: 'inventory_2', label: 'Net Quantity', value: '500 g' },
      { icon: 'local_shipping', label: 'Usage', value: 'Breakfast & Snacks' },
    ],
    tags: ['rg044', 'aval', 'அவல்', 'poha', 'organic red aval', 'sigappu aval', 'சிகப்பு அவல்', 'needs-admin-review'],
    needsOrganicReview: true,
  },
  {
    sku: 'RG045',
    name: 'Kambu Aval',
    brand: 'Swipto',
    subSlug: 'poha-aval',
    packSize: '500 g',
    weight: '500',
    unit: 'g',
    mrp: 95,
    price: 79,
    stock: 40,
    variety: 'Pearl Millet Flakes',
    grainSize: 'Millet Flakes',
    processing: 'Flattened Pearl Millet',
    suitableDishes: 'Millet Upma, Sweet Jaggery Aval, Dry Roasted Mixture, Laddu',
    shortDescription: 'Flattened pearl millet flakes (kambu aval) bringing earthy millet flavour to quick upma, sweet bowls, laddu, and toasted snacks.',
    description:
      'Kambu Aval is prepared from flattened pearl millet (bajra), offering a convenient way to enjoy traditional kambu flavour in minutes. Great for quick savoury upma, sweet coconut-jaggery breakfast mixes, powdered laddu, or lightly roasted tea-time chivda. Rinse gently and drain well before preparing. Store tightly sealed in a cool, dry jar.',
    highlights: [
      { icon: 'eco', label: 'Product Type', value: 'Millet Flakes' },
      { icon: 'sparkles', label: 'Local Name', value: 'Kambu Aval' },
      { icon: 'inventory_2', label: 'Net Quantity', value: '500 g' },
      { icon: 'local_shipping', label: 'Usage', value: 'Breakfast & Snacks' },
    ],
    tags: ['rg045', 'aval', 'அவல்', 'poha', 'kambu aval', 'கம்பு அவல்', 'pearl millet flakes', 'bajra poha', 'sirudhaniyam'],
  },
];

function imgIfExists(webPath: string): string | null {
  const abs = path.resolve(__dirname, '../../../web/public', webPath.replace(/^\/+/, ''));
  return fs.existsSync(abs) ? webPath : null;
}

async function main() {
  const mainCat = await prisma.category.findUnique({ where: { slug: 'rice-grains' } });
  if (!mainCat) {
    throw new Error('Main category "rice-grains" not found. Run seed-grocery-categories.ts first.');
  }

  const subCats = await prisma.category.findMany({
    where: { parentCategoryId: mainCat.id },
  });
  const subBySlug = new Map(subCats.map((c) => [c.slug, c]));

  let created = 0;
  let skippedExisting = 0;
  const idBySku = new Map<string, string>();
  const skusBySub = new Map<string, string[]>();

  for (let idx = 0; idx < PRODUCTS.length; idx++) {
    const p = PRODUCTS[idx];
    const subCat = subBySlug.get(p.subSlug);
    if (!subCat) {
      throw new Error(`Subcategory "${p.subSlug}" not found under rice-grains`);
    }

    const list = skusBySub.get(p.subSlug) ?? [];
    list.push(p.sku);
    skusBySub.set(p.subSlug, list);

    const pricePaise = Math.round(p.price * 100);
    const mrpPaise = Math.round(p.mrp * 100);
    const discountPercent =
      mrpPaise > pricePaise ? Math.round(((mrpPaise - pricePaise) / mrpPaise) * 100) : 0;

    const frontImg = imgIfExists(`/images/products/rice-grains/${p.sku.toLowerCase()}.webp`);
    const grainImg = imgIfExists(`/images/products/rice-grains/${p.subSlug}-grains.webp`);
    const gallery = [frontImg, grainImg].filter((u): u is string => Boolean(u));

    const specs = [
      { label: 'Brand', value: p.brand },
      { label: 'Product Name', value: p.name },
      { label: 'Product Type', value: subCat.name },
      { label: 'Variety', value: p.variety },
      { label: 'Net Quantity', value: p.packSize },
      { label: 'Grain Size / Form', value: p.grainSize },
      { label: 'Processing Type', value: p.processing },
      { label: 'Suitable Dishes', value: p.suitableDishes },
      { label: 'Packaging Type', value: 'Sealed Pouch / Pack' },
      { label: 'Storage Instructions', value: COMMON_STORAGE },
      { label: 'Country of Origin', value: 'India' },
      ...(p.needsOrganicReview
        ? [{ label: 'Verification Flag', value: 'Pending organic certification verification by admin' }]
        : []),
      { label: 'Disclaimer', value: COMMON_DISCLAIMER },
    ];

    const existing = await prisma.product.findFirst({ where: { sku: p.sku } });
    if (existing) {
      // Idempotent: DO NOT overwrite subsequent admin edits or real inventory!
      idBySku.set(p.sku, existing.id);
      skippedExisting++;
      continue;
    }

    const row = await prisma.product.create({
      data: {
        name: p.name,
        shortDescription: p.shortDescription,
        description: p.description,
        status: 'PUBLISHED',
        autoRecommendations: true,
        categoryId: mainCat.id,
        subCategoryId: subCat.id,
        subCategory: subCat.name,
        brand: p.brand,
        sku: p.sku,
        packSize: p.packSize,
        weight: p.weight,
        unit: p.unit,
        netQuantity: p.packSize,
        pricePaise,
        mrpPaise,
        discountPercent,
        stock: p.stock,
        lowStockThreshold: 5,
        displayOrder: idx,
        tags: p.tags,
        storageInstructions: COMMON_STORAGE,
        countryOfOrigin: 'India',
        isActive: true,
        isFeatured: idx < 5,
        isVegetarian: true,
        isHomePage: idx < 10,
        ratingAvg: 0,
        ratingCount: 0,
        soldCount: 0,
        highlights: p.highlights.map((h) => ({ label: h.label, value: h.value })),
        information: specs,
        offers: [],
        images: gallery.length
          ? { create: gallery.map((url, i) => ({ url, sortOrder: i })) }
          : undefined,
        variants: {
          create: [
            {
              sku: p.sku,
              packSize: p.packSize,
              unit: p.unit,
              pricePaise,
              mrpPaise,
              discountPercent,
              stock: p.stock,
              image: frontImg,
              isAvailable: true,
              isDefault: true,
              sortOrder: 0,
            },
          ],
        },
        highlightItems: {
          create: p.highlights.map((h, i) => ({
            icon: h.icon,
            label: h.label,
            value: h.value,
            sortOrder: i,
          })),
        },
        specifications: {
          create: specs.map((s, i) => ({
            label: s.label,
            value: s.value,
            sortOrder: i,
          })),
        },
      },
    });
    idBySku.set(p.sku, row.id);
    created++;
  }

  // Link Related Products (same subcategory peers) idempotently when none exist yet
  let relatedLinksCreated = 0;
  for (const [subSlug, skuList] of skusBySub.entries()) {
    for (const sku of skuList) {
      const pid = idBySku.get(sku);
      if (!pid) continue;
      const existingCount = await prisma.relatedProduct.count({ where: { productId: pid } });
      if (existingCount > 0) continue;

      const peerIds = skuList
        .filter((otherSku) => otherSku !== sku)
        .map((otherSku) => idBySku.get(otherSku))
        .filter((id): id is string => Boolean(id));

      for (let i = 0; i < peerIds.length; i++) {
        await prisma.relatedProduct.create({
          data: { productId: pid, relatedProductId: peerIds[i], sortOrder: i },
        });
        relatedLinksCreated++;
      }
    }
    void subSlug;
  }

  console.log(
    JSON.stringify(
      {
        mainCategory: mainCat.name,
        subcategoriesCount: subCats.length,
        productsCreated: created,
        productsSkippedExisting: skippedExisting,
        totalProductsInSeed: PRODUCTS.length,
        relatedLinksCreated,
        organicItemsFlaggedForAdminReview: PRODUCTS.filter((p) => p.needsOrganicReview).map((p) => p.sku),
      },
      null,
      2,
    ),
  );
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
