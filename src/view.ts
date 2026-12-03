import { ItemView, TAbstractFile, TFile, WorkspaceLeaf } from "obsidian";
import { createApp, type App as VueApp } from "vue";

import CalendarRoot from "./App.vue";
import { VIEW_TYPE_CALENDAR } from "./constants";
import { dateFromDailyNote, getDailyNoteConfig } from "./dailyNotes";
import { bump, ui } from "./store";

export class CalendarView extends ItemView {
  private vue: VueApp | null = null;

  constructor(leaf: WorkspaceLeaf) {
    super(leaf);
  }

  getViewType(): string {
    return VIEW_TYPE_CALENDAR;
  }

  getDisplayText(): string {
    return "Calendar";
  }

  getIcon(): string {
    return "calendar-with-checkmark";
  }

  async onOpen(): Promise<void> {
    const container = this.contentEl;
    container.empty();
    container.addClass("cl-view");

    this.registerEvent(
      this.app.workspace.on("file-open", (file) => {
        ui.activePath = file?.path ?? "";
      })
    );

    const isDailyNote = (file: unknown): boolean =>
      file instanceof TFile &&
      Boolean(dateFromDailyNote(file, getDailyNoteConfig(this.app)));

    const refresh = (file: TAbstractFile): void => {
      if (isDailyNote(file)) bump();
    };

    this.registerEvent(this.app.vault.on("create", refresh));
    this.registerEvent(this.app.vault.on("delete", refresh));
    this.registerEvent(this.app.vault.on("rename", refresh));
    this.registerEvent(this.app.vault.on("modify", refresh));

    ui.activePath = this.app.workspace.getActiveFile()?.path ?? "";

    this.vue = createApp(CalendarRoot, { app: this.app });
    this.vue.mount(container);
  }

  async onClose(): Promise<void> {
    this.vue?.unmount();
    this.vue = null;
  }
}
