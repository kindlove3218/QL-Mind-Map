import { App, FuzzySuggestModal, Modal, Notice, PluginSettingTab, Setting, TFolder, requireApiVersion } from 'obsidian';
import type MindMapPlugin from './main';
import { button } from './dialogs';
import { palettes } from './palettes';

function appearance(el: HTMLElement, plugin: MindMapPlugin) {
  el.addClass('qlm-appearance');
  new Setting(el).setName('画布与节点').setHeading();
  const update = async () => {
    await plugin.persist();
    plugin.refreshViews();
  };
  const addSlider = (setting: Setting, key: 'fontSize' | 'lineWidth', min: number, max: number, step: number, fallback: number) => {
    setting.addSlider(slider => {
      slider.setLimits(min, max, step).setValue(plugin.prefs[key] || fallback);
      // Obsidian 1.13 displays slider values inline. Older versions need a readout.
      if (!requireApiVersion('1.13.0')) {
        const input = slider.sliderEl;
        const value = setting.controlEl.createEl('output', { text: input.value });
        input.addEventListener('input', () => { value.value = input.value; });
      }
      slider.onChange(async value => { plugin.prefs[key] = value; await update(); });
    });
  };
  const schemes = el.createDiv('qlm-palettes');
  for (const [id, scheme] of Object.entries(palettes)) {
    const card = schemes.createEl('button', { cls: 'qlm-palette-card', attr: { 'aria-pressed': String((plugin.prefs.palette || 'theme') === id) } });
    card.createSpan({ text: scheme.name });
    const dots = card.createSpan('qlm-palette-dots');
    for (const color of scheme.colors) dots.createSpan().setCssStyles({ backgroundColor: color });
    card.addEventListener('click', async () => { plugin.prefs.palette = id; await update(); el.empty(); appearance(el, plugin); });
  }
  el.createEl('p', { cls: 'setting-item-description', text: '配色按层级应用于所有导图：同层节点同色，不同层级依次区分。自定义节点颜色、节点背景及连线颜色设置优先。' });
  new Setting(el).setName('画布主题').setDesc('跟随主题时，背景与文字会随 Obsidian 的明暗模式和主题自动变化。').addDropdown(d => d.addOptions({ auto: '跟随 Obsidian 主题', paper: '纸白', warm: '暖纸', dark: '深色' }).setValue(plugin.prefs.theme).onChange(async v => { plugin.prefs.theme = v; await update(); }));
  for (const [key, label, fallback] of [['background', '画布背景', '#ffffff'], ['surface', '节点背景', '#f5f5f6'], ['ink', '文字颜色', '#30343b']] as const) {
    new Setting(el).setName(label).setDesc(plugin.prefs[key] ? '已使用自定义颜色' : '使用所选主题的颜色').addColorPicker(c => c.setValue(plugin.prefs[key] || fallback).onChange(async v => { plugin.prefs[key] = v; await update(); })).addButton(b => b.setButtonText('恢复主题').onClick(async () => { delete plugin.prefs[key]; await update(); el.empty(); appearance(el, plugin); }));
  }
  new Setting(el).setName('松手后平滑整理').setDesc('拖动时其他节点保持原位，松手后自动整理重叠并舒展分支。此开关控制整理动画。').addToggle(t => t.setValue(plugin.prefs.smoothMotion !== false).onChange(async value => { plugin.prefs.smoothMotion = value; await update(); }));
  new Setting(el).setName('节点快捷工具条').setDesc('在选中节点旁显示子节点、待办、备注、关系线和样式；编辑和拖动时隐藏。').addDropdown(d=>d.addOptions({select:'选中时显示',repeat:'再次点击节点时显示',off:'关闭'}).setValue(plugin.prefs.nodeTools || 'select').onChange(async value=>{plugin.prefs.nodeTools=value;await update();}));
  new Setting(el).setName('待办进度条').setDesc('显示母节点的汇总进度条；关闭后仍显示完成数量。').addToggle(t => t.setValue(plugin.prefs.taskProgressBar !== false).onChange(async value => { plugin.prefs.taskProgressBar=value; await update(); }));
  addSlider(new Setting(el).setName('节点字号'), 'fontSize', 11, 24, 1, 13);
  new Setting(el).setName('连接线').setHeading();
  new Setting(el).setName('连线颜色模式').setDesc('自动反差会随实际画布背景更新；反色在灰色背景上会自动增强对比。').addDropdown(d => d.addOptions({ auto: '自动反差（推荐）', inverse: '背景反色', custom: '自定义颜色' }).setValue(plugin.prefs.lineMode || 'auto').onChange(async value => { plugin.prefs.lineMode = value; await update(); }));
  new Setting(el).setName('自定义连线颜色').setDesc('选择颜色后切换为自定义模式。').addColorPicker(c => c.setValue(plugin.prefs.lineColor || '#9aa8bd').onChange(async value => { plugin.prefs.lineColor = value; plugin.prefs.lineMode = 'custom'; await update(); }));
  addSlider(new Setting(el).setName('连线粗细').setDesc('缩放画布时保持屏幕上的线条粗细。'), 'lineWidth', 1, 5, .5, 2);
  new Setting(el).setName('连线形状').addDropdown(d => d.addOptions({ curve: '平滑曲线', straight: '直线', elbow: '折线' }).setValue(plugin.prefs.lineShape || 'curve').onChange(async value => { plugin.prefs.lineShape = value; await update(); }));
  new Setting(el).setName('线型').addDropdown(d => d.addOptions({ solid: '实线', dash: '虚线', dot: '点线' }).setValue(plugin.prefs.linePattern || 'solid').onChange(async value => { plugin.prefs.linePattern = value; await update(); }));
  new Setting(el).setName('重置样式').addButton(b => b.setButtonText('全部跟随主题').onClick(async () => { plugin.prefs.theme = 'auto'; delete plugin.prefs.palette; delete plugin.prefs.background; delete plugin.prefs.surface; delete plugin.prefs.ink; delete plugin.prefs.fontSize; delete plugin.prefs.lineMode; delete plugin.prefs.lineColor; delete plugin.prefs.lineWidth; delete plugin.prefs.lineShape; delete plugin.prefs.linePattern; await update(); el.empty(); appearance(el, plugin); }));
}
export class AppearanceModal extends Modal {
  constructor(app: App, private plugin: MindMapPlugin) { super(app); }
  onOpen() { this.modalEl.addClass('qlm-appearance-modal'); this.titleEl.setText('导图格式与样式'); appearance(this.contentEl.createDiv(), this.plugin); button(this.contentEl, '关闭', () => this.close()); }
}
class FolderPicker extends FuzzySuggestModal<TFolder> {
  constructor(app: App, private chosen: (path: string) => unknown) { super(app); this.setPlaceholder('搜索默认保存文件夹…'); }
  getItems() { return this.app.vault.getAllLoadedFiles().filter((f): f is TFolder => f instanceof TFolder); }
  getItemText(folder: TFolder) { return folder.isRoot() ? '仓库根目录' : folder.path; }
  onChooseItem(folder: TFolder) { this.chosen(folder.isRoot() ? '' : folder.path); }
}
function showArchived(plugin: MindMapPlugin) {
  const modal = new Modal(plugin.app);
  modal.titleEl.setText('已移除导图的记录');
  const items = plugin.prefs.archived || [];
  if (!items.length) modal.contentEl.createEl('p', { text: '没有已移除的记录。' });
  for (const item of [...items].reverse()) {
    const row = modal.contentEl.createDiv('qlm-history-row');
    row.createSpan({ text: item.path + ' · ' + new Date(item.removedAt).toLocaleString() });
    if (item.snapshots.length) {
      button(row, '查看快照', () => {
        const list = new Modal(plugin.app);
        list.titleEl.setText(item.path);
        for (const snapshot of [...item.snapshots].reverse()) {
          const entry = list.contentEl.createDiv('qlm-history-row');
          entry.createSpan({ text: new Date(snapshot.time).toLocaleString() + ' · ' + snapshot.label });
          button(entry, '预览', () => {
            const view = new Modal(plugin.app);
            view.contentEl.createEl('pre', { text: snapshot.text, cls: 'qlm-snapshot-preview' });
            view.open();
          });
          button(entry, '另存为新导图', async () => {
            await plugin.ensureFolder(plugin.prefs.folder);
            const title = item.path.split('/').pop()!.replace(/\.md$/i, '');
            const path = plugin.uniquePath(plugin.prefs.folder, title + ' - 找回');
            const copy = await plugin.app.vault.create(path, snapshot.text);
            if (item.prefs) plugin.prefs.files[copy.path] = structuredClone(item.prefs);
            plugin.prefs.history[copy.path] = structuredClone(item.snapshots);
            await plugin.persist();
            new Notice('已另存为 ' + copy.path);
          });
        }
        list.open();
      });
    }
    button(row, '移除记录', () => {
      const confirm = new Modal(plugin.app);
      confirm.titleEl.setText('永久移除此记录和所有快照？');
      confirm.contentEl.createEl('p', { text: item.path + ' · 不会修改 Markdown 文件。' });
      button(confirm.contentEl, '取消', () => confirm.close());
      button(confirm.contentEl, '确认移除', async () => {
        const index = items.indexOf(item);
        if (index === -1) return;
        items.splice(index, 1);
        try { await plugin.persist(); } catch (error) { items.splice(index, 0, item); throw error; }
        confirm.close(); modal.close(); showArchived(plugin);
      }, '永久移除', 'mod-warning');
      confirm.open();
    });
  }
  modal.open();
}

