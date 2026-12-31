import { Check } from 'lucide-react';
import { fmtSAR } from '../lib/constants';
import { tr } from '../../lib/i18n.js';

export default function MinimumProgress({ cart }) {
  const goal = Number(cart.minOrder);
  const subtotal = Number(cart.subtotal);
  if (!(goal > 0) || !Number.isFinite(subtotal)) return null;
  const value = Math.max(0, Math.min(goal, subtotal));
  return <div className="minimum-progress">
    <div className="flex items-center justify-between gap-2 text-sm font-bold">
      <span className="inline-flex items-center gap-1">{cart.meetsMinimum && <Check size={18} aria-hidden="true" />}{tr('Minimum order')}</span>
      <span className="font-mono">{fmtSAR(goal)}</span>
    </div>
    <div className="mt-2 rounded-full overflow-hidden bg-brand-peach2" role="progressbar" aria-label={tr('Minimum order')} aria-valuenow={value} aria-valuemax={goal}>
      <div className="h-2 origin-left bg-brand-orange" style={{transform: 'scaleX('+value/goal+')'}} />
    </div>
  </div>;
}
