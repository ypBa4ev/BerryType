import type { ZipEntryInput } from '../utils/zipBuilder';
import {
  KOTLIN_BERRY_ENGINE,
  KOTLIN_BERRY_PREFS,
  KOTLIN_BERRY_THEME,
} from './androidTemplate/kotlinEngine';
import {
  KOTLIN_BERRY_DRAWERS,
  KOTLIN_BERRY_IME_SERVICE,
  KOTLIN_MAIN_ACTIVITY,
} from './androidTemplate/kotlinUi';
import { KOTLIN_BERRY_ENGINE_TEST } from './androidTemplate/kotlinTests';
import {
  IC_LAUNCHER_ADAPTIVE_XML,
  IC_LAUNCHER_BACKGROUND_XML,
  IC_LAUNCHER_FOREGROUND_XML,
  IC_LAUNCHER_MONOCHROME_XML,
} from './androidTemplate/launcherIcon';
import { EN_LEXICON, RU_LEXICON } from '../engine/lexicons';

export function getAndroidGitHubTemplateFiles(): ZipEntryInput[] {
  return [
    {
      path: 'README.md',
      content: `# BerryType — Material You BlackBerry Keyboard

Современный аналог **BlackBerry Keyboard** для актуальных версий Android (Android 12–16, minSdk 31 / targetSdk 35) с нативным **Kotlin + Jetpack Compose + Material 3 Dynamic Color** и интерактивной веб-студией.

Актуальная версия сборки: **\`v0.0.32\`** (\`versionCode 262+\`).

---

## Основные возможности

### Клавиатура и эргономика BlackBerry
- **Шрифт и подписи клавиш** — отдельная настройка во вкладке **«Темы и макет»** (независимо от размера карточки предикта): живое превью QWERTY и T9, режимы гравировки (**«Все (RU+EN)»**, **«Только язык»**, **«Минимум»**), переключатель **жирного шрифта**, отдельные ползунки масштаба основного шрифта (\`75–135%\`) и доп. подписей (\`70–140%\`) с быстрым сбросом — особенно удобно для двойной кириллической/латинской гравировки T9 на компактных экранах.
- **Непрерывный ввод свайпом (Glide Typing)** — ввод слов скольжением пальца по буквам поверх готового движка XT9 (RU/EN словари, биграммы, выученные и внешние слова): светящийся след в цвете темы, живой предпросмотр кандидатов в полосе подсказок, быстрая замена альтернативой, умные пробелы, учёт регистра и отмена жеста по Backspace.
- **Контекстная точка (email / URL)** — в полях электронной почты и адресов долгое нажатие на \`.\` открывает быстрые домены и почтовые сервисы в RU- и EN-сегментах (\`.ru\`, \`.рф\`, \`.com\`, \`@gmail.com\`, \`@yandex.ru\`, \`@mail.ru\`, \`@outlook.com\` и др.) с защитой от дублирования точек и \`@\`.
- **Операции над выделенным текстом** — кнопка **Shift** при выделении фрагмента циклически переключает регистр (\`привет → Привет → ПРИВЕТ\`), а нажатие парных знаков (\`«\`, \`"\`, \`(\`, \`[\`, \`{\`) аккуратно оборачивает выделенный текст вместо его перезаписи.
- **Физическая эмуляция клавиш** — металлические межрядные разделители (fret bars), тактильный щелчок (\`SoundPool\`) и настраиваемый виброотклик с отдельным переключателем **Haptic-вибросигнала** (\`PRIMITIVE_CLICK/TICK\`, \`EFFECT_CLICK/TICK\`, \`performHapticFeedback\`) и выбором продолжительности.
- **Material You (Monet), ручной акцент и AMOLED** — светлая, тёмная и чисто чёрная **AMOLED**-темы с адаптацией палитр под обои системы, а также ручной выбор акцент-цвета поверх Monet (слайдеры **«Оттенок»** и **«Яркость»** + свободный HEX-код с автоподбором тёмного/светлого текста по **WCAG**); настройки темы, макета и **карточки предиктивного ввода** собраны во вкладке **«Темы и макет»**.
- **Настраиваемые свайп-подсказки над клавишами** — плавающие карточки точно центрируются посередине межрядного зазора без перекрытия гравировки букв, поддерживают ручную настройку шрифта, ширины, высоты и прозрачный режим **только с рамкой** с живым предпросмотром, и выбираются **только свайпом вверх** (тап по плашке отключён; обучение новым словам — свайпом вверх по пробелу).
- **Текстовые сокращения (автозамена по триггеру)** — подстановка прямо во время набора (\`почт\` + пробел → e-mail, \`тел\` → номер, \`адр\` → адрес) с отменой по Backspace и настройкой во вкладке **«Расширения»**.
- **Постоянный верхний ряд цифр (1–0)** — опциональная строка цифр с автоматическим переназначением верхнего буквенного ряда (зажатие открывает альтернативные символы, например \`ё\` на \`е\`, вместо дублирования цифр) и сохранением 5 полных рядов в меню \`?123\`.
- **Двухстраничное меню символов \`?123\`** — раскладка в стиле BlackBerry с вертикальным переключателем страниц \`•∘ / ∘•\`: все основные и расширенные знаки (\`~\`, \`\` \` \`\`, \`{}\`, \`[]\`, \`<>\`, \`÷\`, \`±\`, \`·\`, \`\\\`, \`|\`, \`“”\`, \`«»\`, \`™\`, \`¿\`, \`¡\`, \`¦\`, \`№\`, \`—\`, \`€\`, \`£\`, \`°\`, \`…\`) без пустого пространства снизу.
- **Режим одной рукой и настройка активации** — смещение клавиатуры влево или вправо, а в Android-приложении — живые индикаторы выполнения (галочки) для шагов **«1. Включить клавиатуру»** и **«2. Выбрать клавиатуру»**.
- **Настраиваемая чувствительность свайпов** — выбор порога срабатывания (\`низкая\` / \`средняя\` / \`высокая\`) для свайпов, удаления слов и трекпада.
- **Адаптивные клавиши и жесты** — 3-позиционный Shift (выкл / одиночный / Caps Lock по удержанию), ускоряющийся Backspace, двойной пробел для точки, всплывающие окна альтернативных символов при удержании и адаптивная иконка Enter (поиск, отправка, далее, готово).

### Движок XT9 и классический режим T9 (3×4)
- **Единый движок XT9** — префиксный поиск по **Trie**, коррекция промахов по соседним клавишам на лету (sloppy-type), учет **обучаемых биграмм** (следующее слово по контексту) и мгновенное обновление словаря.
- **Классическая сетка T9 в стиле Nokia N70 (5×4)** — полноценный ввод одной рукой с XT9-предсказанием, двойными подписями кириллица/латиница (плюс точка \`•\` на клавише \`5\`), боковыми панелями (\`Настр\`, \`Меню\`, \`Правка\`, \`RU\`/\`EN\` слева и \`+ T9\`, \`Буфер\`, \`C / Del\`, адаптивная \`Ввод\` справа), стрелками \`◄\` / \`►\` в строке подсказок, \`*\` (\`+ ☺\`, удержание — эмодзи), \`0\` (\`␣ (i)\`), \`⇧ CAPS / #\` и расширенной шириной до \`540dp\` в альбомной ориентации.
- **Multitap (АБВ / ABC) и экран 123 / NumPad** — быстрое переключение прямо внутри T9 между предсказательным вводом **T9**, посимвольным **Multitap** и цифровым экраном **123 / NumPad** для набора длинных чисел, телефонов и дат без долгого удержания каждой клавиши.
- **Адаптированное меню \`?123\` для T9** — нажатие на \`Меню\` / \`?123\` в режиме T9 не сбрасывает клавиатуру в QWERTY/ЙЦУКЕН, а открывает двухстраничное символьное меню в той же 5-колоночной сетке (кнопка \`АБВ\`/\`ABC\` для возврата и \`1/2\` / \`2/2\` для переключения страниц).

### Круглый джойстик — редактор курсора и выделения
- **Крестообразный D-pad с пилюлевидной дорожкой** — 4 круглые кнопки со стрелками (с автоповтором при удержании) и центральный **концентрический джойстик / оптический трекпад**: тяните для плавного движения курсора по символам и строкам, тап переключает режим выделения.
- **4 угловые круглые кнопки**:
  - **Копировать** (с кратким индикатором подтверждения).
  - **Вставить** (мгновенная вставка из буфера обмена).
  - **Режим выделения** (\`|□\`) — включает расширение/сужение выделения стрелками и джойстиком (на Android через \`KeyEvent.META_SHIFT_ON\`).
  - **Меню «⋮»** — встроенное компактное меню (\`Выбрать всё\`, \`Вырезать\`, \`В начало\`, \`В конец\`, \`Удалить слово\`, \`АБВ\`).

### Буфер обмена и эмодзи
- **Чип быстрой вставки свежего копирования** — при новом копировании (текст, ссылка, OTP-код, номер карты) и тапе в поле ввода в строке подсказок на 60 секунд появляется компактный чип **«Вставить …»** без записи в постоянную историю, с маскированием карт (\`•••• 4242\`), сокращением ссылок и защитой \`EXTRA_IS_SENSITIVE\`, паролей и инкогнито.
- **Умный буфер обмена с поиском, фильтрами и \`mailto:\`** — фоновое отслеживание копирований (\`ClipboardManager.addPrimaryClipChangedListener\`), фильтр приватности (пропуск одноразовых 2FA/SMS-кодов и номеров банковских карт по алгоритму Луна), автоочистка незакреплённых записей (**1 ч / 6 ч / 24 ч / 7 дн / Выкл**, по умолчанию 24 ч), строка поиска с чипами **Все / Закреп. / Почта / Ссылки** и быстрая вставка \`mailto:\` (основной тап вставляет чистый email, отдельная кнопка — \`mailto:\`).
- **Закреплённые шаблоны (Pin) с переменными** — сохранение постоянных фраз с автоматической подстановкой \`{date}\` / \`{time}\` при вставке; закреплённые записи не удаляются автоматически при автоочистке.
- **Панель эмодзи с поиском** — категории с закреплёнными заголовками, список недавних и **двуязычный поиск по ключевым словам** (RU / EN).

### Словари, контакты и защита полей ввода
- **Встроенные словари RU и EN** — по **15 000+ распространённых слов** в \`assets/dict_ru.txt\` и \`assets/dict_en.txt\` с асинхронной подгрузкой и компактным fallback-ядром.
- **Внешние словари и личный словарь** — импорт файлов \`.txt\` / \`.dic\` / \`.csv\` / \`.json\`, готовые наборы, управление и удаление выученных слов.
- **Синхронизация контактов** — опциональное чтение имён контактов устройства (\`READ_CONTACTS\`) для точных подсказок фамилий и имён.
- **Политика полей ввода (\`InputPolicy\`)** — автоматическое отключение подсказок, обучения, ИИ и записи в буфер для паролей, OTP-кодов и полей в режиме инкогнито при сохранении корректного декодирования T9 в обычных полях поиска и без подсказок.

### Резервное копирование и перенос данных
- **Локальный экспорт и импорт (JSON) с предпросмотром diff** — во вкладке **«О приложении»** (и в веб-студии, и на Android) можно сохранить и загрузить локальный файл \`berrytype-backup-v*.json\` без облака (\`allowBackup="false"\`). Перед нажатием **«Объединить»** или **«Заменить»** отображается сводка изменений (сколько слов, шаблонов, сокращений и настроек добавится, обновится или удалится). Переносятся настройки (включая типографику клавиш, ручной акцент, движки перевода и модель Gemini), личные слова, биграммы, внешние словари, текстовые сокращения, быстрые фразы и закреплённые шаблоны буфера обмена. Для приватности API-ключ Gemini и незакреплённая история буфера обмена никогда не попадают в файл и не перезаписываются.

### Многодвижковый переводчик RU ↔ EN
- **Гибкий выбор движков** — во вкладке **«Расширения»** прямо под переключателем **«Переводчик RU ↔ EN в панели инструментов»** можно независимо включать **Gemini ИИ**, **Google Переводчик онлайн (без ключа)** (\`translate.googleapis.com\`), **ML Kit офлайн** (на Android с кнопками загрузки/удаления пакетов RU+EN) и кнопку **«Открыть в Google Переводчике»**. Поддерживается настройка приоритета цепочки (**«Сначала ИИ»**, **«Сначала Google»**, **«Сначала офлайн»**) и отображение использованного движка на результате.

### Голосовой ввод и ИИ (Gemini Free Tier)
- **Встроенная диктовка** — системный \`SpeechRecognizer\` и режим **Gemini Аудио** (\`AudioRecord\` → WAV) с голосовыми командами, отменой последней вставки и постобработкой текста.
- **ИИ-подсказки, корректура и модели Free Tier** — контекстные предикты, быстрые ответы и кнопка **«ИИ-правка»**. Во вкладке **«ИИ»** доступен выбор актуальной модели для бесплатного тарифа AI Studio (**Flash-Lite**, **Helium**, **Hydrogen**) с автопереключением цепочки при ошибках \`429\` / \`404\` / \`503\`, пропуском лишних запросов во время набора в T9, кэшем контекста и экспоненциальной паузой после лимита. На Android API-ключ Gemini хранится в зашифрованном виде через встроенный **Android Keystore (\`AES-256-GCM\`)** без сторонних библиотек, с автоматической миграцией старых записей и индикатором статуса хранения.
- **«Забыть слово» и управление списком скрытых слов** — долгое нажатие на чип в строке подсказок позволяет сразу удалить или заблокировать опечатку прямо над клавиатурой, а в разделе **«Словарь» → «Скрытые»** доступен поиск, счётчик, кнопка **«Вернуть»** и очистка списка.

---

## Состав репозитория

- \`android/\` — нативный Android-проект (\`Kotlin + Jetpack Compose + Material 3\`, 6 основных файлов: \`BerryPrefs.kt\`, \`BerryTheme.kt\`, \`BerryEngine.kt\`, \`BerryDrawers.kt\`, \`MainActivity.kt\`, \`BerryImeService.kt\` + нативные JUnit-тесты \`src/test/java/dev/berrytype/ime/BerryEngineTest.kt\`).
- \`.github/workflows/android-apk.yml\` — workflow **GitHub Actions** для автоматического запуска JUnit-тестов (\`testDebugUnitTest\`), сборки подписанного Release APK и публикации релизов (Node 24 actions).
- \`src/\` и \`server.ts\` — интерактивная веб-студия (симулятор клавиатуры, проверка всех режимов, экспорт Android-проекта).

---

## Сборка Android APK на GitHub и обновления поверх

1. Загрузите содержимое проекта в репозиторий на GitHub (или обновите файлы в существующем репозитории).
2. Откройте вкладку **Actions** → запустите **Build Android APK** (либо сделайте \`git push\` в \`main\` / \`master\`). Workflow сначала прогонит нативные JUnit-тесты \`BerryEngineTest.kt\`, а затем соберёт и проверит подписанный Release APK.
3. Скачайте готовый артефакт **\`berrytype-v0.0.32-release-apk\`** или APK из раздела **Releases** и установите на Android-смартфон.
4. **Обновления без переустановки с нуля**: все сборки подписываются постоянным PKCS12-ключом из **GitHub Actions Secrets** с автоувеличением \`versionCode\`. Перед запуском сборки добавьте в **Settings → Secrets and variables → Actions** четыре секрета:
   - \`BERRY_KEYSTORE_BASE64\` — содержимое файла \`.p12\` в формате base64 (в одну строку)
   - \`BERRY_KEYSTORE_PASSWORD\` — пароль хранилища ключей
   - \`BERRY_KEY_ALIAS\` — alias ключа
   - \`BERRY_KEY_PASSWORD\` — пароль ключа
   Новые версии ставятся поверх старых с сохранением настроек, словарей, биграмм и закреплённых шаблонов буфера обмена. Поддерживается проверка релизов прямо из приложения.

---

## Что нового в последних обновлениях

- **v0.0.32** — слайдеры ручного акцента и автоконтраст WCAG, чип быстрой вставки, поиск/\`mailto:\` в буфере обмена и доработка списка скрытых слов:
  - **Слайдеры цвета и контроль контраста ручного акцента** — в блоке **«Ручной акцент поверх Monet»** (в веб-студии и на Android) фиксированные кружки заменены на слайдеры **«Оттенок»** и **«Яркость»** с сохранением ручного ввода HEX и кнопки «Сбросить». Для очень светлых и кислотных оттенков (\`#FFFF00\`, \`#00FF66\`, \`#00FFFF\`) текст и иконки на активных кнопках, подсказках, плашках и переключателях автоматически подбираются (тёмный/светлый), а рядом с превью выводится живой показатель **WCAG**.
  - **Чип быстрой вставки свежего копирования** — после копирования текста, ссылки, OTP-кода или карты в строке подсказок на 60 секунд появляется компактный чип **«Вставить …»** в памяти (не сохраняется в историю), с маскированием карт (\`•••• 4242\`), сокращением URL и защитой \`EXTRA_IS_SENSITIVE\`, паролей и режима инкогнито.
  - **Поиск, фильтры и упрощённая вставка \`mailto:\` в буфере обмена** — в шторке буфера добавлены строка поиска и чипы **Все / Закреп. / Почта / Ссылки** с умными запросами (\`почта\`, \`email\`, \`mailto\`, \`ссылка\`). Основной тап по записи \`mailto:\` вставляет чистый адрес, а отдельная кнопка — полную ссылку \`mailto:\`.
  - **Доработка списка «Скрытые» (забытые слова)** — в сводку вкладки «Ввод и авто» добавлен счётчик скрытых слов, в панели **«Словарь» → «Скрытые»** появилось встроенное подтверждение возврата/очистки на вебе, горизонтальная прокрутка вкладок на узких экранах Android и подсказка при списке больше 60 слов.
- **v0.0.31** — защита API-ключа Gemini через Android Keystore, автоочистка буфера обмена (TTL) и фильтр кодов/карт:
  - **Шифрование API-ключа Gemini на Android (Android Keystore, AES-256-GCM)** — ключ больше не хранится открытым текстом в \`SharedPreferences\`: он шифруется встроенным \`AndroidKeyStore\` без сторонних библиотек (256-битный ключ, случайный IV, AAD), старые открытые записи автоматически мигрируют и удаляются после успешного шифрования, а во вкладке **«ИИ»** отображается актуальный статус хранения. При сбое хранилища ключ не сохраняется открытым текстом, а чистые функции разбора конверта покрыты JVM-тестами.
  - **Автоочистка незакреплённого буфера обмена (TTL) и фильтр кодов/карт** — во вкладке **«Расширения»** (в веб-студии и на Android) добавлены переключатель **«Не запоминать коды и номера карт»** и выбор срока хранения обычных записей (**1 ч / 6 ч / 24 ч / 7 дн / Выкл**, по умолчанию 24 ч). Закреплённые шаблоны хранятся бессрочно; фильтр отсекает банковские карты по алгоритму Луна и очевидные одноразовые 2FA/SMS-коды, не мешая обычным фразам, телефонам и годам вроде \`2026\`. Настройки сохраняются в JSON-бэкапе.
- **v0.0.30** — многодвижковый переводчик, модели Gemini Free Tier, ручной акцент поверх Monet, «Забыть слово», diff-предпросмотр бэкапа и умный пропуск ИИ в T9:
  - **Многодвижковый переводчик RU ↔ EN** — во вкладке **«Расширения»** прямо под переключателем переводчика добавлен выбор движков: **Gemini ИИ**, **Google Переводчик онлайн (без ключа)**, **ML Kit офлайн** (с кнопками загрузки и удаления пакетов RU+EN в Android) и кнопка **«Открыть в Google Переводчике»**. Поддерживается приоритет цепочки («Сначала ИИ», «Сначала Google», «Сначала офлайн») и бейдж использованного движка на результате.
  - **Модели Gemini Free Tier и автопереключение** — во вкладке **«ИИ»** прямо под «ИИ-предсказания контекста» добавлен выбор модели для бесплатного тарифа AI Studio (**Flash-Lite**, **Helium**, **Hydrogen**), автопереключение цепочки при ошибках \`429\` / \`404\` / \`503\` и напоминание о приватности Free Tier. Устаревшая \`gemini-2.5-flash\` в Android полностью заменена с автоматической миграцией старых настроек и бэкапов.
  - **Пропуск ИИ-запросов во время набора в T9 + умный debounce** — запросы больше не уходят на каждом нажатии цифр в T9/Multitap/NumPad: обращение к ИИ происходит только на паузе после пробела или готового слова с кэшем по контексту и экспоненциальной паузой при \`429\`.
  - **Предпросмотр diff перед импортом JSON-бэкапа** — до нажатия **«Объединить»** или **«Заменить»** отображается сводка изменений (новые слова, шаблоны, сокращения, изменённые настройки и удаления в режиме замены).
  - **«Забыть слово» долгим тапом по подсказке** — долгое нажатие на чип в строке подсказок открывает встроенное подтверждение удаления/блокировки опечатки прямо над клавиатурой без перехода в настройки.
  - **Ручной акцент-цвет поверх Monet** — пресеты и свободный HEX-ввод во вкладке **«Темы и макет»** (в веб-версии и на Android) с сохранением переключения динамических вариантов тем Monet.
- **v0.0.29** — экран 123 / NumPad в T9, настройка шрифта и подписей клавиш, контекстная точка, операции с выделением и нативные JUnit-тесты:
  - **Настройка шрифта и подписей клавиш** — во вкладке **«Темы и макет»** появился отдельный раздел с живым превью QWERTY и T9 (независимо от размера карточки предикта): выбор режима гравировки (**«Все (RU+EN)»**, **«Только язык»**, **«Минимум»**), переключатель жирного шрифта и отдельные ползунки масштаба основного шрифта (\`75–135%\`) и доп. подписей (\`70–140%\`). Настройки сохраняются в JSON-бэкапе и синхронизированы между веб-студией и Android.
  - **Экран 123 / NumPad и Multitap в T9** — прямо внутри T9 добавлены посимвольный режим **Multitap (АБВ / ABC)** и цифровой экран **123 / NumPad** для быстрого ввода длинных чисел, телефонов и дат без долгого удержания клавиш.
  - **Контекстная точка и шаблоны с переменными** — в полях email/URL долгое нажатие на \`.\` показывает быстрые домены и почтовые адреса RU/EN (\`.ru\`, \`.рф\`, \`.com\`, \`@gmail.com\`, \`@yandex.ru\` и др.), а закреплённые шаблоны буфера обмена автоматически подставляют \`{date}\` / \`{time}\`.
  - **Операции над выделенным текстом** — **Shift** при выделении переключает регистр (\`привет → Привет → ПРИВЕТ\`), а ввод \`«\`, \`"\`, \`(\`, \`[\`, \`{\` оборачивает выделенный фрагмент вместо его перезаписи.
  - **Нативные JUnit-тесты в GitHub Actions** — добавлен \`BerryEngineTest.kt\` (проверка T9/XT9, Multitap/NumPad, автозамены, \`InputPolicy\`, доменов, переменных шаблонов, операций над выделением и типографики клавиш) с запуском \`testDebugUnitTest\` перед сборкой Release APK.
  - **Исправления стабильности** — исправлен ввод букв T9 в полях поиска и без подсказок (\`InputPolicy.allowT9Decoding\`), устранён краш полной версии настроек на Android 15 / HyperOS 3 и стабилизирована высота нижнего ряда клавиш.
- **v0.0.28** — раскладка T9 в стиле Nokia N70, альбомный/split-режим и мелочи комфорта:
  - **5-колоночная раскладка T9 (Nokia N70)** — переработана сетка T9 и обе страницы символов в веб-симуляторе и Android IME: левая панель (\`Настр\`, \`Меню\`/\`АБВ\`, \`Правка\`, \`RU\`/\`EN\` с \`#\` по удержанию), правая панель (\`+ T9\`/\`1/2\`, \`Буфер\`, \`C / Del\`, адаптивный \`Ввод\`), двойные подписи кириллица/латиница с точкой \`•\` на \`5\`, клавиши \`*\` (\`+ ☺\`, удержание — эмодзи), \`0\` (\`␣ (i)\`), \`⇧ CAPS / #\`, стрелки курсора \`◄\` / \`►\` и бейдж \`T9\` в строке подсказок, а также расширение до \`540px/540dp\` в компактном альбомном режиме.
  - **Компактный режим (альбомная) и Split-раскладка** — автоматическое уменьшение высоты клавиатуры в ландшафтной ориентации и разделённая раскладка для планшетов/широких экранов с настройкой зазора (в быстрых настройках и во вкладке **«Темы и макет»**).
  - **Быстрый переводчик RU ↔ EN (Gemini)** — встроенная панель перевода прямо из панели инструментов с автоопределением языка и отдельным переключателем вкл./выкл. во вкладке **«Расширения»**.
  - **Задержка долгого нажатия и список изменений** — ручная настройка \`longPressDelayMs\` (\`200–700 мс\`) во вкладке **«Отклик»** (сохраняется в JSON-бэкапе) и показ списка изменений нового релиза (**«Что нового в …:»**) в разделе **«О приложении»**.
- **v0.0.27** — локальное резервное копирование и перенос данных (JSON):
  - **Экспорт и импорт бэкапа в JSON** — во вкладке **«О приложении»** добавлен перенос настроек, личных слов, биграмм, внешних словарей, текстовых сокращений, быстрых фраз и закреплённых шаблонов буфера обмена через единый кроссплатформенный формат \`berrytype-backup\` (схема \`v1\`, совместимый между веб-версией и Android через системный диалог SAF).
  - **Два режима импорта и валидация** — поддерживаются режимы **«Объединить»** (по умолчанию) и **«Заменить»**, а повреждённые файлы, чужой формат и неподдерживаемая версия схемы отклоняются с понятным сообщением об ошибке. При этом в Android-клавиатуре изменения применяются мгновенно без перезапуска.
  - **Приватность по умолчанию** — API-ключ Gemini и незакреплённая история буфера обмена никогда не выгружаются в JSON-файл и не затираются при импорте.
- **v0.0.26** — непрерывный ввод свайпом и кастомизация карточек подсказок:
  - **Непрерывный ввод свайпом (Glide Typing)** — реализован в веб-симуляторе и нативном Android IME поверх уже готового XT9-движка (RU/EN словари, биграммы, выученные и внешние слова). При скольжении по клавишам отображается светящийся след в цвете темы и живой список кандидатов; при отпускании слово вставляется с умными пробелами, учётом регистра, быстрой заменой альтернативой из полосы подсказок и отменой по Backspace. Переключатель доступен во вкладке **«Расширения»**: при активном Glide Typing слова справа налево (например, «дом» или «мир») не удаляют предыдущий текст, а свайп влево для удаления слова работает с клавиши Backspace.
  - **Ручная настройка карточки предиктивного ввода** — во вкладке **«Темы и макет»** добавлены регулировка размера шрифта, ширины и высоты карточки (с режимом «Авто» и сбросом), переключатель прозрачного стиля **только с рамкой** (контрастный контур и текст в цвете акцента темы без тени для Light, Dark и AMOLED) и живой предпросмотр.
- **v0.0.25** — крупное обновление удобства, отклика и сборки:
  - **Haptic-вибросигнал во вкладке «Отклик»** — добавлен отдельный переключатель **«Haptic-вибросигнал»** под тумблером «Вибросигнал» (в веб-версии и на Android): при включённом вибросигнале можно независимо включать/выключать короткий системный тактильный отклик и менять продолжительность вибрации (\`По умолч.\`, \`10 мс\`, \`20 мс\`, \`35 мс\`).
  - **Индикаторы выполнения активации (Android)** — кнопки **«1. Включить клавиатуру»** и **«2. Выбрать клавиатуру»** автоматически отслеживают статус IME при возврате из настроек и закрытии окна выбора, отмечают выполненные шаги галочкой и подсвечивают второй шаг как основное действие.
  - **Крупные и симметричные свайп-подсказки** — шрифт плавающих подсказок увеличен вдвое (\`18 sp/px\`), а сама плашка точно центрируется посередине межрядного зазора, не перекрывая гравировку клавиш на разных масштабах шрифта.
  - **Вкладка «Темы и макет»** — настройки динамической темы Material You (включая **AMOLED**), палитры Monet и карточка **«Клавиатура и макет»** объединены в одну вкладку.
  - **Текстовые сокращения (автозамена по триггеру)** — подстановка по пробелу (\`почт\` → e-mail, \`тел\` → номер, \`адр\` → адрес) с отменой по Backspace и настройкой во вкладке **«Расширения»**.
  - **Подписанная R8 Release-сборка в GitHub Actions** — переход на \`assembleRelease\` с \`isShrinkResources = true\`, обязательной проверкой секретов подписи и верификацией SHA-256 сертификата через \`keytool\` / \`apksigner\`.
- **v0.0.24** — все настройки ИИ перенесены в отдельную вкладку **«ИИ»**, а версия приложения и проверка обновлений на GitHub — во вкладку **«О приложении»** (и в веб-студии, и в Android-настройках).
- **v0.0.23** — расширено меню символов \`?123\` в стиле BlackBerry: добавлены 2 полноценные страницы символов с вертикальным переключателем \`•∘ / ∘•\`, включая \`~\`, \`{}\`, \`[]\`, \`<>\`, \`÷\`, \`±\`, \`·\`, \`\\\`, \`|\`, \`“”\`, \`«»\`, \`™\`, \`¿\`, \`¡\`, \`¦\`, а при включённом ряде цифр \`1–0\` в \`?123\` добавлен дополнительный ряд частых символов (\`—\`, \`_\`, \`%\`, \`&\`, \`№\`, \`$\`, \`€\`, \`£\`, \`°\`, \`…\`) — пустое пространство снизу полностью устранено.
- **v0.0.22** — устранено «проседание» нижних рядов клавиш при нажатии на компактной высоте: высота каждого ряда и обёртки клавиши жёстко зафиксирована, анимация нажатия переведена в \`graphicsLayer\`, а всплывающие окна увеличения и альтернативных символов больше не расширяют строку.
- **v0.0.21** — выбор слов из плавающих подсказок над клавишами и плашки обучения над пробелом переведён строго на **свайп вверх**: тап по плашкам отключён и свободно проходит к клавишам (избавляет от случайных нажатий при малой высоте клавиатуры).
- **v0.0.20** — переработан «Редактор курсора и выделения» в формате круглого джойстика с крестообразной дорожкой, 4 угловыми кнопками (Копировать, Вставить, Режим выделения, Меню \`⋮\`) и выделением текста через \`META_SHIFT_ON\`; полностью обновлён \`README.md\`.
- **v0.0.19** — адаптировано меню \`?123\` в режиме **T9 (3×4)**: двухстраничная символьная сетка \`3×4\` для RU и EN без сброса в QWERTY/ЙЦУКЕН.
- **v0.0.18** — объединён движок **XT9** (Trie + коррекция промахов + обучаемые биграммы) и классическая раскладка **T9 (3×4)**.
- **v0.0.17** — добавлены расширенные словари RU и EN (15 000+ слов) с асинхронной загрузкой из \`assets\`.
- **v0.0.16** — исправлены ошибки компиляции Kotlin и сжатие нижнего ряда клавиш после длительной паузы в фоне.
- **v0.0.15** — закрепление постоянных шаблонов в буфере обмена, фоновое отслеживание копирований и поиск эмодзи по ключевым словам.
- **v0.0.14** — отключение/подмена дублирующихся цифр при зажатии верхнего буквенного ряда при включённой строке цифр.

---

## Локальный запуск веб-студии

\`\`\`bash
npm install
GEMINI_API_KEY=your_key npm run dev
\`\`\`

Запуск автотестов (движок, XT9/T9, словари, синхронизация Android-шаблона):

\`\`\`bash
npx tsx --test src/engine/*.test.ts src/data/*.test.ts src/utils/*.test.ts src/theme/*.test.ts
\`\`\`

Запуск нативных JUnit-тестов для \`BerryEngine.kt\`:

\`\`\`bash
cd android && gradle testDebugUnitTest --no-daemon
\`\`\`
`,
    },
    {
      path: '.github/workflows/android-apk.yml',
      content: `name: Build Android APK

on:
  push:
    branches: [ main, master ]
  workflow_dispatch:

permissions:
  contents: write

jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - name: Checkout repository
        uses: actions/checkout@v5

      - name: Set up JDK 17
        uses: actions/setup-java@v5
        with:
          distribution: 'temurin'
          java-version: '17'

      - name: Setup Gradle
        uses: gradle/actions/setup-gradle@v5
        with:
          gradle-version: '8.9'

      - name: Decode signing keystore from Secrets
        env:
          BERRY_KEYSTORE_BASE64: \${{ secrets.BERRY_KEYSTORE_BASE64 }}
          BERRY_KEYSTORE_PASSWORD: \${{ secrets.BERRY_KEYSTORE_PASSWORD }}
          BERRY_KEY_ALIAS: \${{ secrets.BERRY_KEY_ALIAS }}
          BERRY_KEY_PASSWORD: \${{ secrets.BERRY_KEY_PASSWORD }}
        run: |
          if [ -z "$BERRY_KEYSTORE_BASE64" ] || [ -z "$BERRY_KEYSTORE_PASSWORD" ] || [ -z "$BERRY_KEY_ALIAS" ] || [ -z "$BERRY_KEY_PASSWORD" ]; then
            echo "::error::Missing signing secrets. Configure BERRY_KEYSTORE_BASE64, BERRY_KEYSTORE_PASSWORD, BERRY_KEY_ALIAS, and BERRY_KEY_PASSWORD in Settings -> Secrets and variables -> Actions."
            exit 1
          fi
          printf '%s' "$BERRY_KEYSTORE_BASE64" | tr -d '[:space:]' | base64 --decode > "$RUNNER_TEMP/berrytype.p12"
          test -s "$RUNNER_TEMP/berrytype.p12"
          KS_SHA=$(keytool -list -v -storetype PKCS12 -keystore "$RUNNER_TEMP/berrytype.p12" -storepass:env BERRY_KEYSTORE_PASSWORD -alias "$BERRY_KEY_ALIAS" | grep -m1 'SHA256:' | sed 's/.*SHA256:[[:space:]]*//; s/://g' | tr '[:upper:]' '[:lower:]')
          if [ -z "$KS_SHA" ]; then
            echo "::error::Failed to read SHA-256 fingerprint for alias '$BERRY_KEY_ALIAS'. Verify BERRY_KEYSTORE_PASSWORD and BERRY_KEY_ALIAS."
            exit 1
          fi
          echo "Keystore SHA-256: $KS_SHA"
          echo "EXPECTED_CERT_SHA256=$KS_SHA" >> "$GITHUB_ENV"

      - name: Run BerryEngine JUnit tests
        working-directory: android
        env:
          BERRY_KEYSTORE_PATH: \${{ runner.temp }}/berrytype.p12
          BERRY_KEYSTORE_PASSWORD: \${{ secrets.BERRY_KEYSTORE_PASSWORD }}
          BERRY_KEY_ALIAS: \${{ secrets.BERRY_KEY_ALIAS }}
          BERRY_KEY_PASSWORD: \${{ secrets.BERRY_KEY_PASSWORD }}
        run: gradle testDebugUnitTest --no-daemon

      - name: Build Release APK
        working-directory: android
        env:
          BERRY_KEYSTORE_PATH: \${{ runner.temp }}/berrytype.p12
          BERRY_KEYSTORE_PASSWORD: \${{ secrets.BERRY_KEYSTORE_PASSWORD }}
          BERRY_KEY_ALIAS: \${{ secrets.BERRY_KEY_ALIAS }}
          BERRY_KEY_PASSWORD: \${{ secrets.BERRY_KEY_PASSWORD }}
        run: gradle assembleRelease --no-daemon -PberryBuildNumber=\${{ github.run_number }}

      - name: Verify signed Release APK
        run: |
          APK="android/app/build/outputs/apk/release/app-release.apk"
          test -s "$APK"
          APKSIGNER=$(find "\${ANDROID_HOME:-/usr/local/lib/android/sdk}/build-tools" -name apksigner 2>/dev/null | sort -V | tail -n1 || true)
          if [ -n "$APKSIGNER" ]; then
            APK_SHA=$("$APKSIGNER" verify --print-certs "$APK" | grep -m1 'SHA-256 digest:' | awk '{print $NF}' | tr '[:upper:]' '[:lower:]')
            echo "APK SHA-256: $APK_SHA"
            if [ "$APK_SHA" != "$EXPECTED_CERT_SHA256" ]; then
              echo "::error::APK signature mismatch! Expected $EXPECTED_CERT_SHA256 but got $APK_SHA"
              exit 1
            fi
          fi

      - name: Remove temporary keystore
        if: always()
        run: rm -f "$RUNNER_TEMP/berrytype.p12"

      - name: Upload APK Artifact
        uses: actions/upload-artifact@v6
        with:
          name: berrytype-v0.0.32-release-apk
          path: android/app/build/outputs/apk/release/app-release.apk

      - name: Publish APK Release
        if: github.event_name == 'push' || github.event_name == 'workflow_dispatch'
        continue-on-error: true
        uses: softprops/action-gh-release@v3
        with:
          tag_name: v0.0.32-b\${{ github.run_number }}
          name: BerryType v0.0.32 (build \${{ github.run_number }})
          files: android/app/build/outputs/apk/release/app-release.apk
`,
    },
    {
      path: 'android/settings.gradle.kts',
      content: `pluginManagement {
    repositories {
        google()
        mavenCentral()
        gradlePluginPortal()
    }
}
dependencyResolutionManagement {
    repositoriesMode.set(RepositoriesMode.FAIL_ON_PROJECT_REPOS)
    repositories {
        google()
        mavenCentral()
    }
}
rootProject.name = "BerryType"
include(":app")
`,
    },
    {
      path: 'android/gradle.properties',
      content: `org.gradle.jvmargs=-Xmx3072m -Dfile.encoding=UTF-8
android.useAndroidX=true
kotlin.code.style=official
android.nonTransitiveRClass=true
`,
    },
    {
      path: 'android/build.gradle.kts',
      content: `plugins {
    id("com.android.application") version "8.6.1" apply false
    id("org.jetbrains.kotlin.android") version "2.0.20" apply false
    id("org.jetbrains.kotlin.plugin.compose") version "2.0.20" apply false
}
`,
    },
    {
      path: 'android/app/build.gradle.kts',
      content: `plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
    id("org.jetbrains.kotlin.plugin.compose")
}

android {
    namespace = "dev.berrytype.ime"
    compileSdk = 35

    val buildNum = providers.gradleProperty("berryBuildNumber").orNull?.toIntOrNull()
        ?: System.getenv("GITHUB_RUN_NUMBER")?.toIntOrNull()
        ?: 1

    defaultConfig {
        applicationId = "dev.berrytype.ime"
        minSdk = 31
        targetSdk = 35
        versionCode = if (buildNum <= 1) 262 else 256 + buildNum
        versionName = "0.0.32"
    }

    val keystorePath = providers.environmentVariable("BERRY_KEYSTORE_PATH").orNull
        ?: providers.gradleProperty("berryKeystorePath").orNull
    val keystorePassword = providers.environmentVariable("BERRY_KEYSTORE_PASSWORD").orNull
        ?: providers.gradleProperty("berryKeystorePassword").orNull
    val signingKeyAlias = providers.environmentVariable("BERRY_KEY_ALIAS").orNull
        ?: providers.gradleProperty("berryKeyAlias").orNull
    val signingKeyPassword = providers.environmentVariable("BERRY_KEY_PASSWORD").orNull
        ?: providers.gradleProperty("berryKeyPassword").orNull
    val hasSigningConfig = !keystorePath.isNullOrBlank() &&
        file(keystorePath).exists() &&
        !keystorePassword.isNullOrBlank() &&
        !signingKeyAlias.isNullOrBlank() &&
        !signingKeyPassword.isNullOrBlank()

    if (System.getenv("CI") == "true" && !hasSigningConfig) {
        throw GradleException(
            "Missing BerryType signing config in CI. Refusing to fall back to a random debug keystore."
        )
    }

    signingConfigs {
        if (hasSigningConfig) {
            create("berrytype") {
                storeFile = file(keystorePath!!)
                storePassword = keystorePassword
                keyAlias = signingKeyAlias
                keyPassword = signingKeyPassword
                storeType = "PKCS12"
            }
        }
    }

    buildTypes {
        debug {
            if (hasSigningConfig) {
                signingConfig = signingConfigs.getByName("berrytype")
            }
        }
        release {
            if (hasSigningConfig) {
                signingConfig = signingConfigs.getByName("berrytype")
            }
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(
                getDefaultProguardFile("proguard-android.txt"),
                "proguard-rules.pro"
            )
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions {
        jvmTarget = "17"
    }
    buildFeatures {
        compose = true
        buildConfig = true
    }
    testOptions {
        unitTests {
            isReturnDefaultValues = true
        }
    }
}

dependencies {
    val composeBom = platform("androidx.compose:compose-bom:2024.10.01")
    implementation(composeBom)
    implementation("androidx.core:core-ktx:1.15.0")
    implementation("androidx.activity:activity-compose:1.9.3")
    implementation("androidx.compose.ui:ui")
    implementation("androidx.compose.material3:material3")
    implementation("androidx.compose.material:material-icons-extended")
    implementation("androidx.lifecycle:lifecycle-service:2.8.7")
    implementation("androidx.savedstate:savedstate-ktx:1.2.1")
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-android:1.9.0")
    implementation("com.google.mlkit:translate:17.0.3")
    testImplementation("junit:junit:4.13.2")
}
`,
    },
    {
      path: 'android/app/proguard-rules.pro',
      content: `# Keep IME service, launcher activity, and generated BuildConfig
-keep class dev.berrytype.ime.BerryImeService { *; }
-keep class dev.berrytype.ime.MainActivity { *; }
-keep class dev.berrytype.ime.BuildConfig { *; }
-keep class androidx.core.content.FileProvider { *; }

# Preserve Kotlin enums used in settings and IME state
-keepclassmembers enum dev.berrytype.ime.* {
    public static **[] values();
    public static ** valueOf(java.lang.String);
    *;
}

# Keep ML Kit on-device translation models and native wrappers
-keep class com.google.mlkit.** { *; }
-dontwarn com.google.mlkit.**

# Preserve readable line numbers without leaking local source file paths
-keepattributes SourceFile,LineNumberTable
-renamesourcefileattribute SourceFile
`,
    },
    {
      path: 'android/app/src/main/AndroidManifest.xml',
      content: `<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android">

    <uses-permission android:name="android.permission.VIBRATE" />
    <uses-permission android:name="android.permission.RECORD_AUDIO" />
    <uses-permission android:name="android.permission.READ_CONTACTS" />
    <uses-permission android:name="android.permission.INTERNET" />
    <uses-permission android:name="android.permission.REQUEST_INSTALL_PACKAGES" />

    <queries>
        <package android:name="com.google.android.apps.translate" />
        <intent>
            <action android:name="android.intent.action.PROCESS_TEXT" />
            <data android:mimeType="text/plain" />
        </intent>
    </queries>

    <application
        android:allowBackup="false"
        android:fullBackupContent="false"
        android:icon="@mipmap/ic_launcher"
        android:roundIcon="@mipmap/ic_launcher_round"
        android:label="BerryType Keyboard"
        android:supportsRtl="true"
        android:theme="@android:style/Theme.DeviceDefault.DayNight">

        <provider
            android:name="androidx.core.content.FileProvider"
            android:authorities="\${applicationId}.fileprovider"
            android:exported="false"
            android:grantUriPermissions="true">
            <meta-data
                android:name="android.support.FILE_PROVIDER_PATHS"
                android:resource="@xml/file_paths" />
        </provider>

        <activity
            android:name=".MainActivity"
            android:exported="true">
            <intent-filter>
                <action android:name="android.intent.action.MAIN" />
                <category android:name="android.intent.category.LAUNCHER" />
            </intent-filter>
        </activity>

        <service
            android:name=".BerryImeService"
            android:label="BerryType Keyboard"
            android:permission="android.permission.BIND_INPUT_METHOD"
            android:exported="true">
            <intent-filter>
                <action android:name="android.view.InputMethod" />
            </intent-filter>
            <meta-data
                android:name="android.view.im"
                android:resource="@xml/method" />
        </service>
    </application>
</manifest>
`,
    },
    {
      path: 'android/app/src/main/res/mipmap-anydpi-v26/ic_launcher.xml',
      content: IC_LAUNCHER_ADAPTIVE_XML,
    },
    {
      path: 'android/app/src/main/res/mipmap-anydpi-v26/ic_launcher_round.xml',
      content: IC_LAUNCHER_ADAPTIVE_XML,
    },
    {
      path: 'android/app/src/main/res/drawable/ic_launcher_background.xml',
      content: IC_LAUNCHER_BACKGROUND_XML,
    },
    {
      path: 'android/app/src/main/res/drawable/ic_launcher_foreground.xml',
      content: IC_LAUNCHER_FOREGROUND_XML,
    },
    {
      path: 'android/app/src/main/res/drawable/ic_launcher_monochrome.xml',
      content: IC_LAUNCHER_MONOCHROME_XML,
    },
    {
      path: 'android/app/src/main/res/xml/file_paths.xml',
      content: `<?xml version="1.0" encoding="utf-8"?>
<paths>
    <cache-path name="updates" path="updates/" />
</paths>
`,
    },
    {
      path: 'android/app/src/main/res/xml/method.xml',
      content: `<?xml version="1.0" encoding="utf-8"?>
<input-method xmlns:android="http://schemas.android.com/apk/res/android"
    android:settingsActivity="dev.berrytype.ime.MainActivity">
    <subtype
        android:label="Русский (ЙЦУКЕН)"
        android:imeSubtypeLocale="ru_RU"
        android:imeSubtypeMode="keyboard" />
    <subtype
        android:label="English (QWERTY)"
        android:imeSubtypeLocale="en_US"
        android:imeSubtypeMode="keyboard" />
</input-method>
`,
    },
    {
      path: 'android/app/src/main/assets/dict_ru.txt',
      content: `${RU_LEXICON.join('\n')}\n`,
    },
    {
      path: 'android/app/src/main/assets/dict_en.txt',
      content: `${EN_LEXICON.join('\n')}\n`,
    },
    {
      path: 'android/app/src/main/java/dev/berrytype/ime/BerryPrefs.kt',
      content: KOTLIN_BERRY_PREFS,
    },
    {
      path: 'android/app/src/main/java/dev/berrytype/ime/BerryTheme.kt',
      content: KOTLIN_BERRY_THEME,
    },
    {
      path: 'android/app/src/main/java/dev/berrytype/ime/BerryEngine.kt',
      content: KOTLIN_BERRY_ENGINE,
    },
    {
      path: 'android/app/src/main/java/dev/berrytype/ime/BerryDrawers.kt',
      content: KOTLIN_BERRY_DRAWERS,
    },
    {
      path: 'android/app/src/main/java/dev/berrytype/ime/MainActivity.kt',
      content: KOTLIN_MAIN_ACTIVITY,
    },
    {
      path: 'android/app/src/main/java/dev/berrytype/ime/BerryImeService.kt',
      content: KOTLIN_BERRY_IME_SERVICE,
    },
    {
      path: 'android/app/src/test/java/dev/berrytype/ime/BerryEngineTest.kt',
      content: KOTLIN_BERRY_ENGINE_TEST,
    },
  ];
}
