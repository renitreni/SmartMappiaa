import { useRef, useState } from 'react';
import { CalendarDays, ChevronRight, LogOut, Menu, PanelLeftClose, PanelLeftOpen, RefreshCw, Search, UserRound, X } from 'lucide-react';
import {
  DropdownMenu, DropdownMenuTrigger, DropdownMenuContent,
  DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuItem,
} from '@/components/ui/dropdown-menu';
import { useAuth } from '../lib/AuthProvider';
import NotificationBell from '../components/NotificationBell';
import SoundToggle from '../components/SoundToggle';
import ThemeToggle from '../components/ThemeToggle';
import '../admin/admin.css';
import './portal-theme.css';

function Navigation({ pages, groups, brand, portal, activeTab, select, close, collapsed = false }) {
  const [query, setQuery] = useState('');
  const matches = pages.filter(item => item.label.toLowerCase().includes(query.trim().toLowerCase()));
  return <>
    <div className="ac-brand">
      <img src="/mappia-new-logo.png" alt="" />
      <div>Smart Mappia<small>{brand}</small></div>
      {close && <button aria-label="Close navigation" onClick={close}><X size={20} /></button>}
    </div>
    <label className="ac-search">
      <Search size={17} />
      <input type="search" aria-label="Find a page" placeholder="Find a page" value={query}
        onChange={event => setQuery(event.target.value)}
        onKeyDown={event => {
          if (event.key === 'Enter' && matches.length === 1) {
            select(matches[0].id);
            setQuery('');
          }
        }} />
    </label>
    <nav aria-label={portal + " sections"}>
      {Object.entries(groups).map(([group, ids]) => {
        const items = ids.map(id => matches.find(item => item.id === id)).filter(Boolean);
        return items.length > 0 && <section key={group}>
          <h2>{group}</h2>
          {items.map(({ id, icon: Icon, label }) =>
            <button key={id} title={collapsed ? label : undefined} aria-label={label} aria-current={activeTab === id ? 'page' : undefined}
              onClick={() => { select(id); setQuery(''); }}>
              <Icon size={18} />{!collapsed && label}
            </button>)}
        </section>;
      })}
      {!matches.length && <p className="p-3 text-sm">No matching pages</p>}
    </nav>
  </>;
}

export default function ControlLayout({ pages, groups, brand, portal, profileLabel, activeTab, onTabChange, onRefresh, children }) {
  const sidebarKey = 'smartmappia.' + portal.toLowerCase() + '.sidebarCollapsed';
  const nav = { pages, groups, brand, portal };
  const { user, profile, signOut } = useAuth();
  const drawer = useRef(null);
  const [collapsed, setCollapsed] = useState(() => {
    try { return localStorage.getItem(sidebarKey) === 'true'; }
    catch { return false; }
  });
  const toggleLabel = collapsed ? 'Expand sidebar' : 'Collapse sidebar';
  function toggleSidebar() {
    setCollapsed(!collapsed);
    try { localStorage.setItem(sidebarKey, String(!collapsed)); }
    catch { /* Keep the current layout when storage is unavailable. */ }
  }
  const page = pages.find(item => item.id === activeTab);
  const group = Object.keys(groups).find(name => groups[name].includes(activeTab));
  function select(id) {
    drawer.current.close();
    onTabChange(id);
  }
  return (
    <div className="ac-shell" data-portal={portal} data-collapsed={collapsed}>
      <aside id="portal-sidebar" className="ac-side">
        <Navigation {...nav} key={String(collapsed)} collapsed={collapsed} activeTab={activeTab} select={select} />
      </aside>
      <dialog ref={drawer} className="ac-side ac-drawer" aria-label={portal + " navigation"}
        onClick={event => { if (event.clientX > event.currentTarget.offsetWidth) drawer.current.close(); }}>
        <Navigation {...nav} activeTab={activeTab} select={select} close={() => drawer.current.close()} />
      </dialog>
      <div className="min-w-0">
        <header className="ac-header">
          <button className="ac-menu" aria-label="Open navigation" onClick={() => drawer.current.showModal()}><Menu size={21} /></button>
          <button className="ac-collapse" type="button" onClick={toggleSidebar}
            aria-label={toggleLabel} title={toggleLabel} aria-expanded={!collapsed} aria-controls="portal-sidebar">
            {collapsed ? <PanelLeftOpen size={19} /> : <PanelLeftClose size={19} />}
          </button>
          <div className="ac-crumb">{group}<ChevronRight size={15} /><strong>{page.label}</strong></div>
          <strong className="ac-mobile-brand">Smart Mappia</strong>
          <div className="ac-tools">
            {onRefresh && <button aria-label="Refresh dashboard" title="Refresh" onClick={onRefresh}><RefreshCw size={17} /></button>}
            <ThemeToggle />
            <SoundToggle />
            <NotificationBell />
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  aria-label={portal + " profile"} data-profile
                  className="grid size-10 place-items-center rounded-full bg-linear-to-br from-brand-orange to-brand-red text-white shadow-sm cursor-pointer focus-visible:ring-2 focus-visible:ring-brand-orange focus-visible:ring-offset-2"
                >
                  <UserRound className="size-5" aria-hidden="true" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" sideOffset={8} className="w-64 max-w-[calc(100vw-1.5rem)] bg-white rounded-xl p-2">
                <DropdownMenuLabel className="break-words">
                  <span className="block font-bold">{profile?.fullName || profileLabel}</span>
                  <span className="block text-xs font-normal text-brand-grey break-all">{user?.email}</span>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={() => signOut()} className="cursor-pointer gap-2">
                  <LogOut className="size-4" />
                  Sign out
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>
        <main className="operations ac-main">
          <div className="ac-title">
            <h1>{page.title || (activeTab === 'overview' ? 'Dashboard' : page.label)}</h1>
            <span><CalendarDays size={16} />{new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}</span>
          </div>
          {children}
        </main>
      </div>
    </div>
  );
}
