import { useState } from 'react';
import Dexie from 'dexie';
import { downloadRawDump } from '../utils/dataActions.js';

// Shown when the database will not open. Rebuilding deletes everything, so it
// asks first and offers a copy (read raw, restorable from Settings).
export default function DbRecovery() {
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [message, setMessage] = useState('');

  async function saveCopy() {
    setBusy(true);
    try {
      const { workouts } = await downloadRawDump();
      setMessage(`Copy saved to Downloads (${workouts} workouts). Restore it from Settings once the app opens.`);
    } catch (err) {
      setMessage(`Could not read the database (${err?.name || 'error'}). Nothing was changed.`);
    }
    setBusy(false);
  }

  async function rebuild() {
    setBusy(true);
    await Dexie.delete('OpusDB').catch(() => {});
    window.location.reload();
  }

  return (
    <div className="full-screen">
      <h1>Couldn't open your data</h1>
      <p className="soft">This usually means OPUS updated while another tab was open. Close other OPUS tabs, then reload.</p>
      <button type="button" className="primary" disabled={busy} onClick={() => window.location.reload()}>Reload</button>
      <button type="button" disabled={busy} onClick={saveCopy}>Save a copy of my data</button>
      {message && <output>{message}</output>}
      {confirming ? (
        <div role="alertdialog" aria-label="Delete everything on this device?" className="card stack">
          <strong>Delete everything on this device?</strong>
          <p className="soft">Without a saved copy, this history cannot be recovered.</p>
          <button type="button" disabled={busy} onClick={() => setConfirming(false)}>Cancel</button>
          <button type="button" className="danger" disabled={busy} onClick={rebuild}>Delete and rebuild</button>
        </div>
      ) : (
        <button type="button" className="link danger" disabled={busy} onClick={() => setConfirming(true)}>Rebuild database…</button>
      )}
    </div>
  );
}
