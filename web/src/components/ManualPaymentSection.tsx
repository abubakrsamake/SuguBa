import { useState } from 'react';
import type { PaymentStep } from '../hooks/useCheckout';
import { money } from '../utils/marketplace';

type Props = {
  paymentStep: PaymentStep | null;
  submitting: boolean;
  onSubmit: (input: { payerPhone: string; transactionReference: string; proof: File }) => void;
  onBackToOrders: () => void;
};

const OPERATOR_COPY = {
  ORANGE_MONEY: { title: 'Paiement Orange Money', short: 'Orange Money', instruction: 'Ouvrez Orange Money, effectuez le transfert exact vers le numéro indiqué, puis renseignez la référence reçue par SMS.', phoneLabel: 'Numéro Orange Money' },
  MOOV_MONEY: { title: 'Paiement Moov Money', short: 'Moov Money', instruction: 'Ouvrez Moov Money, effectuez le transfert exact vers le numéro indiqué, puis renseignez la référence de transaction.', phoneLabel: 'Numéro Moov Money' },
  WAVE: { title: 'Paiement Wave', short: 'Wave', instruction: 'Ouvrez Wave, envoyez le montant exact au compte indiqué, puis renseignez la référence de transaction.', phoneLabel: 'Compte Wave bénéficiaire' },
} as const;

export default function ManualPaymentSection({ paymentStep, submitting, onSubmit, onBackToOrders }: Props) {
  const [payerPhone, setPayerPhone] = useState('');
  const [transactionReference, setTransactionReference] = useState('');
  const [proof, setProof] = useState<File | null>(null);
  if (!paymentStep) return null;
  const copy = OPERATOR_COPY[paymentStep.operator.code];
  return (
    <main className="manual-payment-page">
      <p className="eyebrow">Accueil　›　Panier　›　Finaliser la commande　›　{copy.short}</p>
      <div className="manual-payment-layout">
        <section className="manual-payment-panel">
          <span className="manual-payment-step">Étape 2/2 : Confirmation du paiement</span>
          <h1>{copy.title}</h1>
          <p className="muted">Veuillez transférer le montant exact puis soumettre la preuve de paiement ci-dessous.</p>
          <div className="manual-payment-instructions">
            <p>Montant à transférer : <strong>{money(paymentStep.amount)}</strong></p>
            <p>{copy.phoneLabel} : <strong>{paymentStep.operator.phone}</strong></p>
            {paymentStep.operator.holderName && <p>Nom du destinataire : <strong>{paymentStep.operator.holderName}</strong></p>}
            <p>{paymentStep.instructions || copy.instruction}</p>
          </div>
          <form className="manual-payment-form" onSubmit={(event) => {
            event.preventDefault();
            if (proof && payerPhone.trim().length >= 8 && transactionReference.trim().length >= 4) onSubmit({ payerPhone, transactionReference, proof });
          }}>
            <label className="field">Numéro de téléphone utilisé pour le transfert *
              <input required minLength={8} maxLength={20} value={payerPhone} onChange={(event) => setPayerPhone(event.target.value)} placeholder="+223 70 00 00 00" />
            </label>
            <label className="field">Référence de la transaction *
              <input required minLength={4} maxLength={100} value={transactionReference} onChange={(event) => setTransactionReference(event.target.value)} placeholder="Ex. : OM.123456.7890" />
            </label>
            <label className="field">Capture d’écran ou reçu du paiement * <small>(JPG, PNG, WebP ou PDF, 5 Mo maximum)</small>
              <input required type="file" accept="image/jpeg,image/png,image/webp,application/pdf" onChange={(event) => setProof(event.target.files?.[0] ?? null)} />
            </label>
            <button className="primary-button" type="submit" disabled={submitting || !proof}>{submitting ? 'Envoi en cours…' : 'Envoyer la preuve de paiement →'}</button>
          </form>
          <p className="muted">La commande reste en attente jusqu’à la vérification du paiement par l’équipe SuguBa.</p>
        </section>
        <aside className="manual-payment-summary">
          <h2>Votre commande est créée</h2>
          <span className="manual-payment-pending">En attente de paiement</span>
          <p>Référence de commande</p><strong>{paymentStep.groupId}</strong>
          <p>Total à payer</p><strong>{money(paymentStep.amount)}</strong>
          <p className="muted">Besoin d’aide ? Contactez l’assistance SuguBa.</p>
          <button type="button" className="text-button" onClick={onBackToOrders}>Consulter mes commandes</button>
        </aside>
      </div>
    </main>
  );
}
