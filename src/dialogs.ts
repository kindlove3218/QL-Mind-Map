import { App, FuzzySuggestModal, Modal, Notice, TFile } from 'obsidian';

export function button(parent: HTMLElement, label: string, action: () => unknown, hint = label, cls = '') {
  // Obsidian uses aria-label for its tooltip. A title would also show a native one.
  const el = parent.createEl('button', { text: label, cls, attr: { 'aria-label': hint } });
  el.addEventListener('click', () => { Promise.resolve(action()).catch(reportError); });
  return el;
}
export function reportError(error: unknown) { console.error('[QL Mind Map]', error); new Notice('QL Mind Map：' + (error instanceof Error ? error.message : String(error)), 8000); }

export class EditModal extends Modal {
  constructor(app: App, private heading: string, private value: string, private multiline: boolean, private done: (value: string) => unknown) { super(app); }
  onOpen() {
    this.titleEl.setText(this.heading);
    this.contentEl.addClass('qlm-modal');
    const input = this.multiline ? this.contentEl.createEl('textarea', { cls: 'qlm-edit-detail' }) : this.contentEl.createEl('input', { type: 'text' });
    input.value = this.value; input.setAttr('aria-label', this.heading);
    if (this.multiline) this.contentEl.createEl('p', { text: '支持 Markdown、[[笔记链接]] 和 ![[本地图片]]。⌘ Enter 保存。', cls: 'qlm-muted' });
    const actions = this.contentEl.createDiv('qlm-modal-actions');
    const save = () => {
      const result = this.done(input.value);
      if (result === false) return; // Keep the draft available for copying.
      this.close();
      Promise.resolve(result).catch(reportError);
    };
    button(actions, '取消', () => this.close()); button(actions, '保存', save, '保存', 'mod-cta');
    input.addEventListener('keydown', event => { const e = event as KeyboardEvent; if (e.key === 'Enter' && (!this.multiline || e.metaKey || e.ctrlKey) && !e.isComposing) { e.preventDefault(); save(); } });
    input.focus(); if (!this.multiline) input.select();
  }
}
export class ImagePreview extends Modal {
  constructor(app: App, private file: TFile) { super(app); }
  onOpen() {
    this.modalEl.addClass('qlm-image-modal'); this.titleEl.setText(this.file.basename);
    const controls = this.contentEl.createDiv('qlm-preview-controls');
    const frame = this.contentEl.createDiv('qlm-preview-frame');
    const img = frame.createEl('img', { attr: { src: this.app.vault.getResourcePath(this.file), alt: this.file.basename } });
    button(controls, '适应窗口', () => frame.removeClass('is-actual'));
    button(controls, '原始尺寸', () => frame.addClass('is-actual'));
    button(controls, '关闭', () => this.close());
    img.addEventListener('dblclick', () => frame.toggleClass('is-actual', !frame.hasClass('is-actual')));
  }
}

export class FilePicker extends FuzzySuggestModal<TFile> {
  constructor(app: App, private filter: (f: TFile) => boolean, private chosen: (f: TFile) => unknown) { super(app); this.setPlaceholder('搜索笔记或附件…'); }
  getItems() { return this.app.vault.getFiles().filter(this.filter); }
  getItemText(file: TFile) { return file.path; }
  onChooseItem(file: TFile) { Promise.resolve(this.chosen(file)).catch(reportError); }
}
