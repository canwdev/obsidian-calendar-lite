import { App, TFile } from "obsidian";
import type { Moment } from "moment";

import { DEFAULT_DAILY_FORMAT } from "./constants";

export interface DailyNoteConfig {
  /** Vault-relative folder, "" for the vault root. */
  folder: string;
  /** Moment format used for the file name. */
  format: string;
  /** Vault-relative path of the template, "" for none. */
  template: string;
}

function trimSlashes(value: string): string {
  return (value ?? "").replace(/^\/+|\/+$/g, "").trim();
}

export function normalizeFolder(folder: string): string {
  return trimSlashes(folder);
}

/**
 * The daily note location lives in the core Daily Notes plugin, which has no
 * public API — read it from the plugin instance, falling back to Periodic Notes.
 */
export function getDailyNoteConfig(app: App): DailyNoteConfig {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const anyApp = app as any;

  const core = anyApp.internalPlugins?.getPluginById?.("daily-notes");
  const options = core?.instance?.options ?? {};

  let folder: string = options.folder ?? "";
  let format: string = options.format || DEFAULT_DAILY_FORMAT;
  let template: string = options.template ?? "";

  if (!core?.enabled) {
    const daily = anyApp.plugins?.getPlugin?.("periodic-notes")?.settings?.daily;
    if (daily?.enabled) {
      folder = daily.folder ?? folder;
      format = daily.format || format;
      template = daily.template ?? "";
    }
  }

  return {
    folder: normalizeFolder(folder),
    format: (format || DEFAULT_DAILY_FORMAT).trim(),
    template: trimSlashes(template),
  };
}

export function isDailyNotesEnabled(app: App): boolean {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const anyApp = app as any;
  if (anyApp.internalPlugins?.getPluginById?.("daily-notes")?.enabled) return true;
  return Boolean(anyApp.plugins?.getPlugin?.("periodic-notes")?.settings?.daily?.enabled);
}

export function notePathFor(date: Moment, config: DailyNoteConfig): string {
  const name = date.format(config.format);
  return config.folder ? `${config.folder}/${name}.md` : `${name}.md`;
}

export function getDailyNoteFile(
  app: App,
  date: Moment,
  config: DailyNoteConfig
): TFile | null {
  return app.vault.getFileByPath(notePathFor(date, config));
}

/** The date a file represents, if it is a daily note from the configured folder. */
export function dateFromDailyNote(
  file: TFile,
  config: DailyNoteConfig
): Moment | null {
  if (file.extension !== "md") return null;

  const prefix = config.folder ? `${config.folder}/` : "";
  if (!file.path.startsWith(prefix)) return null;

  // The format itself may contain slashes (e.g. "YYYY/MM/YYYY-MM-DD"), so the
  // date lives in the rest of the path, not just in the basename.
  const rest = file.path.slice(prefix.length).replace(/\.md$/, "");
  const date = window.moment(rest, config.format, true);
  return date.isValid() ? date : null;
}

function folderOfPath(path: string): string {
  const slash = path.lastIndexOf("/");
  return slash === -1 ? "" : path.slice(0, slash);
}

async function ensureFolder(app: App, folder: string): Promise<void> {
  if (!folder || app.vault.getFolderByPath(folder)) return;

  let current = "";
  for (const part of folder.split("/")) {
    current = current ? `${current}/${part}` : part;
    if (!app.vault.getFolderByPath(current)) {
      await app.vault.createFolder(current).catch(() => undefined);
    }
  }
}

function applyTemplate(template: string, date: Moment, config: DailyNoteConfig): string {
  return template
    .replace(/\{\{\s*date\s*\}\}/gi, date.format(DEFAULT_DAILY_FORMAT))
    .replace(/\{\{\s*time\s*\}\}/gi, date.format("HH:mm"))
    .replace(/\{\{\s*title\s*\}\}/gi, date.format(config.format));
}

/** Returns the daily note for `date`, creating it from the template when missing. */
export async function ensureDailyNote(
  app: App,
  date: Moment,
  config: DailyNoteConfig
): Promise<TFile> {
  const path = notePathFor(date, config);
  const existing = app.vault.getFileByPath(path);
  if (existing) return existing;

  // The parent folder depends on the formatted name, not only on `config.folder`:
  // "Calendar" + "YYYY/MM/YYYY-MM-DD" needs Calendar/2026/12 to exist.
  await ensureFolder(app, folderOfPath(path));

  let content = "";
  if (config.template) {
    const templateFile = app.vault.getFileByPath(config.template);
    if (templateFile) {
      content = applyTemplate(await app.vault.cachedRead(templateFile), date, config);
    }
  }

  try {
    return await app.vault.create(path, content);
  } catch (error) {
    // Someone else may have created it in the meantime.
    const file = app.vault.getFileByPath(path);
    if (file) return file;
    throw error;
  }
}

/** Rough word count: latin words + individual CJK characters, frontmatter skipped. */
export function countWords(text: string): number {
  const body = text.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/, "");
  const cjk = body.match(/[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]/g);
  const latin = body.match(/[A-Za-z0-9_\u00c0-\u024f'’-]+/g);
  return (cjk?.length ?? 0) + (latin?.length ?? 0);
}