export class MindMapSettings extends PluginSettingTab {
  constructor(app: App, private plugin: MindMapPlugin) { super(app, plugin); }
  display() {
    const { containerEl: el } = this; el.empty();
    el.createEl('p', { text: '用思维导图整理想法、规划项目与安排生活。支持自由拖动、待办进度、跨分支关系线，以及备注、图片和笔记双链；提供专注视图与多种配色。内容保存在本地 Markdown 文件中，随时可以回到笔记继续编辑。' });
    new Setting(el).setName('文件与打开方式').setHeading();
    new Setting(el).setName('默认保存文件夹').setDesc('新建脑图保存在此文件夹。可选择已有文件夹，或输入新路径；留空保存到仓库根目录。').addText(t => t.setPlaceholder('例如：笔记/思维导图').setValue(this.plugin.prefs.folder).onChange(async value => { this.plugin.prefs.folder = value.trim().replace(/^\/+|\/+$/g, ''); await this.plugin.persist(); })).addButton(b => b.setButtonText('选择文件夹').onClick(() => new FolderPicker(this.app, async path => { this.plugin.prefs.folder = path; await this.plugin.persist(); this.display(); }).open()));
    new Setting(el).setName('自动打开 QL 导图').setDesc('只识别 ql-mindmap: true 的笔记。').addToggle(t => t.setValue(this.plugin.prefs.autoOpen).onChange(async value => { this.plugin.prefs.autoOpen = value; await this.plugin.persist(); }));
    new Setting(el).setName('已移除导图的记录').setDesc('查看、另存或清理删除导图后保留的历史记录。')
      .addButton(b => b.setButtonText('管理记录').onClick(() => showArchived(this.plugin)));
    appearance(el.createDiv(), this.plugin);
    el.createEl('p', { cls: 'setting-item-description', text: '第一次使用？打开导图右上角“⋯ → 操作说明”，可按功能查看和搜索。当前版本：' + this.plugin.manifest.version });
  }
}
