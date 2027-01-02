// ---------------------------------------------------------------------
// RideMap that draws the REAL road route between `from` and `to` (via the
// backend /api/route proxy), falling back to `fallbackLine` (a straight
// [a,b] guide) when routing is unavailable. It keeps the route lookup OUT of
// the big page components — every other prop passes straight through to RideMap.
// `onRoad` gets the road { distanceKm, durationMin } still to go, or null.
// ---------------------------------------------------------------------
import { useEffect } from 'react';
import RideMap from './RideMap';
import { useRoadRoute } from '../lib/useRoadRoute';

export default function RoutedRideMap({ from, to, fallbackLine = null, onRoad, ...rideMapProps }) {
  const route = useRoadRoute(from, to);
  const { distanceKm, durationMin } = route || {};
  useEffect(() => {
    onRoad?.(distanceKm != null ? { distanceKm, durationMin } : null);
  }, [onRoad, distanceKm, durationMin]);
  return <RideMap {...rideMapProps} line={route?.coords ?? fallbackLine} />;
}
