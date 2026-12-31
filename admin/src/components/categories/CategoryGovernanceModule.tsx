import { useCallback, useEffect, useState } from 'react';
import { apiRequest, jsonOptions } from '../../services/api';
import type { AuthUser, Category, Shop } from '../../types';

type Proposal = { id:string; name:string; description?:string|null; status:string; reviewNote?:string|null; shop?:{id:string;name:string}; createdBy?:{id:string;name:string} };
type ShopCategory = { id:string; name:string; slug:string; parentId:string|null; parent?:{id:string;name:string}|null };
export default function CategoryGovernanceModule({user,shops,initialCategories,selectedShopId,onShopChange}:{user:AuthUser;shops:Shop[];initialCategories:Category[];selectedShopId:string;onShopChange:(id:string)=>void}) {
 const [shopCategories,setShopCategories]=useState<ShopCategory[]>([]);
 const [proposals,setProposals]=useState<Proposal[]>([]);
 const [name,setName]=useState('');
 const [description,setDescription]=useState('');
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState('');
 const [notice,setNotice]=useState('');
 const isSuperAdmin=user.isSuperAdmin;
 const load=useCallback(async()=>{
  setError('');
  try {
   const p=await apiRequest<Proposal[]>('/categories/proposals');
   setProposals(p);
   if(!isSuperAdmin && selectedShopId) setShopCategories(await apiRequest<ShopCategory[]>(`/shops/${selectedShopId}/categories`));
  } catch(e){setError(e instanceof Error?e.message:'Chargement impossible.');}
 },[isSuperAdmin,selectedShopId]);
 useEffect(()=>{void load();},[load]);
 const submit=async(e:React.FormEvent)=>{e.preventDefault();setBusy(true);setError('');setNotice('');try{
  if(isSuperAdmin) await apiRequest('/categories',jsonOptions('POST',{name}));
  else if(name.trim()) await apiRequest(`/shops/${selectedShopId}/categories`,jsonOptions('POST',{name}));
  setName('');setNotice(isSuperAdmin?'Catégorie globale créée.':'Sous-catégorie créée.');await load();
 }catch(e){setError(e instanceof Error?e.message:'Enregistrement impossible.');}finally{setBusy(false);}};
 const propose=async(e:React.FormEvent)=>{e.preventDefault();setBusy(true);setError('');setNotice('');try{await apiRequest('/categories/proposals',jsonOptions('POST',{shopId:selectedShopId,name,description}));setName('');setDescription('');setNotice('Proposition envoyée au superadministrateur.');await load();}catch(e){setError(e instanceof Error?e.message:'Envoi impossible.');}finally{setBusy(false);}};
 const review=async(id:string,decision:'APPROVED'|'REJECTED')=>{setBusy(true);setError('');try{await apiRequest(`/categories/proposals/${id}`,jsonOptions('PATCH',{decision}));setNotice(decision==='APPROVED'?'Proposition approuvée et ajoutée au catalogue global.':'Proposition refusée.');await load();}catch(e){setError(e instanceof Error?e.message:'Décision impossible.');}finally{setBusy(false);}};
 const remove=async(id:string)=>{if(!window.confirm('Supprimer cette sous-catégorie ?'))return;setBusy(true);try{await apiRequest(`/shops/${selectedShopId}/categories/${id}`,jsonOptions('DELETE'));await load();}catch(e){setError(e instanceof Error?e.message:'Suppression impossible.');}finally{setBusy(false);}};
 return <section className="panel content-panel">
  <div className="panel-heading"><div><span className="eyebrow">Organisation du catalogue</span><h2>{isSuperAdmin?'Catégories globales':'Catégories de ma boutique'}</h2><p className="helper-text">{isSuperAdmin?'Seul le superadministrateur peut modifier le référentiel commun.':'Gérez vos sous-catégories et proposez une nouvelle catégorie globale.'}</p></div><button className="ghost-btn" onClick={()=>void load()} disabled={busy}>Actualiser</button></div>
  {error&&<div className="error-box">{error}</div>}{notice&&<div className="success-box">{notice}</div>}
  {!isSuperAdmin&&<label>Boutique<select value={selectedShopId} onChange={e=>onShopChange(e.target.value)}>{shops.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label>}
  {isSuperAdmin&&<><form onSubmit={submit} className="inline-form"><label>Nouvelle catégorie globale<input value={name} onChange={e=>setName(e.target.value)} minLength={2} maxLength={100} required/></label><button className="primary-btn" disabled={busy}>Ajouter</button></form><div className="table-wrap"><table><thead><tr><th>Catégorie</th><th>Parent</th><th>Produits</th><th>Sous-catégories</th></tr></thead><tbody>{initialCategories.map(c=><tr key={c.id}><td>{c.parent?'↳ ':''}{c.name}</td><td>{c.parent?.name??'Principale'}</td><td>{c._count?.products??0}</td><td>{c._count?.children??0}</td></tr>)}</tbody></table></div><h3>Propositions des marchands</h3><div className="table-wrap"><table><thead><tr><th>Proposition</th><th>Boutique</th><th>Marchand</th><th>État</th><th>Décision</th></tr></thead><tbody>{proposals.map(p=><tr key={p.id}><td>{p.name}<small>{p.description}</small></td><td>{p.shop?.name??'—'}</td><td>{p.createdBy?.name??'—'}</td><td>{p.status}</td><td>{p.status==='PENDING'?<><button className="primary-btn" disabled={busy} onClick={()=>void review(p.id,'APPROVED')}>Approuver</button> <button className="ghost-btn" disabled={busy} onClick={()=>void review(p.id,'REJECTED')}>Refuser</button></>:'—'}</td></tr>)}</tbody></table></div></>}
  {!isSuperAdmin&&selectedShopId&&<><div className="inline-form"><label>Ajouter une sous-catégorie<input value={name} onChange={e=>setName(e.target.value)} minLength={2} maxLength={100}/></label><button className="primary-btn" disabled={busy||name.trim().length<2} onClick={()=>void submit(new Event('submit') as unknown as React.FormEvent)}>Ajouter</button></div><div className="table-wrap"><table><thead><tr><th>Sous-catégorie</th><th>Parent</th><th>Slug</th><th>Action</th></tr></thead><tbody>{shopCategories.map(c=><tr key={c.id}><td>{c.name}</td><td>{c.parent?.name??'Principale'}</td><td>{c.slug}</td><td><button className="ghost-btn" disabled={busy} onClick={()=>void remove(c.id)}>Supprimer</button></td></tr>)}</tbody></table></div><h3>Proposer une catégorie globale</h3><form onSubmit={propose}><label>Nom de la catégorie<input value={name} onChange={e=>setName(e.target.value)} minLength={2} maxLength={100} required/></label><label>Justification (facultatif)<textarea value={description} onChange={e=>setDescription(e.target.value)} maxLength={500}/></label><button className="primary-btn" disabled={busy||name.trim().length<2}>Envoyer la proposition</button></form><h3>Mes propositions</h3><ul>{proposals.map(p=><li key={p.id}>{p.name} — {p.status}{p.reviewNote?': '+p.reviewNote:''}</li>)}</ul></>}
 </section>;
}
