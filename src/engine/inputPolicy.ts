export type InputFieldKind =
  | 'standard'
  | 'password'
  | 'otp'
  | 'email'
  | 'url'
  | 'search';

export interface InputContextDescriptor {
  fieldKind?: InputFieldKind;
  noPersonalizedLearning?: boolean; // Android EditorInfo.IME_FLAG_NO_PERSONALIZED_LEARNING
  noSuggestionsFlag?: boolean;      // Android EditorInfo.TYPE_TEXT_FLAG_NO_SUGGESTIONS
  autoComplete?: string;
  inputMode?: string;
  inputType?: string;
  nameOrHint?: string;
}

export interface InputPolicy {
  fieldKind: InputFieldKind;
  noPersonalizedLearning: boolean;
  isSensitiveField: boolean;
  allowSuggestions: boolean;
  allowAutocorrect: boolean;
  allowLearning: boolean;
  allowUserDictionary: boolean;
  allowAi: boolean;
  allowAutoCapitalize: boolean;
  allowDoubleSpacePeriod: boolean;
  allowEmojiPrediction: boolean;
  preferNumpad: boolean;
  noticeLabel: string | null;
}

const OTP_HINT_RE =
  /(otp|2fa|one[- ]?time|verification|pin\b|одноразов|код подтверж|смс[- ]?код|sms[- ]?code)/i;

export function resolveInputPolicy(
  ctx: InputContextDescriptor = {}
): InputPolicy {
  const autoComplete = (ctx.autoComplete ?? '').toLowerCase();
  const inputType = (ctx.inputType ?? '').toLowerCase();
  const inputMode = (ctx.inputMode ?? '').toLowerCase();
  const nameOrHint = ctx.nameOrHint ?? '';
  const noPersonalizedLearning = Boolean(ctx.noPersonalizedLearning);
  const noSuggestionsFlag = Boolean(ctx.noSuggestionsFlag);

  let fieldKind: InputFieldKind = ctx.fieldKind ?? 'standard';
  if (fieldKind === 'standard') {
    if (
      inputType === 'password' ||
      autoComplete === 'current-password' ||
      autoComplete === 'new-password'
    ) {
      fieldKind = 'password';
    } else if (
      autoComplete === 'one-time-code' ||
      inputMode === 'numeric' ||
      OTP_HINT_RE.test(nameOrHint)
    ) {
      fieldKind = 'otp';
    } else if (inputType === 'email' || inputMode === 'email') {
      fieldKind = 'email';
    } else if (inputType === 'url' || inputMode === 'url') {
      fieldKind = 'url';
    } else if (inputType === 'search') {
      fieldKind = 'search';
    }
  }

  if (fieldKind === 'password') {
    return {
      fieldKind,
      noPersonalizedLearning,
      isSensitiveField: true,
      allowSuggestions: false,
      allowAutocorrect: false,
      allowLearning: false,
      allowUserDictionary: false,
      allowAi: false,
      allowAutoCapitalize: false,
      allowDoubleSpacePeriod: false,
      allowEmojiPrediction: false,
      preferNumpad: inputMode === 'numeric',
      noticeLabel: 'Пароль · подсказки, автокоррект и обучение отключены',
    };
  }

  if (fieldKind === 'otp') {
    return {
      fieldKind,
      noPersonalizedLearning,
      isSensitiveField: true,
      allowSuggestions: false,
      allowAutocorrect: false,
      allowLearning: false,
      allowUserDictionary: false,
      allowAi: false,
      allowAutoCapitalize: false,
      allowDoubleSpacePeriod: false,
      allowEmojiPrediction: false,
      preferNumpad: inputMode === 'numeric',
      noticeLabel: 'Одноразовый код · подсказки, автокоррект и обучение отключены',
    };
  }

  if (noSuggestionsFlag) {
    return {
      fieldKind,
      noPersonalizedLearning,
      isSensitiveField: noPersonalizedLearning,
      allowSuggestions: false,
      allowAutocorrect: false,
      allowLearning: false,
      allowUserDictionary: false,
      allowAi: false,
      allowAutoCapitalize: fieldKind !== 'email' && fieldKind !== 'url',
      allowDoubleSpacePeriod: fieldKind !== 'email' && fieldKind !== 'url',
      allowEmojiPrediction: false,
      preferNumpad: false,
      noticeLabel: noPersonalizedLearning
        ? 'Приватный ввод · подсказки и обучение отключены'
        : 'Подсказки отключены для этого поля',
    };
  }

  const isAddressOrHandle = fieldKind === 'email' || fieldKind === 'url';

  if (noPersonalizedLearning) {
    return {
      fieldKind,
      noPersonalizedLearning: true,
      isSensitiveField: true,
      allowSuggestions: true,
      allowAutocorrect: !isAddressOrHandle,
      allowLearning: false,
      allowUserDictionary: false,
      allowAi: false,
      allowAutoCapitalize: !isAddressOrHandle,
      allowDoubleSpacePeriod: !isAddressOrHandle,
      allowEmojiPrediction: !isAddressOrHandle && fieldKind !== 'search',
      preferNumpad: false,
      noticeLabel: 'Приватный ввод · обучение, личный словарь и ИИ отключены',
    };
  }

  if (isAddressOrHandle) {
    return {
      fieldKind,
      noPersonalizedLearning: false,
      isSensitiveField: false,
      allowSuggestions: true,
      allowAutocorrect: false,
      allowLearning: false,
      allowUserDictionary: false,
      allowAi: false,
      allowAutoCapitalize: false,
      allowDoubleSpacePeriod: false,
      allowEmojiPrediction: false,
      preferNumpad: false,
      noticeLabel:
        fieldKind === 'email'
          ? 'Поле email · автокоррект и автозаглавные отключены'
          : 'Адресная строка · автокоррект и автозаглавные отключены',
    };
  }

  return {
    fieldKind,
    noPersonalizedLearning: false,
    isSensitiveField: false,
    allowSuggestions: true,
    allowAutocorrect: true,
    allowLearning: true,
    allowUserDictionary: true,
    allowAi: fieldKind !== 'search',
    allowAutoCapitalize: fieldKind !== 'search',
    allowDoubleSpacePeriod: fieldKind !== 'search',
    allowEmojiPrediction: fieldKind !== 'search',
    preferNumpad: false,
    noticeLabel: null,
  };
}

