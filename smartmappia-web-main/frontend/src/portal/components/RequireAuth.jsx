// ---------------------------------------------------------------------
// Route guard. Redirects to /login when signed out; shows a friendly
// "wrong account type" screen when the role doesn't match.
// ---------------------------------------------------------------------
import { Navigate, useLocation, Link } from 'react-router-dom';
import { useAuth } from '../lib/AuthProvider';
import { useViewMode } from '../lib/ViewModeProvider';
import { roleHome } from '../lib/constants';
import { PortalShell, Card, Spinner, btnPrimary } from './ui';
import { tr } from '../../lib/i18n.js';

function FullScreenSpinner() {
  return (
    <PortalShell title={tr('Loading')}>
      <div className="flex justify-center py-24"><Spinner className="!w-8 !h-8" /></div>
    </PortalShell>
  );
}

function ProfileSyncError({ message, onRetry }) {
  return (
    <PortalShell title={tr('Account setup')}>
      <div className="max-w-md mx-auto">
        <Card className="p-6 text-center">
          <p className="text-brand-dark font-bold mb-1">{tr('Could not load your account')}</p>
          <p className="text-sm text-brand-grey mb-4">{message}</p>
          <button type="button" onClick={onRetry} className={btnPrimary}>
            {tr('Try again')}
          </button>
        </Card>
      </div>
    </PortalShell>
  );
}

export default function RequireAuth({ role, redirectWrongRole = false, children }) {
  const { loading, session, profile, role: userRole, profileLoading, profileError, refreshProfile } = useAuth();
  const { previewRole } = useViewMode();
  const location = useLocation();

  if (loading) return <FullScreenSpinner />;

  if (!session) {
    return <Navigate to={`/login?next=${encodeURIComponent(location.pathname)}`} replace />;
  }

  // Role-specific routes need the synced profile.
  if (role) {
    // Only while there is nothing to show yet. Swapping the page out during a
    // background refresh would reset it, and put a working driver offline.
    if (profileLoading && !profile) return <FullScreenSpinner />;

    if (profileError || !userRole) {
      return (
        <ProfileSyncError
          message={profileError || tr('Your profile is still syncing. Please try again.')}
          onRetry={() => refreshProfile()}
        />
      );
    }

    // An admin previewing as user/driver may enter that portal while keeping
    // their real admin role/JWT (see ViewModeProvider).
    const previewAllowed = userRole === 'admin' && previewRole === role;

    if (userRole !== role && !previewAllowed) {
      if (redirectWrongRole) {
        return <Navigate to={roleHome(userRole)} replace />;
      }
      return (
        <PortalShell title={tr('Wrong account type')}>
          <div className="max-w-md mx-auto">
            <Card className="p-6 text-center">
              <p className="text-brand-dark font-bold mb-1">{tr('This area is for {role}', { role })}s.</p>
              <p className="text-sm text-brand-grey mb-4">{tr('You are signed in as a {userRole}.', { userRole })}</p>
              <Link to={roleHome(userRole)} className={btnPrimary}>{tr('Go to your dashboard')}</Link>
            </Card>
          </div>
        </PortalShell>
      );
    }
  }

  return children;
}
