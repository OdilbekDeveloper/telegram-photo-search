export interface SearchAsset {
  id: string;
  createdAt: string;
  labels: string[];
  limitedVisible?: boolean;
  indexedVision?: boolean;
}

export interface SearchContext {
  now: string;
  userBirthMonth: number | null;
  userBirthDay: number | null;
  contactName: string;
  contactBirthMonth: number | null;
  contactBirthDay: number | null;
  contactBirthDateShared: boolean;
  limitedAccess: boolean;
  indexingInProgress: boolean;
}

export type DateFilter =
  | { kind: 'today' }
  | { kind: 'yesterday' }
  | { kind: 'lastWeek' }
  | { kind: 'lastMonth' }
  | { kind: 'year'; year: number }
  | { kind: 'month'; month: number; year?: number }
  | { kind: 'monthDay'; month: number; day: number; year?: number };

export type EventFilter =
  | { kind: 'userBirthday' }
  | { kind: 'contactBirthday' };

export interface ParsedQuery {
  raw: string;
  normalized: string;
  dateFilters: DateFilter[];
  eventFilter: EventFilter | null;
  objectTerms: string[];
}

export type SearchNotice =
  | 'no_user_birthdate'
  | 'contact_birthdate_not_shared'
  | null;

export interface SearchResult<T extends SearchAsset> {
  parsed: ParsedQuery;
  matches: T[];
  notice: SearchNotice;
  totalAccessible: number;
}

export interface DateGroup<T extends SearchAsset> {
  key: string;
  label: string;
  items: T[];
}

interface CalendarDate {
  year: number;
  month: number; // 1-12
  day: number; // 1-31
}

const MONTH_MAP: Record<string, number> = {
  jan: 1,
  january: 1,
  feb: 2,
  february: 2,
  mar: 3,
  march: 3,
  apr: 4,
  april: 4,
  may: 5,
  jun: 6,
  june: 6,
  jul: 7,
  july: 7,
  aug: 8,
  august: 8,
  sep: 9,
  sept: 9,
  september: 9,
  oct: 10,
  october: 10,
  nov: 11,
  november: 11,
  dec: 12,
  december: 12,
};

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const BIRTHDAY_VISION_LABELS = new Set([
  'birthday_cake',
  'cake',
  'candle',
  'candles',
  'sparkler',
]);

// Canonical Vision-aligned synonym map (shared conceptually with iOS Swift package)
export const OBJECT_SYNONYMS: Record<string, string[]> = {
  'birthday cake': ['birthday_cake', 'cake', 'chocolate_cake', 'tiramisu', 'cupcake'],
  cake: ['cake', 'birthday_cake', 'chocolate_cake', 'tiramisu', 'cupcake'],
  cakes: ['cake', 'birthday_cake', 'chocolate_cake', 'tiramisu', 'cupcake'],
  candle: ['candle', 'candles', 'sparkler'],
  candles: ['candle', 'candles', 'sparkler'],
  keyboard: ['keyboard', 'computer_keyboard'],
  keyboards: ['keyboard', 'computer_keyboard'],
  food: [
    'food',
    'ramen',
    'noodles',
    'pizza',
    'cake',
    'birthday_cake',
    'dessert',
    'pastry',
    'croissant',
    'tart',
    'dinner',
    'soup',
  ],
  dessert: ['dessert', 'cake', 'birthday_cake', 'chocolate_cake', 'tiramisu', 'pastry', 'tart', 'croissant'],
  'ice rink': ['ice_rink', 'skating_rink', 'ice_skating'],
  rink: ['ice_rink', 'skating_rink', 'ice_skating'],
  skating: ['ice_skating', 'skating_rink', 'ice_rink'],
  ice: ['ice', 'ice_rink', 'ice_skating', 'skating_rink'],
  ramen: ['ramen', 'noodles', 'soup'],
  noodles: ['noodles', 'ramen'],
  pizza: ['pizza', 'italian'],
  coffee: ['coffee', 'latte', 'cafe', 'drink'],
  latte: ['latte', 'coffee', 'cafe'],
  drink: ['drink', 'coffee', 'latte', 'lemonade'],
  drinks: ['drink', 'coffee', 'latte', 'lemonade'],
  cat: ['cat', 'tabby', 'pet', 'animal'],
  pet: ['pet', 'cat', 'animal'],
  flowers: ['flowers', 'bouquet', 'peonies'],
  flower: ['flowers', 'bouquet', 'peonies'],
  desk: ['desk', 'workspace', 'keyboard', 'laptop', 'monitor'],
  laptop: ['laptop', 'computer', 'workspace'],
  sunset: ['sunset', 'evening', 'sky'],
  city: ['city', 'skyline', 'urban', 'harbor', 'bridge'],
  autumn: ['autumn', 'fall', 'leaves'],
  fall: ['fall', 'autumn', 'leaves'],
  mountain: ['mountain', 'lake', 'landscape', 'nature'],
  lake: ['lake', 'water', 'mountain', 'nature'],
  beach: ['beach', 'ocean', 'summer'],
  dinner: ['dinner', 'party', 'celebration', 'food'],
  party: ['party', 'celebration', 'dinner', 'gift'],
};

