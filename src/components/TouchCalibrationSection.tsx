import React, { useState } from 'react';
import { Crosshair, RotateCcw } from 'lucide-react';
import type { KeyboardSettings } from '../engine/keyboardSettings';
import {
  TOUCH_OFFSET_MAX,
  TOUCH_OFFSET_MIN,
  TOUCH_OFFSET_STEP,
  clampTouchOffset,
  computeGuidedCalibrationOffset,
  describeTouchBiasDirection,
  type TouchSampleDelta,
} from '../engine/touchCalibration';

const GUIDED_TARGETS: ReadonlyArray<{ label: string; xPct: number; yPct: number }> = [
  { label: 'й', xPct: 16, yPct: 26 },
  { label: 'у', xPct: 48, yPct: 26 },
  { label: 'ш', xPct: 82, yPct: 26 },
  { label: 'а', xPct: 30, yPct: 52 },
  { label: 'о', xPct: 70, yPct: 52 },
  { label: 'с', xPct: 36, yPct: 76 },
  { label: 'т', xPct: 64, yPct: 76 },
  { label: 'п', xPct: 50, yPct: 50 },
];

interface TouchCalibrationSectionProps {
  settings: KeyboardSettings;
  onUpdateSetting: <K extends keyof KeyboardSettings>(
    key: K,
    value: KeyboardSettings[K]
  ) => void;
  accentColor: string;
  darkMode: boolean;
}

