/**
 * Scaffolds .preview/ (a stub `obsidian` module + mock vault + mock daily notes)
 * and serves the calendar in a plain Vite dev server, so the UI can be iterated
 * on without reloading Obsidian.
 *
 *   bun run dev:preview
 *   bun run dev:preview -- --port 5179
 *
 * Query parameters: ?month=2026-10  ?locale=en  ?weeknum=1  ?picker=1  ?lunar=0  ?holiday=0
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import vue from "@vitejs/plugin-vue";
import { createServer } from "vite";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const previewDir = resolve(repoRoot, ".preview");

const INDEX_HTML = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <title>Calendar Lite preview</title>
    <style>
      /* Obsidian light theme variables. */
      :root {
        --font-ui-smaller: 12px;
        --font-ui-small: 13px;
        --font-ui-medium: 15px;
        --radius-s: 4px;
        --radius-m: 8px;
        --input-height: 32px;
        --background-primary: #ffffff;
        --background-secondary: #f5f6f7;
        --background-modifier-border: #e3e3e3;
        --background-modifier-hover: rgba(0, 0, 0, 0.06);
        --background-modifier-error: #ffe9e9;
        --interactive-normal: #f2f3f5;
        --text-normal: #1f1f1f;
        --text-muted: #666666;
        --text-faint: #999999;
        --text-on-accent: #ffffff;
        --interactive-accent: #7852ee;
        --text-accent: #7852ee;
        --color-red: #e93147;
      }
      body {
        margin: 0;
        background: #ececec;
        color: var(--text-normal);
        font-family: -apple-system, "Segoe UI", sans-serif;
      }
      /* Kept on purpose: Obsidian styles every button with this selector and it
         outranks a single class selector, which once turned the day cells into
         bordered cards. The preview must reproduce it. */
      button:not(.clickable-icon) {
        background-color: var(--interactive-normal);
        border: 1px solid var(--background-modifier-border);
        box-shadow: 0 1px 2px rgba(0, 0, 0, 0.06);
        color: var(--text-normal);
        height: var(--input-height);
        min-height: var(--input-height);
        padding: 0 12px;
        border-radius: 8px;
        font-size: 14px;
        font-weight: 500;
        font-family: inherit;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        cursor: pointer;
      }
      .sidebar {
        width: 320px;
        min-height: 100vh;
        padding: 8px;
        box-sizing: border-box;
        background: var(--background-primary);
        border-right: 1px solid #e3e3e3;
      }
    </style>
  </head>
  <body>
    <div class="sidebar" id="app"></div>
    <script type="module" src="./main.ts"></script>
  </body>
</html>
`;

const OBSIDIAN_STUB = `export class TAbstractFile {
  path = "";
  name = "";
  parent: any = null;
}

export class TFolder extends TAbstractFile {
  children: TAbstractFile[] = [];
}

export class TFile extends TAbstractFile {
  basename = "";
  extension = "md";
  content = "";

  constructor(path: string, content = "") {
    super();
    this.path = path;
    this.name = path.split("/").pop()!;
    this.basename = this.name.replace(/\\.md$/, "");
    this.content = content;
  }
}

export class MarkdownView {
  leaf: any = {};
  file: TFile | null = null;
}

export class App {}
export class ItemView {}
export class Plugin {}
export class PluginSettingTab {}

export class Notice {
  constructor(message: string) {
    console.log("[notice]", message);
  }
}

export class Modal {
  containerEl = document.createElement("div");
  titleEl = document.createElement("h2");
  contentEl = document.createElement("div");
  open() {
    document.body.appendChild(this.contentEl);
  }
  close() {}
}

export class Setting {
  constructor(_container: HTMLElement) {}
  addButton(_cb: unknown) {
    return this;
  }
}

export const Keymap = { isModEvent: () => false as const };

/** Pretend every year is unavailable so the built-in holiday table is used. */
export async function requestUrl(): Promise<{ status: number; json: unknown }> {
  return { status: 404, json: null };
}

`;

const PREVIEW_MAIN = `import "../styles.css";

import { createApp } from "vue";
// The with-locales build is a single module, so the locale data lives on the
// same instance (importing "moment/locale/zh-cn" separately yields a copy).
import moment from "moment/min/moment-with-locales";

import App from "../src/App.vue";
import { ui } from "../src/store";
import { TFile, TFolder } from "./obsidian-stub";

const params = new URLSearchParams(location.search);
const format = params.get("format") ?? "YYYY-MM-DD";

