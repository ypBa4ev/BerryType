import React, { useId, useState } from 'react';
import { ChevronDown } from 'lucide-react';

export interface SettingsSectionProps {
  id: string;
  title: string;
  summary?: string;
  defaultOpen?: boolean;
  icon?: React.ReactNode;
  children: React.ReactNode;
}

export const SettingsSection: React.FC<SettingsSectionProps> = ({
  id,
  title,
  summary,
  defaultOpen = false,
  icon,
  children,
}) => {
  const [open, setOpen] = useState(defaultOpen);
  const panelId = useId();

  return (
    <div
      data-testid={`settings-group-${id}`}
      className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/45 dark:bg-slate-800/25 overflow-hidden transition-colors"
    >
      <button
        type="button"
        data-testid={`settings-section-${id}`}
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((prev) => !prev)}
        className="w-full flex items-center justify-between gap-3 px-3.5 py-2.5 min-h-[44px] text-left hover:bg-slate-100/70 dark:hover:bg-slate-800/60 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-400/60 focus-visible:ring-inset"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          {icon && (
            <span className="text-slate-500 dark:text-slate-400 shrink-0" aria-hidden="true">
              {icon}
            </span>
          )}
          <div className="min-w-0">
            <div className="text-[13px] font-semibold text-slate-900 dark:text-slate-100 leading-tight">
              {title}
            </div>
            {summary && (
              <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5 leading-snug">
                {summary}
              </div>
            )}
          </div>
        </div>
        <ChevronDown
          className={`w-4 h-4 text-slate-400 dark:text-slate-500 shrink-0 transition-transform duration-200 motion-reduce:transition-none ${
            open ? 'rotate-180' : ''
          }`}
          aria-hidden="true"
        />
      </button>

      {open && (
        <div
          id={panelId}
          className="px-3.5 pb-3 pt-1 border-t border-slate-200/70 dark:border-slate-800 bg-white dark:bg-slate-900/90"
        >
          {children}
        </div>
      )}
    </div>
  );
};
