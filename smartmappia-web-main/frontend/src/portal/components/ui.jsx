// ---------------------------------------------------------------------
// Small shared UI atoms for the portals.
// ---------------------------------------------------------------------
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, Languages, LogOut, UserCircle, History, ChevronDown, CreditCard, Moon, Sun, Wallet } from 'lucide-react';
import { TONE_CLASSES, isWorkOnlyRole } from '../lib/constants';
import { useAuth } from '../lib/AuthProvider';
import NotificationBell from './NotificationBell';
import SoundToggle from './SoundToggle';
import ThemeToggle from './ThemeToggle';
import LanguageToggle from './LanguageToggle';
import CartButton from './CartButton';
import { useTheme } from '../lib/theme';
import MobileBottomNav from './MobileBottomNav';
import { isAndroidPreview } from '../lib/platformView';
import { setLang, tr, OTHER_LANGUAGE } from '../../lib/i18n.js';

function initialsOf(name, email) {
  const source = (name || email || '?').trim();
  const parts = source.split(/\s+/).slice(0, 2);
  return parts.map((p) => p[0]).join('').toUpperCase();
}

// Avatar (or initials) + name with a dropdown: My Profile / Order History /
// Payment methods / Logout. Replaces the old raw-email + logout icon.
export function UserMenu() {
  const { user, profile, role, signOut } = useAuth();
  const { isDark, setPref } = useTheme();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const close = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);

  if (!user) return null;

  const displayName = profile?.fullName || user.email?.split('@')[0] || tr('Account');
  const firstName = displayName.split(/\s+/)[0];
  const avatarUrl = profile?.avatarUrl || null;

  const go = (to) => { setOpen(false); navigate(to); };

  const itemClass =
    'w-full flex items-center gap-2.5 px-4 py-2.5 text-sm font-bold text-brand-dark hover:bg-brand-surface cursor-pointer text-start';

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="flex items-center gap-2 ps-1.5 pe-2 py-1.5 rounded-full hover:bg-brand-surface cursor-pointer transition-colors"
        title={displayName}
      >
        <span className="w-8 h-8 rounded-full overflow-hidden bg-brand-orange-deep flex items-center justify-center shrink-0">
          {avatarUrl ? (
            <img src={avatarUrl} alt="" className="w-full h-full object-cover" />
          ) : (
            <span className="text-white text-[11px] font-black">{initialsOf(profile?.fullName, user.email)}</span>
          )}
        </span>
        <span className="text-sm font-bold text-brand-dark max-w-[110px] truncate hidden md:block">{firstName}</span>
        <ChevronDown className={`w-3.5 h-3.5 text-brand-grey hidden md:block transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div className="absolute end-0 top-full mt-2 w-60 bg-white border border-brand-border rounded-2xl shadow-xl overflow-hidden z-50">
          <div className="px-4 py-3 border-b border-brand-border">
            <p className="font-black text-brand-black text-sm truncate">{displayName}</p>
            <p className="text-xs text-brand-grey truncate">{user.email}</p>
          </div>
          <button type="button" onClick={() => go('/profile')} className={itemClass}>
            <UserCircle className="w-4 h-4 text-brand-orange-deep" /> {tr('My Profile')}
          </button>
          {role === 'driver' && (
            <button type="button" onClick={() => go('/driver/earnings')} className={itemClass}>
              <Wallet className="w-4 h-4 text-brand-orange-deep" /> {tr('My earnings')}
            </button>
          )}
          <button type="button" onClick={() => go('/transactions')} className={itemClass}>
            <History className="w-4 h-4 text-brand-orange-deep" /> {tr('Order History')}
          </button>
          <button type="button" onClick={() => go('/payment-methods')} className={itemClass}>
            <CreditCard className="w-4 h-4 text-brand-orange-deep" /> {tr('Payment methods')}
          </button>
          <button type="button" onClick={() => setPref(isDark ? 'light' : 'dark')} className={itemClass}>
            {isDark ? <Sun className="w-4 h-4 text-brand-orange-deep" /> : <Moon className="w-4 h-4 text-brand-orange-deep" />}
            {isDark ? tr('Light mode') : tr('Dark mode')}
          </button>
          <button type="button" lang={OTHER_LANGUAGE.id} onClick={() => setLang(OTHER_LANGUAGE.id)} className={itemClass}>
            <Languages className="w-4 h-4 text-brand-orange-deep" /> {OTHER_LANGUAGE.label}
          </button>
          <button
            type="button"
            onClick={() => { setOpen(false); signOut(); }}
            className={itemClass + ' border-t border-brand-border !text-red-600'}
          >
            <LogOut className="w-4 h-4" /> {tr('Logout')}
          </button>
        </div>
      )}
    </div>
  );
}

export function PortalShell({ title, subtitle, right, onBack, children, wide = false, compact = false }) {
  const { user, role } = useAuth();
  const androidPreview = isAndroidPreview();
  return (
    <div className="min-h-dvh bg-brand-muted overflow-x-clip">
      <header
        className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-brand-border"
        style={{ paddingTop: 'env(safe-area-inset-top, 0px)' }}
      >
        <div className={`${wide ? 'max-w-[1600px]' : 'max-w-5xl'} mx-auto px-3 sm:px-4 md:px-6 h-14 sm:h-16 flex items-center justify-between gap-2 sm:gap-3`}>
          <div className="flex items-center gap-1 shrink-0">
            {onBack && (
              <button
                onClick={onBack}
                title={tr('Back')}
                className="p-2 -ms-1 rounded-lg hover:bg-brand-surface cursor-pointer text-brand-dark"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
            )}
            {/* A back button plus four account controls leave no room for both
                the logo and the page title on a phone. */}
            <Link to="/" className={`flex items-center gap-2 ${onBack && user ? 'max-sm:hidden' : ''}`}>
              <img src="/mappia-new-logo.png" alt="Smart Mappia" className="w-8 h-8 sm:w-9 sm:h-9 object-contain" />
              <span className="font-black tracking-tight text-brand-black hidden sm:block">
                Smart <span className="text-brand-orange-deep">Mappia</span>
              </span>
            </Link>
          </div>
          <div className="text-center leading-tight min-w-0">
            <div className="font-black text-brand-black text-sm sm:text-base truncate">{title}</div>
            {subtitle && <div className="text-[11px] sm:text-xs text-brand-grey truncate">{subtitle}</div>}
          </div>
          <div className="shrink-0 flex items-center gap-1">
            {right}
            {!isWorkOnlyRole(role) && <CartButton />}
            {/* Signed-in phones have the same two switches in the account menu. */}
            <LanguageToggle className={user ? 'max-sm:hidden' : ''} />
            <ThemeToggle className={user ? 'max-sm:hidden' : ''} />
            {user && (
              <>
                <SoundToggle />
                <NotificationBell />
                <UserMenu />
              </>
            )}
          </div>
        </div>
      </header>
      <main
        className={`${wide ? 'max-w-[1600px]' : 'max-w-5xl'} mx-auto px-3 sm:px-4 md:px-6 ${
          compact ? 'pt-3 md:py-6' : 'pt-4 md:py-6'
        } ${androidPreview ? 'pb-[calc(5.25rem+env(safe-area-inset-bottom,0px))]' : 'pb-[calc(5.25rem+env(safe-area-inset-bottom,0px))] md:pb-6'}`}
      >
        {children}
      </main>
      <MobileBottomNav />
    </div>
  );
}

export function Badge({ tone = 'grey', children, className = '' }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border ${
        TONE_CLASSES[tone] || TONE_CLASSES.grey
      } ${className}`}
    >
      {children}
    </span>
  );
}

