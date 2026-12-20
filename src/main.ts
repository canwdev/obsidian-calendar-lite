import { Notice, Plugin } from "obsidian";
import type { Moment } from "moment";

import { VIEW_TYPE_CALENDAR } from "./constants";
import {
  dateFromDailyNote,
  ensureDailyNote,
  getDailyNoteConfig,
} from "./dailyNotes";
import { DEFAULT_SETTINGS, type CalendarLiteSettings } from "./settings";
import { CalendarLiteSettingTab } from "./settingsTab";
import { holidays } from "./holidays";
import { openNote } from "./openNote";
import { bump, revealMonth, ui } from "./store";
import { CalendarView } from "./view";

export default class CalendarLitePlugin extends Plugin {
  settings: CalendarLiteSettings = { ...DEFAULT_SETTINGS };

  async onload(): Promise<void> {
    await this.loadSettings();

    // Downloaded holiday data is persisted next to the settings.
    this.register(holidays.onChange(() => {
      void this.persistData();
      bump();
    }));

    this.registerView(VIEW_TYPE_CALENDAR, (leaf) => new CalendarView(leaf));

    this.addCommand({
      id: "open-calendar-view",
      name: "打开日历视图",
      callback: () => void this.activateView(),
    });

    this.addCommand({
      id: "open-today-note",
      name: "打开今天的日记",
      callback: () => void this.openDailyNote(window.moment()),
    });

    this.addCommand({
      id: "reveal-active-note",
      name: "定位到当前笔记的月份",
      checkCallback: (checking) => {
        const file = this.app.workspace.getActiveFile();
        const date = file ? dateFromDailyNote(file, getDailyNoteConfig(this.app)) : null;
        if (!date) return false;
        if (!checking) {
          void this.activateView().then(() => revealMonth(date));
        }
        return true;
      },
    });

    this.addSettingTab(new CalendarLiteSettingTab(this.app, this));

    // Put the calendar tab next to the native Outline in the right sidebar,
    // without revealing the sidebar (which would pop it open on mobile launch).
    this.app.workspace.onLayoutReady(() => void this.ensureCalendarLeaf());
  }

  onunload(): void {
    this.app.workspace.detachLeavesOfType(VIEW_TYPE_CALENDAR);
  }

  async loadSettings(): Promise<void> {
    const data = ((await this.loadData()) ?? {}) as Record<string, unknown> & {
      holidays?: unknown;
    };
    const { holidays: holidayCache, ...rest } = data;

    // Only keep keys that still exist in DEFAULT_SETTINGS, so settings removed
    // in an update do not linger in data.json forever.
    const settings: CalendarLiteSettings = { ...DEFAULT_SETTINGS };
    const target = settings as unknown as Record<string, unknown>;
    for (const key of Object.keys(target)) {
      if (key in rest) target[key] = rest[key];
    }

    this.settings = settings;
    holidays.load(holidayCache);
    holidays.autoFetch = this.settings.autoFetchHolidays;
    ui.settings = this.settings;
  }

  async saveSettings(): Promise<void> {
    holidays.autoFetch = this.settings.autoFetchHolidays;
    await this.persistData();
    // Swap in a new object so the calendar recomputes from a fresh snapshot.
    ui.settings = { ...this.settings };
    bump();
  }

  private async persistData(): Promise<void> {
    await this.saveData({ ...this.settings, holidays: holidays.serialize() });
  }

  private async ensureCalendarLeaf(): Promise<void> {
    await this.app.workspace.ensureSideLeaf(VIEW_TYPE_CALENDAR, "right", {
      reveal: false,
      active: false,
    });
  }

  /** Opens the calendar in the right sidebar, creating the leaf on first use. */
  async activateView(): Promise<void> {
    await this.app.workspace.ensureSideLeaf(VIEW_TYPE_CALENDAR, "right", {
      reveal: true,
      active: true,
    });
  }

  private async openDailyNote(date: Moment): Promise<void> {
    const config = getDailyNoteConfig(this.app);
    try {
      const file = await ensureDailyNote(this.app, date, config);
      await openNote(this.app, file);
      ui.activePath = file.path;
      bump();
    } catch (error) {
      new Notice(`无法打开日记：${String(error)}`);
    }
  }
}
