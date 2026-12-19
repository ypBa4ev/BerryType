import type { LanguageCode } from '../engine/keyboardLayouts';

export interface ChatMessage {
  id: string;
  sender: 'them' | 'me';
  text: string;
  time: string;
}

export type ScenarioMode = 'chat' | 'multiline' | 'search' | 'form';

export interface TypingScenario {
  id: string;
  title: string;
  mode: ScenarioMode;
  appLabel: string;
  contactName: string;
  contactRole: string;
  avatarUrl: string | null;
  defaultLang: LanguageCode;
  messages: ChatMessage[];
  starterDraft: string;
}

export interface SearchableEntry {
  id: string;
  title: string;
  subtitle: string;
  tag: string;
}

export const SEARCH_DEMO_ENTRIES: SearchableEntry[] = [
  { id: 's1', title: 'Алина Соколова', subtitle: 'Созвон по новому интерфейсу в 15:00', tag: 'Контакт' },
  { id: 's2', title: 'Релиз BerryType v0.0.4', subtitle: 'Адаптивная клавиша Enter и свайп-словарь', tag: 'Заметка' },
  { id: 's3', title: 'Алексей Морозов', subtitle: 'Проверить макеты до вечера', tag: 'Контакт' },
  { id: 's4', title: 'Билеты в Москву', subtitle: 'Вылет в пятницу утром, терминал B', tag: 'Поездка' },
  { id: 's5', title: 'Material You Monet', subtitle: 'Палитра Шалфей, Кобальт, Терракота', tag: 'Дизайн' },
  { id: 's6', title: 'Schedule & Release Notes', subtitle: 'Tomorrow morning Android 16 build', tag: 'Notes' },
];

export const TYPING_SCENARIOS: TypingScenario[] = [
  {
    id: 'messenger',
    title: 'Рабочий чат',
    mode: 'chat',
    appLabel: 'Сообщения · Material You',
    contactName: 'Алина Соколова',
    contactRole: 'Продуктовый дизайнер',
    avatarUrl: '/src/assets/images/contact_avatar_alexey_1797097544013.jpg',
    defaultLang: 'ru',
    messages: [
      {
        id: 'm1',
        sender: 'them',
        text: 'Привет! Во сколько сегодня созвон по новому интерфейсу? Успеем проверить макеты до вечера?',
        time: '09:41',
      },
    ],
    starterDraft: 'Привет, давай ',
  },
  {
    id: 'email',
    title: 'Текстовое поле',
    mode: 'multiline',
    appLabel: 'Почта · Многострочный ввод',
    contactName: 'Команда разработки',
    contactRole: 'Обычное текстовое поле (перенос строки)',
    avatarUrl: null,
    defaultLang: 'ru',
    messages: [
      {
        id: 'e1',
        sender: 'them',
        text: 'Напишите подробный комментарий — Enter переносит строку, как в обычном редакторе.',
        time: '09:15',
      },
    ],
    starterDraft: 'Добрый день!\nПо релизу всё ',
  },
  {
    id: 'search',
    title: 'Поиск',
    mode: 'search',
    appLabel: 'Системный поиск · Лупа',
    contactName: 'Поиск по системе',
    contactRole: 'Клавиша Enter превращается в лупу',
    avatarUrl: null,
    defaultLang: 'ru',
    messages: [],
    starterDraft: 'созв',
  },
  {
    id: 'form',
    title: 'Браузер / Форма',
    mode: 'form',
    appLabel: 'URL, Email, Пароль и OTP',
    contactName: 'Контекст формы',
    contactRole: 'Перейти → Далее → Пароль → Готово',
    avatarUrl: null,
    defaultLang: 'ru',
    messages: [],
    starterDraft: 'berrytype.dev',
  },
  {
    id: 'bilingual',
    title: 'English / EN-RU',
    mode: 'chat',
    appLabel: 'Messages · Bilingual',
    contactName: 'Sam Rivera',
    contactRole: 'Mobile Platform Lead',
    avatarUrl: null,
    defaultLang: 'en',
    messages: [
      {
        id: 'b1',
        sender: 'them',
        text: 'Are we shipping the tactile Material You keyboard build tomorrow morning?',
        time: '09:30',
      },
    ],
    starterDraft: 'Yes, the ',
  },
];
