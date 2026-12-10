import type { MerchantActivity } from '../../types/merchants.types';
export default function MerchantActivityTab({activity}:{activity?:MerchantActivity[]}) {
 if(!activity?.length) return <div className="empty-state">Aucun journal d’activité commerçant n’est exposé par l’API actuelle.</div>;
 return <div className="list-stack">{activity.map(a=><div className="info-row" key={a.id}><strong>{a.label}</strong><span>{new Date(a.createdAt).toLocaleString('fr-FR')} {a.actor? `· ${a.actor}`:''}</span></div>)}</div>;
}