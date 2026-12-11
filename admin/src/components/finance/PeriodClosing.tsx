import { useCallback,useEffect,useMemo,useState } from 'react';
import { financeApi } from '../../services/finance.api';
import type { FinancePeriod,FinancePeriodChecklist } from '../../types/finance.types';
import ClosingChecklist from './ClosingChecklist';
import ClosingApproval from './ClosingApproval';
const money=new Intl.NumberFormat('fr-FR',{style:'currency',currency:'XOF',maximumFractionDigits:0});
const statusLabel:Record<string,string>={OPEN:'À contrôler',READY:'Prête pour approbation',APPROVED:'Approuvée',LOCKED:'Verrouillée'};
function currentMonth(){const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`;}
export default function PeriodClosing(){
 const [periods,setPeriods]=useState<FinancePeriod[]>([]),[selected,setSelected]=useState(''),[report,setReport]=useState<FinancePeriodChecklist|null>(null);
 const [month,setMonth]=useState(currentMonth()),[loading,setLoading]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const active=useMemo(()=>periods.find(p=>p.id===selected)??null,[periods,selected]);
 const refresh=useCallback(async(id?:string)=>{setLoading(true);setError('');try{const rows=await financeApi.financePeriods();setPeriods(rows);const next=id??selected??rows[0]?.id??'';setSelected(next);if(next){const found=await financeApi.financePeriodChecklist(next);setReport(found);}else setReport(null);}catch(e){setError(e instanceof Error?e.message:'Chargement des périodes impossible.');}finally{setLoading(false);}},[selected]);
 useEffect(()=>{void refresh();},[]);
 async function run(action:'create'|'prepare'|'approve'|'lock'){
  setLoading(true);setError('');setNotice('');
  try{
   if(action==='create'){const p=await financeApi.createFinancePeriod(month);await refresh(p.id);setNotice('Période créée. Les contrôles peuvent être lancés.');}
   else if(active){const p=action==='prepare'?await financeApi.prepareFinancePeriod(active.id):action==='approve'?await financeApi.approveFinancePeriod(active.id):await financeApi.lockFinancePeriod(active.id);await refresh(p.id);setNotice(action==='lock'?'Période verrouillée. Les écritures de cette période sont désormais protégées.':'Opération enregistrée.');}
  }catch(e){setError(e instanceof Error?e.message:'Opération impossible.');}finally{setLoading(false);}
 }
 async function choose(id:string){setSelected(id);setError('');try{setReport(await financeApi.financePeriodChecklist(id));}catch(e){setError(e instanceof Error?e.message:'Checklist indisponible.');}}
 return <section className="finance-section period-closing">
  <div className="expenses-heading"><div><h3>Clôture comptable</h3><p className="muted">Préparation, contrôle indépendant, approbation et verrouillage des écritures.</p></div><button className="secondary-btn" type="button" disabled={loading} onClick={()=>void refresh()}>{loading?'Actualisation…':'Actualiser'}</button></div>
  <div className="period-create"><label>Mois à clôturer<input type="month" value={month} onChange={e=>setMonth(e.target.value)}/></label><button className="primary-btn" type="button" disabled={loading||!month} onClick={()=>void run('create')}>Créer la période</button></div>
  {error&&<div className="error-box" role="alert">{error}</div>}{notice&&<p className="success-message" role="status">{notice}</p>}
  {!periods.length?<p className="muted">Aucune période comptable créée.</p>:<div className="period-layout">
   <aside className="period-list"><h4>Périodes</h4>{periods.map(p=><button type="button" key={p.id} className={p.id===selected?'selected':''} onClick={()=>void choose(p.id)}><strong>{p.periodKey}</strong><span>{statusLabel[p.status]}</span></button>)}</aside>
   <div className="period-content">{active&&<><div className="period-heading"><div><h4>{active.periodKey}</h4><span className="expense-status">{statusLabel[active.status]}</span></div><div className="period-actions">
    {active.status==='OPEN'&&<button className="primary-btn" disabled={loading||!report?.canPrepare} onClick={()=>void run('prepare')}>Préparer la clôture</button>}
    {active.status==='READY'&&<button className="primary-btn" disabled={loading} onClick={()=>void run('approve')}>Approuver (2e contrôle)</button>}
    {active.status==='APPROVED'&&<button className="danger-btn" disabled={loading} onClick={()=>void run('lock')}>Verrouiller définitivement</button>}
   </div></div>
   {report&&<><ClosingChecklist report={report}/><div className="period-totals"><article><span>Total débit</span><strong>{money.format(report.totals.debit)}</strong></article><article><span>Total crédit</span><strong>{money.format(report.totals.credit)}</strong></article><article><span>Écritures</span><strong>{report.totals.entries}</strong></article><article><span>Journaux</span><strong>{report.totals.journals}</strong></article></div></>}
   <ClosingApproval period={active}/>
   <p className="muted period-footnote">Créée par {active.createdBy.name}{active.approvedBy? ` · approuvée par ${active.approvedBy.name}`:''}{active.lockedBy? ` · verrouillée par ${active.lockedBy.name}`:''}</p>
   </>}</div>
  </div>}
 </section>;
}