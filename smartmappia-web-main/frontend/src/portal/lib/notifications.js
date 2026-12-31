// ---------------------------------------------------------------------
// Notification presentation: maps the backend notification_events `type`
// strings to a human title, an icon, a color tone, and a deep link so the
// in-app bell (and the full Notifications page) can render them nicely.
//
// Types are logged by the backend for BOTH services (spec section 5):
//   Pick & Drop rides -> ride_driver_accepted / on_the_way / arrived /
//                        trip_started / completed / thank_you / cancelled
//   Food delivery     -> food_order_* / food_payment_* / food_rider_assigned /
//                        food_thank_you ...
// ---------------------------------------------------------------------
import {
  Car,
  Navigation,
  MapPin,
  CheckCircle2,
  XCircle,
  Heart,
  Bike,
  UtensilsCrossed,
  CreditCard,
  Bell,
  Wallet,
  AlarmClock,
} from 'lucide-react';
import { LOCALE, tr } from '../../lib/i18n.js';

// Where a notification opens when tapped. Codes deep-link to live tracking;
// without a code we fall back to the relevant history hub.
const rideHref = (code) => (code ? `/track/${code}` : '/transactions');
const ridePayHref = (code) => (code ? `/pay/${code}` : '/transactions');
const foodHref = (code) => (code ? `/food/track/${code}` : '/food/orders');

