import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Clock,
  Delete,
  Flag,
  Heart,
  Lamp,
  PawPrint,
  Plane,
  Search,
  Smile,
  Trophy,
  Utensils,
  X,
} from 'lucide-react';
import {
  DEFAULT_POPULAR_EMOJIS,
  EMOJI_CATEGORIES,
  EMOJI_QUICK_SEARCH_TAGS,
  pushRecentEmoji,
  searchEmojis,
  type EmojiCategoryId,
} from '../data/emojiCatalog';
import type { MonetTokens } from '../theme/materialYou';

const RECENT_EMOJIS_STORAGE_KEY = 'berrytype_recent_emojis_v1';

const CATEGORY_ICONS: Record<EmojiCategoryId, React.ComponentType<{ className?: string }>> = {
  popular: Clock,
  smileys: Smile,
  animals: PawPrint,
  food: Utensils,
  activities: Trophy,
  travel: Plane,
  objects: Lamp,
  symbols: Heart,
  flags: Flag,
};

interface EmojiDrawerProps {
  tokens: MonetTokens['light'];
  keyboardHeight: number;
  onInsertText: (text: string) => void;
  onBackspace: () => void;
  onClose: () => void;
}

export const EmojiDrawer: React.FC<EmojiDrawerProps> = ({
  tokens,
  onInsertText,
  onBackspace,
  onClose,
}) => {
  const [activeCategory, setActiveCategory] = useState<EmojiCategoryId>('popular');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [searchFocused, setSearchFocused] = useState<boolean>(false);
  const [recentEmojis, setRecentEmojis] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(RECENT_EMOJIS_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as unknown;
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed.filter((item): item is string => typeof item === 'string');
        }
      }
      return DEFAULT_POPULAR_EMOJIS;
    } catch {
      return DEFAULT_POPULAR_EMOJIS;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(RECENT_EMOJIS_STORAGE_KEY, JSON.stringify(recentEmojis));
    } catch {
      // ignore storage errors
    }
  }, [recentEmojis]);

  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const sectionRefs = useRef<Partial<Record<EmojiCategoryId, HTMLElement | null>>>({});

  const categories = useMemo(
    () =>
      EMOJI_CATEGORIES.map((cat) =>
        cat.id === 'popular' ? { ...cat, items: recentEmojis } : cat
      ),
    [recentEmojis]
  );

  const isSearching = searchQuery.trim().length > 0;
  const searchResults = useMemo(
    () => (isSearching ? searchEmojis(searchQuery, recentEmojis, 72) : []),
    [isSearching, recentEmojis, searchQuery]
  );

  const handleSelectCategory = useCallback((catId: EmojiCategoryId) => {
    setSearchQuery('');
    setActiveCategory(catId);
    const container = scrollContainerRef.current;
    const section = sectionRefs.current[catId];
    if (!container || !section) return;
    container.scrollTo({
      top: section.offsetTop,
      behavior: 'smooth',
    });
  }, []);

  const handleScroll = useCallback(() => {
    const container = scrollContainerRef.current;
    if (!container) return;
    const scrollPos = container.scrollTop + 26;
    let current: EmojiCategoryId = 'popular';
    for (const cat of EMOJI_CATEGORIES) {
      const el = sectionRefs.current[cat.id];
      if (el && el.offsetTop <= scrollPos) {
        current = cat.id;
      }
    }
    setActiveCategory(current);
  }, []);

  const handlePickEmoji = useCallback(
    (emoji: string) => {
      onInsertText(emoji);
      setRecentEmojis((prev) => pushRecentEmoji(prev, emoji, 24));
    },
    [onInsertText]
  );

  const activeCategoryLabel = isSearching
    ? `Найдено: ${searchResults.length}`
    : categories.find((c) => c.id === activeCategory)?.label ?? 'Популярные';

  return (
    <div data-testid="drawer-emoji" className="h-full flex flex-col pt-1 pb-0.5 px-0.5 gap-1">
      {/* Compact keyword search bar */}
      <div
        className="shrink-0 flex items-center gap-1.5 h-7 px-2 rounded-xl border"
        style={{
          backgroundColor: tokens.keyBg,
          borderColor: searchFocused || isSearching ? tokens.primary : tokens.keyBorder,
        }}
      >
        <Search className="w-3.5 h-3.5 shrink-0" style={{ color: tokens.keySubText }} aria-hidden="true" />
        <input
          type="text"
          value={searchQuery}
          data-testid="emoji-search-input"
          aria-label="Поиск эмодзи по ключевому слову"
          placeholder="Поиск эмодзи (огонь, кот, heart)…"
          onFocus={() => setSearchFocused(true)}
          onBlur={() => setSearchFocused(false)}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="flex-1 min-w-0 bg-transparent text-[11px] outline-none placeholder:opacity-65"
          style={{ color: tokens.keyText }}
        />
        {isSearching && (
          <button
            type="button"
            data-testid="emoji-search-clear"
            aria-label="Очистить поиск эмодзи"
            onClick={() => setSearchQuery('')}
            className="p-0.5 rounded-md hover:opacity-80"
            style={{ color: tokens.keySubText }}
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        )}
      </div>

      {/* Quick tags row while searching, OR Telegram-style 9-icon category bar */}
      {searchFocused || isSearching ? (
        <div className="shrink-0 flex items-center gap-1 overflow-x-auto no-scrollbar px-0.5 py-0.5">
          {EMOJI_QUICK_SEARCH_TAGS.map((tag) => {
            const active = searchQuery.trim().toLowerCase() === tag;
            return (
              <button
                key={tag}
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => setSearchQuery(active ? '' : tag)}
                className="shrink-0 px-2 h-6 rounded-lg text-[10px] font-semibold border transition-colors"
                style={{
                  backgroundColor: active ? tokens.primaryContainer : tokens.stripBg,
                  borderColor: active ? tokens.primary : tokens.keyBorder,
                  color: active ? tokens.onPrimaryContainer : tokens.keyText,
                }}
              >
                {tag}
              </button>
            );
          })}
        </div>
      ) : (
        <div
          role="tablist"
          aria-label="Категории смайликов"
          className="shrink-0 grid grid-cols-9 gap-0.5 px-0.5 py-0.5 rounded-xl"
          style={{ backgroundColor: tokens.stripBg }}
        >
          {categories.map((cat) => {
            const Icon = CATEGORY_ICONS[cat.id];
            const isActive = activeCategory === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                aria-label={cat.label}
                title={cat.label}
                onClick={() => handleSelectCategory(cat.id)}
                className="h-7 rounded-lg flex items-center justify-center transition-colors"
                style={{
                  backgroundColor: isActive ? tokens.primaryContainer : 'transparent',
                  color: isActive ? tokens.onPrimaryContainer : tokens.keySubText,
                }}
              >
                <Icon className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            );
          })}
        </div>
      )}

      {/* Search results grid OR full scrollable emoji catalog */}
      {isSearching ? (
        <div
          data-testid="emoji-search-results"
          className="relative flex-1 min-h-0 overflow-y-auto overscroll-contain pr-0.5 rounded-xl"
        >
          {searchResults.length === 0 ? (
            <div
              className="h-full flex flex-col items-center justify-center text-center px-3 gap-1.5"
              style={{ color: tokens.keySubText }}
            >
              <span className="text-xs font-medium">
                По запросу «{searchQuery.trim()}» ничего не найдено
              </span>
              <span className="text-[10px] opacity-80">
                Попробуйте «огонь», «любовь», «кот», «кофе» или «fire»
              </span>
            </div>
          ) : (
            <div className="grid grid-cols-8 gap-0.5 px-0.5 pt-0.5">
              {searchResults.map((emoji, idx) => (
                <button
                  key={`search-${emoji}-${idx}`}
                  type="button"
                  onClick={() => handlePickEmoji(emoji)}
                  aria-label={`Вставить смайл ${emoji}`}
                  className="h-[30px] rounded-lg text-[19px] leading-none flex items-center justify-center transition-transform hover:bg-black/5 dark:hover:bg-white/10 active:scale-90"
                >
                  {emoji}
                </button>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div
          ref={scrollContainerRef}
          onScroll={handleScroll}
          data-testid="emoji-scroll-container"
          className="relative flex-1 min-h-0 overflow-y-auto overscroll-contain pr-0.5 rounded-xl"
        >
          {categories.map((cat) => (
            <section
              key={cat.id}
              ref={(el) => {
                sectionRefs.current[cat.id] = el;
              }}
              data-emoji-category={cat.id}
              className="pb-1.5"
            >
              <h3
                className="sticky top-0 z-10 px-1.5 py-1 text-[10px] font-semibold tracking-tight uppercase backdrop-blur-sm"
                style={{
                  backgroundColor: tokens.keyboardBg,
                  color: tokens.keySubText,
                }}
              >
                {cat.label}
              </h3>
              <div className="grid grid-cols-8 gap-0.5 px-0.5">
                {cat.items.map((emoji, idx) => (
                  <button
                    key={`${cat.id}-${emoji}-${idx}`}
                    type="button"
                    onClick={() => handlePickEmoji(emoji)}
                    aria-label={`Вставить смайл ${emoji}`}
                    className="h-[30px] rounded-lg text-[19px] leading-none flex items-center justify-center transition-transform hover:bg-black/5 dark:hover:bg-white/10 active:scale-90"
                  >
                    {emoji}
                  </button>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}

      {/* Compact Telegram-style bottom action strip */}
      <div className="shrink-0 flex items-center justify-between gap-2 px-0.5 pt-0.5">
        <button
          type="button"
          onClick={onClose}
          className="px-2.5 h-7 rounded-xl text-[11px] font-semibold transition-transform active:scale-95"
          style={{
            backgroundColor: tokens.actionKeyBg,
            color: tokens.actionKeyText,
          }}
        >
          АБВ
        </button>

        <span
          className="text-[10px] font-medium truncate"
          style={{ color: tokens.keySubText }}
        >
          {activeCategoryLabel}
        </span>

        <button
          type="button"
          onClick={onBackspace}
          aria-label="Удалить символ"
          className="px-2.5 h-7 rounded-xl flex items-center justify-center transition-transform active:scale-95"
          style={{
            backgroundColor: tokens.actionKeyBg,
            color: tokens.actionKeyText,
          }}
        >
          <Delete className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
};
