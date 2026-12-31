import { Link } from 'react-router-dom';
import { ArrowLeft, UtensilsCrossed, ShoppingBag, PlaneTakeoff } from 'lucide-react';
import Navbar from '../components/Navbar';
import Footer from '../sections/Footer';
import MobileBottomNav from '../portal/components/MobileBottomNav';
import { tr } from '../lib/i18n.js';

export default function NotFoundPage() {
  return (
    <div className="min-h-dvh flex flex-col bg-brand-light text-brand-dark pt-20 pb-[calc(4.5rem+env(safe-area-inset-bottom,0px))] md:pb-0">
      <Navbar />
      <main className="flex-1 flex items-center justify-center px-4 py-16">
        <div className="w-full max-w-md text-center bg-white border border-brand-border rounded-3xl p-8 shadow-sm">
          <p className="text-xs font-black uppercase tracking-widest text-brand-orange">404</p>
          <h1 className="text-2xl sm:text-3xl font-black text-brand-black tracking-tight mt-2">
            {tr('Page not found')}
          </h1>
          <p className="text-sm text-brand-grey mt-2 leading-relaxed">
            {tr('The page you opened does not exist or may have moved. Jump straight to a service below.')}
          </p>

          <div className="grid grid-cols-3 gap-2.5 mt-6">
            <Link
              to="/food"
              className="flex flex-col items-center gap-1.5 rounded-2xl border border-brand-border bg-brand-muted hover:border-brand-orange/40 py-3 px-2 text-xs font-bold text-brand-dark transition-colors"
            >
              <UtensilsCrossed className="w-4 h-4 text-brand-orange" />
              {tr('Food')}
            </Link>
            <Link
              to="/shop"
              className="flex flex-col items-center gap-1.5 rounded-2xl border border-brand-border bg-brand-muted hover:border-brand-orange/40 py-3 px-2 text-xs font-bold text-brand-dark transition-colors"
            >
              <ShoppingBag className="w-4 h-4 text-brand-orange" />
              {tr('Shop')}
            </Link>
            <Link
              to="/book"
              className="flex flex-col items-center gap-1.5 rounded-2xl border border-brand-border bg-brand-muted hover:border-brand-orange/40 py-3 px-2 text-xs font-bold text-brand-dark transition-colors"
            >
              <PlaneTakeoff className="w-4 h-4 text-brand-orange" />
              {tr('Ride')}
            </Link>
          </div>

          <Link
            to="/"
            className="mt-6 inline-flex items-center justify-center gap-2 w-full rounded-xl bg-brand-orange hover:bg-brand-orange/90 text-white font-black text-sm py-3.5 px-5 shadow-md shadow-brand-orange/20 transition-all"
          >
            <ArrowLeft className="w-4 h-4" />
            {tr('Back to home')}
          </Link>
        </div>
      </main>
      <Footer />
      <MobileBottomNav />
    </div>
  );
}
