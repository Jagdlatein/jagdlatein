import { useEffect, useRef, useState } from 'react';
import { localTracks } from '../lib/revier-tracks';
import { getRevierPhotoErrorMessage, prepareRevierPhoto } from '../lib/revier-photo-storage';
import { dayLabel } from '../lib/revier-day';
import styles from '../styles/RevierDay.module.css';

function Preview({ photo }) {
  const [source, setSource] = useState(null);
  useEffect(() => {
    let url;
    try { url = URL.createObjectURL(photo); } catch { return; }
    setSource({ photo, url });
    return () => URL.revokeObjectURL(url);
  }, [photo]);
  return source?.photo === photo ? <img src={source.url} alt="Eigenes Foto des Funds" className={styles.photo} /> : null;
}

export default function RevierTracks({ accountKey, territoryId, point, day, active = true, isCurrent, onChoose, onShow, onClear }) {
  const [list, setList] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState(null);
  const owner = useRef(null), live = useRef(null), ticket = useRef(null), latest = useRef(isCurrent);
  const confirmation = useRef(null), form = useRef(null), displayed = useRef(null);
  latest.current = isCurrent;
  // Collapse keeps the form, but retires pending image work and confirmation
  // buttons. Returning to the same place gets a fresh lifetime.
  const scope = JSON.stringify([accountKey, territoryId, point]);
  if (owner.current?.scope !== scope || owner.current.active !== active) {
    owner.current = { scope, active };
  }
  const visit = owner.current;
  const current = () => active && owner.current === visit && live.current === visit &&
    isCurrent() && latest.current() && JSON.stringify([accountKey, territoryId, point]) === scope;
  const available = () => current() && !ticket.current;
  const rows = list?.visit === visit ? list.rows : [];
  const listed = row => available() && !point && rows.includes(row) && list === displayed.current;

  function confirm(value) {
    confirmation.current = value;
    setPending(value);
  }

  async function apply(operation, item) {
    if (!available()) return;
    const job = {};
    ticket.current = job;
    const valid = () => ticket.current === job && current();
    setBusy(true); setError(null); confirm(null);
    try {
      let value = item;
      if (operation === 'add') {
        const file = item.get('photo');
        let photo = null;
        if (file?.size || file?.name) {
          try { photo = (await prepareRevierPhoto(file)).blob; }
          catch (e) { throw Error(getRevierPhotoErrorMessage(e)); }
        }
        if (!valid()) return;
        value = { id: Date.now().toString(36) + '-' + window.crypto.randomUUID(), day:item.get('day'),
          position:point.slice(), label:item.get('label').trim(), note:item.get('note').trim(), photo };
      }
      const saved = await localTracks(accountKey, territoryId, valid, operation, value);
      if (!valid()) return;
      displayed.current = { visit, rows: saved };
      setList(displayed.current);
      if (operation === 'add') onClear();
    } catch (e) {
      if (valid()) setError({ visit, text: e?.message || 'Fund konnte nicht gespeichert werden.' });
    } finally {
      if (ticket.current === job) { ticket.current = null; if (live.current === visit) setBusy(false); }
    }
  }

  useEffect(() => {
    live.current = visit;
    setBusy(false); setList(null); setError(null); confirm(null);
    if (active && !point) void apply('read');
    return () => { live.current = null; ticket.current = null; confirmation.current = null; displayed.current = null; };
  }, [visit]);

  function requestRemoval(row) {
    if (listed(row)) confirm({ row, visit });
  }
  function decide(row, remove) {
    if (!pending || confirmation.current !== pending || pending.visit !== visit || pending.row !== row || !listed(row)) return;
    if (remove) void apply('remove', row);
    else confirm(null);
  }

  return <div data-usage-private="" data-track-book="">
    <p>Fotos und Fundorte bleiben auf diesem Gerät im Website-Speicher. Wer hier mit demselben Konto angemeldet ist, kann sie sehen. Beim Löschen der Website-Daten gehen sie verloren.</p>
    {error?.visit === visit && <p role="alert">{error.text}</p>}
    {point ? <form ref={form} key={scope} className={styles.form} onSubmit={event => {
      event.preventDefault();
      if (!available() || form.current !== event.currentTarget || !form.current?.isConnected || form.current.closest('[hidden]')) return;
      void apply('add', new window.FormData(form.current));
    }}>
      <strong>Fundort auf der Karte gewählt</strong>
      <label>Spur oder Wildart<input disabled={busy} required name="label" maxLength={80} placeholder="z. B. Reh" autoComplete="off" /></label>
      <label>Funddatum<input disabled={busy} type="date" name="day" required min="2000-01-01" max={day} defaultValue={day} /></label>
      <label>Foto · optional<input disabled={busy} type="file" name="photo" accept="image/jpeg,image/png,image/webp" /></label>
      <label>Notiz · optional<input disabled={busy} name="note" maxLength={240} autoComplete="off" /></label>
      <button className={styles.primary} disabled={busy}>Auf diesem Gerät speichern</button>
      <button type="button" disabled={busy} onClick={() => { if (available()) onClear(); }}>Abbrechen</button>
    </form> : <button type="button" className={styles.primary} disabled={busy} onClick={() => { if (available()) onChoose(); }}>Fundort auf Karte wählen</button>}
    {busy && <p role="status">Fährtenbuch wird aktualisiert …</p>}
    {!point && rows.map(row => <div className={styles.record} key={row.id}>
      <strong>{row.label}</strong> · {dayLabel(row.day)}
      {row.photo && <Preview photo={row.photo} />}
      {row.note && <p>{row.note}</p>}
      <div className={styles.buttons}>
        <button type="button" disabled={busy} onClick={() => { if (listed(row)) { confirm(null); onShow(row.position); } }}>Auf Karte</button>
        {pending?.row !== row ? <button type="button" disabled={busy} onClick={() => requestRemoval(row)}>Entfernen</button> :
          <><button type="button" disabled={busy} onClick={() => decide(row, true)}>Endgültig löschen</button>
          <button type="button" disabled={busy} onClick={() => decide(row, false)}>Behalten</button></>}
      </div>
    </div>)}
  </div>;
}
