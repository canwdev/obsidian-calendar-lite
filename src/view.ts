import { ItemView, WorkspaceLeaf } from "obsidian";
import { createApp, type App as VueApp } from "vue";

import CalendarRoot from "./App.vue";
import { VIEW_TYPE_CALENDAR } from "./constants";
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
    return "日历";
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

    // A rename can move a daily note out of the configured folder, so refresh on
    // the event itself instead of checking only the new path.
    const refresh = (): void => bump();
    this.registerEvent(this.app.vault.on("create", refresh));
    this.registerEvent(this.app.vault.on("delete", refresh));
    this.registerEvent(this.app.vault.on("rename", refresh));

    ui.activePath = this.app.workspace.getActiveFile()?.path ?? "";

    this.vue = createApp(CalendarRoot, { app: this.app });
    this.vue.mount(container);
  }

  async onClose(): Promise<void> {
    this.vue?.unmount();
    this.vue = null;
  }
}
