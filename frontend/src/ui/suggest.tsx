import { MagnifyingGlass, X } from '@phosphor-icons/react';
import { useId, useRef, useState } from 'react';
import { I } from './kit';

export interface Suggestion {
  id: string;
  label: string;
  note: string;
  pick: () => void;
}
/** A search box that offers matches while the person types. The list below it is filtered as well. */
export function SuggestBox({
  label,
  placeholder,
  value,
  onChange,
  suggestions,
}: {
  label: string;
  placeholder: string;
  value: string;
  onChange: (v: string) => void;
  suggestions: Suggestion[];
}) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [at, setAt] = useState(-1);
  const shown = open && value.trim() ? suggestions.slice(0, 7) : [];
  const choose = (s: Suggestion) => {
    s.pick();
    setOpen(false);
    setAt(-1);
  };
  return (
    <div className="suggest" onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && setOpen(false)}>
      <label className="search">
        <I of={MagnifyingGlass} />
        <input
          ref={input}
          type="search"
          role="combobox"
          aria-expanded={shown.length > 0}
          aria-controls={id}
          aria-autocomplete="list"
          aria-activedescendant={shown[at] ? `${id}-${at}` : undefined}
          aria-label={label}
          placeholder={placeholder}
          autoComplete="off"
          enterKeyHint="search"
          maxLength={60}
          value={value}
          onChange={(e) => {
            onChange(e.target.value);
            setOpen(true);
            setAt(-1);
          }}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing) return;
            if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && shown.length) {
              e.preventDefault();
              setAt((at + (e.key === 'ArrowDown' ? 1 : at < 0 ? 0 : -1) + shown.length) % shown.length);
            }
            if (e.key === 'Enter') {
              e.preventDefault();
              if (shown[at]) choose(shown[at]);
              else setOpen(false);
            }
            if (e.key === 'Escape' && shown.length) {
              e.preventDefault();
              setOpen(false);
            }
          }}
        />
        {value && (
          <button
            type="button"
            className="x"
            aria-label="Clear the search"
            onClick={() => {
              onChange('');
              input.current?.focus();
            }}
          >
            <I of={X} />
          </button>
        )}
      </label>
      <ul id={id} role="listbox" aria-label="Suggestions" hidden={!shown.length}>
        {shown.map((s, i) => (
          <li
            key={s.id}
            id={`${id}-${i}`}
            role="option"
            aria-selected={i === at}
            // Keeps the box from losing its place before the tap counts.
            onPointerDown={(e) => e.preventDefault()}
            onClick={() => choose(s)}
          >
            <b>{s.label}</b>
            <small>{s.note}</small>
          </li>
        ))}
      </ul>
    </div>
  );
}