export const CONTEXTUAL_DOT_DOMAINS: Record<
  'email' | 'url',
  Record<'ru' | 'en', string[]>
> = {
  email: {
    ru: [
      '.ru',
      '@gmail.com',
      '@yandex.ru',
      '@mail.ru',
      '@vk.com',
      '@ya.ru',
      '@bk.ru',
      '@inbox.ru',
      '@list.ru',
      '@rambler.ru',
      '@icloud.com',
      '@outlook.com',
    ],
    en: [
      '.com',
      '@gmail.com',
      '@outlook.com',
      '@yahoo.com',
      '@icloud.com',
      '@hotmail.com',
      '@proton.me',
      '@live.com',
      '@me.com',
      '@yandex.ru',
      '@mail.ru',
      '.org',
    ],
  },
  url: {
    ru: [
      '.ru',
      '.com',
      '.рф',
      '.org',
      '.net',
      '.io',
      '.su',
      '.dev',
      '.info',
      '.me',
      '.app',
      'www.',
    ],
    en: [
      '.com',
      '.org',
      '.net',
      '.io',
      '.dev',
      '.ai',
      '.app',
      '.co',
      '.ru',
      '.edu',
      '.uk',
      'www.',
    ],
  },
};

export function getContextualDotPopupChars(
  fieldKind: InputFieldKind | undefined,
  lang: 'ru' | 'en'
): string[] | null {
  if (fieldKind !== 'email' && fieldKind !== 'url') return null;
  return [...CONTEXTUAL_DOT_DOMAINS[fieldKind][lang]];
}

export function applyContextualDomainInsert(
  textBeforeCursor: string,
  picked: string
): string {
  if (!picked) return picked;
  if (picked.startsWith('@') && textBeforeCursor.endsWith('@')) {
    return picked.slice(1);
  }
  if (picked.startsWith('.') && textBeforeCursor.endsWith('.')) {
    return picked.slice(1);
  }
  return picked;
}