export const TouchCalibrationSection: React.FC<TouchCalibrationSectionProps> = ({
  settings,
  onUpdateSetting,
  accentColor,
  darkMode,
}) => {
  const [guidedActive, setGuidedActive] = useState(false);
  const [guidedSamples, setGuidedSamples] = useState<TouchSampleDelta[]>([]);
  const [lastResultText, setLastResultText] = useState<string | null>(null);

  const offsetX = clampTouchOffset(settings.touchOffsetX);
  const offsetY = clampTouchOffset(settings.touchOffsetY);
  const enabled = settings.touchCalibrationEnabled;
  const sampleCount = Math.max(0, Math.round(settings.touchCalibrationSamples || 0));

  const formatOffset = (v: number) => `${v > 0 ? '+' : ''}${v.toFixed(1)}`;
  const dotLeftPct = 50 + (offsetX / TOUCH_OFFSET_MAX) * 40;
  const dotTopPct = 50 + (offsetY / TOUCH_OFFSET_MAX) * 40;

  const currentTarget = GUIDED_TARGETS[guidedSamples.length];

  const handleStartGuided = () => {
    setGuidedSamples([]);
    setLastResultText(null);
    setGuidedActive(true);
  };

  const handleGuidedTap = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    const rect = e.currentTarget.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const dx = e.clientX - cx;
    const dy = e.clientY - cy;
    const nextSamples = [...guidedSamples, { dx, dy }];

    if (nextSamples.length >= GUIDED_TARGETS.length) {
      const result = computeGuidedCalibrationOffset(nextSamples);
      if (result) {
        onUpdateSetting('touchOffsetX', result.offsetX);
        onUpdateSetting('touchOffsetY', result.offsetY);
        onUpdateSetting('touchCalibrationSamples', result.sampleCount);
        setLastResultText(
          `Готово: X ${formatOffset(result.offsetX)} · Y ${formatOffset(result.offsetY)} px`
        );
      }
      setGuidedSamples([]);
      setGuidedActive(false);
    } else {
      setGuidedSamples(nextSamples);
    }
  };

  const handleReset = () => {
    onUpdateSetting('touchOffsetX', 0);
    onUpdateSetting('touchOffsetY', 0);
    onUpdateSetting('touchCalibrationSamples', 0);
    setGuidedSamples([]);
    setGuidedActive(false);
    setLastResultText(null);
  };

  return (
    <div className="divide-y divide-slate-100 dark:divide-slate-800">
      <div className="flex items-start justify-between gap-3 py-2.5">
        <div className="min-w-0">
          <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
            Калибровка зон нажатия
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
            Локальная микро-поправка хитбоксов, без отправки данных
          </div>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={enabled}
          aria-label="Калибровка зон нажатия"
          onClick={() => onUpdateSetting('touchCalibrationEnabled', !enabled)}
          className="relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors focus:outline-none focus-visible:ring-2"
          style={{
            backgroundColor: enabled ? accentColor : darkMode ? '#334155' : '#cbd5e1',
          }}
        >
          <span
            aria-hidden="true"
            className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
              enabled ? 'translate-x-5' : 'translate-x-0'
            }`}
          />
        </button>
      </div>

      <div
        className={`pl-3 border-l-2 border-slate-200 dark:border-slate-700 divide-y divide-slate-100 dark:divide-slate-800 ${
          !enabled ? 'opacity-45 pointer-events-none' : ''
        }`}
      >
        <div className="py-2.5 flex items-center gap-3">
          <div
            className="relative w-16 h-16 shrink-0 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80"
            aria-hidden="true"
          >
            <div className="absolute left-1/2 top-1.5 bottom-1.5 w-px -translate-x-1/2 bg-slate-200 dark:bg-slate-700" />
            <div className="absolute top-1/2 left-1.5 right-1.5 h-px -translate-y-1/2 bg-slate-200 dark:bg-slate-700" />
            <div className="absolute left-1/2 top-1/2 w-2 h-2 -translate-x-1/2 -translate-y-1/2 rounded-full border border-slate-400 dark:border-slate-500" />
            <div
              className="absolute w-3 h-3 -translate-x-1/2 -translate-y-1/2 rounded-full shadow-sm transition-all duration-150"
              style={{
                left: `${dotLeftPct}%`,
                top: `${dotTopPct}%`,
                backgroundColor: accentColor,
              }}
            />
          </div>

          <div className="min-w-0 flex-1 space-y-1">
            <div className="text-xs font-medium text-slate-900 dark:text-slate-100">
              {describeTouchBiasDirection(offsetX, offsetY)}
            </div>
            <div className="text-[11px] font-mono tabular-nums text-slate-600 dark:text-slate-300">
              X {formatOffset(offsetX)} px · Y {formatOffset(offsetY)} px
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">
              {sampleCount > 0 ? `Локальных замеров: ${sampleCount}` : 'Замеров пока нет'}
            </div>
          </div>
        </div>

        <div className="py-2.5 space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-slate-900 dark:text-slate-100">
              Горизонталь (X)
            </span>
            <span className="font-mono tabular-nums text-slate-600 dark:text-slate-300">
              {formatOffset(offsetX)} px
            </span>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-[10px] text-slate-500 dark:text-slate-400 whitespace-nowrap">
              Левее
            </span>
            <input
              type="range"
              min={TOUCH_OFFSET_MIN}
              max={TOUCH_OFFSET_MAX}
              step={TOUCH_OFFSET_STEP}
              disabled={!enabled}
              value={offsetX}
              aria-label="Смещение по горизонтали X"
              onChange={(e) => onUpdateSetting('touchOffsetX', Number(e.target.value))}
              className="flex-1 h-2 rounded-lg appearance-none cursor-pointer bg-slate-200 dark:bg-slate-700"
              style={{ accentColor }}
            />
            <span className="text-[10px] text-slate-500 dark:text-slate-400 whitespace-nowrap">
              Правее
            </span>
          </div>
        </div>

        <div className="py-2.5 space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-slate-900 dark:text-slate-100">
              Вертикаль (Y)
            </span>
            <span className="font-mono tabular-nums text-slate-600 dark:text-slate-300">
              {formatOffset(offsetY)} px
            </span>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-[10px] text-slate-500 dark:text-slate-400 whitespace-nowrap">
              Выше
            </span>
            <input
              type="range"
              min={TOUCH_OFFSET_MIN}
              max={TOUCH_OFFSET_MAX}
              step={TOUCH_OFFSET_STEP}
              disabled={!enabled}
              value={offsetY}
              aria-label="Смещение по вертикали Y"
              onChange={(e) => onUpdateSetting('touchOffsetY', Number(e.target.value))}
              className="flex-1 h-2 rounded-lg appearance-none cursor-pointer bg-slate-200 dark:bg-slate-700"
              style={{ accentColor }}
            />
            <span className="text-[10px] text-slate-500 dark:text-slate-400 whitespace-nowrap">
              Ниже
            </span>
          </div>
        </div>

        <div className="flex items-start justify-between gap-3 py-2.5">
          <div className="min-w-0">
            <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
              Автокалибровка по касаниям
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
              Плавно уточняет только X/Y при наборе — текст не сохраняется
            </div>
          </div>
          <button
            type="button"
            role="switch"
            disabled={!enabled}
            aria-checked={settings.touchCalibrationAuto}
            aria-label="Автокалибровка по касаниям"
            onClick={() =>
              onUpdateSetting('touchCalibrationAuto', !settings.touchCalibrationAuto)
            }
            className="relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors focus:outline-none focus-visible:ring-2"
            style={{
              backgroundColor: settings.touchCalibrationAuto
                ? accentColor
                : darkMode
                  ? '#334155'
                  : '#cbd5e1',
            }}
          >
            <span
              aria-hidden="true"
              className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                settings.touchCalibrationAuto ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
        </div>

        <div className="py-2.5 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              disabled={!enabled}
              onClick={guidedActive ? () => setGuidedActive(false) : handleStartGuided}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-white transition-opacity hover:opacity-90"
              style={{ backgroundColor: accentColor }}
            >
              <Crosshair className="w-3.5 h-3.5" aria-hidden="true" />
              <span>
                {guidedActive ? 'Отменить тест' : 'Пройти тест (8 нажатий)'}
              </span>
            </button>

            <button
              type="button"
              disabled={!enabled && offsetX === 0 && offsetY === 0 && sampleCount === 0}
              onClick={handleReset}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Сбросить</span>
            </button>
          </div>

          {lastResultText && !guidedActive && (
            <div className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
              {lastResultText}
            </div>
          )}

          {guidedActive && currentTarget && (
            <div className="space-y-1.5 pt-1">
              <div className="text-xs text-slate-600 dark:text-slate-300">
                Нажмите на подсвеченную клавишу ({guidedSamples.length + 1} /{' '}
                {GUIDED_TARGETS.length})
              </div>
              <div className="relative h-28 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 overflow-hidden">
                <button
                  type="button"
                  onPointerDown={handleGuidedTap}
                  aria-label={`Нажать калибровочную клавишу ${currentTarget.label} (${guidedSamples.length + 1} из ${GUIDED_TARGETS.length})`}
                  className="absolute -translate-x-1/2 -translate-y-1/2 w-11 h-11 rounded-xl font-semibold text-base text-white shadow-md transition-all duration-150 flex items-center justify-center cursor-pointer active:scale-95"
                  style={{
                    left: `${currentTarget.xPct}%`,
                    top: `${currentTarget.yPct}%`,
                    backgroundColor: accentColor,
                  }}
                >
                  {currentTarget.label}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
