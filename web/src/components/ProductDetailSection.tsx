import { useEffect, useState, type FormEvent } from 'react';
import { request } from '../services/api/client';
import type { Page, Product, ProductReview, Variant, View } from '../types/marketplace';
import { marketImages } from '../constants/marketplace';
import { lineTotal, money, variantLabel } from '../utils/marketplace';

type ProductDetailSectionProps = {
  view: View;
  token: string;
  product: Product | null;
  selectedVariants: Record<string, string>;
  followedShops: Set<string>;
  submitting: boolean;
  detailQuantity: number;
  onViewHome: () => void;
  onViewCatalog: () => void;
  onFollowShop: (shopId: string) => void;
  onContactShop: (shopId: string) => void;
  onFavorite: (productId: string) => void;
  onVariantChange: (productId: string, variantId: string) => void;
  onQuantityChange: (quantity: number) => void;
  onAddToCart: (product: Product, variant: Variant, quantity: number) => void;
  onBuyNow: (product: Product, variant: Variant, quantity: number) => void;
  onOpenRelatedProduct: (product: Product) => void;
};

export default function ProductDetailSection({
  view,
  token,
  product,
  selectedVariants,
  followedShops,
  submitting,
  detailQuantity,
  onViewHome,
  onViewCatalog,
  onFollowShop,
  onContactShop,
  onFavorite,
  onVariantChange,
  onQuantityChange,
  onAddToCart,
  onBuyNow,
  onOpenRelatedProduct,
}: ProductDetailSectionProps) {
  const [activeImageIndex, setActiveImageIndex] = useState(0);
  const [imageZoomOpen, setImageZoomOpen] = useState(false);
  const [reviews, setReviews] = useState<ProductReview[]>([]);
  const [relatedProducts, setRelatedProducts] = useState<Product[]>([]);
  const [reviewCount, setReviewCount] = useState(0);
  const [reviewAverage, setReviewAverage] = useState<number | null>(null);
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState('');
  const [reviewBusy, setReviewBusy] = useState(false);
  const [reviewError, setReviewError] = useState('');
  const [reviewNotice, setReviewNotice] = useState('');
  const [questions, setQuestions] = useState<Array<{id:string;question:string;answer:string|null;createdAt:string;answeredAt:string|null;author:{name:string};answerer:{name:string}|null}>>([]);
  const [questionText, setQuestionText] = useState('');
  const [questionBusy, setQuestionBusy] = useState(false);
  const [questionError, setQuestionError] = useState('');
  const [questionNotice, setQuestionNotice] = useState('');

  useEffect(() => {
    setActiveImageIndex(0);
    setImageZoomOpen(false);
    setReviewError('');
    setReviewNotice('');
    if (!product) { setReviews([]); setRelatedProducts([]); setReviewCount(0); setReviewAverage(null); setQuestions([]); return; }
    setRelatedProducts([]);
    let active = true;
    request<Page<Product>>(`/catalog/products?shopId=${encodeURIComponent(product.shopId)}&page=1&pageSize=8`)
      .then((result) => { if (active) setRelatedProducts(result.items.filter((item) => item.id !== product.id)); })
      .catch(() => { if (active) setRelatedProducts([]); });
    request<Array<{id:string;question:string;answer:string|null;createdAt:string;answeredAt:string|null;author:{name:string};answerer:{name:string}|null}>>(`/catalog/products/${product.id}/questions`)
      .then((items) => { if (active) setQuestions(items); })
      .catch(() => { if (active) setQuestions([]); });
    request<Product>(`/catalog/products/${product.id}`)
      .then((detail) => { if (active) { setReviews(detail.reviews ?? []); setReviewCount(detail.ratingCount ?? 0); setReviewAverage(detail.ratingAverage ?? null); } })
      .catch(() => { if (active) { setReviews([]); setReviewCount(product.ratingCount ?? 0); setReviewAverage(product.ratingAverage ?? null); } });
    return () => { active = false; };
  }, [product?.id, token]);

  const submitReview = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!product || !token) { setReviewError('Connectez-vous pour déposer un avis.'); return; }
    setReviewBusy(true);
    setReviewError('');
    setReviewNotice('');
    try {
      await request(`/catalog/products/${product.id}/review`, {
        method: 'PUT',
        headers: { Authorization: `Bearer ${token}` },
        body: JSON.stringify({ rating: reviewRating, comment: reviewComment.trim() }),
      });
      const detail = await request<Product>(`/catalog/products/${product.id}`);
      setReviews(detail.reviews ?? []);
      setReviewCount(detail.ratingCount ?? 0);
      setReviewAverage(detail.ratingAverage ?? null);
      setReviewComment('');
      setReviewNotice('Votre avis a été enregistré.');
    } catch (error) {
      setReviewError(error instanceof Error ? error.message : 'Impossible d’enregistrer votre avis.');
    } finally {
      setReviewBusy(false);
    }
  };

  const submitQuestion = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!product || !token) { setQuestionError('Connectez-vous pour poser une question.'); return; }
    setQuestionBusy(true);
    setQuestionError('');
    setQuestionNotice('');
    try {
      await request(`/products/${product.id}/questions`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ question: questionText.trim() }),
      });
      const items = await request<typeof questions>(`/catalog/products/${product.id}/questions`);
      setQuestions(items);
      setQuestionText('');
      setQuestionNotice('Votre question a été envoyée au marchand.');
    } catch (error) {
      setQuestionError(error instanceof Error ? error.message : 'Impossible d’envoyer votre question.');
    } finally {
      setQuestionBusy(false);
    }
  };

  if (view !== 'product' || !product) return null;

  
  const galleryImages = product.images.length ? product.images : [{ url: marketImages.textile }];
  const activeImage = galleryImages[Math.min(activeImageIndex, galleryImages.length - 1)];
  const available = product.variants.filter((variant) => variant.stockQty >= product.minOrderQty);
  const variant = available.find((entry) => entry.id === selectedVariants[product.id]) ?? available[0];

  return (
    <main className="product-detail-page">
      <div className="breadcrumb"><button type="button" onClick={onViewHome}>Accueil</button><span>›</span><button type="button" onClick={onViewCatalog}>Catalogue</button><span>›</span><strong>{product.name}</strong></div>
      <section className="product-shop-banner">
        <img src={product.images[0]?.url || marketImages.textile} alt="" />
        <div><strong>{product.shop.name} <span>●</span></strong><p>{product.shop.neighborhood || 'Bamako'} · Livraison à confirmer · Boutique {product.shop.isVerified ? 'vérifiée' : 'locale'}</p><small>{product.shop.isVerified ? 'Vérifié' : 'En activité'}</small></div>
        <button type="button" onClick={() => onFollowShop(product.shopId)}>{followedShops.has(product.shopId) ? '✓ Boutique suivie' : '+ Suivre la boutique'}</button>
        <button type="button" className="outline" onClick={() => onContactShop(product.shopId)}>Discuter du produit</button>
      </section>
      <div className="product-detail-grid">
        <div className="product-detail-left">
        <section className="detail-gallery">
          <div className="main-product-image">
            <button type="button" className="main-product-image-trigger" onClick={() => setImageZoomOpen(true)} aria-label="Agrandir la photo du produit"><img src={activeImage.url} alt={product.name} /></button>
            <span>Produit local</span><button type="button" onClick={() => onFavorite(product.id)}>♡</button>
          </div>
          <div className="thumbnail-row">
            {galleryImages.slice(0, 5).map((image, index) =>
              <button type="button" key={`${image.url}-${index}`} className={activeImageIndex === index ? 'active' : ''} onClick={() => setActiveImageIndex(index)} aria-label={`Afficher la photo ${index + 1}`} aria-pressed={activeImageIndex === index}><img src={image.url} alt={`${product.name} — photo ${index + 1}`} /></button>
            )}
          </div>
        </section>
        <section className="product-information"><h3>Description</h3><p>{product.description || 'Description non renseignée par le marchand.'}</p><h4>Caractéristiques disponibles</h4><div className="spec-grid">{product.category?.name && <span>Catégorie<strong>{product.category.name}</strong></span>}{variant?.color && <span>Couleur<strong>{variant.color}</strong></span>}{variant?.size && <span>Taille / dimension<strong>{variant.size}</strong></span>}{Object.entries(product.attributes ?? {}).filter(([key, value]) => key.trim() && value.trim()).map(([key, value]) => <span key={key}>{key}<strong>{value}</strong></span>)}<span>Commande minimale<strong>{product.minOrderQty}</strong></span><span>Stock de la variante<strong>{variant?.stockQty ?? 0} disponible(s)</strong></span></div></section>
        </div>
        <div className="product-detail-right">
        <section className="product-purchase">
          <p className="product-seller">Vendu par <b>{product.shop.name}</b> · Bamako</p>
          <h2>{product.name}</h2>
          <div className="product-meta">{product.ratingCount > 0 ? <><span>★ {product.ratingAverage}</span><span>{product.ratingCount} avis</span></> : <span>Pas encore d’avis</span>}<i>{variant ? 'En stock' : 'Indisponible'}</i></div>
          <strong className="detail-price">{variant ? money(variant.price) : 'Indisponible'} <small>/ pièce</small></strong>
          <p className="detail-description">{product.description || 'Produit local sélectionné avec soin par nos marchands partenaires.'}</p>
          {variant && <>
            <label className="field">Variante
              <select value={variant.id} onChange={(event) => onVariantChange(product.id, event.target.value)}>
                {available.map((entry) => <option key={entry.id} value={entry.id}>{variantLabel(entry)}</option>)}
              </select>
            </label>
            <p className="field-label">Quantité</p>
            <div className="detail-quantity">
              <button type="button" aria-label="Diminuer" onClick={() => onQuantityChange(Math.max(product.minOrderQty, detailQuantity - 1))}>−</button>
              <span>{detailQuantity}</span>
              <button type="button" aria-label="Augmenter" onClick={() => onQuantityChange(Math.min(variant.stockQty, detailQuantity + 1))}>+</button>
            </div>
            <button className="detail-add" type="button" disabled={submitting || detailQuantity < product.minOrderQty || detailQuantity > variant.stockQty} onClick={() => onAddToCart(product, variant, detailQuantity)}>🛒 &nbsp; Ajouter au panier · {money(lineTotal(variant, detailQuantity))}</button>
            <div className="detail-secondary-actions"><button type="button" onClick={() => onBuyNow(product, variant, detailQuantity)}>⚡ Commander maintenant</button><button type="button" onClick={() => onFavorite(product.id)}>♡ Ajouter aux favoris</button></div>
            <ul className="purchase-benefits"><li>Paiement à la livraison ou Orange Money</li><li>Retour sous 24h si non conforme</li><li>Transaction sécurisée</li></ul>
          </>}
        </section>
        {relatedProducts.length > 0 && <section className="related-products"><h3>Autres produits de la boutique</h3><div className="product-grid">{relatedProducts.slice(0, 4).map((relatedProduct) => <button type="button" className="related-card" key={relatedProduct.id} onClick={() => onOpenRelatedProduct(relatedProduct)}><img src={relatedProduct.images[0]?.url || marketImages.textile} alt="" /><strong>{relatedProduct.name}</strong><small>{relatedProduct.variants[0] ? money(relatedProduct.variants[0].price) : 'Indisponible'}</small></button>)}</div></section>}
          </div>
      </div>
      <section className="product-reviews" aria-labelledby="product-reviews-title">
        <div className="product-reviews-heading"><div><h3 id="product-reviews-title">Avis des clients</h3><p>{reviewCount ? `${reviewCount} avis client(s)` : 'Aucun avis publié pour le moment.'}</p></div><strong>★ {reviewAverage?.toFixed(1) ?? '—'}<small>/ 5</small></strong></div>
        <div className="product-reviews-list">
          {reviews.map((review, index) => <article className="product-review" key={`${review.updatedAt}-${index}`}><div className="product-review-top"><strong>{review.user.name}</strong><span>{'★'.repeat(review.rating)}<span className="review-stars-empty">{'☆'.repeat(5 - review.rating)}</span></span><time>{new Date(review.updatedAt).toLocaleDateString('fr-FR')}</time></div>{review.comment && <p>{review.comment}</p>}</article>)}
        </div>
        <form className="product-review-form" onSubmit={submitReview}>
          <h4>Donner votre avis</h4>
          <p className="product-review-hint">Les avis sont réservés aux clients ayant reçu ce produit.</p>
          <label className="field">Votre note
            <select value={reviewRating} onChange={(event) => setReviewRating(Number(event.target.value))}>{[5,4,3,2,1].map((rating) => <option key={rating} value={rating}>{rating} / 5 étoiles</option>)}</select>
          </label>
          <label className="field">Votre commentaire
            <textarea value={reviewComment} onChange={(event) => setReviewComment(event.target.value)} maxLength={1000} rows={3} placeholder="Partagez votre expérience avec ce produit…" />
          </label>
          {reviewError && <p className="product-review-error" role="alert">{reviewError}</p>}
          {reviewNotice && <p className="product-review-success" role="status">{reviewNotice}</p>}
          <button type="submit" disabled={reviewBusy || !token}>{reviewBusy ? 'Enregistrement…' : token ? 'Publier mon avis' : 'Connectez-vous pour donner un avis'}</button>
        </form>
      </section>
      <section className="product-reviews product-questions" aria-labelledby="product-questions-title">
        <div className="product-reviews-heading"><div><h3 id="product-questions-title">Questions sur ce produit</h3><p>Posez vos questions au marchand avant de commander.</p></div><strong>{questions.length}<small> question(s)</small></strong></div>
        <div className="product-reviews-list">
          {questions.map((item) => <article className="product-review" key={item.id}><div className="product-review-top"><strong>{item.author.name}</strong><time>{new Date(item.createdAt).toLocaleDateString('fr-FR')}</time></div><p>{item.question}</p>{item.answer && <div className="product-question-answer"><strong>Réponse du marchand{item.answerer?.name ? ` · ${item.answerer.name}` : ''}</strong><p>{item.answer}</p></div>}</article>)}
          {!questions.length && <p className="product-review-hint">Aucune question pour le moment.</p>}
        </div>
        <form className="product-review-form" onSubmit={submitQuestion}>
          <h4>Poser une question</h4>
          <label className="field">Votre question<textarea value={questionText} onChange={(event) => setQuestionText(event.target.value)} maxLength={1000} minLength={5} rows={3} required placeholder="Ex. Ce produit est-il disponible dans une autre taille ?" /></label>
          {questionError && <p className="product-review-error" role="alert">{questionError}</p>}
          {questionNotice && <p className="product-review-success" role="status">{questionNotice}</p>}
          <button type="submit" disabled={questionBusy || !token || questionText.trim().length < 5}>{questionBusy ? 'Envoi…' : token ? 'Envoyer ma question' : 'Connectez-vous pour poser une question'}</button>
        </form>
      </section>
      {imageZoomOpen && <div className="product-image-lightbox" role="dialog" aria-modal="true" aria-label="Photo du produit" onClick={() => setImageZoomOpen(false)}><button type="button" aria-label="Fermer" onClick={() => setImageZoomOpen(false)}>×</button><img src={activeImage.url} alt={product.name} onClick={(event) => event.stopPropagation()} /></div>}
    </main>
  );
}
