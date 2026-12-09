import { useCallback, useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { apiRequest } from './api';
import type { Paginated, User } from './types';

type Props = { search: string };

const statusLabels: Record<string, string> = {
  ACTIVE: 'Actif',
  PENDING: 'En attente',
  SUSPENDED: 'Suspendu',
  REFUSED: 'Refusé',
  DELETED: 'Supprimé',
};

function formatDate(value?: string) {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '—' : new Intl.DateTimeFormat('fr-FR', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date);
}

export default function DriversModule({ search }: Props) {
  const [drivers, setDrivers] = useState<User[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState('');
  const [selected, setSelected] = useState<User | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const loadDrivers = useCallback(async () => {
    setLoading(true);
    setError('');
    const params = new URLSearchParams({ role: 'DRIVER', page: String(page), limit: '20' });
    if (status) params.set('status', status);
    if (search.trim()) params.set('q', search.trim());
    try {
      const result = await apiRequest<Paginated<User>>(`/users?${params.toString()}`);
      setDrivers(result.items);
      setTotal(result.total);
      if (selected) {
        const refreshed = result.items.find((item) => item.id === selected.id);
        if (refreshed) setSelected(refreshed);
      }
    } catch (reason) {
      setDrivers([]);
      setTotal(0);
      setError(reason instanceof Error ? reason.message : 'Chargement des livreurs impossible.');
    } finally {
      setLoading(false);
    }
  }, [page, status, search]);

  useEffect(() => { void loadDrivers(); }, [loadDrivers]);

  useEffect(() => { setPage(1); }, [search, status]);

  const openDetails = async (driver: User) => {
    setSelected(driver);
    try {
      const detail = await apiRequest<User>(`/users/${driver.id}`);
      setSelected(detail);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Détails indisponibles.');
    }
  };

  const pageCount = Math.max(1, Math.ceil(total / 20));

  return (
    <div className="module-grid">
      <section className="panel content-panel">
        <div className="panel-header">
          <div><p className="small-label">Gestion des livreurs</p><h3>{total} livreur(s)</h3></div>
          <button className="ghost-btn" onClick={() => void loadDrivers()} disabled={loading}>
            {loading ? 'Actualisation…' : 'Actualiser'}
          </button>
        </div>
        <div className="user-filters">
          <label>Statut
            <select value={status} onChange={(event) => setStatus(event.target.value)}>
              <option value="">Tous les statuts</option>
              {Object.entries(statusLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
          <span className="filter-result">Page {page} / {pageCount}</span>
        </div>
        {error && <div className="error-box">{error}</div>}
        <DataTable
          columns={['Livreur', 'Téléphone', 'Statut', 'Inscription', 'Actions']}
          empty={loading ? 'Chargement…' : 'Aucun livreur trouvé.'}
          rows={drivers.map((driver) => [
            <EntityTitle key="driver" title={driver.name} subtitle={driver.username || driver.id.slice(0, 8)} />,
            driver.phone || '—',
            <Status key="status" active={driver.status === 'ACTIVE'} label={statusLabels[driver.status] || driver.status} />,
            formatDate(driver.createdAt),
            <button key="view" className="ghost-btn" onClick={() => void openDetails(driver)}>Consulter</button>,
          ])}
        />
        <div className="pagination-row">
          <button className="ghost-btn" disabled={page <= 1 || loading} onClick={() => setPage((value) => value - 1)}>Précédent</button>
          <span>{total} résultat(s)</span>
          <button className="ghost-btn" disabled={page >= pageCount || loading} onClick={() => setPage((value) => value + 1)}>Suivant</button>
        </div>
      </section>

      <section className="panel content-panel driver-profile-panel">
        {!selected ? (
          <div className="empty-state"><h3>Profil du livreur</h3><p>Sélectionnez un livreur pour consulter les informations de son compte.</p></div>
        ) : (
          <>
            <div className="panel-header">
              <div><p className="small-label">Fiche livreur</p><h3>{selected.name}</h3></div>
              <Status active={selected.status === 'ACTIVE'} label={statusLabels[selected.status] || selected.status} />
            </div>
            <dl className="detail-grid">
              <div><dt>Identifiant</dt><dd>{selected.id}</dd></div>
              <div><dt>Téléphone</dt><dd>{selected.phone || '—'}</dd></div>
              <div><dt>E-mail</dt><dd>{selected.email || '—'}</dd></div>
              <div><dt>Nom utilisateur</dt><dd>{selected.username || '—'}</dd></div>
              <div><dt>Inscription</dt><dd>{formatDate(selected.createdAt)}</dd></div>
              <div><dt>Dernière modification</dt><dd>{formatDate(selected.updatedAt)}</dd></div>
            </dl>
            <div className="driver-capabilities">
              <h4>Documents</h4><p>Non disponibles : aucun modèle de document livreur ni endpoint de validation dans le backend actuel.</p>
              <h4>Disponibilité</h4><p>Non disponible : le compte possède un statut général, mais aucun état « disponible / indisponible » dédié au livreur.</p>
              <h4>Position GPS</h4><p>Non disponible : aucune position GPS ni date de dernière remontée n’est enregistrée pour les livreurs.</p>
              <h4>Livraisons</h4><p>Le backend gère l’affectation des commandes, mais ne fournit pas encore de liste dédiée des livraisons par livreur dans sa fiche.</p>
            </div>
          </>
        )}
      </section>
    </div>
  );
}

function DataTable({ columns, rows, empty }: { columns: string[]; rows: ReactNode[][]; empty: string }) {
  return (
    <div className="table-wrap"><table><thead><tr>{columns.map((column) => <th key={column}>{column}</th>)}</tr></thead>
      <tbody>{rows.length ? rows.map((row, index) => <tr key={index}>{row.map((cell, cellIndex) => <td key={cellIndex}>{cell}</td>)}</tr>) : <tr><td colSpan={columns.length} className="empty-cell">{empty}</td></tr>}</tbody>
    </table></div>
  );
}

function EntityTitle({ title, subtitle }: { title: string; subtitle: string }) {
  return <div className="entity-title"><strong>{title}</strong><span>{subtitle}</span></div>;
}

function Status({ active, label }: { active: boolean; label: string }) {
  return <span className={`status-pill ${active ? 'active' : 'suspended'}`}>{label}</span>;
}
