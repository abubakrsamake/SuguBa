import { useEffect, useState } from 'react';
import { financeApi } from '../../services/finance.api';
import type { AdminPayout, AdminPayoutPage } from '../../types/finance.types';

const money=new Intl.NumberFormat('fr-FR',{style:'currency',currency:'XOF',maximumFractionDigits:0});
const labels:Record<string,string>={REQUESTED:'En attente de traitement',PROCESSING:'En cours',SUCCEEDED:'Payé',FAILED:'Échoué',CANCELLED:'Annulé'};
const filters=[{value:'',label:'Tous les statuts'},{value:'REQUESTED',label:'En attente'},{value:'PROCESSING',label:'En cours'},{value:'SUCCEEDED',label:'Payés'},{value:'FAILED',label:'Échoués'},{value:'CANCELLED',label:'Annulés'}];
function PayoutReconciliation({payout,onSaved}:{payout:AdminPayout;onSaved:()=>void}){
 const [open,setOpen]=useState(false),[reference,setReference]=useState(payout.providerReference??''),[amount,setAmount]=useState(String(Number(payout.amount))),[providerStatus,setProviderStatus]=useState<'CONFIRMED_PAID'|'PENDING'|'NOT_FOUND'>('CONFIRMED_PAID'),[statementDate,setStatementDate]=useState(new Date().toISOString().slice(0,16)),[notes,setNotes]=useState(''),[saving,setSaving]=useState(false),[message,setMessage]=useState('');
 const submit=async(e:React.FormEvent)=>{e.preventDefault();setSaving(true);setMessage('');try{const result=await financeApi.reconcilePayout(payout.id,{providerReference:reference,reportedAmount:Number(amount),providerStatus,statementDate:new Date(statementDate).toISOString(),notes:notes||undefined});setMessage('Rapprochement enregistré : '+result.reconciliationStatus+'. Statut financier inchangé.');onSaved();}catch(error){setMessage(error instanceof Error?error.message:'Enregistrement impossible.');}finally{setSaving(false);}};
 return <div className="payout-reconciliation"><button className="secondary-btn" type="button" onClick={()=>setOpen(v=>!v)}>{open?'Fermer':'Rapprocher'}</button>{open&&<form onSubmit={submit} className="finance-inline-form">
  <label>Référence du relevé opérateur<input required minLength={3} value={reference} onChange={e=>setReference(e.target.value)}/></label>
  <label>Montant relevé (FCFA)<input required type="number" min="0" step="1" value={amount} onChange={e=>setAmount(e.target.value)}/></label>
  <label>Statut sur le relevé<select value={providerStatus} onChange={e=>setProviderStatus(e.target.value as typeof providerStatus)}><option value="CONFIRMED_PAID">Paiement confirmé sur relevé</option><option value="PENDING">En attente</option><option value="NOT_FOUND">Introuvable sur le relevé</option></select></label>
  <label>Date du relevé<input required type="datetime-local" value={statementDate} onChange={e=>setStatementDate(e.target.value)}/></label>
  <label>Commentaire (facultatif)<input value={notes} onChange={e=>setNotes(e.target.value)}/></label>
  <button className="primary-btn" disabled={saving||!reference.trim()||!Number.isSafeInteger(Number(amount))}>{saving?'Enregistrement…':'Enregistrer le rapprochement'}</button>
  {message&&<small role="status">{message}</small>}
 </form>}</div>;
}

