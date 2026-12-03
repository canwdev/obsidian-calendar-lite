import { Solar } from "lunar-typescript";
import type { Moment } from "moment";

export interface LunarText {
  /** 农历日，如「初八」 */
  day: string;
  /** 农历月，如「腊」「正」 */
  month: string;
  /** 节气，仅当天有值 */
  jieQi: string;
  /** 节日（公历 + 农历，已去噪） */
  festival: string;
  /** 干支年，如「丙午」 */
  ganZhi: string;
  /** 生肖，如「马」 */
  zodiac: string;
}

const FESTIVAL_ALIAS: Record<string, string> = {
  元旦节: "元旦",
  劳动节: "劳动",
  国庆节: "国庆",
  中秋节: "中秋",
  端午节: "端午",
  清明节: "清明",
};

/** 「世界xx日」「国际xx日」之类在手账日历里是噪音，位置留给农历更有用 */
const FESTIVAL_NOISE = /^(世界|国际|全国)/;
const FESTIVAL_BLOCK = new Set(["万圣节", "万圣节前夜", "平安夜", "圣诞节"]);

function pickFestival(lunar: string[], solar: string[]): string {
  for (const raw of [...lunar, ...solar]) {
    const name = FESTIVAL_ALIAS[raw] ?? raw;
    if (FESTIVAL_NOISE.test(name) || FESTIVAL_BLOCK.has(name)) continue;
    return name;
  }
  return "";
}

const cache = new Map<string, LunarText>();
const MAX_CACHE = 4000;

export function lunarText(date: Moment): LunarText {
  const key = date.format("YYYY-MM-DD");
  const cached = cache.get(key);
  if (cached) return cached;

  const solar = Solar.fromYmd(date.year(), date.month() + 1, date.date());
  const lunar = solar.getLunar();
  const text: LunarText = {
    day: lunar.getDayInChinese(),
    month: lunar.getMonthInChinese(),
    jieQi: lunar.getJieQi() ?? "",
    festival: pickFestival(lunar.getFestivals(), solar.getFestivals()),
    ganZhi: lunar.getYearInGanZhi(),
    zodiac: lunar.getYearShengXiao(),
  };

  if (cache.size > MAX_CACHE) cache.clear();
  cache.set(key, text);
  return text;
}

/** 格子里那行小字：节日 > 节气 > 初一显示月名 > 农历日 */
export function lunarCaption(date: Moment): string {
  const text = lunarText(date);
  if (text.festival) return text.festival;
  if (text.jieQi) return text.jieQi;
  if (text.day === "初一") return `${text.month}月`;
  return text.day;
}
