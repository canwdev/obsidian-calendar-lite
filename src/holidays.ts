import { requestUrl } from "obsidian";
import { HolidayUtil } from "lunar-typescript";
import type { Moment } from "moment";

export interface HolidayDay {
  /** 假期名，如「国庆」 */
  name: string;
  /** true = 放假，false = 调休上班 */
  off: boolean;
}

interface YearCache {
  fetchedAt: number;
  days: Record<string, HolidayDay>;
}

/** 节假日数据源：holiday-cn，随国务院公告更新（含调休） */
const SOURCE_URL = (year: number) =>
  `https://cdn.jsdelivr.net/gh/NateScarlet/holiday-cn@master/${year}.json`;

/** 缓存有效期：过期后重新拉取，往年数据实际上不会再变 */
const REFRESH_AFTER_MS = 7 * 24 * 60 * 60 * 1000;

const NAME_FIX: Record<string, string> = {
  元旦节: "元旦",
  劳动节: "劳动",
  国庆节: "国庆",
  中秋节: "中秋",
  端午节: "端午",
  清明节: "清明",
  春节: "春节",
  除夕: "除夕",
};

function shortName(name: string): string {
  return NAME_FIX[name] ?? name.replace(/节$/, "");
}

interface RemoteDay {
  date?: string;
  name?: string;
  isOffDay?: boolean;
  off?: number;
}

class HolidayStore {
  private years = new Map<number, YearCache>();
  private inflight = new Map<number, Promise<void>>();
  private listeners = new Set<() => void>();
  /** 失败后短暂退避，避免每次渲染都重试 */
  private backoffUntil = new Map<number, number>();

  /** 是否允许联网自动获取（由设置控制） */
  autoFetch = true;

  onChange(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private emit(): void {
    for (const listener of this.listeners) listener();
  }

  load(raw: unknown): void {
    if (!raw || typeof raw !== "object") return;
    for (const [year, value] of Object.entries(raw as Record<string, YearCache>)) {
      const parsed = Number(year);
      if (!Number.isFinite(parsed) || !value?.days) continue;
      this.years.set(parsed, {
        fetchedAt: Number(value.fetchedAt) || 0,
        days: value.days,
      });
    }
  }

  serialize(): Record<string, YearCache> {
    const out: Record<string, YearCache> = {};
    for (const [year, value] of this.years) out[String(year)] = value;
    return out;
  }

  /** 某天的节假日信息：优先用缓存/联网数据，其次用 lunar-typescript 内置数据 */
  get(date: Moment): HolidayDay | null {
    const key = date.format("YYYY-MM-DD");
    const cached = this.years.get(date.year())?.days[key];
    if (cached) return cached;
    return this.builtin(date);
  }

  private builtin(date: Moment): HolidayDay | null {
    const holiday = HolidayUtil.getHoliday(date.year(), date.month() + 1, date.date());
    if (!holiday) return null;
    return { name: shortName(holiday.getName()), off: !holiday.isWork() };
  }

  /** 确保某年的数据已就绪：没有缓存或缓存过期时拉取一次 */
  async ensure(year: number): Promise<void> {
    if (!this.autoFetch) return;
    if ((this.backoffUntil.get(year) ?? 0) > Date.now()) return;

    const cached = this.years.get(year);
    if (cached && Date.now() - cached.fetchedAt < REFRESH_AFTER_MS) return;

    const running = this.inflight.get(year);
    if (running) return running;

    const task = this.fetchYear(year).finally(() => this.inflight.delete(year));
    this.inflight.set(year, task);
    return task;
  }

  private async fetchYear(year: number): Promise<void> {
    try {
      const response = await requestUrl({ url: SOURCE_URL(year), throw: false });
      if (response.status !== 200) {
        // 未来年份的公告还没发布时是 404，等一天再试；其它错误十分钟后重试
        this.backoffUntil.set(
          year,
          Date.now() + (response.status === 404 ? 24 * 60 * 60 * 1000 : 10 * 60 * 1000)
        );
        return;
      }

      const payload = response.json as { days?: RemoteDay[] } | null;
      if (!payload?.days?.length) {
        this.backoffUntil.set(year, Date.now() + 10 * 60 * 1000);
        return;
      }

      const days: Record<string, HolidayDay> = {};
      for (const item of payload.days) {
        if (!item?.date) continue;
        days[item.date] = {
          name: shortName(item.name ?? ""),
          off: item.isOffDay ?? item.off === 1,
        };
      }

      this.years.set(year, { fetchedAt: Date.now(), days });
      this.backoffUntil.delete(year);
      this.emit();
    } catch {
      // 离线或数据源不可用时静默失败，界面回落到内置数据
      this.backoffUntil.set(year, Date.now() + 10 * 60 * 1000);
    }
  }

  clearCache(): void {
    this.years.clear();
    this.emit();
  }
}

export const holidays = new HolidayStore();
