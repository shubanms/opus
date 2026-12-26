import { useState } from 'react';

/**
 * A number that saves as you type. `parse` returns a number, null for "clear
 * it" or undefined for "not usable"; an unusable entry is never saved and says
 * so once you leave the field.
 */
export default function NumberField({ id, label, value, parse, onSave, error, unit, placeholder = '–' }) {
  const [draft, setDraft] = useState(null);
  const [bad, setBad] = useState(false);

  function change(text) {
    setDraft(text);
    setBad(false);
    const parsed = parse(text);
    if (parsed !== undefined) onSave(parsed);
  }

  function leave() {
    if (draft === null) return;
    if (parse(draft) === undefined) setBad(true);
    else setDraft(null);
  }

  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <span className="input-wrap">
        <input
          id={id}
          type="text"
          inputMode="decimal"
          autoComplete="off"
          enterKeyHint="done"
          placeholder={placeholder}
          value={draft ?? value ?? ''}
          aria-invalid={bad}
          aria-describedby={bad ? `${id}-error` : undefined}
          onChange={(e) => change(e.target.value)}
          onBlur={leave}
          onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }}
        />
        {unit && <span className="unit">{unit}</span>}
      </span>
      {bad && <p id={`${id}-error`} className="error">{error}</p>}
    </div>
  );
}
