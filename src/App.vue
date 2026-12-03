<script setup lang="ts">
import {
  computed,
  nextTick,
  onBeforeUnmount,
  onMounted,
  ref,
  watch,
} from "vue";
import { Keymap, Notice } from "obsidian";
import type { App as ObsidianApp, PaneType, TFile } from "obsidian";
import type { Moment } from "moment";

import { DAY_KEY_FORMAT, DEFAULT_WORDS_PER_DOT, MAX_DOTS } from "./constants";
import {
  countWords,
  ensureDailyNote,
  getDailyNoteConfig,
  getDailyNoteFile,
  notePathFor,
} from "./dailyNotes";
import { holidays, type HolidayDay } from "./holidays";
import { lunarCaption, lunarText } from "./lunar";
import { confirmWithModal } from "./modal";
import { openNote } from "./openNote";
import { DEFAULT_SETTINGS, WEEK_START_INDEX } from "./settings";
import { bump, ui } from "./store";

const props = defineProps<{ app: ObsidianApp }>();

const today = ref<Moment>(window.moment());
const viewMonth = ref<Moment>(
  (ui.revealedMonth ?? today.value).clone().startOf("month")
);
ui.revealedMonth = null;

const dots = ref<Record<string, number>>({});
const settings = computed(() => ui.settings ?? DEFAULT_SETTINGS);

const config = computed(() => {
  void ui.revision;
  return getDailyNoteConfig(props.app);
});

const weekStartDow = computed(() => {
  const start = settings.value.weekStart;
  return start === "locale"
    ? window.moment.localeData().firstDayOfWeek()
    : WEEK_START_INDEX[start];
});

const weekdayLabels = computed(() => {
  const names = window.moment.weekdaysShort();
  return Array.from({ length: 7 }, (_, i) => names[(weekStartDow.value + i) % 7]);
});

const isZh = computed(() => window.moment.locale().toLowerCase().startsWith("zh"));

const monthLabel = computed(() => {
  try {
    return new Intl.DateTimeFormat(window.moment.locale(), {
      year: "numeric",
      month: "long",
    }).format(viewMonth.value.toDate());
  } catch {
    return viewMonth.value.format("MMMM YYYY");
  }
});

const ganZhiLabel = computed(() => {
  const text = lunarText(viewMonth.value.clone().date(15));
  return isZh.value ? `${text.ganZhi}年 · ${text.zodiac}` : `${text.ganZhi} · ${text.zodiac}`;
});

interface WeekRow {
  key: string;
  week: number;
  days: Moment[];
}

/**
 * Week number relative to the week containing Jan 1st, honouring the configured
 * week start instead of the locale's (which moment uses by default).
 */
function weekNumber(day: Moment, weekStartDay: number): number {
  const startOfWeek = day
    .clone()
    .subtract((day.day() - weekStartDay + 7) % 7, "day");
  const jan1 = startOfWeek.clone().startOf("year");
  const firstWeekStart = jan1
    .clone()
    .subtract((jan1.day() - weekStartDay + 7) % 7, "day");
  return Math.floor(startOfWeek.diff(firstWeekStart, "day") / 7) + 1;
}

const rows = computed<WeekRow[]>(() => {
  const monthStart = viewMonth.value.clone().startOf("month");
  const offset = (monthStart.day() - weekStartDow.value + 7) % 7;
  const gridStart = monthStart.clone().subtract(offset, "day");
  const cellCount = Math.ceil((offset + monthStart.daysInMonth()) / 7) * 7;

  const out: WeekRow[] = [];
  for (let i = 0; i < cellCount; i += 7) {
    const days = Array.from({ length: 7 }, (_, j) =>
      gridStart.clone().add(i + j, "day")
    );
    out.push({
      key: dayKey(days[0]),
      week: weekNumber(days[0], weekStartDow.value),
      days,
    });
  }
  return out;
});

const flatDays = computed(() => rows.value.flatMap((row) => row.days));

function dayKey(day: Moment): string {
  return day.format(DAY_KEY_FORMAT);
}

interface DayMeta {
  caption: string;
  /** 休 / 班，空串表示不显示 */
  badge: string;
  /** 休息日（周末或法定假期） */
  rest: boolean;
}

