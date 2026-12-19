import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ArrowRightToLine,
  Check,
  CornerDownLeft,
  Delete,
  Plus,
  Search,
  Send,
  Trash2,
} from 'lucide-react';
import {
  resolveEnterActionMeta,
  type EnterActionType,
  type LanguageCode,
} from '../engine/keyboardLayouts';
import {
  BACKSPACE_HOLD_INITIAL_DELAY_MS,
  computeBackspaceRepeatDelayMs,
} from '../engine/gestures';
import type { MonetTokens } from '../theme/materialYou';

interface NumpadPanelProps {
  tokens: MonetTokens['light'];
  physicalEmulation: boolean;
  darkMode: boolean;
  keyHeightPx: number;
  enterAction?: EnterActionType;
  onCharInput: (ch: string) => void;
  onBackspace: () => void;
  onEnter: () => void;
  onReturnToKeys: () => void;
}

const NUMPAD_ROWS: Array<Array<{ id: string; label: string; kind: 'char' | 'backspace' | 'enter' | 'back' }>> = [
  [
    { id: 'n1', label: '1', kind: 'char' },
    { id: 'n2', label: '2', kind: 'char' },
    { id: 'n3', label: '3', kind: 'char' },
    { id: 'nplus', label: '+', kind: 'char' },
  ],
  [
    { id: 'n4', label: '4', kind: 'char' },
    { id: 'n5', label: '5', kind: 'char' },
    { id: 'n6', label: '6', kind: 'char' },
    { id: 'nminus', label: '-', kind: 'char' },
  ],
  [
    { id: 'n7', label: '7', kind: 'char' },
    { id: 'n8', label: '8', kind: 'char' },
    { id: 'n9', label: '9', kind: 'char' },
    { id: 'nbs', label: '⌫', kind: 'backspace' },
  ],
  [
    { id: 'nback', label: 'АБВ', kind: 'back' },
    { id: 'n0', label: '0', kind: 'char' },
    { id: 'ndot', label: '.', kind: 'char' },
    { id: 'nenter', label: '↵', kind: 'enter' },
  ],
];

