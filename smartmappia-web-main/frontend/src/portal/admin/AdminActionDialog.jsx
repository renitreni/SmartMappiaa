import { useEffect, useRef, useState } from 'react';
import { api } from '../lib/api';
import { notifySuccess } from '../lib/notify';
import { btnPrimary, inputClass } from '../components/ui';
import { tr } from '../../lib/i18n.js';

export function AdminActionDialog({ title, close, children }) {
  const ref = useRef(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog ref={ref} onCancel={close} aria-label={title}
      className="m-auto w-[min(32rem,94vw)] max-h-[88dvh] rounded-2xl bg-white p-5 text-brand-dark backdrop:bg-black/50">
      <header className="mb-4 flex items-center justify-between gap-3">
        <h2 className="font-bold break-all">{title}</h2>
        <button type="button" onClick={close} className="p-2 text-brand-rust">{tr('Close')}</button>
      </header>
      {children}
    </dialog>
  );
}

export function AssignDriverDialog({ code, assign, close, saved }) {
  const [drivers, setDrivers] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let active = true;
    async function load() {
      const rows = [];
      for (let page = 1; active; page++) {
        const res = await api.adminDrivers({ page, limit: 200, filters: { driver_approved: true } });
        rows.push(...res.data);
        if (page >= res.pagination.totalPages) break;
      }
      if (active) setDrivers(rows);
    }
    load().catch(() => { if (active) setError(tr('Could not load drivers.')); });
    return () => { active = false; };
  }, []);

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    try {
      await assign(code, event.currentTarget.elements.driver.value);
      saved();
      notifySuccess(tr('Driver assigned'));
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return <AdminActionDialog title={`${tr('Assign driver to')} ` + code} close={close}>
    {error && <p role="alert">{error}</p>}
    {!drivers && !error && <p>{tr('Loading drivers...')}</p>}
    {drivers?.length === 0 && <p>{tr('No approved drivers available.')}</p>}
    {drivers?.length > 0 && <form onSubmit={submit} className="space-y-4">
      <select className={inputClass} aria-label={tr('Approved driver')} name="driver" required defaultValue="">
        <option value="">{tr('Select a driver')}</option>
        {drivers.map(d => <option key={d.id} value={d.id}>{d.full_name} ({d.email})</option>)}
      </select>
      <button className={btnPrimary} disabled={busy}>{tr('Assign driver')}</button>
    </form>}
  </AdminActionDialog>;
}
