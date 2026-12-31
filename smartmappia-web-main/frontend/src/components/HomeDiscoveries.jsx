// Home page food sections, built only from real menu photos of restaurants
// that are taking orders. Nothing here is a stock picture or an invented dish.
import { Link } from 'react-router-dom';
import { ArrowRight, MapPin } from 'lucide-react';
import { fmtSAR } from '../portal/lib/constants';
import { useFoodDiscoveries } from '../lib/useFoodDiscoveries';
import { tr } from '../lib/i18n.js';

const hideBroken = (event) => { event.currentTarget.style.visibility = 'hidden'; };
const searchLink = (q) => `/food?q=${encodeURIComponent(q)}`;

export function FoodHero({ dishes = [], cravings = [] }) {
  const photos = dishes.slice(0, 3);
  return (
    <section className="food-hero" aria-label={tr('Food delivery')}>
      <div className="food-hero-copy">
        <p className="food-hero-kicker"><MapPin className="w-3.5 h-3.5" aria-hidden="true" /> {tr('Delivered across Riyadh')}</p>
        <h1>{tr('Your favorites,')} <em>{tr('delivered fast.')}</em></h1>
        <p className="food-hero-text">{tr('Order from Filipino restaurants and follow your rider on the map.')}</p>
        <Link to="/food" className="food-hero-button">{tr('Order now')} <ArrowRight className="w-4 h-4" aria-hidden="true" /></Link>
        {cravings.length > 0 && (
          <div className="food-hero-chips" aria-label={tr('Popular searches')}>
            {cravings.slice(0, 4).map(({ label, q }) => <Link key={q} to={searchLink(q)}>{label}</Link>)}
          </div>
        )}
      </div>
      {photos.length > 0 && (
        <div className="food-hero-photos" data-count={photos.length} aria-hidden="true">
          {photos.map((dish) => <img key={dish.id} src={dish.image} alt="" onError={hideBroken} />)}
        </div>
      )}
    </section>
  );
}

export default function HomeDiscoveries({ cravings = [], dishes = [] }) {
  return (
    <>
      {cravings.length > 0 && (
        <section aria-labelledby="craving-title">
          <h2 id="craving-title" className="home-title">{tr('What are you craving?')}</h2>
          <div className="craving-grid">
            {cravings.map(({ label, q, image }) => (
              <Link key={q} to={searchLink(q)}>
                <img src={image} alt="" loading="lazy" onError={hideBroken} />
                <span>{label}</span>
              </Link>
            ))}
          </div>
        </section>
      )}
      {dishes.length > 0 && (
        <section aria-labelledby="discover-title">
          <h2 id="discover-title" className="home-title">{tr('Discover something new')}</h2>
          <div className="dish-grid">
            {dishes.map((dish) => (
              <Link key={dish.id} to={`/food/r/${dish.merchantId}`}>
                <img src={dish.image} alt="" loading="lazy" onError={hideBroken} />
                <strong>{dish.name}</strong>
                <span>{dish.merchantName}</span>
                <b>{fmtSAR(dish.price)}</b>
              </Link>
            ))}
          </div>
        </section>
      )}
    </>
  );
}

export function DesktopDiscoveries() {
  const { cravings, dishes } = useFoodDiscoveries();
  if (!cravings.length && !dishes.length) return null;
  return (
    <div className="px-6 md:px-16 lg:px-20 py-14">
      <div className="max-w-7xl mx-auto space-y-12"><HomeDiscoveries cravings={cravings} dishes={dishes} /></div>
    </div>
  );
}
