import { App, Notice, PluginSettingTab, Setting } from "obsidian";

import { isDailyNotesEnabled } from "./dailyNotes";
import { holidays } from "./holidays";
import type CalendarLitePlugin from "./main";
import { WEEK_START_ORDER } from "./settings";

export class CalendarLiteSettingTab extends PluginSettingTab {
  constructor(app: App, private plugin: CalendarLitePlugin) {
    super(app, plugin);
  }

  display(): void {
    const { containerEl } = this;
    containerEl.empty();

    new Setting(containerEl).setName("Calendar Lite").setHeading();

    if (!isDailyNotesEnabled(this.app)) {
      const banner = containerEl.createDiv("cl-banner");
      banner.createEl("strong", { text: "Daily Notes is not enabled" });
      banner.createEl("p", {
        text: "Enable the Daily Notes core plugin (or the Periodic Notes community plugin) so the calendar knows where to put your notes.",
      });
    }

    new Setting(containerEl)
      .setName("Start week on")
      .setDesc("Which day starts a week in the calendar grid.")
      .addDropdown((dropdown) => {
        const localeFirstDay = window.moment.weekdays()[window.moment.localeData().firstDayOfWeek()];
        dropdown.addOption("locale", `Locale default (${localeFirstDay})`);
        const localized = window.moment.weekdays();
        WEEK_START_ORDER.forEach((day, i) => {
          dropdown.addOption(day, localized[i]);
        });
        dropdown.setValue(this.plugin.settings.weekStart);
        dropdown.onChange(async (value) => {
          this.plugin.settings.weekStart = value as typeof this.plugin.settings.weekStart;
          await this.plugin.saveSettings();
        });
      });

    new Setting(containerEl)
      .setName("Words per dot")
      .setDesc("How many words one dot below a day represents. Set to 0 to hide dots.")
      .addText((text) => {
        text.inputEl.type = "number";
        text.inputEl.min = "0";
        text.inputEl.style.width = "6em";
        text.setValue(String(this.plugin.settings.wordsPerDot));
        text.onChange(async (value) => {
          const parsed = Number(value);
          this.plugin.settings.wordsPerDot = Number.isFinite(parsed) ? Math.max(0, parsed) : 0;
          await this.plugin.saveSettings();
        });
      });

    new Setting(containerEl)
      .setName("Confirm before creating a new note")
      .setDesc("Ask for confirmation before a missing daily note is created.")
      .addToggle((toggle) => {
        toggle.setValue(this.plugin.settings.confirmBeforeCreate);
        toggle.onChange(async (value) => {
          this.plugin.settings.confirmBeforeCreate = value;
          await this.plugin.saveSettings();
        });
      });

    new Setting(containerEl)
      .setName("Show week numbers")
      .setDesc("Add a column with the week number on the left of the grid.")
      .addToggle((toggle) => {
        toggle.setValue(this.plugin.settings.showWeekNumbers);
        toggle.onChange(async (value) => {
          this.plugin.settings.showWeekNumbers = value;
          await this.plugin.saveSettings();
        });
      });

    new Setting(containerEl).setName("Calendar content").setHeading();

    new Setting(containerEl)
      .setName("Show lunar calendar")
      .setDesc("Show the lunar day, solar term or festival under each date.")
      .addToggle((toggle) => {
        toggle.setValue(this.plugin.settings.showLunar);
        toggle.onChange(async (value) => {
          this.plugin.settings.showLunar = value;
          await this.plugin.saveSettings();
        });
      });

    new Setting(containerEl)
      .setName("Show holidays")
      .setDesc("Mark statutory holidays (休) and make-up workdays (班).")
      .addToggle((toggle) => {
        toggle.setValue(this.plugin.settings.showHolidays);
        toggle.onChange(async (value) => {
          this.plugin.settings.showHolidays = value;
          await this.plugin.saveSettings();
        });
      });

    new Setting(containerEl)
      .setName("Fetch holidays online")
      .setDesc(
        "Download holiday data for the visible year from holiday-cn and cache it in the plugin's data.json. Falls back to the built-in data when offline."
      )
      .addToggle((toggle) => {
        toggle.setValue(this.plugin.settings.autoFetchHolidays);
        toggle.onChange(async (value) => {
          this.plugin.settings.autoFetchHolidays = value;
          await this.plugin.saveSettings();
        });
      });

    new Setting(containerEl)
      .setName("Clear holiday cache")
      .setDesc("Forget downloaded holiday data and fetch it again on the next render.")
      .addButton((button) => {
        button.setButtonText("Clear").onClick(() => {
          holidays.clearCache();
          void this.plugin.saveSettings();
          new Notice("Holiday cache cleared");
        });
      });
  }
}
