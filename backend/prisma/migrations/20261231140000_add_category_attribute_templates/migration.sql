ALTER TABLE "categories"
ADD COLUMN "attributeTemplates" JSONB NOT NULL DEFAULT '[]'::jsonb;

UPDATE "categories"
SET "attributeTemplates" = '["Matière","Couleur","Taille","Coupe","Genre"]'::jsonb
WHERE lower("slug") LIKE '%vetement%' OR lower("slug") LIKE '%mode%' OR lower("slug") LIKE '%habit%' OR lower("slug") LIKE '%chaussure%';

UPDATE "categories"
SET "attributeTemplates" = '["Marque","Modèle","État","Puissance","Garantie"]'::jsonb
WHERE lower("slug") LIKE '%electronique%' OR lower("slug") LIKE '%telephone%' OR lower("slug") LIKE '%informatique%' OR lower("slug") LIKE '%electromenager%';

UPDATE "categories"
SET "attributeTemplates" = '["Composition","Poids","Contenance","Date de péremption","Origine"]'::jsonb
WHERE lower("slug") LIKE '%aliment%' OR lower("slug") LIKE '%boisson%' OR lower("slug") LIKE '%epicerie%';

UPDATE "categories"
SET "attributeTemplates" = '["Matière","Dimensions","Couleur","Poids","Montage"]'::jsonb
WHERE lower("slug") LIKE '%meuble%' OR lower("slug") LIKE '%mobilier%' OR lower("slug") LIKE '%decoration%';