const dayMeta = computed<Record<string, DayMeta>>(() => {
  void ui.revision;
  const current = settings.value;
  const out: Record<string, DayMeta> = {};
  let previousHoliday = "";

  for (const day of flatDays.value) {
    const holiday: HolidayDay | null = current.showHolidays ? holidays.get(day) : null;
    const weekend = day.day() === 0 || day.day() === 6;
    const rest = holiday ? holiday.off : weekend;

    // 假期名只在整段假期的第一天用一次；其余日子留给节日 / 节气 / 农历，
    // 否则「春节」会连着盖住九天的农历，信息量反而下降。
    const startsRun = Boolean(holiday) && holiday!.name !== previousHoliday;
    previousHoliday = holiday?.name ?? "";

    let caption = "";
    if (current.showLunar) caption = lunarCaption(day);
    else if (startsRun) caption = holiday!.name;

    out[dayKey(day)] = {
      caption,
      badge: holiday ? (holiday.off ? "休" : "班") : "",
      rest,
    };
  }

  return out;
});

/** Hover text: keeps the holiday name available without printing it every day. */
function titleFor(day: Moment): string {
  const lunar = lunarText(day);
  const parts = [day.format("YYYY-MM-DD dddd"), `${lunar.month}月${lunar.day}`];
  if (lunar.jieQi) parts.push(lunar.jieQi);

  const holiday = settings.value.showHolidays ? holidays.get(day) : null;
  if (holiday) parts.push(holiday.off ? `${holiday.name} 假期` : `${holiday.name} 调休上班`);

  return parts.join(" · ");
}

function metaOf(day: Moment): DayMeta {
  return dayMeta.value[dayKey(day)] ?? { caption: "", badge: "", rest: false };
}

function dotsFor(day: Moment): number {
  return dots.value[dayKey(day)] ?? 0;
}

function isOutside(day: Moment): boolean {
  return !day.isSame(viewMonth.value, "month");
}

function isToday(day: Moment): boolean {
  return day.isSame(today.value, "day");
}

function isActive(day: Moment): boolean {
  return Boolean(ui.activePath) && notePathFor(day, config.value) === ui.activePath;
}

/* ---------- month picker ---------- */

const pickerOpen = ref(false);
const pickerYear = ref(viewMonth.value.year());
const yearListOpen = ref(false);
const yearListEl = ref<HTMLElement | null>(null);

const monthNames = computed(() => {
  const names = window.moment.monthsShort();
  return Array.from({ length: 12 }, (_, i) => names[i]);
});

const yearOptions = computed(() => {
  const current = today.value.year();
  const years: number[] = [];
  for (let year = 1970; year <= current + 10; year++) years.push(year);
  return years;
});

const todayButtonLabel = computed(() => (isZh.value ? "今天" : "Today"));

/** Inline chevrons: the `‹`/`›` glyphs render tiny at small sizes. */
const CHEVRON_LEFT = "m15 18-6-6 6-6";
const CHEVRON_RIGHT = "m9 18 6-6-6-6";

function openPicker(): void {
  if (pickerOpen.value) {
    closePicker();
    return;
  }
  pickerYear.value = viewMonth.value.year();
  yearListOpen.value = false;
  pickerOpen.value = true;
}

function closePicker(): void {
  pickerOpen.value = false;
  yearListOpen.value = false;
}

function shiftPickerYear(delta: number): void {
  pickerYear.value = Math.min(9999, Math.max(1, pickerYear.value + delta));
}

async function toggleYearList(): Promise<void> {
  yearListOpen.value = !yearListOpen.value;
  if (!yearListOpen.value) return;

  await nextTick();
  const list = yearListEl.value;
  const selected = list?.querySelector<HTMLElement>(".is-selected");
  if (list && selected) {
    list.scrollTop = selected.offsetTop - list.clientHeight / 2 + selected.clientHeight / 2;
  }
}

function chooseYear(year: number): void {
  pickerYear.value = year;
  yearListOpen.value = false;
}

function isCurrentMonth(index: number): boolean {
  return pickerYear.value === viewMonth.value.year() && index === viewMonth.value.month();
}

function chooseMonth(index: number): void {
  viewMonth.value = window.moment([pickerYear.value, index, 1]);
  closePicker();
}

