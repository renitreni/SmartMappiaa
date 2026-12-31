import { useState, useEffect } from "react";
import { Link, useLocation } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import {
  Home,
  Info,
  Sparkles,
  Lightbulb,
  HelpCircle,
  Headphones,
  LogOut,
  LayoutDashboard,
  UserCircle,
  ShoppingCart,
  Smartphone,
  Download,
} from "lucide-react";
import { useAuth } from "../portal/lib/AuthProvider";
import { roleHome } from "../portal/lib/constants";
import { isNativeApp, isAndroidPreview, setAndroidPreview } from "../portal/lib/platformView";
import { UserMenu } from "../portal/components/ui";
import ThemeToggle from "../portal/components/ThemeToggle";
import LanguageToggle from "../portal/components/LanguageToggle";
import { useTheme } from "../portal/lib/theme";
import { isRTL, tr } from '../lib/i18n.js';

// Absolute paths (not bare "#anchor") since Navbar renders on more than one
// route (/, /services) — a bare hash would try to jump within whatever page
// it's currently on instead of back to the landing page section.
const menuLinks = [
  { name: tr('Home'),         to: "/",              Icon: Home },
  { name: tr('Services'),     to: "/services",      Icon: Sparkles },
  { name: tr('How It Works'), to: "/#how-it-works", Icon: Lightbulb },
  // Follows scroll order: About now sits near the bottom of the landing page,
  // so listing it second sent people to the end of a page they had not read.
  { name: tr('About'),        to: "/#about",        Icon: Info },
  { name: tr("FAQ"),          to: "/#faq",          Icon: HelpCircle },
  { name: tr('Support'),      to: "/support",       Icon: Headphones },
];

// "Home" is only current while the landing page is at the top — once one of
// the anchored sections is open that section owns the highlight. Anchor links
// must compare the hash too, otherwise nothing but Home can ever look active.
function isMenuLinkActive(link, location) {
  const [path, hash] = link.to.split("#");
  if (path !== location.pathname) return false;
  if (hash) return location.hash === `#${hash}`;
  if (link.to === "/") return location.hash === "";
  return true;
}

