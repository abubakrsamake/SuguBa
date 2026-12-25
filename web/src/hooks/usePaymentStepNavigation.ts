import { useEffect, type Dispatch, type SetStateAction } from 'react';
import type { View } from '../types/marketplace';
import type { PaymentStep } from './useCheckout';

export function usePaymentStepNavigation(
  paymentStep: PaymentStep | null,
  setView: Dispatch<SetStateAction<View>>,
) {
  useEffect(() => {
    if (!paymentStep) {
      setView((current) => current.startsWith('payment-') ? 'cart' : current);
      return;
    }

    const nextView: View = paymentStep.operator.code === 'ORANGE_MONEY'
      ? 'payment-orange-money'
      : paymentStep.operator.code === 'MOOV_MONEY'
        ? 'payment-moov-money'
        : 'payment-wave';

    setView(nextView);
  }, [paymentStep, setView]);
}