/* ---------- navigation ---------- */

function shiftMonth(delta: number): void {
  viewMonth.value = viewMonth.value.clone().add(delta, "month").startOf("month");
}

function goToday(): void {
  today.value = window.moment();
  viewMonth.value = today.value.clone().startOf("month");
  closePicker();
}

/* ---------- open notes ---------- */

async function openFile(file: TFile, target: PaneType | boolean): Promise<void> {
  await openNote(props.app, file, target);
  ui.activePath = file.path;
}

async function onDayClick(day: Moment, event: MouseEvent): Promise<void> {
  const dailyConfig = config.value;
  const target = Keymap.isModEvent(event);

  const existing = getDailyNoteFile(props.app, day, dailyConfig);
  if (existing) {
    await openFile(existing, target);
    return;
  }

  const create = async (): Promise<void> => {
    try {
      const file = await ensureDailyNote(props.app, day, dailyConfig);
      await openFile(file, target);
      bump();
    } catch (error) {
      new Notice(`Could not create "${notePathFor(day, dailyConfig)}": ${String(error)}`);
    }
  };

  if (settings.value.confirmBeforeCreate) {
    confirmWithModal(props.app, {
      title: "New daily note",
      text: `"${notePathFor(day, dailyConfig)}" does not exist yet. Create it?`,
      cta: "Create",
      onAccept: create,
    });
    return;
  }

  await create();
}

/* ---------- data refresh ---------- */

let dotsToken = 0;

async function refreshDots(): Promise<void> {
  const token = ++dotsToken;
  const cfg = config.value;
  const perDot = settings.value.wordsPerDot ?? DEFAULT_WORDS_PER_DOT;
  if (perDot <= 0) {
    if (token === dotsToken) dots.value = {};
    return;
  }

  const next: Record<string, number> = {};
  await Promise.all(
    flatDays.value.map(async (day) => {
      const file = getDailyNoteFile(props.app, day, cfg);
      if (!file) return;
      try {
        const text = await props.app.vault.cachedRead(file);
        const count = Math.floor(countWords(text) / perDot);
        next[dayKey(day)] = Math.min(Math.max(count, 1), MAX_DOTS);
      } catch {
        /* file disappeared mid-flight */
      }
    })
  );

  if (token === dotsToken) dots.value = next;
}

watch(
  [flatDays, () => ui.revision, () => settings.value.wordsPerDot],
  () => void refreshDots(),
  { immediate: true }
);

/** Make sure holiday data for every year on screen is available. */
watch(
  [
    flatDays,
    () => settings.value.autoFetchHolidays,
    () => settings.value.showHolidays,
  ],
  () => {
    if (!settings.value.showHolidays) return;
    const years = new Set(flatDays.value.map((day) => day.year()));
    for (const year of years) void holidays.ensure(year);
  },
  { immediate: true }
);

watch(
  () => ui.revealedMonth,
  (month) => {
    if (!month) return;
    viewMonth.value = month.clone().startOf("month");
    ui.revealedMonth = null;
  }
);

/* ---------- clock & keyboard ---------- */

let midnightTimer: number | null = null;

/** Re-align "today" (and the view, when it is showing the current month). */
function refreshToday(): void {
  const now = window.moment();
  const followingToday = viewMonth.value.isSame(today.value, "month");
  today.value = now;
  if (followingToday) viewMonth.value = now.clone().startOf("month");
}

function scheduleMidnight(): void {
  if (midnightTimer !== null) window.clearTimeout(midnightTimer);

  const now = window.moment();
  const nextDay = now.clone().add(1, "day").startOf("day");
  // setTimeout alone would drift, and a sleeping machine can miss it entirely,
  // so a visibility check backs it up.
  const delay = Math.max(1000, nextDay.valueOf() - now.valueOf());

  midnightTimer = window.setTimeout(() => {
    refreshToday();
    scheduleMidnight();
  }, delay);
}

function onKeydown(event: KeyboardEvent): void {
  if (event.key === "Escape" && pickerOpen.value) closePicker();
}

function onVisibilityChange(): void {
  if (document.visibilityState === "visible") {
    refreshToday();
    scheduleMidnight();
  }
}

