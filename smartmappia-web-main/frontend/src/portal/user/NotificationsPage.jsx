import { ScreenSkeleton } from '../components/Loading';
// ---------------------------------------------------------------------
// Full notification inbox: /notifications  (spec section 5)
// The complete history of a user's real-time alerts across both Food
// Delivery and Pick & Drop, live-updating and deep-linking to tracking.
// ---------------------------------------------------------------------
import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, Check, Wifi } from 'lucide-react';
import { useNotifications } from '../lib/useNotifications';
import { notificationMeta, relativeTime } from '../lib/notifications';
import { PortalShell, Card } from '../components/ui';
import { TONE_CLASSES, roleHome } from '../lib/constants';
import { useAuth } from '../lib/AuthProvider';
import { tr } from '../../lib/i18n.js';

export default function NotificationsPage() {
  const navigate = useNavigate();
  const { role } = useAuth();
  const { items, loading, unreadCount, connected, markAllRead, seenAt } = useNotifications();

  // Opening the inbox clears the unread badge.
  useEffect(() => {
    if (unreadCount > 0) markAllRead();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const isUnread = (item) => {
    if (item.read_at !== undefined) return !item.read_at;
    const at = item.created_at || item.sent_at;
    if (!seenAt) return true;
    return at && new Date(at) > new Date(seenAt);
  };

  return (
    <PortalShell
      title={tr('Notifications')}
      subtitle={connected ? tr('Live updates on') : tr('Your recent alerts')}
      onBack={() => navigate(roleHome(role))}
      right={
        connected ? (
          <span className="inline-flex items-center gap-1 text-[10px] font-bold text-green-600 uppercase tracking-wider px-2">
            <Wifi className="w-3.5 h-3.5" /> {tr('Live')}
          </span>
        ) : null
      }
    >
      <div className="max-w-2xl mx-auto space-y-3">
        {items.length > 0 && (
          <div className="flex justify-end">
            <button
              type="button"
              onClick={markAllRead}
              className="text-xs font-bold text-brand-orange flex items-center gap-1 cursor-pointer hover:opacity-80"
            >
              <Check className="w-3.5 h-3.5" /> {tr('Mark all as read')}
            </button>
          </div>
        )}

        {loading && items.length === 0 && (
          <ScreenSkeleton kind="notifications" />
        )}

        {!loading && items.length === 0 && (
          <Card className="p-12 text-center">
            <Bell className="w-10 h-10 text-brand-grey/30 mx-auto mb-3" />
            <p className="font-bold text-brand-dark">{tr('No notifications yet')}</p>
            <p className="text-sm text-brand-grey mt-1">
              {tr('We\'ll alert you here the moment your driver accepts, arrives, or your order is on the way.')}
            </p>
          </Card>
        )}

        {items.map((item) => {
          const meta = notificationMeta(item.type, item.code);
          const Icon = meta.icon;
          const unread = isUnread(item);
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => navigate(meta.href)}
              className={`w-full text-start flex gap-3.5 p-4 rounded-[22px] shadow-[0_6px_24px_rgba(17,24,39,0.07)] transition-all cursor-pointer ${
                unread
                  ? 'bg-brand-peach'
                  : 'bg-white hover:shadow-md'
              }`}
            >
              <span
                className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${
                  unread
                    ? 'bg-brand-orange text-white'
                    : TONE_CLASSES[meta.tone] || 'bg-brand-peach2 text-brand-rust'
                }`}
              >
                <Icon className="w-4 h-4" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-2">
                  <span className="font-bold text-brand-black">{meta.title}</span>
                  {unread && <span className="w-2 h-2 rounded-full bg-brand-orange shrink-0" />}
                </span>
                {meta.body && <span className="block text-sm text-brand-grey mt-0.5 leading-snug">{meta.body}</span>}
                <span className="block text-[11px] font-semibold text-brand-grey/80 mt-1.5">
                  {relativeTime(item.created_at || item.sent_at)}
                </span>
              </span>
            </button>
          );
        })}
      </div>
    </PortalShell>
  );
}
