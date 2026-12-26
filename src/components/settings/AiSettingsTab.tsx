import React from 'react';
import { RefreshCw } from 'lucide-react';
import type { KeyboardSettings } from '../../engine/keyboardSettings';
import {
  GEMINI_MODEL_OPTIONS,
  formatGeminiModelChainLabel,
  formatUsedModelStatus,
  getGeminiModelOption,
} from '../../engine/geminiModels';
import type { MonetTokens } from '../../theme/materialYou';
import { SettingsToggleRow } from './SettingsToggleRow';
import { SettingsSection } from './SettingsSection';

export type AiSettingsTone = 'casual' | 'work' | 'concise';

export interface AiSettingsTabProps {
  settings: KeyboardSettings;
  onUpdateSetting: <K extends keyof KeyboardSettings>(
    key: K,
    value: KeyboardSettings[K]
  ) => void;
  aiEnabled: boolean;
  onToggleAi: () => void;
  aiTone: AiSettingsTone;
  onSelectAiTone: (tone: AiSettingsTone) => void;
  onTriggerAiRefresh: () => void;
  aiLoading: boolean;
  aiLastStatus?: {
    usedModel: string;
    fallbackFromModel?: string | null;
    fallbackReason?: string | null;
  } | null;
  activeTokens: MonetTokens['light'];
  darkMode: boolean;
}