onMounted(() => {
  scheduleMidnight();
  window.addEventListener("keydown", onKeydown);
  document.addEventListener("visibilitychange", onVisibilityChange);
});

onBeforeUnmount(() => {
  if (midnightTimer !== null) window.clearTimeout(midnightTimer);
  window.removeEventListener("keydown", onKeydown);
  document.removeEventListener("visibilitychange", onVisibilityChange);
});
</script>

<template>
  <div class="cl">
    <div class="cl-header">
      <button class="cl-nav" aria-label="Previous month" @click="shiftMonth(-1)">
        <svg class="cl-nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <path :d="CHEVRON_LEFT" />
        </svg>
      </button>
      <button
        class="cl-title"
        :class="{ 'is-open': pickerOpen }"
        title="Pick a month"
        @click="openPicker"
      >
        <span class="cl-title-main">{{ monthLabel }}</span>
        <span class="cl-title-sub">{{ ganZhiLabel }}</span>
      </button>
      <button class="cl-nav" aria-label="Next month" @click="shiftMonth(1)">
        <svg class="cl-nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <path :d="CHEVRON_RIGHT" />
        </svg>
      </button>

      <div v-if="pickerOpen" class="cl-backdrop" @click="closePicker" />

      <div v-if="pickerOpen" class="cl-picker" @click.stop>
        <div class="cl-picker-head">
          <button class="cl-nav" aria-label="Previous year" @click="shiftPickerYear(-1)">
            <svg class="cl-nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path :d="CHEVRON_LEFT" />
            </svg>
          </button>
          <button class="cl-picker-year" @click="toggleYearList">
            {{ pickerYear }}
          </button>
          <button class="cl-nav" aria-label="Next year" @click="shiftPickerYear(1)">
            <svg class="cl-nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path :d="CHEVRON_RIGHT" />
            </svg>
          </button>
        </div>

        <div v-if="yearListOpen" ref="yearListEl" class="cl-year-list">
          <button
            v-for="year in yearOptions"
            :key="year"
            class="cl-year"
            :class="{ 'is-selected': year === pickerYear }"
            @click="chooseYear(year)"
          >
            {{ year }}
          </button>
        </div>

        <div v-else class="cl-month-grid">
          <button
            v-for="(name, index) in monthNames"
            :key="name"
            class="cl-month"
            :class="{ 'is-selected': isCurrentMonth(index) }"
            @click="chooseMonth(index)"
          >
            {{ name }}
          </button>
        </div>

        <button class="cl-today-btn" @click="goToday">{{ todayButtonLabel }}</button>
      </div>
    </div>

    <div class="cl-grid" :class="{ 'has-weeknum': settings.showWeekNumbers }">
      <template v-if="settings.showWeekNumbers">
        <div class="cl-weekday cl-weeknum" />
      </template>
      <div v-for="(label, i) in weekdayLabels" :key="i" class="cl-weekday">
        {{ label }}
      </div>

      <template v-for="row in rows" :key="row.key">
        <div v-if="settings.showWeekNumbers" class="cl-weeknum cl-weeknum-cell">
          {{ row.week }}
        </div>
        <div
          v-for="day in row.days"
          :key="dayKey(day)"
          class="cl-day"
          role="button"
          tabindex="0"
          :title="titleFor(day)"
          :class="{
            'is-outside': isOutside(day),
            'is-today': isToday(day),
            'is-active': isActive(day),
            'is-rest': metaOf(day).rest,
          }"
          @click="onDayClick(day, $event)"
          @keydown.enter.prevent="onDayClick(day, $event)"
          @keydown.space.prevent="onDayClick(day, $event)"
        >
          <span class="cl-daynum">{{ day.date() }}</span>
          <span v-if="metaOf(day).caption" class="cl-caption">
            {{ metaOf(day).caption }}
          </span>
          <span
            v-if="metaOf(day).badge"
            class="cl-badge"
            :class="metaOf(day).badge === '休' ? 'is-off' : 'is-work'"
          >
            {{ metaOf(day).badge }}
          </span>
          <span v-if="dotsFor(day)" class="cl-dots">
            <span v-for="n in dotsFor(day)" :key="n" class="cl-dot" />
          </span>
        </div>
      </template>
    </div>
  </div>
</template>
