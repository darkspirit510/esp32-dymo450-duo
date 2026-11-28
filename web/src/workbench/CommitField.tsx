import { useState } from 'preact/hooks';

interface CommitFieldProps {
  /** The value to show while the field isn't being edited. */
  value: string;
  /** Called on change (Enter or leaving the field) with the typed text. */
  onCommit: (text: string) => void;
  type: 'text' | 'number';
  label: string;
  class?: string;
  inputMode?: 'decimal' | 'numeric';
  readOnly?: boolean;
  disabled?: boolean;
  min?: number;
  max?: number;
}

/**
 * An input that keeps what is being typed until it is committed. Re-renders in between, such as the
 * 1 s status poll, never overwrite a half-typed value; after a commit it shows `value` again, even
 * when that is unchanged (typing 2 cm shows 4.00 again).
 */
export function CommitField({ value, onCommit, label, type, ...input }: CommitFieldProps) {
  const [typed, setTyped] = useState<string | null>(null);
  const shared = {
    ...input,
    'aria-label': label,
    'value': typed ?? value,
    'onInput': (event: { currentTarget: HTMLInputElement }) => setTyped(event.currentTarget.value),
    'onChange': (event: { currentTarget: HTMLInputElement }) => {
      onCommit(event.currentTarget.value);
      setTyped(null);
    },
    'onBlur': () => setTyped(null),
  };
  if (type === 'number') {
    return <input type="number" {...shared} />;
  }
  return <input type="text" {...shared} />;
}
