import { MarkdownView, TFile, WorkspaceLeaf } from "obsidian";
import type { App, PaneType } from "obsidian";

/** The leaf already showing `file`, if any. */
export function findLeafFor(app: App, file: TFile): WorkspaceLeaf | null {
  for (const leaf of app.workspace.getLeavesOfType("markdown")) {
    const view = leaf.view;
    if (view instanceof MarkdownView && view.file?.path === file.path) return leaf;
  }
  return null;
}

/**
 * Opens a note, reusing whatever already exists:
 * 1. an open tab for the same file — just focus it,
 * 2. the note currently being read — replace it,
 * 3. otherwise a new tab in the main area.
 * A modifier target (`target !== false`) always opens a new leaf as requested.
 */
export async function openNote(
  app: App,
  file: TFile,
  target: PaneType | boolean = false
): Promise<void> {
  const workspace = app.workspace;

  if (target === false) {
    const existing = findLeafFor(app, file);
    if (existing) {
      await workspace.revealLeaf(existing);
      return;
    }
  }

  const leaf =
    target !== false
      ? workspace.getLeaf(target)
      : (workspace.getActiveViewOfType(MarkdownView)?.leaf ?? workspace.getLeaf("tab"));

  await leaf.openFile(file, { active: true });
}