function AuthActions({ mobile = false, onNavigate }) {
  const { session, user, profile, role, profileLoading, signOut } = useAuth();

  const wrapClass = mobile
    ? "flex flex-col gap-2"
    : "flex items-center gap-2 shrink-0";

  if (session && profileLoading) {
    return (
      <div className={wrapClass}>
        <span className="text-xs font-bold text-brand-grey px-3 py-2">{tr('Loading…')}</span>
      </div>
    );
  }

  if (session && role) {
    const dashboardPath = role !== "passenger" ? roleHome(role) : null;
    const dashboardLabel =
      role === "admin"
        ? tr('Admin dashboard')
        : role === "driver"
          ? tr('Driver dashboard')
          : role === "merchant"
            ? tr('Business dashboard')
            : null;

    return (
      <div className={wrapClass}>
        {dashboardPath && (
          <Link
            to={dashboardPath}
            onClick={onNavigate}
            className={
              mobile
                ? "flex items-center justify-center gap-2 w-full font-black py-3.5 rounded-2xl text-sm text-brand-dark border border-brand-border cursor-pointer"
                : "inline-flex items-center gap-1.5 whitespace-nowrap text-sm font-bold px-3 py-2 rounded-full cursor-pointer text-brand-dark hover:text-brand-orange hover:bg-orange-50 transition-colors"
            }
          >
            <LayoutDashboard className="w-4 h-4" />
            {mobile ? dashboardLabel : tr('Dashboard')}
          </Link>
        )}

        {role === "passenger" && (
          <>
            <Link to="/services/food" onClick={onNavigate}>
              {mobile ? (
                <span className="block text-center w-full bg-brand-orange text-white font-black py-4 rounded-2xl text-sm cursor-pointer shadow-lg shadow-brand-orange/25">
                  {tr('Order Now')}
                </span>
              ) : (
                <motion.span
                  whileHover={{ scale: 1.05, y: -1 }}
                  whileTap={{ scale: 0.95 }}
                  transition={{ type: "spring", stiffness: 400, damping: 18 }}
                  className="inline-block whitespace-nowrap bg-brand-orange text-white text-xs font-black px-5 py-3 rounded-full cursor-pointer shadow-md shadow-brand-orange/25 hover:shadow-xl hover:shadow-brand-orange/30 transition-shadow duration-300"
                >
                  {tr('Order Now')}
                </motion.span>
              )}
            </Link>
            <Link to="/book" onClick={onNavigate}>
              {mobile ? (
                <span className="block text-center w-full font-black py-3.5 rounded-2xl text-sm text-brand-dark border border-brand-border cursor-pointer">
                  {tr('Book a Ride')}
                </span>
              ) : (
                <span className="inline-block whitespace-nowrap text-xs font-black px-4 py-3 rounded-full cursor-pointer text-brand-dark border border-brand-border hover:border-brand-orange/40 hover:text-brand-orange transition-colors">
                  {tr('Book a Ride')}
                </span>
              )}
            </Link>
          </>
        )}

        {mobile ? (
          <>
            <Link
              to="/profile"
              onClick={onNavigate}
              className="flex items-center justify-center gap-2 w-full font-black py-3 rounded-2xl text-sm text-brand-dark border border-brand-border cursor-pointer"
            >
              <UserCircle className="w-4 h-4" />
              {profile?.fullName || user?.email?.split("@")[0] || tr('My Profile')}
            </Link>
            <button
              type="button"
              onClick={() => {
                onNavigate?.();
                signOut();
              }}
              className="flex items-center justify-center gap-2 w-full font-black py-3 rounded-2xl text-sm text-brand-grey border border-brand-border cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              {tr('Sign out')}
            </button>
          </>
        ) : (
          // Desktop: avatar + name dropdown (My Profile / Order History /
          // Payment methods / Logout) — same menu as the portal header.
          <UserMenu />
        )}
      </div>
    );
  }

  return (
    <div className={wrapClass}>
      <Link
        to="/login"
        onClick={onNavigate}
        className={
          mobile
            ? "block text-center w-full font-black py-3 rounded-2xl text-sm text-brand-dark border border-brand-border cursor-pointer"
            : "whitespace-nowrap text-sm font-bold px-3 py-2 rounded-full cursor-pointer text-brand-dark hover:text-brand-orange transition-colors"
        }
      >
        {tr('Log in')}
      </Link>
      <Link to="/services/food" onClick={onNavigate}>
        {mobile ? (
          <span className="block text-center w-full bg-brand-orange text-white font-black py-4 rounded-2xl text-sm cursor-pointer shadow-lg shadow-brand-orange/25">
            {tr('Order Now')}
          </span>
        ) : (
          <motion.span
            whileHover={{ scale: 1.05, y: -1 }}
            whileTap={{ scale: 0.95 }}
            transition={{ type: "spring", stiffness: 400, damping: 18 }}
            className="inline-block whitespace-nowrap bg-brand-orange text-white text-xs font-black px-5 py-3 rounded-full cursor-pointer shadow-md shadow-brand-orange/25 hover:shadow-xl hover:shadow-brand-orange/30 transition-shadow duration-300"
          >
            {tr('Order Now')}
          </motion.span>
        )}
      </Link>
      <Link
        to="/signup"
        onClick={onNavigate}
        className={
          mobile
            ? "block text-center w-full font-black py-3 rounded-2xl text-sm text-brand-grey border border-brand-border cursor-pointer"
            : "whitespace-nowrap text-sm font-bold px-3 py-2 rounded-full cursor-pointer text-brand-grey hover:text-brand-orange transition-colors"
        }
      >
        {tr('Sign up')}
      </Link>
    </div>
  );
}

