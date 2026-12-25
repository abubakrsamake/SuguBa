import { useEffect, type Dispatch, type SetStateAction } from 'react';

type UseToastAutoDismissOptions = {
  notice: string;
  error: string;
  setNotice: Dispatch<SetStateAction<string>>;
  setError: Dispatch<SetStateAction<string>>;
};

export function useToastAutoDismiss({ notice, error, setNotice, setError }: UseToastAutoDismissOptions) {
  useEffect(() => {
    if (!notice && !error) return;
    const timer = window.setTimeout(() => {
      setNotice('');
      setError('');
    }, 5000);
    return () => window.clearTimeout(timer);
  }, [notice, error, setNotice, setError]);
}
