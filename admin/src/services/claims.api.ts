import type { Claim, ClaimResolution } from '../types/claims.types';

/**
 * Le backend inspecté ne fournit pas encore de contrôleur/API de réclamations.
 * Aucun endpoint n'est donc simulé ici.
 */
function notConnected(): Error {
  return new Error("Le centre de réclamations n'est pas encore connecté : aucune API backend de réclamations n'a été identifiée.");
}

export const claimsApi = {
  async list(): Promise<Claim[]> {
    throw notConnected();
  },
  async get(_id: string): Promise<Claim> {
    throw notConnected();
  },
  async resolve(_id: string, _payload: ClaimResolution): Promise<Claim> {
    throw notConnected();
  },
};
