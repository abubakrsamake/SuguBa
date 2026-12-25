import { useState } from 'react';

export function useCustomerAccountForm() {
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [registering, setRegistering] = useState(false);
  const [name, setName] = useState('');
  const [loginLoading, setLoginLoading] = useState(false);

  return {
    identifier, setIdentifier,
    password, setPassword,
    registering, setRegistering,
    name, setName,
    loginLoading, setLoginLoading,
  };
}
