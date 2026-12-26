import { useState } from 'react';
import useSettingsStore from '../store/settingsStore.js';
import { describeSet } from '../utils/sets.js';
import SetForm from './SetForm.jsx';

/** One logged set. Tap it to correct or delete it. */
export default function SetLine({ set, name, onSave, onDelete }) {
  const unit = useSettingsStore((s) => s.unit);
  const [editing, setEditing] = useState(false);

  if (!editing) {
    return (
      <button type="button" className="row set" aria-label={`Edit ${name} set ${set.setNumber}: ${describeSet(set, unit)}`} onClick={() => setEditing(true)}>
        <span className="soft">{set.isWarmup ? 'W' : set.setNumber}</span>
        <span>{describeSet(set, unit)}</span>
      </button>
    );
  }
  return (
    <SetForm
      initial={set} isCardio={set.isCardio} name={`Edit ${name}`} submitLabel="Save"
      onSubmit={async (data) => {
        const ok = await onSave(data);
        if (ok) setEditing(false);
        return ok;
      }}
    >
      <button type="button" className="link danger" onClick={onDelete}>Delete</button>
    </SetForm>
  );
}
