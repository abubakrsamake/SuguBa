import type { FinanceSummary } from '../../types/finance.types';
const money = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'XOF', maximumFractionDigits: 0 });
const value = (v: number | string) => money.format(Number(v || 0));
export default function FinanceKpiCards({ data }: { data: FinanceSummary }) {
  const cards = [
    ['Commissions plateforme acquises · période', data.earnedPlatformCommission, 'Compte PLATFORM_EARNED'],
    ['Crédits en séquestre · période', data.platformEscrow, 'Compte PLATFORM_PENDING'],
    ['Solde commerçants en attente · actuel', data.merchantPending, 'Portefeuilles commerçants'],
    ['Solde commerçants disponible · actuel', data.merchantAvailable, 'Avant reversement'],
  ];
  return <div className="finance-cards">{cards.map(([label, amount, note]) => <article className="finance-card" key={String(label)}><span>{label}</span><strong>{value(amount as number | string)}</strong><small>{note}</small></article>)}</div>;
}
