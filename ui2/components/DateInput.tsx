"use client";

import { useRef, useState } from "react";
import { clsx } from "clsx";
import { useFieldControl } from "./Field";
import { dateProblem, isoToText, textToIso, typing } from "./dateText";
import "./DateInput.css";

export interface DateInputProps {
  /** "YYYY-MM-DD", or "" for no date. */
  value: string;
  /** Gets "YYYY-MM-DD" when the text is a real date inside min and max, else "". */
  onChange: (iso: string) => void;
  min?: string;
  max?: string;
  disabled?: boolean;
  required?: boolean;
  id?: string;
  "aria-label"?: string;
  className?: string;
}

/**
 * TKT-0516: a date typed and shown as dd/mm/yyyy, whatever the browser's language. Callers keep working with "YYYY-MM-DD".
 * The small calendar button opens the browser's own picker through a hidden date input.
 */
export function DateInput({ value, onChange, min, max, disabled, required, id, "aria-label": ariaLabel, className }: DateInputProps) {
  const field = useFieldControl();
  const [text, setText] = useState(() => isoToText(value));
  const picker = useRef<HTMLInputElement>(null);

  // A new value from outside (the form was reset, the picker chose a day) replaces the text; a half-typed date is left alone.
  const [seen, setSeen] = useState(value);
  if (seen !== value) {
    setSeen(value);
    if (value !== textToIso(text) && !(value === "" && textToIso(text) === "")) setText(isoToText(value));
  }

  const problem = dateProblem(text, min, max);
  const set = (next: string) => {
    setText(next);
    const iso = textToIso(next);
    onChange(iso && !dateProblem(next, min, max) ? iso : "");
  };
  const open = () => {
    const el = picker.current;
    if (!el) return;
    try { el.showPicker(); } catch { el.focus(); el.click(); }
  };

  return (
    <span className={clsx("u2-dateinput", className)}>
      <input
        {...field}
        id={id ?? field.id}
        aria-label={ariaLabel}
        aria-invalid={problem ? true : field["aria-invalid"]}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        placeholder="dd/mm/yyyy"
        maxLength={10}
        className="u2-input u2-dateinput__text"
        value={text}
        disabled={disabled}
        required={required}
        title={problem || undefined}
        onChange={(e) => set(typing(e.target.value, text))}
      />
      <button type="button" className="u2-dateinput__btn" aria-label="Open calendar" title="Open calendar" disabled={disabled} onClick={open}>
        <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" focusable="false"><path fill="none" stroke="currentColor" strokeWidth="1.5" d="M2.5 3.5h11v10h-11zM2.5 6.5h11M5.5 2v3M10.5 2v3" /></svg>
      </button>
      <input ref={picker} type="date" tabIndex={-1} aria-hidden="true" className="u2-dateinput__native" value={value} min={min} max={max} disabled={disabled} onChange={(e) => { if (e.target.value) set(isoToText(e.target.value)); }} />
    </span>
  );
}
