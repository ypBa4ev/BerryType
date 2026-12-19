import test from 'node:test';
import assert from 'node:assert/strict';
import { applyVoiceCommands, buildVoiceInsertion } from './voiceDictation';

test('applyVoiceCommands converts Russian and English spoken punctuation commands', () => {
  assert.equal(
    applyVoiceCommands('привет запятая как дела вопросительный знак', 'ru'),
    'Привет, как дела?'
  );
  assert.equal(
    applyVoiceCommands('договорились точка новая строка буду к пяти', 'ru'),
    'Договорились.\nБуду к пяти'
  );
  // Words containing "точка" as a substring must remain intact
  assert.equal(
    applyVoiceCommands('карточка готова точка', 'ru'),
    'Карточка готова.'
  );
  assert.equal(
    applyVoiceCommands('sounds good comma see you at 3 period', 'en'),
    'Sounds good, see you at 3.'
  );
});

test('buildVoiceInsertion manages leading/trailing spaces and sentence capitalization', () => {
  const emptyStart = buildVoiceInsertion('', 0, 'привет, я уже еду.');
  assert.equal(emptyStart.nextText, 'Привет, я уже еду. ');
  assert.equal(emptyStart.replaceStart, 0);
  assert.equal(emptyStart.replaceEnd, emptyStart.insertedSegment.length);

  const midSentence = buildVoiceInsertion('Привет', 6, 'как твои дела?');
  assert.equal(midSentence.nextText, 'Привет как твои дела? ');
  assert.equal(midSentence.undoDraft, 'Привет');
  assert.equal(midSentence.undoCursor, 6);

  const afterPeriod = buildVoiceInsertion('Всё готово.', 11, 'отправляю билд');
  assert.equal(afterPeriod.nextText, 'Всё готово. Отправляю билд ');
});