export function Spinner({ className = '' }) {
  return (
    <span
      className={`inline-block w-5 h-5 border-2 border-brand-orange/30 border-t-brand-orange rounded-full animate-spin ${className}`}
    />
  );
}

export function Card({ children, className = '' }) {
  return (
    <div className={`bg-white border border-brand-border rounded-2xl ${className}`}>
      {children}
    </div>
  );
}

export function Field({ label, children, error }) {
  return (
    <label className="block">
      <span className="text-sm font-semibold text-brand-dark block mb-1.5">
        {label}
      </span>
      {children}
      {error && (
        <span className="block mt-1.5 text-sm font-semibold text-red-600" role="alert">
          {error}
        </span>
      )}
    </label>
  );
}

export const inputClass =
  'w-full bg-white border border-brand-border rounded-xl px-4 py-3 text-brand-dark text-sm ' +
  'focus:outline-none focus:border-brand-orange focus:ring-2 focus:ring-brand-orange/25 transition-colors';

// Styled <input type="file"> — orange "choose file" button + standard input look.
export const fileInputClass =
  inputClass +
  ' cursor-pointer file:me-3 file:rounded-lg file:border-0 file:bg-brand-orange-deep ' +
  'file:text-white file:px-3 file:py-1.5 file:font-bold';

export const btnPrimary =
  'inline-flex items-center justify-center gap-2 bg-brand-orange-deep hover:bg-brand-orange-deep/90 ' +
  'text-white font-bold py-3 px-5 rounded-xl transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-orange focus-visible:ring-offset-2 ' +
  'disabled:opacity-50 disabled:cursor-not-allowed text-sm cursor-pointer';

export const btnGhost =
  'inline-flex items-center justify-center gap-2 bg-white hover:bg-brand-surface ' +
  'text-brand-dark font-bold py-3 px-5 rounded-xl border border-brand-border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-orange focus-visible:ring-offset-2 ' +
  'disabled:opacity-50 disabled:cursor-not-allowed text-sm cursor-pointer';
