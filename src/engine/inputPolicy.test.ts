import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyContextualDomainInsert,
  getContextualDotPopupChars,
  resolveInputPolicy,
} from './inputPolicy';

test('password fields disable suggestions, autocorrect, AI, auto-cap, and dictionary learning', () => {
  const policy = resolveInputPolicy({
    fieldKind: 'password',
    inputType: 'password',
    autoComplete: 'current-password',
  });
  assert.equal(policy.fieldKind, 'password');
  assert.equal(policy.isSensitiveField, true);
  assert.equal(policy.allowSuggestions, false);
  assert.equal(policy.allowAutocorrect, false);
  assert.equal(policy.allowLearning, false);
  assert.equal(policy.allowUserDictionary, false);
  assert.equal(policy.allowAi, false);
  assert.equal(policy.allowAutoCapitalize, false);
  assert.equal(policy.allowDoubleSpacePeriod, false);
  assert.ok(policy.noticeLabel?.includes('Пароль'));
});

test('OTP and one-time-code fields disable suggestions, autocorrect, AI, and dictionary learning', () => {
  const otpFromHint = resolveInputPolicy({
    autoComplete: 'one-time-code',
    inputMode: 'numeric',
    nameOrHint: 'SMS verification code',
  });
  assert.equal(otpFromHint.fieldKind, 'otp');
  assert.equal(otpFromHint.isSensitiveField, true);
  assert.equal(otpFromHint.allowSuggestions, false);
  assert.equal(otpFromHint.allowAutocorrect, false);
  assert.equal(otpFromHint.allowLearning, false);
  assert.equal(otpFromHint.allowUserDictionary, false);
  assert.equal(otpFromHint.allowAi, false);
  assert.equal(otpFromHint.allowAutoCapitalize, false);
  assert.equal(otpFromHint.preferNumpad, true);
});

test('IME_FLAG_NO_PERSONALIZED_LEARNING disables learning, personal user dictionary, and cloud AI', () => {
  const incognito = resolveInputPolicy({
    fieldKind: 'standard',
    noPersonalizedLearning: true,
  });
  assert.equal(incognito.noPersonalizedLearning, true);
  assert.equal(incognito.isSensitiveField, true);
  assert.equal(incognito.allowLearning, false);
  assert.equal(incognito.allowUserDictionary, false);
  assert.equal(incognito.allowAi, false);
  assert.equal(incognito.allowSuggestions, true);
  assert.equal(incognito.allowAutocorrect, true);
  assert.ok(incognito.noticeLabel?.includes('Приватный ввод'));
});

test('email and url fields disable autocorrect and auto-capitalization', () => {
  const emailPolicy = resolveInputPolicy({ inputMode: 'email' });
  assert.equal(emailPolicy.fieldKind, 'email');
  assert.equal(emailPolicy.allowAutocorrect, false);
  assert.equal(emailPolicy.allowAutoCapitalize, false);
  assert.equal(emailPolicy.allowDoubleSpacePeriod, false);

  const urlPolicy = resolveInputPolicy({ inputType: 'url' });
  assert.equal(urlPolicy.fieldKind, 'url');
  assert.equal(urlPolicy.allowAutocorrect, false);
  assert.equal(urlPolicy.allowAutoCapitalize, false);
});

test('getContextualDotPopupChars returns RU/EN domain sets only for email and url fields', () => {
  assert.equal(getContextualDotPopupChars('standard', 'ru'), null);
  assert.equal(getContextualDotPopupChars('password', 'en'), null);
  assert.equal(getContextualDotPopupChars('search', 'ru'), null);

  const ruEmail = getContextualDotPopupChars('email', 'ru')!;
  assert.ok(ruEmail.includes('.ru'));
  assert.ok(ruEmail.includes('@gmail.com'));
  assert.ok(ruEmail.includes('@yandex.ru'));
  assert.ok(ruEmail.includes('@mail.ru'));
  assert.ok(ruEmail.includes('@vk.com'));

  const enEmail = getContextualDotPopupChars('email', 'en')!;
  assert.ok(enEmail.includes('.com'));
  assert.ok(enEmail.includes('@gmail.com'));
  assert.ok(enEmail.includes('@outlook.com'));
  assert.ok(enEmail.includes('@proton.me'));

  const ruUrl = getContextualDotPopupChars('url', 'ru')!;
  assert.ok(ruUrl.includes('.ru'));
  assert.ok(ruUrl.includes('.рф'));
  assert.ok(ruUrl.includes('www.'));

  const enUrl = getContextualDotPopupChars('url', 'en')!;
  assert.ok(enUrl.includes('.com'));
  assert.ok(enUrl.includes('.io'));
  assert.ok(enUrl.includes('.ai'));
});

test('applyContextualDomainInsert avoids duplicate @ and . prefixes', () => {
  assert.equal(applyContextualDomainInsert('ivan@', '@gmail.com'), 'gmail.com');
  assert.equal(applyContextualDomainInsert('ivan', '@gmail.com'), '@gmail.com');
  assert.equal(applyContextualDomainInsert('example.', '.ru'), 'ru');
  assert.equal(applyContextualDomainInsert('example', '.ru'), '.ru');
  assert.equal(applyContextualDomainInsert('https://', 'www.'), 'www.');
});