export const AiSettingsTab: React.FC<AiSettingsTabProps> = ({
  settings,
  onUpdateSetting,
  aiEnabled,
  onToggleAi,
  aiTone,
  onSelectAiTone,
  onTriggerAiRefresh,
  aiLoading,
  aiLastStatus = null,
  activeTokens,
  darkMode,
}) => (
  <div
    role="tabpanel"
    aria-label="Функции искусственного интеллекта"
    className="space-y-2.5"
  >
    <SettingsSection
      id="ai-main"
      title="Модель и стиль ответов"
      summary={`${aiEnabled ? 'Вкл' : 'Выкл'} · ${getGeminiModelOption(settings.aiModel).shortLabel} · ${
        aiTone === 'work' ? 'Деловой' : aiTone === 'concise' ? 'Краткий' : 'Обычный'
      }`}
      defaultOpen
    >
      <div className="divide-y divide-slate-100 dark:divide-slate-800">
        <SettingsToggleRow
          label="ИИ-предсказания контекста"
          description="Учитывает входящее сообщение, предлагает быстрые ответы, завершает фразы и включает кнопку «ИИ-правка»"
          checked={aiEnabled}
          onToggle={onToggleAi}
          accentColor={activeTokens.primary}
          darkMode={darkMode}
        />

    {aiEnabled && (
      <div
        data-testid="ai-model-panel"
        className="my-2.5 p-3 rounded-2xl border border-slate-200/80 dark:border-slate-700/70 bg-slate-50/70 dark:bg-slate-800/40 space-y-2.5"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
              Модель Gemini (Free Tier)
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">
              {getGeminiModelOption(settings.aiModel).description}
            </div>
          </div>
          <div
            role="group"
            aria-label="Модель Gemini (Free Tier)"
            className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-700/60 self-start sm:self-auto"
          >
            {GEMINI_MODEL_OPTIONS.map((opt) => {
              const active = settings.aiModel === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  data-testid={`ai-model-${opt.id}`}
                  aria-pressed={active}
                  onClick={() => onUpdateSetting('aiModel', opt.id)}
                  className={`px-2.5 py-1 min-h-[28px] rounded-lg text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'shadow-sm'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                  style={
                    active
                      ? {
                          backgroundColor: activeTokens.primary,
                          color: activeTokens.onPrimary,
                        }
                      : undefined
                  }
                >
                  {opt.shortLabel}
                </button>
              );
            })}
          </div>
        </div>

        <div className="pt-2 border-t border-slate-200/70 dark:border-slate-700/60">
          <SettingsToggleRow
            label="Автопереключение при 429 / 404"
            description="Если выбранная модель упёрлась в лимит или недоступна, запрос автоматически уйдёт на следующую модель из списка"
            checked={settings.aiAutoFallback}
            onToggle={() =>
              onUpdateSetting('aiAutoFallback', !settings.aiAutoFallback)
            }
            accentColor={activeTokens.primary}
            darkMode={darkMode}
          />
          <div
            data-testid="ai-model-chain-summary"
            className="text-[11px] font-medium text-slate-600 dark:text-slate-300 mt-1"
          >
            Цепочка:{' '}
            <span className="font-semibold text-slate-900 dark:text-slate-100">
              {formatGeminiModelChainLabel(
                settings.aiModel,
                settings.aiAutoFallback
              )}
            </span>
          </div>
          {aiLastStatus?.usedModel && (() => {
            const hasFallback = Boolean(
              aiLastStatus.fallbackFromModel &&
                aiLastStatus.fallbackFromModel !== aiLastStatus.usedModel
            );
            const statusLabel = formatUsedModelStatus(
              aiLastStatus.usedModel,
              aiLastStatus.fallbackFromModel,
              aiLastStatus.fallbackReason
            );
            return (
              <div
                data-testid="ai-last-model-status"
                className={`text-[11px] font-medium mt-0.5 ${
                  hasFallback
                    ? 'text-amber-700 dark:text-amber-300'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                Последний ответ:{' '}
                <span className="font-semibold">{statusLabel}</span>
              </div>
            );
          })()}
          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 leading-snug">
            На бесплатном тарифе AI Studio запросы могут использоваться Google для улучшения моделей. Для приватных текстов можно отключить ИИ или перевести текст через ML Kit на Android.
          </div>
        </div>
      </div>
    )}

    <div
      className={`py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 ${
        !aiEnabled ? 'opacity-45 pointer-events-none' : ''
      }`}
    >
      <div>
        <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
          Стиль ИИ-ответов
        </div>
        <div className="text-xs text-slate-500 dark:text-slate-400">
          Тон подсказок и перефразирования при нажатии «ИИ-правка»
        </div>
      </div>
      <div
        role="group"
        aria-label="Стиль ИИ-ответов"
        className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 self-start sm:self-auto"
      >
        {(
          [
            { id: 'casual', label: 'Обычный' },
            { id: 'work', label: 'Деловой' },
            { id: 'concise', label: 'Краткий' },
          ] as const
        ).map((opt) => (
          <button
            key={opt.id}
            type="button"
            aria-pressed={aiTone === opt.id}
            disabled={!aiEnabled}
            onClick={() => onSelectAiTone(opt.id)}
            className={`px-3 py-1.5 min-h-[32px] text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
              aiTone === opt.id
                ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-50 shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            {opt.label}
          </button>
        ))}
      </div>
    </div>
      </div>
    </SettingsSection>

    <SettingsSection
      id="ai-offline"
      title="Офлайн-режим и диагностика"
      summary={
        aiLastStatus?.usedModel
          ? formatUsedModelStatus(
              aiLastStatus.usedModel,
              aiLastStatus.fallbackFromModel,
              aiLastStatus.fallbackReason
            )
          : 'Резерв: локальный словарь XT9'
      }
    >
      <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
        <div className="text-xs text-slate-500 dark:text-slate-400 max-w-sm leading-relaxed">
          При недоступности сети или исчерпании квоты клавиатура автоматически продолжает работу на локальном словаре и движке XT9.
        </div>
        <button
          type="button"
          onClick={onTriggerAiRefresh}
          disabled={!aiEnabled || aiLoading}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[36px] rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-opacity disabled:opacity-45"
          style={{
            backgroundColor: activeTokens.primaryContainer,
            color: activeTokens.onPrimaryContainer,
          }}
        >
          <RefreshCw
            className={`w-3.5 h-3.5 ${aiLoading ? 'animate-spin' : ''}`}
            aria-hidden="true"
          />
          <span>{aiLoading ? 'Обновление…' : 'Обновить ИИ-прогноз'}</span>
        </button>
      </div>
    </SettingsSection>
  </div>
);
