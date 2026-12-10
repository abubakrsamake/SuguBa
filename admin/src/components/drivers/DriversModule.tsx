import { useCallback, useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { apiRequest } from '../../services/api';
type Driver = {
  id: string; name: string; phone: string | null; email?: string | null; username?: string | null;
  status: string; driverAvailable: boolean; driverLastLatitude: number | null;
  driverLastLongitude: number | null; driverLocationUpdatedAt: string | null;
  createdAt: string; updatedAt: string;
  _count?: { assignedDeliveries: number };
  assignedDeliveries?: Array<{ id: string; status: string; createdAt: string; deliveredAt: string | null; shop: { name: string } }>;
  driverAudits?: Array<{ id: string; action: string; details: unknown; createdAt: string; actor: { id: string; name: string } }>;
};
type PaginatedDrivers = { items: Driver[]; total: number; page: number; limit: number };

type Props = { search: string; canManageAvailability: boolean };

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

export default function DriversModule({ search, canManageAvailability }: Props) {
  const [drivers, setDrivers] = useState<Driver[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState('');
  const [selected, setSelected] = useState<Driver | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const loadDrivers = useCallback(async () => {
    setLoading(true);
    setError('');
    const params = new URLSearchParams({ page: String(page), limit: '20' });
    if (status) params.set('status', status);
    if (search.trim()) params.set('q', search.trim());
    try {
      const result = await apiRequest<PaginatedDrivers>(`/drivers?${params.toString()}`);
      setDrivers(result.items);
      setTotal(result.total);
      setSelected((current) => {
        if (!current) return current;
        const refreshed = result.items.find((item) => item.id === current.id);
        return refreshed ? { ...current, ...refreshed } : current;
      });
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

  const openDetails = async (driver: Driver) => {
    setSelected(driver);
    try {
      const detail = await apiRequest<Driver>(`/drivers/${driver.id}`);
      setSelected(detail);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Détails indisponibles.');
    }
  };

  const changeDriverStatus = async () => {
    if (!selected) return;
    const status = selected.status === 'SUSPENDED' ? 'ACTIVE' : 'SUSPENDED';
    const reason = window.prompt(
      status === 'SUSPENDED' ? 'Motif obligatoire de suspension :' : 'Motif obligatoire de réactivation :',
    )?.trim();
    if (!reason) return;
    if (reason.length < 5) {
      setError('Le motif doit contenir au moins 5 caractères.');
      return;
    }
    try {
      await apiRequest(`/drivers/${selected.id}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status, reason }),
      });
      await openDetails(selected);
      await loadDrivers();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Modification du statut impossible.');
    }
  };

  const overrideAvailability = async () => {
    if (!selected) return;
    const available = !selected.driverAvailable;
    const reason = window.prompt(
      available ? 'Motif de la remise en disponibilité :' : 'Motif de la mise en indisponibilité :',
    )?.trim();
    if (!reason) return;
    if (reason.length < 5) {
      setError('Le motif doit contenir au moins 5 caractères.');
      return;
    }
    try {
      await apiRequest(`/drivers/${selected.id}/availability`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ available, reason }),
      });
      await openDetails(selected);
      await loadDrivers();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Modification de disponibilité impossible.');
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
          columns={['Livreur', 'Téléphone', 'Compte', 'Disponibilité', 'Inscription', 'Actions']}
          empty={loading ? 'Chargement…' : 'Aucun livreur trouvé.'}
          rows={drivers.map((driver) => [
            <EntityTitle key="driver" title={driver.name} subtitle={driver.username || driver.id.slice(0, 8)} />,
            driver.phone || '—',
            <Status key="status" active={driver.status === 'ACTIVE'} label={statusLabels[driver.status] || driver.status} />,
            <Status key="availability" active={driver.driverAvailable} label={driver.driverAvailable ? 'Disponible' : 'Indisponible'} />,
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
              {canManageAvailability && (
                <button
                  className="ghost-btn"
                  onClick={() => void overrideAvailability()}
                  disabled={selected.status !== 'ACTIVE' && !selected.driverAvailable}
                >
                  {selected.driverAvailable ? 'Forcer indisponible' : 'Forcer disponible'}
                </button>
              )}
              {canManageAvailability && (
                <button
                  className="ghost-btn"
                  onClick={() => void changeDriverStatus()}
                  disabled={selected.status !== 'ACTIVE' && selected.status !== 'SUSPENDED'}
                >
                  {selected.status === 'SUSPENDED' ? 'Réactiver le compte' : 'Suspendre le compte'}
                </button>
              )}
            </div>
            <dl className="detail-grid">
              <div><dt>Identifiant</dt><dd>{selected.id}</dd></div>
              <div><dt>Téléphone</dt><dd>{selected.phone || '—'}</dd></div>
              <div><dt>E-mail</dt><dd>{selected.email || '—'}</dd></div>
              <div><dt>Nom utilisateur</dt><dd>{selected.username || '—'}</dd></div>
              <div><dt>Inscription</dt><dd>{formatDate(selected.createdAt)}</dd></div>
              <div><dt>Dernière modification</dt><dd>{formatDate(selected.updatedAt)}</dd></div>
              <div><dt>Disponibilité</dt><dd>{selected.driverAvailable ? 'Disponible' : 'Indisponible'}</dd></div>
              <div><dt>Position GPS</dt><dd>{selected.driverLastLatitude == null || selected.driverLastLongitude == null ? 'Aucune position reçue' : `${selected.driverLastLatitude.toFixed(5)}, ${selected.driverLastLongitude.toFixed(5)}`}</dd></div>
              <div><dt>Dernière position</dt><dd>{formatDate(selected.driverLocationUpdatedAt ?? undefined)}{selected.driverLocationUpdatedAt && Date.now() - new Date(selected.driverLocationUpdatedAt).getTime() > 5 * 60 * 1000 ? ' · Position ancienne' : selected.driverLocationUpdatedAt ? ' · Récente' : ''}</dd></div>
              <div><dt>Livraisons affectées</dt><dd>{selected._count?.assignedDeliveries ?? '—'}</dd></div>
            </dl>
            <div className="driver-capabilities">
              <h4>Historique des livraisons récentes</h4>
              {selected.assignedDeliveries?.length ? selected.assignedDeliveries.map((delivery) => (
                <p key={delivery.id}>Commande {delivery.id.slice(0, 8)} · {delivery.shop.name} · {delivery.status} · {formatDate(delivery.createdAt)}</p>
              )) : <p>Aucune livraison affectée enregistrée.</p>}
              <h4>Historique des actions</h4>
              {selected.driverAudits?.length ? selected.driverAudits.map((audit) => (
                <p key={audit.id}>{audit.action} · {audit.actor.name} · {formatDate(audit.createdAt)}</p>
              )) : <p>Aucune action spécifique enregistrée.</p>}
              <h4>Documents</h4><p>Le dépôt et la validation des documents nécessitent encore un stockage de fichiers sécurisé ; ils ne sont pas activés dans cette version.</p>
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
