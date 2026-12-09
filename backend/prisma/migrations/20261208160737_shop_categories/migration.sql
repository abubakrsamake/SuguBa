-- ShopCategory: catégories privées par boutique
-- Les catégories globales (Category) restent pour l'ADMIN
-- Les produits peuvent être classés dans une ShopCategory

CREATE TABLE shop_categories (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  shop_id TEXT NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  name VARCHAR(255) NOT NULL,
  slug VARCHAR(255) NOT NULL,
  parent_id TEXT REFERENCES shop_categories(id) ON DELETE SET NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(shop_id, slug)
);

CREATE INDEX idx_shop_categories_shop_id ON shop_categories(shop_id);
CREATE INDEX idx_shop_categories_parent_id ON shop_categories(parent_id);

-- Ajouter une colonne optionnelle shop_category_id aux produits
ALTER TABLE products ADD COLUMN shop_category_id TEXT REFERENCES shop_categories(id) ON DELETE SET NULL;
CREATE INDEX idx_products_shop_category_id ON products(shop_category_id);

-- Les catégories globales deviennent « templates » optionnels
-- L'ADMIN peut les mapper à des catégories boutique si nécessaire

COMMENT ON TABLE shop_categories IS 'Catégories privées par boutique. Chaque boutique gère sa propre hiérarchie.';
COMMENT ON TABLE categories IS 'Catégories globales pour affichage client. Maintenues par l''ADMIN uniquement.';