const Navbar = () => {
  const [isOpen, setIsOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [hoveredLink, setHoveredLink] = useState(null);
  const location = useLocation();
  const { isDark } = useTheme();

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 10);
    window.addEventListener("scroll", onScroll);
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    document.body.style.overflow = isOpen ? "hidden" : "";
    return () => { document.body.style.overflow = ""; };
  }, [isOpen]);

  return (
    <>
      <motion.nav
        data-site-nav
        animate={{
          backgroundColor: `rgba(${isDark ? "15,18,24" : "255,255,255"},${scrolled ? 0.97 : 0.8})`,
          boxShadow: scrolled
            ? "0 8px 32px rgba(249,115,22,0.10), 0 2px 8px rgba(0,0,0,0.06)"
            : "0 2px 4px rgba(0,0,0,0.04)",
        }}
        transition={{ duration: 0.3, ease: "easeOut" }}
        className="w-full min-h-20 pt-[env(safe-area-inset-top,0px)] border-b border-brand-border
                   px-4 sm:px-6 md:px-20 flex items-center justify-between
                   fixed top-0 start-0 z-50"
      >
        <Link to="/" className="flex items-center gap-2.5 shrink-0" aria-label={tr('Smart Mappia home')}>
          <motion.div
            whileHover={{ scale: 1.1, rotate: -5 }}
            transition={{ type: "spring", stiffness: 320, damping: 14 }}
            className="w-10 h-10 shrink-0 flex items-center justify-center"
          >
            <img
              src="/mappia-icon-transparent.png"
              alt=""
              aria-hidden="true"
              className="w-full h-full object-contain"
            />
          </motion.div>
          <span className="text-lg max-[380px]:text-base font-black tracking-tight whitespace-nowrap text-brand-black">
            Smart <span className="text-brand-orange">Mappia</span>
          </span>
        </Link>

        <div className="hidden 2xl:flex items-center gap-1 ms-auto me-0">
          <ul className="flex items-center gap-0.5 text-sm font-semibold">
            {menuLinks.map((link, index) => {
              const active = isMenuLinkActive(link, location);
              return (
              <li key={index}>
                <Link
                  to={link.to}
                  aria-current={
                    active ? (link.to.includes("#") ? "location" : "page") : undefined
                  }
                  onMouseEnter={() => setHoveredLink(index)}
                  onMouseLeave={() => setHoveredLink(null)}
                  className={`relative flex items-center whitespace-nowrap px-2.5 py-2 rounded-full
                             transition-colors duration-150 ${
                               active
                                 ? "text-brand-orange"
                                 : "text-brand-grey hover:text-brand-orange"
                             }`}
                >
                  {(hoveredLink === index || active) && (
                    <motion.span
                      layoutId="nav-pill"
                      className="absolute inset-0 bg-orange-50 rounded-full"
                      transition={{ type: "spring", stiffness: 380, damping: 32 }}
                    />
                  )}
                  <span className="relative z-10">{link.name}</span>
                </Link>
              </li>
              );
            })}
          </ul>

          <span className="w-px h-6 bg-brand-border mx-2" aria-hidden="true" />

          <Link
            to="/services/food"
            title={tr('Browse marketplace')}
            aria-label={tr('Browse marketplace')}
            className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-brand-orange/10 text-brand-orange hover:bg-brand-orange hover:text-white transition-colors shrink-0"
          >
            <ShoppingCart className="w-4 h-4" />
          </Link>

          <LanguageToggle className="!rounded-full !h-10 !px-3.5" />
          <ThemeToggle className="!rounded-full !w-10 !h-10" />

          <AuthActions />
        </div>

        <div className="flex items-center gap-1 2xl:hidden">
          <LanguageToggle />
          <ThemeToggle />
          {location.pathname === "/" && (
            <Link
              to="/shop"
              title={tr('Cart')}
              aria-label={tr('Cart')}
              className="inline-flex items-center justify-center w-10 h-10 rounded-xl text-brand-orange hover:bg-orange-50 transition-colors"
            >
              <ShoppingCart className="w-5 h-5" />
            </Link>
          )}
          <button
            onClick={() => setIsOpen(!isOpen)}
            aria-label={tr('Toggle menu')}
            className="block focus:outline-none z-50 cursor-pointer p-2 rounded-xl hover:bg-orange-50 transition-colors"
          >
            <div className="w-6 h-[18px] flex flex-col justify-between">
              <motion.span
                animate={isOpen ? { rotate: 45, y: 8 } : { rotate: 0, y: 0 }}
                transition={{ type: "spring", stiffness: 300, damping: 22 }}
                className="block h-0.5 w-full bg-current text-brand-dark rounded-full"
              />
              <motion.span
                animate={isOpen ? { opacity: 0, scaleX: 0 } : { opacity: 1, scaleX: 1 }}
                transition={{ duration: 0.18 }}
                className="block h-0.5 w-full bg-current text-brand-dark rounded-full"
              />
              <motion.span
                animate={isOpen ? { rotate: -45, y: -8 } : { rotate: 0, y: 0 }}
                transition={{ type: "spring", stiffness: 300, damping: 22 }}
                className="block h-0.5 w-full bg-current text-brand-dark rounded-full"
              />
            </div>
          </button>
        </div>
      </motion.nav>

      <AnimatePresence>
        {isOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.22 }}
              onClick={() => setIsOpen(false)}
              className="fixed inset-0 bg-black/30 z-40 2xl:hidden"
            />

            <motion.div
              data-mobile-menu
              initial={{ x: isRTL ? "-100%" : "100%" }}
              animate={{ x: 0 }}
              exit={{ x: isRTL ? "-100%" : "100%" }}
              transition={{ type: "tween", duration: 0.22, ease: "easeOut" }}
              style={{ willChange: "transform" }}
              className="fixed top-0 end-0 h-full w-72 bg-white
                         rounded-s-3xl z-45 2xl:hidden
                         flex flex-col justify-between shadow-2xl overflow-hidden"
            >
              <div className="absolute top-0 left-0 right-0 h-1
                              bg-gradient-to-r from-brand-orange/50 to-brand-orange
                              rounded-ss-3xl" />

              <div className="pt-28 px-6">
                <ul className="flex flex-col gap-0.5">
                  {menuLinks.map((link, index) => {
                    const active = isMenuLinkActive(link, location);
                    return (
                    <li key={index}>
                      <Link
                        to={link.to}
                        aria-current={
                          active ? (link.to.includes("#") ? "location" : "page") : undefined
                        }
                        onClick={() => setIsOpen(false)}
                        className={`flex items-center gap-3 px-4 py-3 rounded-2xl
                                   hover:text-brand-orange
                                   hover:bg-orange-50 transition-all duration-150
                                   font-semibold text-base group ${
                                     active
                                       ? "text-brand-orange bg-orange-50"
                                       : "text-brand-grey"
                                   }`}
                      >
                        <link.Icon className="w-5 h-5 text-brand-orange shrink-0" strokeWidth={2} />
                        <span>{link.name}</span>
                        <span className="ms-auto text-brand-orange text-sm
                                         opacity-0 group-hover:opacity-100
                                         transition-opacity duration-150">
                          {isRTL ? '←' : '→'}
                        </span>
                      </Link>
                    </li>
                    );
                  })}
                </ul>
              </div>

              <motion.div
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.38 }}
                className="p-6 space-y-2.5"
              >
                {!isNativeApp() && (
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setIsOpen(false);
                        setAndroidPreview(!isAndroidPreview());
                      }}
                      className="flex items-center justify-center gap-1.5 w-full font-bold py-2.5 px-2 rounded-2xl text-[11px] text-brand-dark bg-brand-warm border border-brand-orange/25 hover:border-brand-orange cursor-pointer transition-colors"
                    >
                      <Smartphone className="w-3.5 h-3.5 text-brand-orange shrink-0" />
                      {isAndroidPreview() ? tr('Web View') : tr('Android View')}
                    </button>
                    <a
                      href="/downloads/smartmappia-android.apk"
                      download="SmartMappia-Android.apk"
                      onClick={() => setIsOpen(false)}
                      className="flex items-center justify-center gap-1.5 w-full font-bold py-2.5 px-2 rounded-2xl text-[11px] text-white bg-brand-dark hover:bg-brand-black transition-colors"
                    >
                      <Download className="w-3.5 h-3.5 text-brand-orange shrink-0" />
                      {tr('Get APK')}
                    </a>
                  </div>
                )}
                <AuthActions mobile onNavigate={() => setIsOpen(false)} />
              </motion.div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </>
  );
};

export default Navbar;
