import type { InputHTMLAttributes } from 'react';

type DateFieldProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'value' | 'onChange'> & {
  value: string;
  onChange: (value: string) => void;
  /** Text shown while no date is chosen. */
  placeholder?: string;
};

/**
 * A date input that can show a placeholder. Browsers ignore `placeholder` on
 * date inputs, so while it's empty the native "mm/dd/yyyy" is hidden and a
 * label is shown on top instead. Clicking it still opens the date picker.
 */
export default function DateField({ value, onChange, placeholder = 'Date', className = '', ...rest }: DateFieldProps) {
  return (
    <span className={`date-field ${value ? '' : 'is-empty'}`}>
      <input
        {...rest}
        type="date"
        className={`field date ${className}`}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
      {!value && (
        <span className="date-placeholder" aria-hidden="true">
          {placeholder}
        </span>
      )}
    </span>
  );
}
