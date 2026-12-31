import './auth.css';
import AuthHeader from './AuthHeader';
import AuthFooter from './AuthFooter';
import ThemeToggle from '../../components/ThemeToggle';
import LanguageToggle from '../../components/LanguageToggle';

// Shared shell for every auth screen: back arrow + logo header, card, footer links.
export default function AuthMobileLayout({ onBack, children, showBack = true }) {
  return (
    <div className="auth-mobile-layout">
      <ThemeToggle className="fixed top-[calc(1rem+env(safe-area-inset-top,0px))] end-4 z-50" />
      <LanguageToggle className="fixed top-[calc(1rem+env(safe-area-inset-top,0px))] end-15 z-50" />
      <div className="auth-mobile-content">
        <AuthHeader onBack={onBack} showBack={showBack} />
        <div className="auth-card">{children}</div>
      </div>
      <AuthFooter />
    </div>
  );
}
