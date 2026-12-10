import type { Claim, ClaimResolution } from '../types/claims.types';

/**
 * Le backend actuellement inspecté ne fournit pas de contrôleur/API de réclamations.
 * Ce service refuse volontairement les appels plutôt que d'inventer des routes ou
 * d'afficher de fausses réclamations. Il pourra être raccordé dès que le backend
 * exposera son contrat officiel.
 */
function notConnected(): never {
  throw new Error("Le centre de réclamations n'est pas encore connecté : aucune API backend de réclamations n'a été identifiée.");
}

export const claimsApi = {
  list(): Promise<Claim[]> {
    return Promise.reject(notConnected());
  },
  get(_id: string): Promise<Claim> {
    return Promise.reject(notConnected());
  },
  resolve(_id: string, _payload: ClaimResolution): Promise<Claim> {
    return Promise.reject(notConnected());
  },
};