export default function PayoutsManagement(){
 const [data,setData]=useState<AdminPayoutPage|null>(null),[status,setStatus]=useState(''),[page,setPage]=useState(1),[loading,setLoading]=useState(false),[error,setError]=useState('');
 const load=async()=>{setLoading(true);setError('');try{setData(await financeApi.payouts(page,50,status));}catch(e){setError(e instanceof Error?e.message:'Chargement des reversements impossible.');}finally{setLoading(false);}};
 useEffect(()=>{void load();},[page,status]);
 return <section className="finance-section">
  <div className="panel-heading"><div><h3>Suivi des reversements</h3><p className="muted">Suivi des montants réservés, en cours, payés et échoués. Les reversements échoués sont réintégrés au solde disponible par le traitement métier.</p></div><button className="secondary-btn" type="button" onClick={()=>void load()} disabled={loading}>{loading?'Actualisation…':'Actualiser'}</button></div>
  {data&&<div className="finance-kpi-grid">
   <article className="finance-kpi"><span>Solde disponible des boutiques</span><strong>{money.format(data.summary.walletAvailable)}</strong><small>Montant mobilisable pour de futurs reversements</small></article>
   <article className="finance-kpi"><span>Solde des ventes en attente</span><strong>{money.format(data.summary.walletPending)}</strong><small>Montant pas encore libéré</small></article>
   {filters.slice(1).map(f=>{const item=data.summary[f.value as keyof typeof data.summary] as {amount:number;count:number};return <article className="finance-kpi" key={f.value}><span>{f.label}</span><strong>{money.format(item.amount)}</strong><small>{item.count} opération(s)</small></article>;})}
  </div>}
  <div className="finance-filters"><label htmlFor="payout-status">Filtrer par statut</label><select id="payout-status" value={status} onChange={e=>{setPage(1);setStatus(e.target.value);}}>{filters.map(f=><option key={f.value} value={f.value}>{f.label}</option>)}</select></div>
  {error&&<p className="error-box" role="alert">{error}</p>}
  {loading&&!data?<p className="muted">Chargement…</p>:!data?.items.length?<p className="muted">Aucun reversement pour ce filtre.</p>:<div className="table-wrap"><table className="data-table"><thead><tr><th>Boutique</th><th>Montant</th><th>Statut</th><th>Mode / opérateur</th><th>Destination</th><th>Demandé le</th><th>Traité le</th><th>Référence</th><th>Rapprochement</th></tr></thead><tbody>{data.items.map(p=><tr key={p.id}><td>{p.shop.name}</td><td>{money.format(Number(p.amount))}</td><td><span className={`status-badge status-${p.status.toLowerCase()}`}>{labels[p.status]??p.status}</span>{p.failureReason&&<small className="error-text">{p.failureReason}</small>}</td><td>{p.mode} · {p.provider??'—'}</td><td>{p.destinationPhone}</td><td>{new Date(p.createdAt).toLocaleString('fr-FR')}</td><td>{p.processedAt?new Date(p.processedAt).toLocaleString('fr-FR'):'—'}</td><td>{p.providerReference??'—'}</td><td><PayoutReconciliation payout={p} onSaved={()=>void load()}/></td></tr>)}</tbody></table></div>}
  {data&&<div className="finance-pagination"><span>{data.pagination.total} reversement(s) · page {data.pagination.page}/{Math.max(1,data.pagination.totalPages)}</span><button className="secondary-btn" type="button" disabled={page<=1||loading} onClick={()=>setPage(x=>x-1)}>Précédent</button><button className="secondary-btn" type="button" disabled={page>=data.pagination.totalPages||loading} onClick={()=>setPage(x=>x+1)}>Suivant</button></div>}
  {data?.items.some(p=>p.audits.length>0)&&<><h4>Historique de traçabilité des opérations affichées</h4>{data.items.flatMap(p=>p.audits.map(a=>({...a,payoutId:p.id,shop:p.shop.name,amount:p.amount}))).sort((a,b)=>Date.parse(b.createdAt)-Date.parse(a.createdAt)).map(a=><article className="finance-audit" key={a.id}><strong>{a.action}</strong><span>{a.shop} · {money.format(Number(a.amount))} · {a.actor.name}</span><p>{a.reason}</p><small>{new Date(a.createdAt).toLocaleString('fr-FR')}</small></article>)}</>}
 </section>;
}
