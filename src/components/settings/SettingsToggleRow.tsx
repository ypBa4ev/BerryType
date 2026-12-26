import React from 'react';

export interface ToggleRowProps {
  label: string;
  description?: string;
  checked: boolean;
  disabled?: boolean;
  onToggle: () => void;
  accentColor: string;
  darkMode: boolean;
}

export const SettingsToggleRow: React.FC<ToggleRowProps> = ({
  label,
  description,
  checked,
  disabled = false,
  onToggle,
  accentColor,
  darkMode,
}) => (
  <div
    className={`flex items-center justify-between gap-4 py-2 ${
      disabled ? 'opacity-45 pointer-events-none' : ''
    }`}
  >
    <div className="min-w-0">
      <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
        {label}
      </div>
      {description && (
        <div className="text-xs text-slate-500 dark:text-slate-400 leading-snug">
          {description}
        </div>
      )}
    </div>
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={onToggle}
      className="relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors"
      style={{
        backgroundColor: checked
          ? accentColor
          : darkMode
            ? '#334155'
            : '#CBD5E1',
      }}
    >
      <span
        className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
          checked ? 'translate-x-6' : 'translate-x-1'
        }`}
      />
    </button>
  </div>
);
