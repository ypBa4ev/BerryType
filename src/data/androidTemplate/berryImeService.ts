import { BERRY_IME_CORE } from './ime/serviceCore';
import { BERRY_IME_SUGGESTION_STRIP } from './ime/suggestionStrip';
import { BERRY_IME_T9_HELPERS } from './ime/t9AndHelpers';

export const KOTLIN_BERRY_IME_SERVICE = [
  BERRY_IME_CORE,
  BERRY_IME_SUGGESTION_STRIP,
  BERRY_IME_T9_HELPERS,
].join('');