const META = {
  // --- Pick & Drop ride lifecycle ---
  ride_booking_confirmed: { title: tr('Ride booking created'), body: tr('Complete payment so we can find your driver.'), icon: CheckCircle2, tone: 'green', href: ridePayHref },
  ride_booking_created: { title: tr('New ride booking'), body: tr('A customer created a new airport transfer booking.'), icon: Car, tone: 'orange', href: () => '/admin' },
  ride_driver_accepted: { title: tr('A driver accepted your trip'), body: tr('Your driver is on the way to you.'), icon: Car, tone: 'green', href: rideHref },
  ride_driver_on_the_way: { title: tr('Your driver is on the way'), body: tr('Track their live location on the map.'), icon: Navigation, tone: 'blue', href: rideHref },
  ride_driver_arrived: { title: tr('Your driver has arrived'), body: tr('Please head to the pickup point.'), icon: MapPin, tone: 'green', href: rideHref },
  ride_trip_started: { title: tr('You\'re on your way'), body: tr('Your trip to the destination has started.'), icon: Navigation, tone: 'blue', href: rideHref },
  ride_completed: { title: tr('Trip completed'), body: tr('Your invoice is ready to download.'), icon: CheckCircle2, tone: 'green', href: rideHref },
  ride_thank_you: { title: tr('Thank you for riding with Smart Mappia'), body: tr('We hope to see you again soon!'), icon: Heart, tone: 'orange', href: rideHref },
  ride_cancelled: { title: tr('Your trip was cancelled'), body: tr('This booking was cancelled.'), icon: XCircle, tone: 'red', href: rideHref },
  ride_finding_new_driver: { title: tr('Finding you a new driver'), body: tr('Your previous driver became unavailable — a nearby driver is being assigned.'), icon: Car, tone: 'orange', href: rideHref },
  ride_cancelled_by_you: { title: tr('You cancelled a ride'), body: tr('It was passed on to the next-nearest driver.'), icon: XCircle, tone: 'grey', href: () => '/driver' },
  ride_reclaimed: { title: tr('A ride was reassigned'), body: tr('You went offline, so it was offered to another driver.'), icon: XCircle, tone: 'grey', href: () => '/driver' },
  ride_offer: { title: tr('New ride request'), body: tr('A nearby trip is available.'), icon: Bell, tone: 'blue', href: () => '/driver' },

  // --- Food delivery lifecycle ---
  food_order_placed: { title: tr('Food order placed'), body: tr('Your restaurant order was created successfully.'), icon: CheckCircle2, tone: 'green', href: foodHref },
  admin_food_order_created: { title: tr('New food order'), body: tr('A customer placed a new restaurant order.'), icon: UtensilsCrossed, tone: 'orange', href: () => '/admin' },
  merchant_food_order_created: { title: tr('New restaurant order'), body: tr('Review the new order in your restaurant portal.'), icon: UtensilsCrossed, tone: 'orange', href: () => '/merchant' },
  delivery_offer: { title: tr('New delivery request'), body: tr('A nearby food delivery is available.'), icon: Bike, tone: 'blue', href: () => '/driver' },
  food_order_accepted: { title: tr('Restaurant accepted your order'), body: tr('The kitchen will start preparing it shortly.'), icon: CheckCircle2, tone: 'blue', href: foodHref },
  food_order_rejected: { title: tr('Order rejected'), body: tr('The restaurant could not accept your order.'), icon: XCircle, tone: 'red', href: foodHref },
  food_order_preparing: { title: tr('Your order is being prepared'), body: tr('The restaurant is cooking your food.'), icon: UtensilsCrossed, tone: 'blue', href: foodHref },
  // tone must be a TONE_CLASSES key (constants.js) — 'orange' is not one and
  // falls back to grey, which is why these use amber.
  food_order_preparing_reminder: { title: tr('Start preparing this order'), body: tr('An order is still waiting. Tap "Start preparing" so the customer knows the kitchen began.'), icon: AlarmClock, tone: 'amber', href: () => '/merchant' },
  // ?tab= lands on the Restaurant Orders tab rather than the overview — this
  // alert is only actionable there. AdminPage reads it on mount.
  admin_food_order_preparing_overdue: { title: tr('Restaurant has not started preparing'), body: tr('An order is past the reminder window and still not in the kitchen.'), icon: AlarmClock, tone: 'red', href: () => '/admin?tab=restaurant' },
  food_order_delayed: { title: tr('Your order is taking a little longer'), body: tr('We are following up with the restaurant.'), icon: AlarmClock, tone: 'amber', href: foodHref },
  food_order_ready: { title: tr('Your order is ready'), body: tr('Waiting for a rider to pick it up.'), icon: UtensilsCrossed, tone: 'blue', href: foodHref },
  food_rider_assigned: { title: tr('A rider is assigned to your order'), body: tr('They are heading to the restaurant.'), icon: Bike, tone: 'blue', href: foodHref },
  food_delivery_assigned: { title: tr('New delivery assigned'), body: tr('Open the driver portal for delivery details.'), icon: Bike, tone: 'blue', href: () => '/driver' },
  food_order_out_for_delivery: { title: tr('Your order was picked up'), body: tr('Your rider is on the way to you.'), icon: Bike, tone: 'blue', href: foodHref },
  food_finding_new_rider: { title: tr('Finding you a new rider'), body: tr('Your previous rider became unavailable — a nearby rider is being assigned.'), icon: Bike, tone: 'orange', href: foodHref },
  food_delivery_cancelled: { title: tr('You cancelled a delivery'), body: tr('It was passed on to the next-nearest rider.'), icon: XCircle, tone: 'grey', href: () => '/driver' },
  food_delivery_reclaimed: { title: tr('A delivery was reassigned'), body: tr('You went offline, so it was offered to another rider.'), icon: XCircle, tone: 'grey', href: () => '/driver' },
  food_order_delivered: { title: tr('Your order was delivered'), body: tr('Enjoy your meal! Your receipt is ready.'), icon: CheckCircle2, tone: 'green', href: foodHref },
  food_order_cancelled: { title: tr('Your order was cancelled'), body: tr('This order will not be delivered.'), icon: XCircle, tone: 'red', href: foodHref },
  food_thank_you: { title: tr('Thank you for ordering with Smart Mappia'), body: tr('We hope you enjoyed your meal!'), icon: Heart, tone: 'orange', href: foodHref },
  food_payment_confirmed: { title: tr('Payment confirmed'), body: tr('Your payment was received successfully.'), icon: CreditCard, tone: 'green', href: foodHref },
  food_payment_rejected: { title: tr('Payment could not be verified'), body: tr('Please submit your payment again.'), icon: XCircle, tone: 'red', href: foodHref },
  food_payment_refunded: { title: tr('Payment refunded'), body: tr('Your payment has been refunded.'), icon: Wallet, tone: 'grey', href: foodHref },

  // --- Receipts an admin has to check ---
  admin_food_receipt: { title: tr('Food order receipt to check'), body: tr('Check that the money arrived, then confirm it.'), icon: Wallet, tone: 'amber', href: () => '/admin?tab=restaurant' },
  admin_ride_receipt: { title: tr('Ride receipt to check'), body: tr('Check that the money arrived, then confirm it.'), icon: Wallet, tone: 'amber', href: () => '/admin?tab=bookings' },
  shop_payment_pending: { title: tr('Shop order receipt to check'), body: tr('Check that the money arrived, then confirm it.'), icon: Wallet, tone: 'amber', href: () => '/admin?tab=shop' },

  // --- Merchant / system ---
  service_suspended: { title: tr('Service suspended'), body: tr('Your account service was suspended.'), icon: XCircle, tone: 'red', href: () => '/merchant' },
  credit_replenished: { title: tr('Credit replenished'), body: tr('Your platform credit was topped up.'), icon: Wallet, tone: 'green', href: () => '/merchant' },
};

const FALLBACK = { title: tr('Notification'), body: '', icon: Bell, tone: 'grey', href: () => '/notifications' };

export function notificationMeta(type, code = null) {
  const m = META[type] || FALLBACK;
  return {
    title: m.title,
    body: m.body,
    icon: m.icon,
    tone: m.tone,
    href: typeof m.href === 'function' ? m.href(code) : '/notifications',
  };
}

// Compact "3m ago" / "2h ago" / date for the notification list.
export function relativeTime(iso) {
  if (!iso) return '';
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return '';
  const diff = Math.max(0, Date.now() - then);
  const min = Math.floor(diff / 60000);
  if (min < 1) return tr('Just now');
  if (min < 60) return tr('{n}m ago', { n: min });
  const hr = Math.floor(min / 60);
  if (hr < 24) return tr('{n}h ago', { n: hr });
  const day = Math.floor(hr / 24);
  if (day < 7) return tr('{n}d ago', { n: day });
  return new Date(iso).toLocaleDateString(LOCALE);
}
