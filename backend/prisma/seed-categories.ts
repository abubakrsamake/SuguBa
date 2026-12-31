import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

type CatalogCategory = {
  name: string;
  slug: string;
  children: Array<[name: string, slug: string]>;
};

const prisma = new PrismaClient();

function loadCatalog(): CatalogCategory[] {
  const catalogPath = join(__dirname, 'category-catalog.json');
  const parsed: unknown = JSON.parse(readFileSync(catalogPath, 'utf8'));

  if (!Array.isArray(parsed) || parsed.length === 0) {
    throw new Error('Le catalogue de catégories est vide ou invalide.');
  }

  const slugs = new Set<string>();
  for (const category of parsed as CatalogCategory[]) {
    if (
      !category ||
      typeof category.name !== 'string' ||
      !category.name.trim() ||
      typeof category.slug !== 'string' ||
      !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(category.slug) ||
      !Array.isArray(category.children)
    ) {
      throw new Error('Une catégorie principale du catalogue est invalide.');
    }

    if (slugs.has(category.slug)) {
      throw new Error(`Slug de catégorie dupliqué : ${category.slug}`);
    }
    slugs.add(category.slug);

    for (const child of category.children) {
      if (
        !Array.isArray(child) ||
        child.length !== 2 ||
        typeof child[0] !== 'string' ||
        !child[0].trim() ||
        typeof child[1] !== 'string' ||
        !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(child[1])
      ) {
        throw new Error(`Sous-catégorie invalide dans ${category.slug}.`);
      }
      if (slugs.has(child[1])) {
        throw new Error(`Slug de catégorie dupliqué : ${child[1]}`);
      }
      slugs.add(child[1]);
    }
  }

  return parsed as CatalogCategory[];
}

async function main() {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Le préremplissage des catégories est bloqué en production.');
  }
  if (process.env.ALLOW_CATEGORY_SEED !== 'true') {
    throw new Error(
      'Définissez explicitement ALLOW_CATEGORY_SEED=true pour autoriser ce préremplissage.',
    );
  }

  const databaseUrl = process.env.DATABASE_URL;
  const expectedDatabase = process.env.CATEGORY_SEED_DATABASE_NAME;
  if (!databaseUrl || !expectedDatabase) {
    throw new Error(
      'DATABASE_URL et CATEGORY_SEED_DATABASE_NAME sont obligatoires.',
    );
  }

  let actualDatabase: string;
  try {
    actualDatabase = decodeURIComponent(new URL(databaseUrl).pathname.slice(1));
  } catch {
    throw new Error('DATABASE_URL est invalide.');
  }

  const allowedDatabases = new Set([
    'sugubadb',
    'suguba_recette',
    'suguba_test',
  ]);
  if (
    actualDatabase !== expectedDatabase ||
    !allowedDatabases.has(actualDatabase)
  ) {
    throw new Error(
      `Préremplissage refusé : base « ${actualDatabase} » non autorisée ou non confirmée. Bases autorisées : sugubadb, suguba_recette, suguba_test.`,
    );
  }

  const catalog = loadCatalog();
  let created = 0;
  let updated = 0;

  for (const category of catalog) {
    const existingParent = await prisma.category.findUnique({
      where: { slug: category.slug },
      select: { id: true },
    });
    const parent = await prisma.category.upsert({
      where: { slug: category.slug },
      update: { name: category.name, parentId: null },
      create: { name: category.name, slug: category.slug },
    });
    if (existingParent) updated++;
    else created++;

    for (const [childName, childSlug] of category.children) {
      const existingChild = await prisma.category.findUnique({
        where: { slug: childSlug },
        select: { id: true },
      });
      await prisma.category.upsert({
        where: { slug: childSlug },
        update: { name: childName, parentId: parent.id },
        create: {
          name: childName,
          slug: childSlug,
          parentId: parent.id,
        },
      });
      if (existingChild) updated++;
      else created++;
    }
  }

  console.log(
    `Catalogue synchronisé : ${catalog.length} catégories principales, ${catalog.reduce((sum, item) => sum + item.children.length, 0)} sous-catégories. ${created} créées, ${updated} mises à jour.`,
  );
}

main()
  .catch((error: unknown) => {
    console.error('Échec du préremplissage des catégories :', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
