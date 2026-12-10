import { useEffect, useState } from 'react';
import { apiRequest } from '../../services/api';
type ActivityEvent = { id: string; type: string; occurredAt: string; orderId?: string; actor?: { name: string; role: string }; metadata?: Record<string, unknown> };
export default function CustomerActivityTab({ customerId }: { customerId: string }) {
  const [items, setItems] = useState<ActivityEvent[]>([]); const [loading, setLoading] = useState(true); const [error, setError] = useState('');
  useEffect(() => { let active = true; setLoading(true);
    apiRequest<{ items: ActivityEvent[] }>(`/users/${encodeURIComponent(customerId)}/activity`).then((result) => { if (active) setItems(result.items); })
      .catch((reason) => { if (active) { setItems([]); setError(reason instanceof Error ? reason.message : 'Chargement de l’activité impossible.'); } })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [customerId]);
  if (loading) return <div className="empty-state">Chargement de l’activité…</div>;
  if (error) return <div className="error-box">{error}</div>;
  if (!items.length) return <div className="empty-state">Aucune activité enregistrée.</div>;
  return <ol className="customer-activity-list">{items.map((item) => <li key={item.id}><div><strong>{item.type.replace(/_/g, ' ')}</strong>{item.actor && <span> · {item.actor.name}</span>}<small>{new Date(item.occurredAt).toLocaleString('fr-FR')}</small></div>{item.orderId && <small>Commande : {item.orderId}</small>}{typeof item.metadata?.subject === 'string' && <p>{item.metadata.subject}</p>}{typeof item.metadata?.note === 'string' && <p>{item.metadata.note}</p>}</li>)}</ol>;
}