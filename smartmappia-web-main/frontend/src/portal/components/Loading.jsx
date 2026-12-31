import { useEffect, useState } from 'react';
import { tr } from '../../lib/i18n.js';

// Reserve space immediately. Fast requests never paint the placeholder.
export function useLoadingGate(pending) {
  const [until, setUntil] = useState(0);
  useEffect(() => {
    if (pending && until) return;
    const timer = pending
      ? setTimeout(() => setUntil(performance.now() + 300), 150)
      : until && setTimeout(() => setUntil(0), Math.max(0, until - performance.now()));
    return () => clearTimeout(timer);
  }, [pending, until]);
  return pending || Boolean(until);
}

export function ProgressBar() {
  return <span role="status" aria-busy="true" className="progress-bar"><span className="sr-only">{tr('Loading')}</span></span>;
}

function Block({ shape }) {
  return <div aria-hidden="true" className={'placeholder-block ' + shape} />;
}

function Rows({ kind, count = 3 }) {
  return Array.from({ length: count }, (_, index) => (
    <div key={index} className="flex gap-4 items-center p-4 bg-white rounded-2xl">
      {kind === 'menu' && <Block shape="size-24" />}
      {['profile', 'notifications'].includes(kind) && <Block shape="size-16 !rounded-full" />}
      <div className="flex-1 space-y-3">
        <Block shape="w-2/3 h-4" />
        <Block shape="w-1/2 h-3" />
        {['checkout','payment'].includes(kind) && <Block shape="h-12" />}
        {kind === 'orders' && <Block shape="h-10 w-32 ms-auto" />}
      </div>
      {['cart','menu','orders'].includes(kind) && <Block shape="w-16 h-6" />}
    </div>
  ));
}

export function ScreenSkeleton({ kind }) {
  const summary = ['cart', 'checkout'].includes(kind);
  return (
    <div role="status" aria-busy="true" className={'loading-surface w-full ' + (summary ? 'checkout-grid' : 'space-y-4')}>
      <div className="space-y-4">
        <span className="sr-only">{tr('Loading')}</span>
        {kind === 'menu' && <>
          <Block shape="h-44 sm:h-64 !rounded-3xl" />
          <Block shape="w-2/3 h-8" />
          <div className="flex gap-2">{[1,2,3].map(i => <Block key={i} shape="h-10 w-24 !rounded-full" />)}</div>
        </>}
        {kind === 'track' && <>
          <Block shape="h-28" />
          <Block shape="h-64 sm:h-80 !rounded-3xl" />
        </>}
        <div className={kind === 'menu' ? 'grid md:grid-cols-2 gap-4' : 'space-y-4'}>
          <Rows kind={kind} count={kind === 'menu' ? 6 : kind === 'payment' ? 2 : 3} />
        </div>
      </div>
      {summary && <aside className="space-y-4"><Rows kind="cart" count={2} /><Block shape="h-14 !rounded-full" /></aside>}
    </div>
  );
}
