import { useEffect, useMemo, useState } from 'react';
import { API_BASE, apiRequest } from '../../services/api';
import type { AuthProfileResponse, AuthUser } from '../../types';

type Report = {
  summary: { orders: number; salesOrders: number; salesVolume: number; products: number; activeShops: number | null; users: number | null; outOfStock: number; lowStock: number };
  daily: Array<{ date: string; orders: number; sales: number; volume: number }>;
  status: Array<{ status: string; count: number }>;
  payments: Array<{ method: string; count: number; volume: number }>;
  topProducts: Array<{ id: string; name: string; quantity: number; volume: number }>;
  recentOrders: Array<{ id:string; status:string; totalAmount:number; createdAt:string; customer:{name:string}; shop:{name:string} }>;
  recentActivity: Array<{ id:string; action:string; fromStatus:string|null; toStatus:string|null; reason:string|null; createdAt:string; actor:{name:string}; order:{id:string; customer:{name:string}} }>;
};
const money=(v:number)=>`${v.toLocaleString('fr-FR',{maximumFractionDigits:0})} FCFA`;
const statusNames:Record<string,string>={PENDING:'En attente',CONFIRMED:'Confirmées',DELIVERING:'En livraison',DELIVERED:'Livrées',CANCELLED:'Annulées'};
const statusColors=['#7c3aed','#a78bfa','#c4b5fd','#64748b','#d1d5db'];
const paymentNames:Record<string,string>={CASH_ON_DELIVERY:'Paiement à la livraison',MOBILE_MONEY:'Mobile Money'};
const orderStatusNames:Record<string,string>={PENDING:'En attente',CONFIRMED:'Confirmée',DELIVERING:'En livraison',DELIVERED:'Livrée',CANCELLED:'Annulée'};
const activityNames:Record<string,string>={STATUS_CHANGED:'Statut modifié',DRIVER_ASSIGNED:'Livreur affecté',DRIVER_UNASSIGNED:'Livreur retiré',ORDER_CANCELLED:'Commande annulée',ORDER_CONFIRMED:'Commande confirmée'};
function LineChart({daily}:{daily:Report['daily']}) {
 const values=daily.map(x=>x.orders),max=Math.max(1,...values),min=0;
 const points=values.map((v,i)=>`${24+i*(552/Math.max(1,values.length-1))},${190-(v-min)/(max-min||1)*158}`).join(' ');
 const labels=daily.length>1?[daily[0].date,daily[Math.floor(daily.length/2)].date,daily[daily.length-1].date]:daily.map(x=>x.date);
 return <div className="suguba-line-chart"><svg viewBox="0 0 600 230" role="img" aria-label="Évolution des commandes"><defs><linearGradient id="sugubaArea" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor="#8b5cf6" stopOpacity=".22"/><stop offset="100%" stopColor="#8b5cf6" stopOpacity="0"/></linearGradient></defs>{[32,82,132,182].map(y=><line key={y} x1="24" x2="576" y1={y} y2={y} stroke="#e9e5f2" strokeDasharray="4 5"/>)}{values.length>1&&<><polygon points={`24,190 ${points} 576,190`} fill="url(#sugubaArea)"/><polyline points={points} fill="none" stroke="#7c3aed" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round"/></>}{values.map((v,i)=><circle key={daily[i].date} cx={24+i*(552/Math.max(1,values.length-1))} cy={190-v/(max||1)*158} r="4.5" fill="#fff" stroke="#7c3aed" strokeWidth="3"><title>{daily[i].date} : {v} commandes</title></circle>)}</svg><div className="suguba-chart-labels">{labels.map((x,i)=><span key={i}>{x}</span>)}</div></div>;
}
function StatusDonut({rows}:{rows:Report['status']}) {
 const total=rows.reduce((s,x)=>s+x.count,0),parts=rows.filter(x=>x.count>0);
 let cursor=0;const gradient=parts.map((r,i)=>{const start=cursor;cursor+=total?r.count/total*100:0;return `${statusColors[i%statusColors.length]} ${start}% ${cursor}%`;}).join(',');
 return <div className="suguba-donut-layout"><div className="suguba-donut" style={{background:total?`conic-gradient(${gradient})`:'#e5e7eb'}}><div><strong>{total}</strong><span>Commandes</span></div></div><ul className="suguba-legend">{parts.map((r,i)=><li key={r.status}><i style={{background:statusColors[i%statusColors.length]}}/><span>{statusNames[r.status]??r.status}</span><strong>{total?Math.round(r.count/total*100):0}%</strong></li>)}</ul></div>;
}
function MetricCard({icon,label,value,caption,tone}:{icon:string;label:string;value:string|number;caption:string;tone:string}) {
 return <article className="suguba-metric-card"><span className={`suguba-metric-icon ${tone}`}>{icon}</span><div className="suguba-metric-copy"><span>{label}</span><strong>{value}</strong><small>{caption}</small></div></article>;
}
export default function AnalyticsDashboard({user,profile,refresh}:{user:AuthUser;profile:AuthProfileResponse|null;refresh:number}) {
 const ownerShops=profile?.accessibleShops.filter(s=>s.isOwner)??[];
 const [shopId,setShopId]=useState(ownerShops[0]?.shopId??'');
 const [days,setDays]=useState(7);
 const [data,setData]=useState<Report|null>(null);
 const [error,setError]=useState('');
 const [loading,setLoading]=useState(false);
 const [exporting,setExporting]=useState(false);
 const [requestVersion,setRequestVersion]=useState(0);\n const [lastUpdated,setLastUpdated]=useState<Date|null>(null);
 const path=user.role==='ADMIN'?'/analytics/admin':shopId?`/analytics/shops/${shopId}`:'';
 useEffect(()=>{const shops=profile?.accessibleShops.filter(s=>s.isOwner)??[];setShopId(current=>shops.some(s=>s.shopId===current)?current:shops[0]?.shopId??'');},[profile]);
 useEffect(()=>{if(!path)return;const controller=new AbortController();setLoading(true);setError('');apiRequest<Report>(`${path}?days=${days}`,{signal:controller.signal}).then(result=>{setData(result);setLastUpdated(new Date());}).catch((err:unknown)=>{if(!controller.signal.aborted)setError(err instanceof Error?err.message:'Statistiques indisponibles.');}).finally(()=>{if(!controller.signal.aborted)setLoading(false);});return()=>controller.abort();},[path,days,refresh,requestVersion]);
 useEffect(()=>{
  if(!path)return;
  const timer=window.setInterval(()=>{
   if(document.visibilityState==='visible')setRequestVersion(value=>value+1);
  },60000);
  const onFocus=()=>{if(document.visibilityState==='visible')setRequestVersion(value=>value+1);};
  window.addEventListener('focus',onFocus);
  return()=>{window.clearInterval(timer);window.removeEventListener('focus',onFocus);};
 },[path]);
 const dateLabel=useMemo(()=>{const end=new Date(),start=new Date();start.setDate(end.getDate()-days+1);return `Du ${start.toLocaleDateString('fr-FR',{day:'2-digit',month:'short'})} au ${end.toLocaleDateString('fr-FR',{day:'2-digit',month:'short',year:'numeric'})}`;},[days]);
 const download=async()=>{setExporting(true);setError('');try{const token=localStorage.getItem('suguba-admin-token');if(!token)throw new Error('Session expirée. Reconnectez-vous.');const response=await fetch(`${API_BASE}/orders/export${user.role==='ADMIN'?'':`?shopId=${encodeURIComponent(shopId)}`}`,{headers:{Authorization:`Bearer ${token}`}});if(!response.ok)throw new Error(`Export impossible (HTTP ${response.status}).`);const url=URL.createObjectURL(await response.blob());const link=document.createElement('a');link.href=url;link.download='commandes-suguba.csv';link.click();URL.revokeObjectURL(url);}catch(err){setError(err instanceof Error?err.message:'Export impossible.');}finally{setExporting(false);}};
 if(!path)return <section className="panel content-panel"><p>Les statistiques de boutique sont réservées à son propriétaire.</p></section>;
 return <div className="suguba-dashboard">
  <div className="suguba-dashboard-heading"><div><p className="suguba-eyebrow">Votre plateforme en un coup d’œil</p><h2>👋 Bonjour, {user.name.split(' ')[0]} !</h2><p>Voici un aperçu de l’activité sur SuguBa aujourd’hui.</p></div><div className="suguba-dashboard-tools"><span className="suguba-date-label">▦ {dateLabel}{lastUpdated&&<small className="suguba-last-updated"> · Mis à jour à {lastUpdated.toLocaleTimeString("fr-FR",{hour:"2-digit",minute:"2-digit"})}</small>}</span><select aria-label="Période des statistiques" value={days} onChange={e=>setDays(Number(e.target.value))}><option value={7}>7 jours</option><option value={30}>30 jours</option><option value={90}>90 jours</option></select><button className="suguba-export-btn" onClick={()=>void download()} disabled={exporting}>{exporting?'Export…':'↓ Exporter'}</button></div></div>
  {user.role!=='ADMIN'&&<label className="suguba-shop-select">Boutique <select value={shopId} onChange={e=>setShopId(e.target.value)}>{ownerShops.map(s=><option key={s.shopId} value={s.shopId}>{s.shopName}</option>)}</select></label>}
  {error&&<div className="error-box" role="alert">{error}</div>}{loading&&<div className="suguba-loading">Actualisation des indicateurs…</div>}
  {data&&<>
   <section className="suguba-metrics-grid">
    <MetricCard icon="🛒" label="Commandes créées" value={data.summary.orders.toLocaleString('fr-FR')} caption={`${data.summary.salesOrders} confirmées ou suivantes`} tone="violet"/>
    <MetricCard icon="💰" label="Volume confirmé" value={money(data.summary.salesVolume)} caption="Commandes confirmées, en livraison et livrées" tone="blue"/>
    <MetricCard icon="🏪" label="Boutiques actives" value={data.summary.activeShops??'—'} caption={`${data.summary.products} produits au catalogue`} tone="green"/>
    <MetricCard icon="👥" label="Utilisateurs" value={data.summary.users??'—'} caption="Comptes enregistrés sur la plateforme" tone="orange"/>
   </section>
   <section className="suguba-dashboard-grid"><article className="suguba-dashboard-card suguba-orders-chart"><div className="suguba-card-heading"><div><h3>▥ Évolution des commandes</h3><p>Nombre de commandes par jour</p></div><span className="suguba-chart-period">{days} jours</span></div><LineChart daily={data.daily}/></article>
    <article className="suguba-dashboard-card"><div className="suguba-card-heading"><div><h3>◉ Statuts des commandes</h3><p>Répartition sur la période</p></div></div><StatusDonut rows={data.status}/></article>
    <article className="suguba-dashboard-card"><div className="suguba-card-heading"><div><h3>🏆 Produits les plus commandés</h3><p>Classement selon les quantités</p></div></div>{data.topProducts.length?<div className="suguba-ranked-list">{data.topProducts.slice(0,6).map((p,i)=><div className="suguba-ranked-item" key={p.id}><span>{i+1}</span><div><strong>{p.name}</strong><small>{p.quantity} unité(s)</small><div className="suguba-rank-track"><i style={{width:`${100*p.quantity/Math.max(1,...data.topProducts.map(x=>x.quantity))}%`}}/></div></div><b>{money(p.volume)}</b></div>)}</div>:<p className="suguba-empty">Aucun produit commandé sur cette période.</p>}</article>
    <article className="suguba-dashboard-card"><div className="suguba-card-heading"><div><h3>▣ Modes de paiement</h3><p>Méthodes choisies par les clients</p></div></div>{data.payments.length?<div className="suguba-payment-list">{data.payments.map(p=><div key={p.method}><span className="suguba-payment-symbol">{p.method==='MOBILE_MONEY'?'📱':'💵'}</span><div><strong>{paymentNames[p.method]??p.method}</strong><small>{p.count} commande(s)</small></div><b>{money(p.volume)}</b></div>)}</div>:<p className="suguba-empty">Aucune donnée de paiement disponible.</p>}</article>
   </section>
   <section className="suguba-recent-grid">
    <article className="suguba-dashboard-card suguba-recent-orders">
     <div className="suguba-card-heading"><div><h3>▣ Commandes récentes</h3><p>Les six dernières commandes enregistrées</p></div><span className="suguba-chart-period">6 dernières</span></div>
     {data.recentOrders.length?<div className="suguba-recent-table-wrap"><table className="suguba-recent-table"><thead><tr><th>#Commande</th><th>Client</th><th>Boutique</th><th>Montant</th><th>Statut</th><th>Date</th></tr></thead><tbody>{data.recentOrders.map(order=><tr key={order.id}><td>#{order.id.slice(0,8).toUpperCase()}</td><td>{order.customer.name}</td><td>{order.shop.name}</td><td>{money(order.totalAmount)}</td><td><span className={`suguba-order-status status-${order.status.toLowerCase()}`}>{orderStatusNames[order.status]??order.status}</span></td><td>{new Date(order.createdAt).toLocaleString('fr-FR',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'})}</td></tr>)}</tbody></table></div>:<p className="suguba-empty">Aucune commande récente.</p>}
    </article>
    <article className="suguba-dashboard-card suguba-recent-activity">
     <div className="suguba-card-heading"><div><h3>◷ Activité récente</h3><p>Dernières actions tracées sur les commandes</p></div></div>
     {data.recentActivity.length?<ol className="suguba-activity-timeline">{data.recentActivity.map(event=><li key={event.id}><span className="suguba-activity-dot"/><div><strong>{activityNames[event.action]??event.action.replace(/_/g,' ')}</strong><p>Commande #{event.order.id.slice(0,8).toUpperCase()} · {event.order.customer.name}</p>{event.fromStatus&&event.toStatus&&<small>{orderStatusNames[event.fromStatus]??event.fromStatus} → {orderStatusNames[event.toStatus]??event.toStatus}</small>}{event.reason&&<small>{event.reason}</small>}<time>{event.actor.name} · {new Date(event.createdAt).toLocaleString('fr-FR',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'})}</time></div></li>)}</ol>:<p className="suguba-empty">Aucune action récente n’est enregistrée dans le journal des commandes.</p>}
    </article>
   </section>
   <p className="suguba-data-note">Données issues du backend. Le volume confirmé représente les commandes confirmées, en livraison et livrées ; il ne constitue pas nécessairement le montant effectivement encaissé.</p>
  </>}
 </div>;
}