(window as any).moment = moment;
moment.locale(params.get("locale") ?? "zh-cn");

const root = new TFolder();
root.path = "/";

const daily = new TFolder();
daily.path = "Daily";
daily.name = "Daily";

const folders = new Map<string, TFolder>([
  ["/", root],
  ["Daily", daily],
]);

const files = new Map<string, TFile>();

function addFile(path: string, words: number): void {
  const content = words > 0 ? "# " + path + "\\n\\n" + "word ".repeat(words) : "";
  const file = new TFile(path, content);
  file.parent = daily;
  files.set(path, file);
}

function addSample(date: string, words: number): void {
  addFile("Daily/" + moment(date, "YYYY-MM-DD").format(format) + ".md", words);
}

addSample("2026-10-01", 400);
addSample("2026-10-08", 120);
addSample("2026-12-03", 700);
addSample("2026-12-10", 320);
addSample("2026-12-24", 120);

const app = {
  internalPlugins: {
    getPluginById: (id: string) =>
      id === "daily-notes"
        ? {
            enabled: true,
            instance: { options: { folder: "Daily", format } },
          }
        : null,
  },
  vault: {
    getFileByPath: (path: string) => files.get(path) ?? null,
    getFolderByPath: (path: string) => folders.get(path) ?? null,
    createFolder: async (path: string) => {
      const folder = new TFolder();
      folder.path = path;
      folder.name = path.split("/").pop()!;
      folders.set(path, folder);
      return folder;
    },
    // Mirrors the real vault: creating into a missing folder must fail.
    create: async (path: string, content: string) => {
      const dir = path.slice(0, path.lastIndexOf("/"));
      if (dir && !folders.has(dir)) throw new Error("Folder does not exist: " + dir);
      if (files.has(path)) throw new Error("File already exists: " + path);
      const file = new TFile(path, content);
      files.set(path, file);
      return file;
    },
    cachedRead: async (file: TFile) => file.content,
    on: () => ({}),
  },
  workspace: {
    getLeaf: () => ({ openFile: async () => undefined }),
    getLeavesOfType: () => [],
    getActiveFile: () => null,
    getActiveViewOfType: () => null,
    revealLeaf: async () => undefined,
    on: () => ({}),
  },
};

ui.settings = {
  weekStart: (params.get("weekStart") as any) ?? "monday",
  wordsPerDot: 200,
  confirmBeforeCreate: false,
  showWeekNumbers: params.get("weeknum") === "1",
  showLunar: params.get("lunar") !== "0",
  showHolidays: params.get("holiday") !== "0",
  autoFetchHolidays: false,
};
ui.activePath = params.get("active") ?? "Daily/2026-12-10.md";
if (params.get("month")) ui.revealedMonth = moment(params.get("month")!, "YYYY-MM");

createApp(App, { app }).mount("#app");

if (params.get("picker")) {
  setTimeout(() => {
    (document.querySelector(".cl-title") as HTMLElement | null)?.click();
  }, 80);
}

// ?click=2026-12-05 exercises the create/open path.
const clickTarget = params.get("click");
if (clickTarget) {
  setTimeout(() => {
    const cell = document.querySelector('[title^="' + clickTarget + '"]');
    (cell as HTMLElement | null)?.click();
  }, 120);
}
`;

mkdirSync(previewDir, { recursive: true });
writeFileSync(resolve(previewDir, "index.html"), INDEX_HTML);
writeFileSync(resolve(previewDir, "obsidian-stub.ts"), OBSIDIAN_STUB);
writeFileSync(resolve(previewDir, "main.ts"), PREVIEW_MAIN);

const portFlag = process.argv.indexOf("--port");
const port = portFlag > -1 ? Number(process.argv[portFlag + 1]) : 5178;

const server = await createServer({
  configFile: false,
  root: previewDir,
  // Vue ships its dev build here; shim `process` so nothing throws in the browser.
  define: {
    "process.env.NODE_ENV": JSON.stringify("development"),
    "process.env": "{}",
  },
  resolve: {
    alias: { obsidian: resolve(previewDir, "obsidian-stub.ts") },
  },
  server: {
    port,
    open: false,
    fs: { allow: [repoRoot] },
  },
  plugins: [vue()],
});

await server.listen();
server.printUrls();
console.log(
  "  try: http://localhost:" +
    server.config.server.port +
    "/?month=2026-10  |  ?month=2026-12&picker=1  |  ?weeknum=1\n"
);
