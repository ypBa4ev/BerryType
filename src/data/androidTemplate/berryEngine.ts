import { BERRY_ENGINE_PART_CORE } from './engine/coreAndEmoji';
import { BERRY_ENGINE_PART_LAYOUT } from './engine/layoutAndEditing';
import { BERRY_ENGINE_PART_PREDICTION } from './engine/predictionAndAi';
import { BERRY_ENGINE_PART_AI_HELPERS } from './engine/aiAndTranslator';
import { BERRY_ENGINE_PART_GEMINI_CLIENT } from './engine/geminiClient';

export const KOTLIN_BERRY_ENGINE = [
  BERRY_ENGINE_PART_CORE,
  BERRY_ENGINE_PART_LAYOUT,
  BERRY_ENGINE_PART_PREDICTION,
  BERRY_ENGINE_PART_AI_HELPERS,
  BERRY_ENGINE_PART_GEMINI_CLIENT,
].join('');
