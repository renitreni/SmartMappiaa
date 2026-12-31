import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { ChevronRight, ShoppingCart, X } from 'lucide-react';
import { useAuth } from '../lib/AuthProvider';
import { api } from '../lib/api';
import { tr } from '../../lib/i18n.js';

const services = [
  { name: tr('Food'), path: '/food/cart?m=', load: api.listFoodCarts },
  { name: tr('Shop'), path: '/shop/cart?s=', load: api.listShopCarts },
];

function CartDialog({ onClose, results }) {
  const { session } = useAuth();
  const dialog = useRef(null);

  useEffect(() => {
    const modal = dialog.current;
    modal.showModal();
    return () => modal.close();
  }, []);

  return createPortal(
    <dialog ref={dialog} aria-labelledby="cart-title" onCancel={onClose}
      onClick={event => { if (event.target === dialog.current) onClose(); }}
      className="m-auto w-[calc(100%-2rem)] max-w-md max-h-[80dvh] overflow-y-auto overscroll-contain rounded-3xl bg-white p-0 text-brand-dark shadow-xl backdrop:bg-black/40">
      <div className={session ? "p-5" : "p-6"}>
        <div className="flex items-center justify-between mb-4">
          <h2 id="cart-title" className="text-xl font-extrabold">{tr('Your cart')}</h2>
          <button type="button" aria-label={tr('Close cart')} onClick={onClose} className={session ? "p-2 rounded-full bg-brand-muted" : "p-2 rounded-full bg-brand-muted"}>
            <X size={20} />
          </button>
        </div>
        {!session && (
          <div className="text-center">
            <div className="mx-auto mb-4 grid size-16 place-items-center rounded-full bg-brand-peach text-brand-orange-deep">
              <ShoppingCart size={30} aria-hidden="true" />
            </div>
            <h3 className="text-xl font-bold text-brand-black">{tr('Log in to view your cart')}</h3>
            <p className="mt-2 mb-6 text-sm leading-6 text-brand-grey">
              {tr('See items grouped by restaurant or shop. Open a cart to change quantities, remove items and review your subtotal before checkout.')}
            </p>
            <Link to="/login" onClick={onClose} className="flex min-h-12 items-center justify-center rounded-xl bg-brand-orange font-bold text-ink">
              {tr('Log in')}
            </Link>
            <Link to="/signup" onClick={onClose} className="mt-3 flex min-h-12 items-center justify-center rounded-xl border border-brand-border font-bold text-brand-dark">
              {tr('Create an account')}
            </Link>
            <button type="button" onClick={onClose} className="mt-3 min-h-11 text-sm font-semibold text-brand-dark underline underline-offset-4">
              {tr('Continue browsing')}
            </button>
          </div>
        )}
        {session && !results && <p role="status">{tr('Loading your cart…')}</p>}
        {results?.every(lines => lines.length === 0) && (
          <div className="text-center py-6">
            <ShoppingCart className="mx-auto mb-3 text-brand-grey" size={36} />
            <p className="font-bold">{tr('Your cart is empty')}</p>
            <div className="flex justify-center gap-5 mt-4 font-semibold text-brand-rust">
              <Link to="/food" onClick={onClose}>{tr('Browse food')}</Link>
              <Link to="/shop" onClick={onClose}>{tr('Browse shops')}</Link>
            </div>
          </div>
        )}
        {results?.map((items, index) => {
          const { name, path } = services[index];
          const groups = new Map();
          for (const line of items) {
            if (!groups.has(line.merchant_id)) groups.set(line.merchant_id, []);
            groups.get(line.merchant_id).push(line);
          }
          return Array.from(groups, ([id, lines]) => (
            <Link key={path + id} to={path + encodeURIComponent(id)} state={{ fromCartMenu: true }} onClick={onClose}
              className="flex items-center justify-between gap-3 p-4 mt-3 rounded-2xl bg-brand-muted hover:bg-brand-surface">
              <div className="min-w-0 break-words">
                <div className="text-xs font-bold text-brand-rust">{name}</div>
                <div className="font-bold mb-1">{lines[0].merchant_name}</div>
                {lines.map((line, i) => <p key={i} className="text-sm">{line.quantity} × {line.item_name || tr('Unavailable item')}</p>)}
              </div>
              <ChevronRight className="shrink-0" size={18} />
            </Link>
          ));
        })}
      </div>
    </dialog>,
    document.body
  );
}

export default function CartButton() {
  const { user, session } = useAuth();
  return <UserCart key={user?.id} signedIn={!!session} />;
}

function UserCart({ signedIn }) {
  const [results, setResults] = useState(null);
  const [revision, setRevision] = useState(0);
  function refresh() { setRevision(value => value + 1); }

  useEffect(() => {
    if (!signedIn) return;
    window.addEventListener('sm:cart-changed', refresh);
    return () => window.removeEventListener('sm:cart-changed', refresh);
  }, [signedIn]);

  useEffect(() => {
    if (!signedIn) return;
    let active = true;
    Promise.allSettled(services.map(service => service.load())).then(data => {
      // A closed service must not hide items from the other cart.
      if (active) setResults(data.map(result => Array.isArray(result.value) ? result.value : []));
    });
    return () => { active = false; };
  }, [signedIn, revision]);

  const count = signedIn && results
    ? results.flat().reduce((sum, line) => sum + Number(line.quantity), 0)
    : 0;
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" aria-label={count ? tr('Open cart, {count} item{s}', { count, s: count === 1 ? "" : "s" }) : tr('Open cart')} aria-haspopup="dialog" onClick={() => { setResults(null); refresh(); setOpen(true); }}
        className="relative grid place-items-center w-10 h-10 rounded-full hover:bg-brand-muted text-brand-dark">
        <ShoppingCart data-cart-target="" size={20} />
        {count > 0 && (
          <span key={count} aria-hidden="true"
            className="cart-count pointer-events-none absolute -end-1 -top-0.5 min-w-5 rounded-full bg-brand-rust px-1 text-center text-[11px] font-extrabold leading-5 text-white ring-2 ring-white">
            {count > 99 ? '99+' : count}
          </span>
        )}
      </button>
      {open && <CartDialog results={results} onClose={() => setOpen(false)} />}
    </>
  );
}
