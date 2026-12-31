import { useState } from 'react';
import type { User } from '../types/marketplace';

export function useCustomerIdentity() {
  const [token, setToken] = useState('');
  const [user, setUser] = useState<User | null>(null);

  return { token, setToken, user, setUser };
}
