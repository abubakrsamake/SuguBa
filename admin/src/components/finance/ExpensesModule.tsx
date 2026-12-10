import { useCallback, useEffect, useState } from 'react';
import { financeApi } from '../../services/finance.api';
import type { Expense, ExpenseAction, ExpenseCategory, ExpenseDashboard, ExpensePage, ExpenseStatus, CreateExpenseInput } from '../../types/finance.types';
import ExpenseForm from './ExpenseForm';
import ExpensesTable from './ExpensesTable';
import ExpenseApprovalDialog from './ExpenseApprovalDialog';

const statusOptions:[string,string][]=[['','Tous les statuts'],['DRAFT','Brouillon'],['PENDING_APPROVAL','À approuver'],['APPROVED','Approuvée'],['REJECTED','Rejetée'],['PAID','Payée'],['CANCELLED','Annulée']];
const money=new Intl.NumberFormat('fr-FR',{style:'currency',currency:'XOF',maximumFractionDigits:0});
export default function ExpensesModule(){
 const [data,setData]=useState<ExpensePage|null>(null),[dashboard,setDashboard]=useState<ExpenseDashboard|null>(null);
 const [status,setStatus]=useState(''),[category,setCategory]=useState(''),[search,setSearch]=useState(''),[page,setPage]=useState(1);
 const [showForm,setShowForm]=useState(false),[selected,setSelected]=useState<Expense|null>(null),[action,setAction]=useState<ExpenseAction|null>(null);
 const [detail,setDetail]=useState<Expense|null>(null),[loading,setLoading]=useState(false),[error,setError]=useState('');
 const load=useCallback(async()=>{setLoading(true);setError('');try{const [list,stats]=await Promise.all([financeApi.expenses({page,limit:20,status:status||undefined,category:category||undefined,q:search.trim()||undefined}),financeApi.expenseDashboard()]);setData(list);setDashboard(stats);}catch(e){setError(e instanceof Error?e.message:'Chargement des dépenses impossible.');}finally{setLoading(false);}},[page,status,category,search]);
 useEffect(()=>{void load();},[load]);
 const create=async(input:CreateExpenseInput,files:File[])=>{setLoading(true);setError('');try{const created=await financeApi.createExpense(input);if(files.length)await financeApi.uploadExpenseAttachments(created.id,files);setShowForm(false);await load();}catch(e){setError(e instanceof Error?e.message:'Création impossible.');}finally{setLoading(false);}};
 const confirmAction=async(payload:{comment?:string;reason?:string;method?:'CASH'|'BANK_TRANSFER'|'MOBILE_MONEY'|'CARD';paymentReference?:string})=>{
  if(!selected||!action)return;setLoading(true);setError('');
  try{if(action==='SUBMIT')await financeApi.submitExpense(selected.id);if(action==='APPROVE')await financeApi.approveExpense(selected.id,payload.comment);if(action==='REJECT')await financeApi.rejectExpense(selected.id,payload.reason??'');if(action==='PAY')await financeApi.payExpense(selected.id,payload.method??'BANK_TRANSFER',payload.paymentReference??'');setAction(null);setSelected(null);await load();}
  catch(e){setError(e instanceof Error?e.message:'Opération impossible.');}finally{setLoading(false);}
 };
 const openDetail=async(item:Expense)=>{try{setDetail(await financeApi.expense(item.id));}catch(e){setError(e instanceof Error?e.message:'Détail indisponible.');}};
 const act=(item:Expense,next:ExpenseAction)=>{setSelected(item);setAction(next);};
 const totals=dashboard?.byStatus.reduce((sum,x)=>sum+Number(x._sum.amount??0),0)??0;
 return <section className="finance-section expenses-module">
  <div className="expenses-heading"><div><h3>Dépenses de la plateforme</h3><p className="muted">Registre, justificatifs et circuit de validation à deux personnes.</p></div><button className="primary-btn" onClick={()=>setShowForm(v=>!v)}>{showForm?'Fermer':'Nouvelle dépense'}</button></div>
  {error&&<div className="error-box" role="alert">{error}</div>}
  {dashboard&&<div className="expense-kpis"><article><span>Total enregistré</span><strong>{money.format(totals)}</strong></article><article><span>En attente d’approbation</span><strong>{dashboard.pendingCount}</strong><small>{money.format(Number(dashboard.pendingAmount))}</small></article><article><span>Dépenses payées</span><strong>{dashboard.paidCount}</strong><small>{money.format(Number(dashboard.paidAmount))}</small></article></div>}
  {showForm&&<section className="expense-form-panel"><h4>Créer une dépense</h4><ExpenseForm loading={loading} onCancel={()=>setShowForm(false)} onSubmit={(input,files)=>void create(input,files)}/></section>}
  <div className="expense-filters"><input aria-label="Rechercher une dépense" placeholder="Libellé, fournisseur, référence…" value={search} onChange={e=>{setSearch(e.target.value);setPage(1);}}/><select aria-label="Filtrer par statut" value={status} onChange={e=>{setStatus(e.target.value);setPage(1);}}>{statusOptions.map(x=><option key={x[0]} value={x[0]}>{x[1]}</option>)}</select><select aria-label="Filtrer par catégorie" value={category} onChange={e=>{setCategory(e.target.value);setPage(1);}}><option value="">Toutes les catégories</option><option value="OPERATIONS">Fonctionnement</option><option value="TRANSPORT">Transport</option><option value="EQUIPMENT">Équipement</option><option value="MARKETING">Marketing</option><option value="SALARIES">Salaires</option><option value="UTILITIES">Eau et électricité</option><option value="RENT">Loyer</option><option value="MAINTENANCE">Maintenance</option><option value="OTHER">Autre</option></select><button className="ghost-btn" onClick={()=>void load()} disabled={loading}>Actualiser</button></div>
  <ExpensesTable items={data?.items??[]} loading={loading} onAction={act} onDetail={item=>void openDetail(item)}/>
  <div className="pagination-row"><button className="ghost-btn" disabled={page<=1||loading} onClick={()=>setPage(v=>v-1)}>Précédent</button><span>Page {page} / {Math.max(1,data?.pagination.totalPages??1)} · {data?.pagination.total??0} dépense(s)</span><button className="ghost-btn" disabled={page>=(data?.pagination.totalPages??1)||loading} onClick={()=>setPage(v=>v+1)}>Suivant</button></div>
  {detail&&<section className="finance-detail expense-detail"><div className="expenses-heading"><h3>{detail.title}</h3><button className="ghost-btn" onClick={()=>setDetail(null)}>Fermer</button></div><p>{detail.description||'Aucune description.'}</p><dl><dt>Créée par</dt><dd>{detail.createdBy.name}</dd><dt>Approuvée par</dt><dd>{detail.approvedBy?.name??'—'}</dd><dt>Payée par</dt><dd>{detail.paidBy?.name??'—'}</dd><dt>Référence paiement</dt><dd>{detail.paymentReference??'—'}</dd></dl><h4>Justificatifs</h4>{detail.attachments.length?detail.attachments.map(file=><button className="ghost-btn" key={file.id} onClick={()=>void financeApi.downloadExpenseAttachment(detail.id,file.id,file.originalName)}>{file.originalName} · {(file.size/1024).toFixed(0)} Ko</button>):<p className="muted">Aucun justificatif joint.</p>}<h4>Historique</h4>{detail.audits?.map(event=><article className="finance-audit" key={event.id}><strong>{event.action}</strong><span>{event.actor.name} · {new Date(event.createdAt).toLocaleString('fr-FR')}</span><p>{event.note??''}</p></article>)}</section>}
  <ExpenseApprovalDialog expense={selected} action={action} loading={loading} onCancel={()=>{setSelected(null);setAction(null);}} onConfirm={confirmAction}/>
 </section>;
}
