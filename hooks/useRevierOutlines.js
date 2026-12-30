import { useEffect, useRef, useState } from 'react';
import { readOutlines } from '../lib/revier-outlines';

export default function useRevierOutlines({ source, scope, enabled, active, accountKey, onSessionInvalid }) {
  const [state, setState] = useState(null);
  const [attempt, retry] = useState(0);
  const request = useRef(null);
  const session = useRef(onSessionInvalid);
  session.current = onSessionInvalid;

  useEffect(() => {
    if (!source || !enabled || !active()) return;
    const controller = new AbortController();
    const current = () => request.current === controller && !controller.signal.aborted && active();
    request.current = controller;
    const change = values => { if (current()) setState({ scope, attempt, current, ...values }); };
    const fail = () => {
      change({ error: true });
      controller.abort();
    };
    const timer = setTimeout(fail, 90000);
    change({ progress: 'Grenzlinien werden geladen …' });
    readOutlines({ source, accountKey, signal: controller.signal, current,
      block() {
        if (!current()) return;
        fail();
        session.current?.('Bitte melde dich erneut an.');
      },
      progress(n, total) { change({ progress: 'Grenzlinien · ' + n + ' von ' + total + ' geladen' }); },
    }).then(data => {
      if (current()) change({ data, index: -1, view: data.select(-1) });
    }).catch(fail).finally(() => clearTimeout(timer));
    return () => {
      clearTimeout(timer);
      if (request.current === controller) request.current = null;
      controller.abort();
    };
  }, [scope, source, enabled, accountKey, attempt]);

  if (!enabled || !source || state?.scope !== scope || state.attempt !== attempt || !active()) return {};
  if (state.error) return { error: true, retry: () => { if (active()) retry(attempt + 1); } };
  if (!state.current()) return {};
  const select = index => {
    if (!active() || !state.current()) return;
    const view = state.data?.select(index);
    if (view) setState(old => old === state ? { ...state, view, index } : old);
  };
  return { view: state.view, labels: state.data?.labels, index: state.index, select, progress: state.progress };
}