export const NumpadPanel: React.FC<NumpadPanelProps> = ({
  tokens,
  physicalEmulation,
  darkMode,
  enterAction = 'enter',
  onCharInput,
  onBackspace,
  onEnter,
  onReturnToKeys,
}) => {
  const enterMeta = resolveEnterActionMeta(enterAction, 'ru');
  const onBackspaceRef = useRef(onBackspace);
  onBackspaceRef.current = onBackspace;
  const initialTimerRef = useRef<number | null>(null);
  const repeatTimerRef = useRef<number | null>(null);
  const repeatActiveRef = useRef<boolean>(false);

  const stopBackspaceRepeat = () => {
    if (initialTimerRef.current) {
      window.clearTimeout(initialTimerRef.current);
      initialTimerRef.current = null;
    }
    if (repeatTimerRef.current) {
      window.clearTimeout(repeatTimerRef.current);
      repeatTimerRef.current = null;
    }
  };

  useEffect(() => () => stopBackspaceRepeat(), []);

  const startBackspaceHold = () => {
    stopBackspaceRepeat();
    repeatActiveRef.current = false;
    initialTimerRef.current = window.setTimeout(() => {
      repeatActiveRef.current = true;
      const tick = (idx: number) => {
        onBackspaceRef.current();
        const delayMs = computeBackspaceRepeatDelayMs(idx);
        repeatTimerRef.current = window.setTimeout(() => tick(idx + 1), delayMs);
      };
      tick(0);
    }, BACKSPACE_HOLD_INITIAL_DELAY_MS);
  };

  return (
    <div data-testid="extension-numpad" className="h-full flex flex-col pt-1 pb-0.5 gap-1">
      <div className="shrink-0 flex items-center justify-between px-1">
        <span className="text-[11px] font-semibold" style={{ color: tokens.keyText }}>
          Цифровая панель (свайп влево — клавиши)
        </span>
        <button
          type="button"
          onClick={onReturnToKeys}
          className="px-2 py-0.5 rounded-lg text-[11px] font-semibold"
          style={{
            backgroundColor: tokens.primaryContainer,
            color: tokens.onPrimaryContainer,
          }}
        >
          Клавиатура →
        </button>
      </div>

      <div className="flex-1 min-h-0 grid grid-rows-4 gap-1">
        {NUMPAD_ROWS.map((row, rIdx) => (
          <div key={rIdx} className="grid grid-cols-4 gap-1 px-0.5 h-full">
            {row.map((btn) => {
              const isAction = btn.kind !== 'char';
              const isEnter = btn.kind === 'enter';
              const isBackspace = btn.kind === 'backspace';
              return (
                <button
                  key={btn.id}
                  type="button"
                  onPointerDown={isBackspace ? startBackspaceHold : undefined}
                  onPointerUp={isBackspace ? stopBackspaceRepeat : undefined}
                  onPointerLeave={isBackspace ? stopBackspaceRepeat : undefined}
                  onPointerCancel={isBackspace ? stopBackspaceRepeat : undefined}
                  onClick={() => {
                    if (btn.kind === 'char') onCharInput(btn.label);
                    else if (isBackspace) {
                      if (repeatActiveRef.current) {
                        repeatActiveRef.current = false;
                        return;
                      }
                      onBackspace();
                    }
                    else if (btn.kind === 'enter') onEnter();
                    else onReturnToKeys();
                  }}
                  aria-label={isEnter ? enterMeta.ariaLabel : isBackspace ? 'Удалить' : undefined}
                  data-enter-action={isEnter ? enterAction : undefined}
                  className={`h-full flex items-center justify-center font-semibold transition-transform active:scale-95 ${
                    physicalEmulation ? 'rounded-[10px] border' : 'rounded-2xl'
                  }`}
                  style={{
                    backgroundColor: isEnter
                      ? enterMeta.isActionAccent
                        ? tokens.primary
                        : tokens.primaryContainer
                      : isAction
                        ? tokens.actionKeyBg
                        : tokens.keyBg,
                    color: isEnter
                      ? enterMeta.isActionAccent
                        ? tokens.onPrimary
                        : tokens.onPrimaryContainer
                      : isAction
                        ? tokens.actionKeyText
                        : tokens.keyText,
                    borderColor: physicalEmulation ? tokens.keyBorder : 'transparent',
                    boxShadow: physicalEmulation
                      ? `0 2px 0 ${tokens.keyShadow}, inset 0 1px 0 rgba(255,255,255,${darkMode ? '0.08' : '0.7'})`
                      : 'none',
                  }}
                >
                  {isBackspace ? (
                    <Delete className="w-4 h-4" aria-hidden="true" />
                  ) : btn.kind === 'enter' ? (
                    enterAction === 'search' ? (
                      <Search className="w-4 h-4" aria-hidden="true" />
                    ) : enterAction === 'send' ? (
                      <Send className="w-4 h-4" aria-hidden="true" />
                    ) : enterAction === 'go' ? (
                      <ArrowRight className="w-4 h-4" aria-hidden="true" />
                    ) : enterAction === 'next' ? (
                      <ArrowRightToLine className="w-4 h-4" aria-hidden="true" />
                    ) : enterAction === 'previous' ? (
                      <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                    ) : enterAction === 'done' ? (
                      <Check className="w-4 h-4" aria-hidden="true" />
                    ) : (
                      <CornerDownLeft className="w-4 h-4" aria-hidden="true" />
                    )
                  ) : (
                    <span className={btn.kind === 'back' ? 'text-xs' : 'text-base'}>
                      {btn.label}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
};

interface QuickPhrasesPanelProps {
  tokens: MonetTokens['light'];
  lang: LanguageCode;
  phrases: string[];
  onInsertPhrase: (phrase: string) => void;
  onAddPhrase: (phrase: string) => void;
  onRemovePhrase: (index: number) => void;
  onReturnToKeys: () => void;
}

export const QuickPhrasesPanel: React.FC<QuickPhrasesPanelProps> = ({
  tokens,
  lang,
  phrases,
  onInsertPhrase,
  onAddPhrase,
  onRemovePhrase,
  onReturnToKeys,
}) => {
  const [newPhrase, setNewPhrase] = useState('');

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newPhrase.trim();
    if (!clean) return;
    onAddPhrase(clean);
    setNewPhrase('');
  };

  return (
    <div data-testid="extension-phrases" className="h-full flex flex-col pt-1 pb-0.5 gap-1.5">
      <div className="shrink-0 flex items-center justify-between px-1">
        <span className="text-[11px] font-semibold" style={{ color: tokens.keyText }}>
          Быстрые фразы ({lang.toUpperCase()})
        </span>
        <button
          type="button"
          onClick={onReturnToKeys}
          className="px-2 py-0.5 rounded-lg text-[11px] font-semibold"
          style={{
            backgroundColor: tokens.primaryContainer,
            color: tokens.onPrimaryContainer,
          }}
        >
          ← Клавиатура
        </button>
      </div>

      <form onSubmit={handleAdd} className="shrink-0 flex items-center gap-1.5 px-0.5">
        <input
          type="text"
          value={newPhrase}
          onChange={(e) => setNewPhrase(e.target.value)}
          placeholder="Добавить свою фразу…"
          aria-label="Новая быстрая фраза"
          className="flex-1 h-8 px-2.5 rounded-xl text-xs border focus:outline-none"
          style={{
            backgroundColor: tokens.keyBg,
            borderColor: tokens.keyBorder,
            color: tokens.keyText,
          }}
        />
        <button
          type="submit"
          aria-label="Сохранить быструю фразу"
          className="h-8 px-2.5 rounded-xl text-xs font-semibold flex items-center gap-1 shrink-0"
          style={{
            backgroundColor: tokens.primary,
            color: tokens.onPrimary,
          }}
        >
          <Plus className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Добавить</span>
        </button>
      </form>

      <div className="flex-1 min-h-0 overflow-y-auto space-y-1 px-0.5">
        {phrases.map((phrase, idx) => (
          <div
            key={`${phrase}-${idx}`}
            className="flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5"
            style={{
              backgroundColor: tokens.keyBg,
              borderColor: tokens.keyBorder,
            }}
          >
            <button
              type="button"
              onClick={() => onInsertPhrase(phrase)}
              className="flex-1 text-left text-xs leading-snug truncate"
              style={{ color: tokens.keyText }}
            >
              {phrase}
            </button>
            <button
              type="button"
              onClick={() => onRemovePhrase(idx)}
              aria-label="Удалить быструю фразу"
              className="p-1 rounded-lg opacity-65 hover:opacity-100 shrink-0"
              style={{ color: tokens.keySubText }}
            >
              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
};
