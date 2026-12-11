export default function FinancePeriodFilter({ value, onChange }: { value: number; onChange: (value:number)=>void }) {
  return <label className="finance-period">Période des paiements <select value={value} onChange={e=>onChange(Number(e.target.value))}><option value={7}>7 jours</option><option value={30}>30 jours</option><option value={90}>90 jours</option><option value={365}>12 mois</option></select></label>;
}
