import 'dotenv/config';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { PrismaClient, Prisma } from '@prisma/client';
import { CATEGORY_PASTEL_COLORS } from '../src/storefront-defaults';

interface SubDef {
  name: string;
  slug: string;
  queries: string[];
}

interface CatDef {
  name: string;
  slug: string;
  legacySlugs: string[];
  imageAlt: string;
  subcategories: SubDef[];
}

const prisma = new PrismaClient();

function fileExistsInPublic(webPath: string | null | undefined): string | null {
  if (!webPath) return null;
  const abs = path.resolve(__dirname, '../../web/public', webPath.replace(/^\/+/, ''));
  return fs.existsSync(abs) ? webPath : null;
}

async function main() {
  const taxonomy: CatDef[] = JSON.parse(
    fs.readFileSync(path.resolve(__dirname, 'grocery-taxonomy.json'), 'utf8'),
  );

  const mainIds: string[] = [];
  const homepageCategoriesPayload: Array<{
    categoryId: string;
    slug: string;
    name: string;
    displayName: string;
    image: string | null;
    imageAlt: string;
    icon: string | null;
    bgColor: string;
    isVisible: boolean;
    sortOrder: number;
  }> = [];

  let createdSubs = 0;
  let updatedSubs = 0;
  let missingMainImages = 0;
  let missingSubImages = 0;

  for (let i = 0; i < taxonomy.length; i++) {
    const def = taxonomy[i];
    const mainImg = fileExistsInPublic(`/images/categories/${def.slug}.webp`);
    if (!mainImg) missingMainImages++;

    // Reuse existing category by target slug or legacy slug so product FKs stay intact
    let existing = await prisma.category.findUnique({ where: { slug: def.slug } });
    if (!existing && def.legacySlugs.length > 0) {
      for (const legSlug of def.legacySlugs) {
        const match = await prisma.category.findUnique({ where: { slug: legSlug } });
        if (match) {
          existing = match;
          break;
        }
      }
    }

    const parent = existing
      ? await prisma.category.update({
          where: { id: existing.id },
          data: {
            name: def.name,
            slug: def.slug,
            image: mainImg,
            imageAlt: def.imageAlt,
            parentCategoryId: null,
            sortOrder: i,
            isActive: true,
            isArchived: false,
            showOnHomepage: true,
            showInNavigation: true,
            backgroundColor: '#FFFFFF',
          },
        })
      : await prisma.category.create({
          data: {
            name: def.name,
            slug: def.slug,
            image: mainImg,
            imageAlt: def.imageAlt,
            parentCategoryId: null,
            sortOrder: i,
            isActive: true,
            isArchived: false,
            showOnHomepage: true,
            showInNavigation: true,
            backgroundColor: '#FFFFFF',
          },
        });

    mainIds.push(parent.id);
    homepageCategoriesPayload.push({
      categoryId: parent.id,
      slug: parent.slug,
      name: parent.name,
      displayName: parent.name,
      image: parent.image,
      imageAlt: def.imageAlt,
      icon: null,
      bgColor: CATEGORY_PASTEL_COLORS[i % CATEGORY_PASTEL_COLORS.length],
      isVisible: true,
      sortOrder: i,
    });

    for (let j = 0; j < def.subcategories.length; j++) {
      const sub = def.subcategories[j];
      const subImg = fileExistsInPublic(`/images/subcategories/${def.slug}/${sub.slug}.webp`);
      if (!subImg) missingSubImages++;

      const existingSub = await prisma.category.findUnique({ where: { slug: sub.slug } });
      if (existingSub) {
        await prisma.category.update({
          where: { id: existingSub.id },
          data: {
            name: sub.name,
            parentCategoryId: parent.id,
            image: subImg,
            imageAlt: sub.name,
            sortOrder: j,
            isActive: true,
            isArchived: false,
            showOnHomepage: false,
            showInNavigation: false,
            backgroundColor: '#FFFFFF',
          },
        });
        updatedSubs++;
      } else {
        await prisma.category.create({
          data: {
            name: sub.name,
            slug: sub.slug,
            parentCategoryId: parent.id,
            image: subImg,
            imageAlt: sub.name,
            sortOrder: j,
            isActive: true,
            isArchived: false,
            showOnHomepage: false,
            showInNavigation: false,
            backgroundColor: '#FFFFFF',
          },
        });
        createdSubs++;
      }
    }
  }

  // Hide legacy non-grocery parent categories from the homepage WITHOUT deleting them or their products
  const hiddenLegacy = await prisma.category.updateMany({
    where: {
      parentCategoryId: null,
      id: { notIn: mainIds },
    },
    data: {
      showOnHomepage: false,
    },
  });

  // Sync HomepageCategory to show ONLY the 12 grocery main categories
  await prisma.homepageCategory.deleteMany({});
  for (let i = 0; i < homepageCategoriesPayload.length; i++) {
    const hc = homepageCategoriesPayload[i];
    await prisma.homepageCategory.create({
      data: {
        categoryId: hc.categoryId,
        displayName: hc.displayName,
        bgColor: '#FFFFFF',
        isVisible: true,
        sortOrder: i,
      },
    });
  }

  // Update HomepageSettings categoriesConfig ONLY — NEVER touch heroBanners, secondaryBanners, header, footer, or sections!
  const hs = await prisma.homepageSettings.findUnique({ where: { key: 'default' } });
  const nextCatConfig = {
    title: 'Shop by Category',
    seeAllText: 'View All',
    seeAllLink: '/category/all',
    desktopColumns: 6,
    mobileColumns: 3,
    defaultCount: 12,
  };
  if (hs) {
    const draftObj = (hs.draftConfig as Record<string, unknown> | null) ?? null;
    await prisma.homepageSettings.update({
      where: { key: 'default' },
      data: {
        categoriesConfig: nextCatConfig as unknown as Prisma.InputJsonValue,
        ...(draftObj
          ? {
              draftConfig: {
                ...draftObj,
                categoriesConfig: nextCatConfig,
                categories: homepageCategoriesPayload,
              } as unknown as Prisma.InputJsonValue,
            }
          : {}),
      },
    });
  }

  // Audit ambiguous existing products (those inside legacy hidden categories OR missing subcategory)
  const legacyWithProducts = await prisma.category.findMany({
    where: {
      parentCategoryId: null,
      id: { notIn: mainIds },
      products: { some: {} },
    },
    include: { _count: { select: { products: true } } },
  });

  const groceryWithoutSub = await prisma.product.count({
    where: {
      categoryId: { in: mainIds },
      subCategoryId: null,
    },
  });

  console.log(
    JSON.stringify(
      {
        mainCategoriesUpserted: mainIds.length,
        subcategoriesCreated: createdSubs,
        subcategoriesUpdated: updatedSubs,
        totalSubcategories: createdSubs + updatedSubs,
        legacyCategoriesHiddenFromHomepage: hiddenLegacy.count,
        missingMainImages,
        missingSubImages,
        groceryProductsWithoutSubcategory: groceryWithoutSub,
        legacyCategoriesWithProductsForAdminReview: legacyWithProducts.map((c) => ({
          name: c.name,
          slug: c.slug,
          productCount: c._count.products,
        })),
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
