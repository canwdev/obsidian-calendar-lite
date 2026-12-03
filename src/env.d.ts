/// <reference types="vite/client" />

declare global {
  interface Window {
    /** Injected by Obsidian at startup. */
    moment: typeof import("moment");
  }
}

export {};
