import { useState, type FormEvent } from 'react';
import type { CreateExpenseInput, ExpenseCategory } from '../../types/finance.types';

const categories:Array<{value:ExpenseCategory;label:string}>=[
 {value:'OPERATIONS',label:'Fonctionnement'},{value:'TRANSPORT',label:'Transport'},{value:'EQUIPMENT',label:'Équipement'},
 {value:'MARKETING',label:'Marketing'},{value:'SALARIES',label:'Salaires'},{value:'UTILITIES',label:'Eau et électricité'},
 {value:'RENT',label:'Loyer'},{value:'MAINTENANCE',label:'Maintenance'},{value:'OTHER',label:'Autre'},
];
export default function ExpenseForm({onCancel,onSubmit,loading}:{onCancel:()=>void;onSubmit:(input:CreateExpenseInput,files:File[])=>void;loading:boolean}){
 const [title,setTitle]=useState(''),[description,setDescription]=useState(''),[category,setCategory]=useState<ExpenseCategory>('OPERATIONS');
 const [amount,setAmount]=useState(''),[vendor,setVendor]=useState(''),[reference,setReference]=useState('');
 const [expenseDate,setExpenseDate]=useState(new Date().toISOString().slice(0,10)),[files,setFiles]=useState<File[]>([]);
 const submit=(event:FormEvent)=>{event.preventDefault();onSubmit({title,description,category,amount:Number(amount),vendor,reference,expenseDate:new Date(`${expenseDate}T12:00:00`).toISOString()},files);};
 return <form className="expense-form" onSubmit={submit}>
  <label>Libellé<input required minLength={3} maxLength={160} value={title} onChange={e=>setTitle(e.target.value)} placeholder="Ex. Achat de fournitures"/></label>
  <div className="expense-form-grid"><label>Catégorie<select value={category} onChange={e=>setCategory(e.target.value as ExpenseCategory)}>{categories.map(x=><option key={x.value} value={x.value}>{x.label}</option>)}</select></label>
   <label>Montant (FCFA)<input required type="number" min="1" step="1" value={amount} onChange={e=>setAmount(e.target.value)} placeholder="Ex. 25000"/></label>
   <label>Date de dépense<input required type="date" value={expenseDate} onChange={e=>setExpenseDate(e.target.value)}/></label>
   <label>Fournisseur / bénéficiaire<input maxLength={160} value={vendor} onChange={e=>setVendor(e.target.value)} placeholder="Nom du fournisseur"/></label>
   <label>Référence facture<input maxLength={120} value={reference} onChange={e=>setReference(e.target.value)} placeholder="N° facture ou reçu"/></label>
  </div>
  <label>Description<textarea rows={3} maxLength={3000} value={description} onChange={e=>setDescription(e.target.value)} placeholder="Détail et justification de la dépense"/></label>
  <label>Justificatifs (PDF, JPG, PNG — 8 Mo max par fichier)<input type="file" accept="application/pdf,image/jpeg,image/png" multiple onChange={e=>setFiles(Array.from(e.target.files??[]))}/></label>
  {files.length>0&&<p className="muted">{files.length} fichier(s) sélectionné(s) : {files.map(f=>f.name).join(', ')}</p>}
  <div className="expense-actions"><button type="button" className="ghost-btn" onClick={onCancel} disabled={loading}>Annuler</button><button type="submit" className="primary-btn" disabled={loading}>{loading?'Enregistrement…':'Créer le brouillon'}</button></div>
  <p className="finance-note">La dépense sera créée en brouillon. Vous pourrez ensuite la soumettre à un autre administrateur pour approbation.</p>
 </form>;
}
