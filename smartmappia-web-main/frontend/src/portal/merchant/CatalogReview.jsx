import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import CategoryFilter from './CategoryFilter';
import { tr } from '../../lib/i18n.js';

export default function CatalogReview() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');
  useEffect(() => {
    let active = true;
    const refresh = () => api.merchantCatalogReview().then(value => { if (active) { setData(value); setError(''); } })
      .catch(err => { if (active) setError(err.message); });
    refresh();
    window.addEventListener('sm-catalog-changed', refresh);
    window.addEventListener('focus', refresh);
    return () => {
      active = false;
      window.removeEventListener('sm-catalog-changed', refresh);
      window.removeEventListener('focus', refresh);
    };
  }, []);
  if (error) return <p role="alert" className="p-4 text-red-700">{error}</p>;
  if (!data) return null;
  const draftCategories = [...new Set(data.drafts.map(item => item.category || tr('Uncategorized')))];
  const categoryOptions = draftCategories.map(category => ({
    value: category,
    label: category,
    count: data.drafts.filter(item => (item.category || 'Uncategorized') === category).length,
  }));
  const visibleDrafts = selectedCategory === 'all' ? data.drafts : data.drafts.filter(item => (item.category || 'Uncategorized') === selectedCategory);
  return <section className="mb-5 rounded-xl border border-brand-border bg-white p-4" aria-label={tr('Catalog review')}>
    <h2 className="font-bold">{tr('{merchant} catalog', { merchant: data.merchant })}</h2>
    <p className="text-sm mt-1">{tr('{total} catalog items · {available} available · {draftCount} drafts', { total: data.total, available: data.available, draftCount: data.draftCount })}</p>
    {data.draftCount > 0 && <details className="mt-3">
      <summary className="cursor-pointer font-semibold">{tr('Review drafts ({draftCount})', { draftCount: data.draftCount })}</summary>
      <p className="text-sm my-3">{tr('These items are excluded from customer checkout until their details and prices are confirmed.')}</p>
      <CategoryFilter options={categoryOptions} selected={selectedCategory} onChange={setSelectedCategory} total={data.draftCount} visible={visibleDrafts.length} />
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {visibleDrafts.map(item => <li key={item.source_key} className="border rounded-lg p-3 flex gap-3">
          {item.image_url && <img src={item.image_url} alt={item.name} className="w-16 h-16 object-contain" />}
          <div><p className="font-semibold">{item.name}</p><p className="text-xs">{tr('{category} · Draft', { category: item.category })}</p>
            <p className="text-sm text-amber-800">{item.review.join('; ')}</p></div>
        </li>)}
      </ul>
    </details>}
  </section>;
}
