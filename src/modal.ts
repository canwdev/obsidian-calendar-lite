import { App, Modal, Setting } from "obsidian";

interface ConfirmOptions {
  title: string;
  text: string;
  cta: string;
  onAccept: () => void | Promise<void>;
}

class ConfirmModal extends Modal {
  constructor(app: App, private options: ConfirmOptions) {
    super(app);
  }

  onOpen(): void {
    const { title, text, cta, onAccept } = this.options;
    this.titleEl.setText(title);
    this.contentEl.createEl("p", { text });
    this.contentEl.createDiv("modal-button-container", (buttons) => {
      new Setting(buttons)
        .addButton((btn) => btn.setButtonText("Cancel").onClick(() => this.close()))
        .addButton((btn) =>
          btn
            .setButtonText(cta)
            .setCta()
            .onClick(async () => {
              this.close();
              await onAccept();
            })
        );
    });
  }

  onClose(): void {
    this.contentEl.empty();
  }
}

export function confirmWithModal(app: App, options: ConfirmOptions): void {
  new ConfirmModal(app, options).open();
}
