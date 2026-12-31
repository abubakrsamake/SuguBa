import { useEffect, type Dispatch, type SetStateAction } from 'react';
import { ApiError, request } from '../services/api/client';
import type { User } from '../types/marketplace';

type LoginResult = { access_token: string; user: User };

export function useRestoreCustomerSession(
  finishLogin: (result: LoginResult) => void,
  setError: Dispatch<SetStateAction<string>>,
) {
  useEffect(() => {
    const savedToken = window.localStorage.getItem('suguba.customer.access_token');
    if (!savedToken) return;
    let active = true;
    void request<{ user: User }>('/auth/me', {
      headers: { Authorization: `Bearer ${savedToken}` },
    }).then((result) => {
      if (active) finishLogin({ access_token: savedToken, user: result.user });
    }).catch((reason) => {
      if (!active) return;
      if (reason instanceof ApiError && reason.status === 401) {
        window.localStorage.removeItem('suguba.customer.access_token');
      } else {
        setError('Connexion au serveur impossible. Votre session est conservée ; réessayez lorsque le réseau revient.');
      }
    });
    return () => { active = false; };
  }, [finishLogin, setError]);
}
