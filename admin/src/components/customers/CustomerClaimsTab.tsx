import ClaimsCenter from './ClaimsCenter';
export default function CustomerClaimsTab({ customerId }: { customerId: string }) {
  return <ClaimsCenter compact customerId={customerId}/>;
}
