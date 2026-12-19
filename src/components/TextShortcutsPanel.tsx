import React, { useState } from 'react';
import { ArrowRight, Plus, RotateCcw, Trash2 } from 'lucide-react';
import type { TextShortcut } from '../engine/textShortcuts';

interface TextShortcutsPanelProps {
  shortcuts: TextShortcut[];
  enabled: boolean;
  accentColor: string;
  onUpsert: (trigger: string, replacement: string) => string | null;
  onRemove: (id: string) => void;
  onResetDefaults: () => void;
}

export const TextShortcutsPanel: React.FC<TextShortcutsPanelProps> = ({
  shortcuts,
  enabled,
  accentColor,
  onUpsert,
  onRemove,
  onResetDefaults,
}) => {
  const [trigger, setTrigger] = useState('');
  const [replacement, setReplacement] = useState('');
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const err = onUpsert(trigger, replacement);
    if (err) {
      setError(err);
      return;
    }
    setError(null);
    setTrigger('');
    setReplacement('');
  };

  return (
    <div
      className={`pt-2.5 pb-1 space-y-3 transition-opacity ${
        enabled ? '' : 'opacity-45 pointer-events-none'
      }`}
    >
      <form
        onSubmit={handleSubmit}
        className="flex flex-col sm:flex-row gap-2"
        aria-label="Добавить текстовое сокращение"
      >
        <input
          type="text"
          value={trigger}
          onChange={(e) => {
            setTrigger(e.target.value);
            if (error) setError(null);
          }}
          placeholder="Триггер (напр. почт)"
          maxLength={32}
          disabled={!enabled}
          data-testid="shortcut-trigger-input"
          className="sm:w-36 px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-400/40"
        />
        <input
          type="text"
          value={replacement}
          onChange={(e) => {
            setReplacement(e.target.value);
            if (error) setError(null);
          }}
          placeholder="Замена (напр. name@mail.ru)"
          maxLength={500}
          disabled={!enabled}
          data-testid="shortcut-replacement-input"
          className="flex-1 min-w-0 px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-400/40"
        />
        <button
          type="submit"
          disabled={!enabled}
          data-testid="shortcut-add-btn"
          className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium rounded-xl text-white transition-opacity hover:opacity-90 shrink-0 whitespace-nowrap"
          style={{ backgroundColor: accentColor }}
        >
          <Plus className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Добавить</span>
        </button>
      </form>

      {error && (
        <div
          role="alert"
          className="text-xs text-rose-600 dark:text-rose-400"
        >
          {error}
        </div>
      )}

      {shortcuts.length === 0 ? (
        <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 text-xs text-slate-500 dark:text-slate-400 flex items-center justify-between gap-3">
          <span>Список сокращений пуст. Добавьте первое правило выше.</span>
          <button
            type="button"
            disabled={!enabled}
            onClick={onResetDefaults}
            className="inline-flex items-center gap-1 font-medium text-slate-700 dark:text-slate-200 hover:underline shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Примеры</span>
          </button>
        </div>
      ) : (
        <div className="space-y-1.5 max-h-44 overflow-y-auto pr-0.5">
          {shortcuts.map((item) => (
            <div
              key={item.id}
              data-testid={`shortcut-row-${item.trigger}`}
              className="flex items-center gap-2 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-700/60"
            >
              <button
                type="button"
                disabled={!enabled}
                onClick={() => {
                  setTrigger(item.trigger);
                  setReplacement(item.replacement);
                  setError(null);
                }}
                title="Нажмите, чтобы изменить"
                className="flex-1 min-w-0 flex items-center gap-2 text-left text-xs group"
              >
                <span className="font-mono font-semibold text-slate-900 dark:text-slate-100 shrink-0">
                  {item.trigger}
                </span>
                <ArrowRight
                  className="w-3 h-3 text-slate-400 shrink-0"
                  aria-hidden="true"
                />
                <span className="truncate text-slate-600 dark:text-slate-300 group-hover:text-slate-900 dark:group-hover:text-slate-100">
                  {item.replacement}
                </span>
              </button>
              <button
                type="button"
                disabled={!enabled}
                onClick={() => onRemove(item.id)}
                aria-label={`Удалить сокращение ${item.trigger}`}
                data-testid={`shortcut-delete-${item.trigger}`}
                className="p-1 rounded-lg text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 transition-colors shrink-0"
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          ))}
        </div>
      )}

      {shortcuts.length > 0 && (
        <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
          <span>
            Правил: {shortcuts.length} · Нажмите на строку для правки, Backspace после подстановки отменяет замену
          </span>
          <button
            type="button"
            disabled={!enabled}
            onClick={onResetDefaults}
            className="inline-flex items-center gap-1 hover:text-slate-700 dark:hover:text-slate-200 transition-colors shrink-0 ml-2"
          >
            <RotateCcw className="w-3 h-3" aria-hidden="true" />
            <span>Сбросить</span>
          </button>
        </div>
      )}
    </div>
  );
};
