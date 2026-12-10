import { useState } from 'react';
import type { Expense, ExpenseAction, ExpensePaymentMethod } from '../../types/finance.types';
const titles:Record<ExpenseAction,string>={SUBMIT:'Soumettre la dépense',APPROVE:'Approuver la dépense',REJECT:'Rejeter la dépense',PAY:'Enregistrer le paiement'};
export default function ExpenseApprovalDialog({expense,action,onCancel,onConfirm,loading}:{expense:Expense|null;action:ExpenseAction|null;onCancel:()=>void;onConfirm:(data:{comment?:string;reason?:string;method?:ExpensePaymentMethod;paymentReference?:string})=>void;loading:boolean}){
 const [comment,setComment]=useState(''),[method,setMethod]=useState<ExpensePaymentMethod>('BANK_TRANSFER'),[reference,setReference]=useState('');
 if(!expense||!action)return null;
 return <div className="expense-modal-backdrop" role="presentation"><section className="expense-modal" role="dialog" aria-modal="true" aria-labelledby="expense-dialog-title">
 <h3 id="expense-dialog-title">{titles[action]}</h3><p><strong>{expense.title}</strong> · {new Intl.NumberFormat('fr-FR',{style:'currency',currency:'XOF',maximumFractionDigits:0}).format(Number(expense.amount))}</p>
 {action==='APPROVE'&&<label>Commentaire (facultatif)<textarea rows={3} value={comment} onChange={e=>setComment(e.target.value)} maxLength={1000}/></label>}
 {action==='REJECT'&&<label>Motif du rejet<textarea required rows={3} value={comment} onChange={e=>setComment(e.target.value)} maxLength={1000}/></label>}
 {action==='PAY'&&<><label>Moyen de paiement<select value={method} onChange={e=>setMethod(e.target.value as ExpensePaymentMethod)}><option value="BANK_TRANSFER">Virement bancaire</option><option value="MOBILE_MONEY">Mobile Money</option><option value="CASH">Espèces</option><option value="CARD">Carte</option></select></label><label>Référence de paiement<input required value={reference} onChange={e=>setReference(e.target.value)} maxLength={160}/></label></>}
 {action==='SUBMIT'&&<p className="finance-note">La dépense sera envoyée dans la file d’approbation. Son créateur ne pourra pas l’approuver.</p>}
 <div className="expense-actions"><button className="ghost-btn" onClick={onCancel} disabled={loading}>Annuler</button><button className="primary-btn" disabled={loading||(action==='REJECT'&&comment.trim().length<3)||(action==='PAY'&&reference.trim().length<2)} onClick={()=>onConfirm(action==='APPROVE'?{comment}:action==='REJECT'?{reason:comment}:action==='PAY'?{method,paymentReference:reference}:{})}>{loading?'Traitement…':'Confirmer'}</button></div>
 </section></div>;
}
