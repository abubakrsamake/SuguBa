import { useCallback, useEffect, useState } from 'react';
import { apiRequest, jsonOptions } from '../../services/api';
import type { AuthUser, Category, Shop } from '../../types';

type Proposal = {
  id: string;
  name: string;
  description?: string | null;
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | string;
  reviewNote?: string | null;
  shop?: { id: string; name: string };
  createdBy?: { id: string; name: string };
};
type ShopCategory = {
  id: string;
  name: string;
  slug: string;
  parentId: string | null;
  parent?: { id: string; name: string } | null;
  _count?: { children?: number; products?: number };
};

type Props = {
  user: AuthUser;
  shops: Shop[];
  initialCategories: Category[];
  selectedShopId: string;
  onShopChange: (id: string) => void;
};

export default function CategoryGovernanceModule({
  user,
  shops,
  initialCategories,
  selectedShopId,
  onShopChange,
}: Props) {
  const [shopCategories, setShopCategories] = useState<ShopCategory[]>([]);
  const [proposals, setProposals] = useState<Proposal[]>([]);
  const [newCategoryName, setNewCategoryName] = useState('');
  const [newParentId, setNewParentId] = useState('');
  const [editing, setEditing] = useState<ShopCategory | null>(null);
  const [editName, setEditName] = useState('');
  const [editParentId, setEditParentId] = useState('');
  const [proposalName, setProposalName] = useState('');
  const [proposalDescription, setProposalDescription] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const isSuperAdmin = user.isSuperAdmin;
  const isMerchant = user.role === 'MERCHANT';
  const selectedShop = shops.find((shop) => shop.id === selectedShopId);

  const load = useCallback(async () => {
    setError('');
    try {
      const proposalRows = await apiRequest<Proposal[]>('/categories/proposals');
      setProposals(proposalRows);
      if (isMerchant && selectedShopId) {
        const rows = await apiRequest<ShopCategory[]>(`/shops/${selectedShopId}/categories`);
        setShopCategories(rows);
      } else {
        setShopCategories([]);
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Chargement des catégories impossible.');
    }
  }, [isMerchant, selectedShopId]);

  useEffect(() => { void load(); }, [load]);

  const run = async (action: () => Promise<unknown>, successMessage: string) => {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await action();
      setNotice(successMessage);
      setEditing(null);
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Opération impossible.');
    } finally {
      setBusy(false);
    }
  };

  const createShopCategory = (event: React.FormEvent) => {
    event.preventDefault();
    if (!selectedShopId || newCategoryName.trim().length < 2) return;
    void run(
      () => apiRequest(`/shops/${selectedShopId}/categories`, jsonOptions('POST', {
        name: newCategoryName.trim(),
        parentId: newParentId || undefined,
      })),
      'Sous-catégorie ajoutée à votre boutique.',
    ).then(() => { setNewCategoryName(''); setNewParentId(''); });
  };

  const beginEdit = (category: ShopCategory) => {
    setEditing(category);
    setEditName(category.name);
    setEditParentId(category.parentId ?? '');
  };

  const saveEdit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!editing || editName.trim().length < 2) return;
    void run(
      () => apiRequest(
        `/shops/${selectedShopId}/categories/${editing.id}`,
        jsonOptions('PATCH', { name: editName.trim(), parentId: editParentId || null }),
      ),
      'Sous-catégorie mise à jour.',
    );
  };

  const remove = (category: ShopCategory) => {
    if (!window.confirm(`Supprimer « ${category.name} » ? Les catégories contenant des produits ou des sous-catégories ne peuvent pas être supprimées.`)) return;
    void run(
      () => apiRequest(`/shops/${selectedShopId}/categories/${category.id}`, jsonOptions('DELETE')),
      'Sous-catégorie supprimée.',
    );
  };

  const propose = (event: React.FormEvent) => {
    event.preventDefault();
    if (!selectedShopId || proposalName.trim().length < 2) return;
    void run(
      () => apiRequest('/categories/proposals', jsonOptions('POST', {
        shopId: selectedShopId,
        name: proposalName.trim(),
        description: proposalDescription.trim() || undefined,
      })),
      'Proposition envoyée au superadministrateur.',
    ).then(() => { setProposalName(''); setProposalDescription(''); });
  };

  const review = (id: string, decision: 'APPROVED' | 'REJECTED') => {
    void run(
      () => apiRequest(`/categories/proposals/${id}`, jsonOptions('PATCH', { decision })),
      decision === 'APPROVED'
        ? 'Proposition approuvée et ajoutée au catalogue global.'
        : 'Proposition refusée.',
    );
  };

  const parentOptions = shopCategories.filter((category) => !editing || category.id !== editing.id);

  return (
    <section className="panel content-panel category-governance">
      <div className="panel-heading">
        <div>
          <span className="eyebrow">Organisation du catalogue</span>
          <h2>{isSuperAdmin ? 'Référentiel des catégories' : 'Catégories de ma boutique'}</h2>
          <p className="helper-text">
            {isSuperAdmin
              ? 'Le référentiel global est administré par le superadministrateur. Examinez ici les propositions des marchands.'
              : 'Consultez les catégories communes, organisez les sous-catégories de votre boutique et proposez de nouvelles catégories globales.'}
          </p>
        </div>
        <button type="button" className="ghost-btn" onClick={() => void load()} disabled={busy}>Actualiser</button>
      </div>

      {error && <div className="error-box" role="alert">{error}</div>}
      {notice && <div className="success-box" role="status">{notice}</div>}

      {isMerchant && (
        <>
          <label className="inline-field shop-selector">
            Boutique
            <select value={selectedShopId} onChange={(event) => { setEditing(null); onShopChange(event.target.value); }}>
              {shops.map((shop) => <option key={shop.id} value={shop.id}>{shop.name}</option>)}
            </select>
          </label>
          {!shops.length && <div className="empty-state"><h3>Aucune boutique disponible</h3><p>Votre compte ne possède pas encore de boutique accessible.</p></div>}
          {selectedShopId && (
            <>
              <div className="category-governance-section">
                <div className="section-heading">
                  <div><h3>Catégories globales SuguBa</h3><p className="helper-text">Référentiel commun en lecture seule. Les catégories approuvées sont disponibles pour toutes les boutiques.</p></div>
                  <span className="count-chip">{initialCategories.length}</span>
                </div>
                <div className="category-reference-list">
                  {initialCategories.map((category) => (
                    <div className="category-reference-item" key={category.id}>
                      <span>{category.parent ? '↳ ' : ''}{category.name}</span>
                      <small>{category.parent?.name ?? 'Catégorie principale'}</small>
                    </div>
                  ))}
                  {!initialCategories.length && <p className="empty-state">Aucune catégorie globale n'est encore disponible.</p>}
                </div>
              </div>

              <div className="category-governance-section">
                <div className="section-heading">
                  <div><h3>Sous-catégories de {selectedShop?.name ?? 'ma boutique'}</h3><p className="helper-text">Ces catégories sont privées à votre boutique et ne modifient pas le catalogue global.</p></div>
                  <span className="count-chip">{shopCategories.length}</span>
                </div>
                <form className="crud-form category-shop-form" onSubmit={createShopCategory}>
                  <label>Nom de la sous-catégorie<input value={newCategoryName} onChange={(event) => setNewCategoryName(event.target.value)} minLength={2} maxLength={100} placeholder="Ex. Robes de cérémonie" required /></label>
                  <label>Catégorie parente (facultatif)
                    <select value={newParentId} onChange={(event) => setNewParentId(event.target.value)}>
                      <option value="">Aucune — catégorie principale</option>
                      {shopCategories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
                    </select>
                  </label>
                  <div className="form-wide"><button type="submit" className="primary-btn" disabled={busy || newCategoryName.trim().length < 2}>Ajouter la sous-catégorie</button></div>
                </form>

                <div className="table-wrap">
                  <table>
                    <thead><tr><th>Sous-catégorie</th><th>Parent</th><th>Slug</th><th>Contenu</th><th>Actions</th></tr></thead>
                    <tbody>
                      {shopCategories.map((category) => (
                        <tr key={category.id}>
                          <td><strong>{category.name}</strong></td>
                          <td>{category.parent?.name ?? 'Principale'}</td>
                          <td>{category.slug}</td>
                          <td>{category._count?.products ?? 0} produit(s) · {category._count?.children ?? 0} enfant(s)</td>
                          <td><div className="table-actions">
                            <button type="button" className="table-action" disabled={busy} onClick={() => beginEdit(category)}>Modifier</button>
                            <button type="button" className="table-action danger" disabled={busy} onClick={() => remove(category)}>Supprimer</button>
                          </div></td>
                        </tr>
                      ))}
                      {!shopCategories.length && <tr><td colSpan={5}>Aucune sous-catégorie. Vous pouvez en créer une ci-dessus.</td></tr>}
                    </tbody>
                  </table>
                </div>

                {editing && (
                  <form className="crud-form category-shop-form category-edit-form" onSubmit={saveEdit}>
                    <div className="form-wide section-heading"><h3>Modifier « {editing.name} »</h3><button type="button" className="ghost-btn" onClick={() => setEditing(null)}>Annuler</button></div>
                    <label>Nom<input value={editName} onChange={(event) => setEditName(event.target.value)} minLength={2} maxLength={100} required /></label>
                    <label>Catégorie parente
                      <select value={editParentId} onChange={(event) => setEditParentId(event.target.value)}>
                        <option value="">Aucune — catégorie principale</option>
                        {parentOptions.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
                      </select>
                    </label>
                    <div className="form-wide"><button className="primary-btn" type="submit" disabled={busy || editName.trim().length < 2}>Enregistrer les modifications</button></div>
                  </form>
                )}
              </div>

              <div className="category-governance-section">
                <h3>Proposer une catégorie globale</h3>
                <p className="helper-text">Une proposition doit être validée par SuguBa avant d'apparaître dans le référentiel commun.</p>
                <form className="crud-form category-shop-form" onSubmit={propose}>
                  <label>Nom proposé<input value={proposalName} onChange={(event) => setProposalName(event.target.value)} minLength={2} maxLength={100} placeholder="Ex. Accessoires de mode" required /></label>
                  <label className="form-wide">Justification (facultatif)<textarea value={proposalDescription} onChange={(event) => setProposalDescription(event.target.value)} maxLength={500} rows={3} placeholder="Expliquez brièvement pourquoi cette catégorie est nécessaire." /></label>
                  <div className="form-wide"><button type="submit" className="primary-btn" disabled={busy || proposalName.trim().length < 2}>Envoyer la proposition</button></div>
                </form>
                <h3>Mes propositions</h3>
                <div className="table-wrap">
                  <table>
                    <thead><tr><th>Catégorie proposée</th><th>Boutique</th><th>Statut</th><th>Retour de SuguBa</th></tr></thead>
                    <tbody>
                      {proposals.filter((proposal) => !proposal.shop?.id || proposal.shop.id === selectedShopId).map((proposal) => (
                        <tr key={proposal.id}><td>{proposal.name}</td><td>{proposal.shop?.name ?? selectedShop?.name ?? '—'}</td><td>{proposal.status === 'PENDING' ? 'En attente' : proposal.status === 'APPROVED' ? 'Approuvée' : 'Refusée'}</td><td>{proposal.reviewNote ?? '—'}</td></tr>
                      ))}
                      {!proposals.some((proposal) => !proposal.shop?.id || proposal.shop.id === selectedShopId) && <tr><td colSpan={4}>Aucune proposition pour cette boutique.</td></tr>}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}
        </>
      )}

      {isSuperAdmin && (
        <div className="category-governance-section">
          <h3>Propositions des marchands</h3>
          <p className="helper-text">Examinez les demandes avant de les ajouter au référentiel global.</p>
          <div className="table-wrap">
            <table>
              <thead><tr><th>Proposition</th><th>Boutique</th><th>Marchand</th><th>État</th><th>Décision</th></tr></thead>
              <tbody>
                {proposals.map((proposal) => (
                  <tr key={proposal.id}>
                    <td><strong>{proposal.name}</strong><small>{proposal.description}</small></td>
                    <td>{proposal.shop?.name ?? '—'}</td>
                    <td>{proposal.createdBy?.name ?? '—'}</td>
                    <td>{proposal.status === 'PENDING' ? 'En attente' : proposal.status === 'APPROVED' ? 'Approuvée' : 'Refusée'}</td>
                    <td>{proposal.status === 'PENDING' ? <div className="table-actions">
                      <button type="button" className="table-action" disabled={busy} onClick={() => review(proposal.id, 'APPROVED')}>Approuver</button>
                      <button type="button" className="table-action danger" disabled={busy} onClick={() => review(proposal.id, 'REJECTED')}>Refuser</button>
                    </div> : '—'}</td>
                  </tr>
                ))}
                {!proposals.length && <tr><td colSpan={5}>Aucune proposition pour le moment.</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </section>
  );
}
