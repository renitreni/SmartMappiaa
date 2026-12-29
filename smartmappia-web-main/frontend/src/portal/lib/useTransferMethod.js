// ---------------------------------------------------------------------
// The checkout picker's pay-by-transfer entry, named after what the admin
// has actually set up. STC Pay is the default name while loading and when
// the server cannot answer, which is what every version before this showed.
// ---------------------------------------------------------------------
import { useEffect, useState } from 'react';
import { api } from './api';

export function transferLabel({ stcPay = true, bankTransfer = false } = {}) {
  if (stcPay && bankTransfer) return 'STC Pay or bank transfer';
  return bankTransfer ? 'Bank transfer' : 'STC Pay';
}

// service: 'ride' | 'food' | 'shop'. Food can have its own account.
export default function useTransferMethod(methods, service) {
  const [label, setLabel] = useState(transferLabel());
  useEffect(() => {
    let alive = true;
    api.paymentOptions()
      .then((options) => { if (alive) setLabel(transferLabel(options[service])); })
      .catch(() => { /* keep the default name */ });
    return () => { alive = false; };
  }, [service]);
  return methods.map((m) => (m.id === 'stcpay' || m.id === 'stcpay_manual' ? { ...m, label } : m));
}
