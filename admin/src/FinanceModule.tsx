import { useCallback, useEffect, useState } from 'react';
import { apiRequest } from './api';

type ProviderVolume = {
  provider: string;
  _sum: { amount: number | string | null };
  _count: { _all: number };
};

type FinanceSummary = {
  earnedPlatformCommission: number | string;
  platformEscrow: number | string;
  merchantPending: number | string;
  merchantAvailable: number | string;
  providerVolumes: ProviderVolume[];
};

const money = new Intl.NumberFormat('fr-FR', {
  style: 'currency',
  currency: 'XOF',
  maximumFractionDigits: 0,
});

function amount(value: number | string | null | undefined) {
  const parsed = Number(value ?? 0);
  return Number.isFinite(parsed) ? money.format(parsed) : '—';
}

const providerNames: Record<string, string> = {
  ORANGE_MONEY: 'Orange Money',
  MOOV_MONEY: 'Moov Money',
  WAVE: 'Wave',
};

export default function FinanceModule() {
  const [summary, setSummary] = useState<FinanceSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const result = await apiRequest<FinanceSummary>('/admin/finance/summary');
      setSummary(result);
    } catch (reason) {
      setSummary(null);
      setError(reason instanceof Error ? reason.message : 'Chargement des données financières impossible.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  return (
    <section className="panel content-panel finance-module">
      <div className="panel-heading">
        <div>
          <span className="eyebrow">Pilotage financier</span>
          <h2>Finances</h2>
          <p className="muted">Soldes comptables agrégés et paiements Mobile Money confirmés.</p>
        </div>
        <button className="secondary-btn" type="button" onClick={() => void load()} disabled={loading}>
          {loading ? 'Actualisation…' : 'Actualiser'}
        </button>
      </div>

      {error && <div className="error-box" role="alert">{error}</div>}
      {loading && !summary ? <p className="muted">Chargement des données financières…</p> : null}
      {!loading && !summary && !error ? <p className="muted">Aucune donnée financière disponible.</p> : null}

      {summary && (
        <>
          <div className="finance-cards">
            <article className="finance-card">
              <span>Commissions plateforme acquises</span>
              <strong>{amount(summary.earnedPlatformCommission)}</strong>
              <small>Crédits du compte PLATFORM_EARNED</small>
            </article>
            <article className="finance-card">
              <span>Commissions en séquestre</span>
              <strong>{amount(summary.platformEscrow)}</strong>
              <small>Crédits du compte PLATFORM_PENDING</small>
            </article>
            <article className="finance-card">
              <span>Solde commerçants en attente</span>
              <strong>{amount(summary.merchantPending)}</strong>
              <small>Portefeuilles commerçants</small>
            </article>
            <article className="finance-card">
              <span>Solde commerçants disponible</span>
              <strong>{amount(summary.merchantAvailable)}</strong>
              <small>Montants disponibles avant reversement</small>
            </article>
          </div>

          <div className="finance-section">
            <h3>Paiements confirmés par opérateur</h3>
            {summary.providerVolumes.length === 0 ? (
              <p className="muted">Aucun paiement confirmé enregistré.</p>
            ) : (
              <div className="table-wrap">
                <table className="data-table">
                  <thead><tr><th>Opérateur</th><th>Volume confirmé</th><th>Transactions</th></tr></thead>
                  <tbody>
                    {summary.providerVolumes.map((item) => (
                      <tr key={item.provider}>
                        <td>{providerNames[item.provider] ?? item.provider}</td>
                        <td>{amount(item._sum.amount)}</td>
                        <td>{item._count._all}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
          <p className="finance-note">
            Vue de synthèse en lecture seule. Aucun paiement, remboursement ou reversement n’est déclenché depuis cet écran.
            Les soldes et volumes reflètent les agrégats fournis par le backend.
          </p>
        </>
      )}
    </section>
  );
}
