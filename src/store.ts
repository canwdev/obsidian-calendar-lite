import { reactive } from "vue";
import type { Moment } from "moment";

import type { CalendarLiteSettings } from "./settings";

/**
 * Tiny bridge between the Obsidian view (which owns the vault events) and the
 * Vue tree (which owns the rendering). Both sides read/write this object.
 */
export const ui = reactive({
  /** Bumped whenever something the calendar renders may have changed. */
  revision: 0,
  /** Path of the currently open file, "" when none. */
  activePath: "",
  settings: null as CalendarLiteSettings | null,
  /** Set to jump the calendar to a given month. */
  revealedMonth: null as Moment | null,
});

export function bump(): void {
  ui.revision += 1;
}

export function revealMonth(date: Moment): void {
  ui.revealedMonth = date.clone().startOf("month");
}
