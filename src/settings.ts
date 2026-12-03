export type WeekStart =
  | "locale"
  | "sunday"
  | "monday"
  | "tuesday"
  | "wednesday"
  | "thursday"
  | "friday"
  | "saturday";

export interface CalendarLiteSettings {
  weekStart: WeekStart;
  wordsPerDot: number;
  confirmBeforeCreate: boolean;
  showWeekNumbers: boolean;
  /** 日期下方显示农历 / 节气 / 节日 */
  showLunar: boolean;
  /** 显示法定节假日与调休标记 */
  showHolidays: boolean;
  /** 允许联网拉取节假日数据（结果会缓存到 data.json） */
  autoFetchHolidays: boolean;
}

export const DEFAULT_SETTINGS: CalendarLiteSettings = {
  weekStart: "locale",
  wordsPerDot: 250,
  confirmBeforeCreate: true,
  showWeekNumbers: false,
  showLunar: true,
  showHolidays: true,
  autoFetchHolidays: true,
};

/** Day-of-week index (0 = Sunday) for each named week start. */
export const WEEK_START_INDEX: Record<Exclude<WeekStart, "locale">, number> = {
  sunday: 0,
  monday: 1,
  tuesday: 2,
  wednesday: 3,
  thursday: 4,
  friday: 5,
  saturday: 6,
};

export const WEEK_START_ORDER: Exclude<WeekStart, "locale">[] = [
  "sunday",
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
];
