// Shared by the record pop-ups (components/RecordDialog.jsx).
import { useEffect, useState } from 'react';
import { LOCALE, tr } from '../../lib/i18n.js';

export const when = (date) => new Date(date).toLocaleString(LOCALE, { dateStyle: 'medium', timeStyle: 'short' });

export const placeText = ({ address, street, building, terminal }) => [
  terminal && tr('Terminal {replace}', { replace: String(terminal).replace(/^terminal\s*/i, '') }),
  address, street, building && tr('Building {building}', { building }),
].filter(Boolean).join(', ');

// Loads what a pop-up or a page of a list shows. `load` must stay the same
// function between renders; a new one loads again, and the old data stays on
// screen (with `loading` set) until the new data is there.
export function useDetails(load) {
  const [state, setState] = useState({});
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let alive = true;
    const done = (result) => { if (alive) setState({ ...result, load, attempt }); };
    load()
      .then((data) => done({ data }))
      .catch((err) => done({ error: err.message || tr('Could not load the details.') }));
    return () => { alive = false; };
  }, [load, attempt]);
  const loading = state.load !== load || state.attempt !== attempt;
  return { data: state.data, error: loading ? null : state.error, loading, retry: () => setAttempt((n) => n + 1) };
}
