import { useEffect, useState } from 'react';

interface ReviewItem {
  id: string;
  rating: number;
  comment: string | null;
  createdAt: string;
  customer?: { id: string; name: string };
}

interface ReviewsResponse {
  items: ReviewItem[];
  meta: {
    page: number;
    limit: number;
    total: number;
    averageRating: number;
  };
}

export function ProductReviews({ productId, apiBase }: { productId: string; apiBase: string }) {
  const [reviews, setReviews] = useState<ReviewItem[]>([]);
  const [avg, setAvg] = useState<number>(0);
  const [total, setTotal] = useState<number>(0);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetch(`${apiBase}/reviews/product/${productId}`)
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error('Erreur chargement avis'))))
      .then((data: ReviewsResponse) => {
        if (!active) return;
        setReviews(data.items ?? []);
        setAvg(data.meta?.averageRating ?? 0);
        setTotal(data.meta?.total ?? 0);
      })
      .catch(() => {
        if (!active) return;
        setReviews([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [productId, apiBase]);

  return (
    <div style={{ marginTop: 24, paddingTop: 16, borderTop: '1px solid #e5e7eb' }}>
      <h3 style={{ margin: '0 0 8px', fontSize: 16 }}>
        Avis clients {total > 0 ? `(${avg.toFixed(1)} ★ · ${total} avis)` : '(aucun avis)'}
      </h3>
      {loading && <p style={{ color: '#6b7280', fontSize: 14 }}>Chargement des avis...</p>}
      {!loading && reviews.length === 0 && (
        <p style={{ color: '#6b7280', fontSize: 14 }}>Aucun avis pour ce produit pour le moment.</p>
      )}
      <div style={{ display: 'grid', gap: 10 }}>
        {reviews.map((r) => (
          <div
            key={r.id}
            style={{
              padding: 12,
              borderRadius: 8,
              background: '#f9fafb',
              border: '1px solid #e5e7eb',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
              <strong>{r.customer?.name || 'Client'}</strong>
              <span style={{ color: '#f59e0b', fontWeight: 600 }}>
                {'★'.repeat(r.rating)}
                {'☆'.repeat(5 - r.rating)}
              </span>
            </div>
            {r.comment && <p style={{ margin: 0, fontSize: 14, color: '#374151' }}>{r.comment}</p>}
          </div>
        ))}
      </div>
    </div>
  );
}

export function OrderReviewForm({
  orderId,
  apiBase,
  token,
}: {
  orderId: string;
  apiBase: string;
  token: string;
}) {
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState('');

  if (done) {
    return (
      <p style={{ margin: '8px 0 0', color: '#059669', fontSize: 13, fontWeight: 600 }}>
        Merci ! Votre avis ({rating} ★) a été enregistré.
      </p>
    );
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    try {
      const res = await fetch(`${apiBase}/reviews`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ orderId, rating, comment: comment.trim() || undefined }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.message || 'Impossible d’enregistrer l’avis');
      }
      setDone(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur inconnue');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      style={{
        marginTop: 10,
        padding: 10,
        borderRadius: 8,
        background: '#f9fafb',
        border: '1px solid #e5e7eb',
        display: 'grid',
        gap: 8,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
        <span style={{ fontSize: 13, fontWeight: 600 }}>Noter cette commande :</span>
        {[1, 2, 3, 4, 5].map((star) => (
          <button
            key={star}
            type="button"
            onClick={() => setRating(star)}
            style={{
              background: 'none',
              border: 'none',
              cursor: 'pointer',
              fontSize: 18,
              color: star <= rating ? '#f59e0b' : '#d1d5db',
              padding: 0,
            }}
            aria-label={`${star} étoile${star > 1 ? 's' : ''}`}
          >
            ★
          </button>
        ))}
      </div>
      <input
        type="text"
        value={comment}
        onChange={(e) => setComment(e.target.value)}
        placeholder="Votre commentaire (optionnel)..."
        maxLength={500}
        style={{
          padding: '6px 10px',
          borderRadius: 6,
          border: '1px solid #d1d5db',
          fontSize: 13,
        }}
      />
      {error && <p style={{ margin: 0, color: '#dc2626', fontSize: 12 }}>{error}</p>}
      <button
        type="submit"
        disabled={submitting}
        style={{
          justifySelf: 'start',
          padding: '6px 12px',
          borderRadius: 6,
          border: 'none',
          background: '#111827',
          color: '#fff',
          fontSize: 13,
          cursor: 'pointer',
        }}
      >
        {submitting ? 'Envoi...' : 'Publier mon avis'}
      </button>
    </form>
  );
}
