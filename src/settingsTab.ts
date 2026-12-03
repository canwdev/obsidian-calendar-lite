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
      banner.createEl("strong", { text: "没有启用「日记」插件" });
      banner.createEl("p", {
        text: "请启用核心插件「日记」（或社区插件 Periodic Notes），日历才知道该把笔记放到哪里。",
      });
    }

    new Setting(containerEl)
      .setName("每周起始日")
      .setDesc("日历网格中，一周从哪一天开始。")
      .addDropdown((dropdown) => {
        const localeFirstDay = window.moment.weekdays()[window.moment.localeData().firstDayOfWeek()];
        dropdown.addOption("locale", `跟随语言环境（${localeFirstDay}）`);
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
      .setName("每个圆点代表的词数")
      .setDesc("日期下方每个圆点代表多少词。设为 0 则不显示圆点。")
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
      .setName("创建笔记前确认")
      .setDesc("日记不存在时，创建前先弹窗询问。")
      .addToggle((toggle) => {
        toggle.setValue(this.plugin.settings.confirmBeforeCreate);
        toggle.onChange(async (value) => {
          this.plugin.settings.confirmBeforeCreate = value;
          await this.plugin.saveSettings();
        });
      });

    new Setting(containerEl)
      .setName("显示周序号")
      .setDesc("在网格左侧增加一列周序号。")
      .addToggle((toggle) => {
        toggle.setValue(this.plugin.settings.showWeekNumbers);
        toggle.onChange(async (value) => {
          this.plugin.settings.showWeekNumbers = value;
          await this.plugin.saveSettings();
        });
      });

    new Setting(containerEl).setName("日历内容").setHeading();

    new Setting(containerEl)
      .setName("显示农历")
      .setDesc("在日期下方显示农历日、节气或节日。")
      .addToggle((toggle) => {
        toggle.setValue(this.plugin.settings.showLunar);
        toggle.onChange(async (value) => {
          this.plugin.settings.showLunar = value;
          await this.plugin.saveSettings();
        });
      });

    new Setting(containerEl)
      .setName("显示节假日")
      .setDesc("标注法定节假日（休）与调休上班（班）。")
      .addToggle((toggle) => {
        toggle.setValue(this.plugin.settings.showHolidays);
        toggle.onChange(async (value) => {
          this.plugin.settings.showHolidays = value;
          await this.plugin.saveSettings();
        });
      });

    new Setting(containerEl)
      .setName("联网获取节假日")
      .setDesc(
        "从 holiday-cn 下载当前可见年份的节假日数据，并缓存到插件的 data.json。离线或请求失败时回落到内置数据。"
      )
      .addToggle((toggle) => {
        toggle.setValue(this.plugin.settings.autoFetchHolidays);
        toggle.onChange(async (value) => {
          this.plugin.settings.autoFetchHolidays = value;
          await this.plugin.saveSettings();
        });
      });

    new Setting(containerEl)
      .setName("清除节假日缓存")
      .setDesc("丢弃已下载的节假日数据，下次渲染时重新获取。")
      .addButton((button) => {
        button.setButtonText("清除").onClick(() => {
          holidays.clearCache();
          void this.plugin.saveSettings();
          new Notice("节假日缓存已清除");
        });
      });
  }
}
