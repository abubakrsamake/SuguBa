import { useCallback, type Dispatch, type MutableRefObject, type SetStateAction } from 'react';
import type { User } from '../types/marketplace';

type UseCustomerLogoutOptions = {
  sessionToken: MutableRefObject<string>;
  setToken: Dispatch<SetStateAction<string>>;
  setUser: Dispatch<SetStateAction<User | null>>;
  resetDeliveryAddress: () => void;
  clearOrders: () => void;
  clearRelatedData: () => void;
  setUncertain: Dispatch<SetStateAction<boolean>>;
  setNotice: Dispatch<SetStateAction<string>>;
};

export function useCustomerLogout({
  sessionToken,
  setToken,
  setUser,
  resetDeliveryAddress,
  clearOrders,
  clearRelatedData,
  setUncertain,
  setNotice,
}: UseCustomerLogoutOptions) {
  return useCallback(() => {
    sessionToken.current = '';
    window.localStorage.removeItem('suguba.customer.access_token');
    setToken('');
    setUser(null);
    // Le panier est conservé localement lors de la déconnexion.
    resetDeliveryAddress();
    clearOrders();
    clearRelatedData();
    setUncertain(false);
    setNotice('Déconnecté.');
  }, [sessionToken, setToken, setUser, resetDeliveryAddress, clearOrders, clearRelatedData, setUncertain, setNotice]);
}