const MULTI_WORD_OBJECTS = ['ice rink', 'birthday cake', 'skating rink', 'ice skating'];

const STOP_WORDS = new Set(['from', 'on', 'in', 'at', 'of', 'the', 'my', 'with', 'photos', 'pics', 'pictures']);

export function parseCalendarDate(iso: string): CalendarDate {
  const match = iso.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) {
    throw new Error(`Invalid ISO date string: ${iso}`);
  }
  return {
    year: Number(match[1]),
    month: Number(match[2]),
    day: Number(match[3]),
  };
}

function toEpochDay(d: CalendarDate): number {
  return Math.floor(Date.UTC(d.year, d.month - 1, d.day) / 86_400_000);
}

export function isWithinOneDayOfBirthday(
  date: CalendarDate,
  birthMonth: number,
  birthDay: number
): boolean {
  const assetDay = toEpochDay(date);
  for (const offsetYear of [date.year - 1, date.year, date.year + 1]) {
    const bday = toEpochDay({ year: offsetYear, month: birthMonth, day: birthDay });
    if (Math.abs(assetDay - bday) <= 1) {
      return true;
    }
  }
  return false;
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function parseQuery(rawQuery: string, contactName: string): ParsedQuery {
  const raw = rawQuery;
  let working = rawQuery
    .trim()
    .toLowerCase()
    .replace(/[’'`]/g, "'")
    .replace(/\s+/g, ' ');

  const normalized = working;
  const dateFilters: DateFilter[] = [];
  let eventFilter: EventFilter | null = null;
  const objectTerms: string[] = [];

  if (!working) {
    return { raw, normalized, dateFilters, eventFilter, objectTerms };
  }

  // 0. Extract "birthday cake" first so it is parsed as an object rather than triggering birthday-date notices
  if (/\bbirthday\s+cake\b/.test(working)) {
    objectTerms.push('birthday cake');
    working = working.replace(/\bbirthday\s+cake\b/g, ' ').replace(/\s+/g, ' ').trim();
  }

  // 1. Contact birthday patterns: "her birthday", "his birthday", "their birthday", "<name>'s birthday", "<name> birthday"
  const cleanContact = contactName.trim().toLowerCase();
  const contactPatterns: RegExp[] = [
    /\b(?:her|his|their)\s+(?:birth(?:day)?|bday)\b/g,
  ];
  if (cleanContact) {
    const escaped = escapeRegex(cleanContact);
    contactPatterns.unshift(
      new RegExp(`\\b${escaped}(?:'s|s)?\\s+(?:birth(?:day)?|bday)\\b`, 'g')
    );
  }
  for (const rx of contactPatterns) {
    if (rx.test(working)) {
      eventFilter = { kind: 'contactBirthday' };
      working = working.replace(rx, ' ');
      break;
    }
  }

  // 2. User birthday pattern (exact "birthday"/"bday" or live typing prefix >= 4 chars "birth"/"birthd"/"birthda")
  if (!eventFilter) {
    const userBdayRx = /\b(?:my\s+)?(?:birthday|birthda|birthd|birth|bday)\b/g;
    if (userBdayRx.test(working)) {
      eventFilter = { kind: 'userBirthday' };
      working = working.replace(userBdayRx, ' ');
    }
  }

  // 3. Relative date phrases
  if (/\blast\s+week\b/.test(working)) {
    dateFilters.push({ kind: 'lastWeek' });
    working = working.replace(/\blast\s+week\b/g, ' ');
  }
  if (/\blast\s+month\b/.test(working)) {
    dateFilters.push({ kind: 'lastMonth' });
    working = working.replace(/\blast\s+month\b/g, ' ');
  }
  if (/\btoday\b/.test(working)) {
    dateFilters.push({ kind: 'today' });
    working = working.replace(/\btoday\b/g, ' ');
  }
  if (/\byesterday\b/.test(working)) {
    dateFilters.push({ kind: 'yesterday' });
    working = working.replace(/\byesterday\b/g, ' ');
  }

  // 4. Numeric dates: DD.MM(.YYYY) or DD/MM(/YYYY) or MM/DD
  working = working.replace(/\b(\d{1,2})[./](\d{1,2})(?:[./](\d{4}))?\b/g, (full, aStr, bStr, yStr) => {
    const a = Number(aStr);
    const b = Number(bStr);
    const year = yStr ? Number(yStr) : undefined;
    const isDot = full.includes('.');
    let day = a;
    let month = b;
    if (!isDot && a <= 12 && b > 12) {
      month = a;
      day = b;
    }
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      dateFilters.push({ kind: 'monthDay', month, day, year });
      return ' ';
    }
    return full;
  });

  // 5. Named Month + Day or Day + Named Month (optional year)
  const monthKeys = Object.keys(MONTH_MAP).join('|');
  const monthDayRx = new RegExp(`\\b(${monthKeys})\\s+(\\d{1,2})(?:st|nd|rd|th)?(?:\\s*,?\\s*(\\d{4}))?\\b`, 'g');
  working = working.replace(monthDayRx, (_m, monStr, dayStr, yStr) => {
    const month = MONTH_MAP[monStr];
    const day = Number(dayStr);
    const year = yStr ? Number(yStr) : undefined;
    if (month && day >= 1 && day <= 31) {
      dateFilters.push({ kind: 'monthDay', month, day, year });
      return ' ';
    }
    return _m;
  });

  const dayMonthRx = new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(${monthKeys})(?:\\s*,?\\s*(\\d{4}))?\\b`, 'g');
  working = working.replace(dayMonthRx, (_m, dayStr, monStr, yStr) => {
    const month = MONTH_MAP[monStr];
    const day = Number(dayStr);
    const year = yStr ? Number(yStr) : undefined;
    if (month && day >= 1 && day <= 31) {
      dateFilters.push({ kind: 'monthDay', month, day, year });
      return ' ';
    }
    return _m;
  });

  // 6. Standalone month (+ optional year)
  const standaloneMonthRx = new RegExp(`\\b(${monthKeys})(?:\\s+(\\d{4}))?\\b`, 'g');
  working = working.replace(standaloneMonthRx, (_m, monStr, yStr) => {
    const month = MONTH_MAP[monStr];
    const year = yStr ? Number(yStr) : undefined;
    if (month) {
      dateFilters.push({ kind: 'month', month, year });
      return ' ';
    }
    return _m;
  });

  // 7. Standalone 4-digit year (1990-2099)
  working = working.replace(/\b((?:19|20)\d{2})\b/g, (_m, yStr) => {
    dateFilters.push({ kind: 'year', year: Number(yStr) });
    return ' ';
  });

  // 8. Multi-word object/scene phrases (e.g. "ice rink", "birthday cake")
  working = working.replace(/\s+/g, ' ').trim();
  for (const phrase of MULTI_WORD_OBJECTS) {
    const rx = new RegExp(`\\b${escapeRegex(phrase)}\\b`, 'g');
    if (rx.test(working)) {
      objectTerms.push(phrase);
      working = working.replace(rx, ' ').replace(/\s+/g, ' ').trim();
    }
  }

  // 9. Remaining object/scene tokens
  if (working) {
    const tokens = working
      .split(/[\s,]+/)
      .map((t) => t.replace(/^[^a-z0-9]+|[^a-z0-9]+$/g, ''))
      .filter((t) => t.length > 0 && !STOP_WORDS.has(t));
    objectTerms.push(...tokens);
  }

  return { raw, normalized, dateFilters, eventFilter, objectTerms };
}

function matchesDateFilter(assetDate: CalendarDate, filter: DateFilter, nowDate: CalendarDate): boolean {
  const assetEpoch = toEpochDay(assetDate);
  const nowEpoch = toEpochDay(nowDate);

  switch (filter.kind) {
    case 'today':
      return assetEpoch === nowEpoch;
    case 'yesterday':
      return assetEpoch === nowEpoch - 1;
    case 'lastWeek':
      return assetEpoch >= nowEpoch - 7 && assetEpoch <= nowEpoch;
    case 'lastMonth': {
      const targetYear = nowDate.month === 1 ? nowDate.year - 1 : nowDate.year;
      const targetMonth = nowDate.month === 1 ? 12 : nowDate.month - 1;
      return assetDate.year === targetYear && assetDate.month === targetMonth;
    }
    case 'year':
      return assetDate.year === filter.year;
    case 'month':
      return assetDate.month === filter.month && (filter.year === undefined || assetDate.year === filter.year);
    case 'monthDay':
      return (
        assetDate.month === filter.month &&
        assetDate.day === filter.day &&
        (filter.year === undefined || assetDate.year === filter.year)
      );
  }
}

function matchesObjectTerm(labels: string[], term: string): boolean {
  const expanded = OBJECT_SYNONYMS[term];
  const targetLabels = expanded ? new Set(expanded) : null;

  for (const rawLabel of labels) {
    const label = rawLabel.toLowerCase();
    const spaced = label.replace(/_/g, ' ');

    if (targetLabels && targetLabels.has(label)) {
      return true;
    }
    if (label === term || spaced === term) {
      return true;
    }
    // Prefix match on canonical label or space-separated words for responsive live typing from keystroke #1
    if (term.length >= 1) {
      if (label.startsWith(term) || spaced.startsWith(term)) {
        return true;
      }
      const words = spaced.split(' ');
      if (words.some((w) => w.startsWith(term))) {
        return true;
      }
    }
  }

  // Also check if term is a prefix of a synonym key (e.g. "cak" -> "cake", "keyb" -> "keyboard")
  if (term.length >= 2 && !expanded) {
    for (const [synKey, synValues] of Object.entries(OBJECT_SYNONYMS)) {
      if (synKey.startsWith(term)) {
        if (labels.some((l) => synValues.includes(l.toLowerCase()))) {
          return true;
        }
      }
    }
  }

  return false;
}

function hasBirthdayVisionLabel(labels: string[]): boolean {
  return labels.some((l) => BIRTHDAY_VISION_LABELS.has(l.toLowerCase()));
}

export function searchPhotos<T extends SearchAsset>(
  assets: T[],
  rawQuery: string,
  context: SearchContext
): SearchResult<T> {
  const accessible = context.limitedAccess
    ? assets.filter((a) => a.limitedVisible !== false)
    : assets;

  const parsed = parseQuery(rawQuery, context.contactName);
  let notice: SearchNotice = null;

  if (!parsed.normalized) {
    return {
      parsed,
      matches: [...accessible],
      notice: null,
      totalAccessible: accessible.length,
    };
  }

  const nowDate = parseCalendarDate(context.now);

  if (parsed.eventFilter?.kind === 'userBirthday' && (context.userBirthMonth == null || context.userBirthDay == null)) {
    notice = 'no_user_birthdate';
  }
  if (parsed.eventFilter?.kind === 'contactBirthday' && !context.contactBirthDateShared) {
    notice = 'contact_birthdate_not_shared';
  }

  const matches = accessible.filter((asset) => {
    const assetDate = parseCalendarDate(asset.createdAt);
    const visionLabels =
      context.indexingInProgress && asset.indexedVision === false ? [] : asset.labels;

    // 1. All date filters must match
    for (const df of parsed.dateFilters) {
      if (!matchesDateFilter(assetDate, df, nowDate)) {
        return false;
      }
    }

    // 2. Event filter
    if (parsed.eventFilter) {
      if (parsed.eventFilter.kind === 'userBirthday') {
        const matchesDate =
          context.userBirthMonth != null &&
          context.userBirthDay != null &&
          isWithinOneDayOfBirthday(assetDate, context.userBirthMonth, context.userBirthDay);
        const matchesCake = hasBirthdayVisionLabel(visionLabels);
        if (!matchesDate && !matchesCake) {
          return false;
        }
      } else if (parsed.eventFilter.kind === 'contactBirthday') {
        if (
          !context.contactBirthDateShared ||
          context.contactBirthMonth == null ||
          context.contactBirthDay == null
        ) {
          return false;
        }
        if (!isWithinOneDayOfBirthday(assetDate, context.contactBirthMonth, context.contactBirthDay)) {
          return false;
        }
      }
    }

    // 3. All object/scene terms must match
    for (const term of parsed.objectTerms) {
      if (!matchesObjectTerm(visionLabels, term)) {
        return false;
      }
    }

    return true;
  });

  return {
    parsed,
    matches,
    notice,
    totalAccessible: accessible.length,
  };
}

export function formatDateSectionLabel(iso: string, nowIso: string): string {
  const d = parseCalendarDate(iso);
  const now = parseCalendarDate(nowIso);
  const diff = toEpochDay(now) - toEpochDay(d);

  if (diff === 0) return 'Today';
  if (diff === 1) return 'Yesterday';

  const monthName = MONTH_NAMES[d.month - 1] ?? '';
  if (d.year === now.year) {
    return `${monthName} ${d.day}`;
  }
  return `${monthName} ${d.day}, ${d.year}`;
}

export function groupPhotosByDate<T extends SearchAsset>(
  photos: T[],
  nowIso: string
): DateGroup<T>[] {
  const groups: DateGroup<T>[] = [];
  const byKey = new Map<string, DateGroup<T>>();

  for (const photo of photos) {
    const d = parseCalendarDate(photo.createdAt);
    const key = `${d.year}-${String(d.month).padStart(2, '0')}-${String(d.day).padStart(2, '0')}`;
    let group = byKey.get(key);
    if (!group) {
      group = {
        key,
        label: formatDateSectionLabel(photo.createdAt, nowIso),
        items: [],
      };
      byKey.set(key, group);
      groups.push(group);
    }
    group.items.push(photo);
  }

  return groups;
}
