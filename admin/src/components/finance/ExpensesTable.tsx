import type { Expense, ExpenseAction } from '../../types/finance.types';
const money=new Intl.NumberFormat('fr-FR',{style:'currency',currency:'XOF',maximumFractionDigits:0});
const statusLabels:Record<string,string>={DRAFT:'Brouillon',PENDING_APPROVAL:'À approuver',APPROVED:'Approuvée',REJECTED:'Rejetée',PAID:'Payée',CANCELLED:'Annulée'};
const categoryLabels:Record<string,string>={OPERATIONS:'Fonctionnement',TRANSPORT:'Transport',EQUIPMENT:'Équipement',MARKETING:'Marketing',SALARIES:'Salaires',UTILITIES:'Eau / électricité',RENT:'Loyer',MAINTENANCE:'Maintenance',OTHER:'Autre'};
export default function ExpensesTable({items,loading,onAction,onDetail}:{items:Expense[];loading:boolean;onAction:(item:Expense,action:ExpenseAction)=>void;onDetail:(item:Expense)=>void}){
 return <div className="table-wrap"><table className="data-table"><thead><tr><th>Dépense</th><th>Catégorie</th><th>Date</th><th>Montant</th><th>Statut</th><th>Justificatifs</th><th>Actions</th></tr></thead>
 <tbody>{loading&&!items.length?<tr><td colSpan={7}>Chargement des dépenses…</td></tr>:items.length?items.map(x=><tr key={x.id}>
 <td><strong>{x.title}</strong><small className="expense-subtitle">{x.vendor||x.createdBy.name}</small></td><td>{categoryLabels[x.category]??x.category}</td>
 <td>{new Date(x.expenseDate).toLocaleDateString('fr-FR')}</td><td>{money.format(Number(x.amount))}</td>
 <td><span className={`expense-status expense-status-${x.status.toLowerCase()}`}>{statusLabels[x.status]??x.status}</span></td>
 <td>{x.attachments.length}</td><td><div className="expense-row-actions"><button className="ghost-btn" onClick={()=>onDetail(x)}>Détails</button>
 {x.status==='DRAFT'||x.status==='REJECTED'?<button className="ghost-btn" onClick={()=>onAction(x,'SUBMIT')}>Soumettre</button>:null}
 {x.status==='PENDING_APPROVAL'?<><button className="ghost-btn" onClick={()=>onAction(x,'APPROVE')}>Approuver</button><button className="ghost-btn danger-text" onClick={()=>onAction(x,'REJECT')}>Rejeter</button></>:null}
 {x.status==='APPROVED'?<button className="primary-btn" onClick={()=>onAction(x,'PAY')}>Enregistrer paiement</button>:null}
 </div></td></tr>):<tr><td colSpan={7}>Aucune dépense pour ces filtres.</td></tr>}</tbody></table></div>;
}
