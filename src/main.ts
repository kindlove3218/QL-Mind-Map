import { SaveCoordinator } from './save-coordinator';
import { markers, Marker, TaskFilter, nodeMarker, filterTree } from './filters';
import { layoutTree, LayoutTree } from './layout';
import { helpSections } from './help';
import { relationRoute } from './relation-route';
import { separateOverlaps, previewAvoidance, settleAroundBranch } from './collisions';
import { palettes, readableColor } from './palettes';
import { edgePan, contentBounds } from './viewport';
import { taskProgress, TaskProgress, applyTaskAction, TaskAction } from './tasks';
import { App, Component, FileView, FuzzySuggestModal, MarkdownRenderer, Menu, Modal, type Modifier, Notice, Plugin, PluginSettingTab, Scope, Setting, TFile, TFolder, WorkspaceLeaf, normalizePath, requireApiVersion } from 'obsidian';
import { MapDocument, MapNode, Relation, uid, allNodes, duplicateNode, importMarkdown, isOwnMap, locate, moveNode, node, parse, pathTo, serialize, template } from './model';
import { deleteSelection, intersects } from './selection';
import { lineColor, edgePath, rgb, contrast } from './lines';
import { DropBox, DropIntent, resolveDrop, resolveFreeDrop } from './drag';

const VIEW = 'ql-mindmap-view';
type Snapshot = { time: number; label: string; text: string };
type ViewState = { zoom: number; pan: {x:number;y:number}; collapsed: string[]; query: string; outline: boolean; taskFilter: TaskFilter; markerFilter: Marker | '';  foldOffsets: Record<string,number> };
type FilePrefs = { viewport?: ViewState; foldOffsets?: Record<string, number>; widths?: Record<string, number>; freeLayout?: boolean; positions?: Record<string, { x: number; y: number }>; collapsed?: string[]; focus?: string; bookmarks?: { id: string; label: string }[] };
interface Preferences { nodeTools?: string; taskProgressBar?: boolean; smoothMotion?: boolean; palette?: string; lineMode?: string; lineColor?: string; lineWidth?: number; lineShape?: string; linePattern?: string; background?: string; surface?: string; ink?: string; fontSize?: number; theme: string; folder: string; autoOpen: boolean; files: Record<string, FilePrefs>; history: Record<string, Snapshot[]> }
const DEFAULTS: Preferences = { theme: 'auto', folder: 'QL-MindMaps', autoOpen: true, files: {}, history: {} };

function button(parent: HTMLElement, label: string, action: () => unknown, title = label, cls = '') {
  const el = parent.createEl('button', { text: label, cls, attr: { 'aria-label': title, title } });
  el.addEventListener('click', () => { Promise.resolve(action()).catch(reportError); });
  return el;
}
function reportError(error: unknown) { console.error('[QL Mind Map]', error); new Notice('QL Mind Map：' + (error instanceof Error ? error.message : String(error)), 8000); }

function setPosition(el: HTMLElement, x: number, y: number) {
  el.setCssStyles({ left: x + 'px', top: y + 'px' });
}

class EditModal extends Modal {
  constructor(app: App, private heading: string, private value: string, private multiline: boolean, private done: (value: string) => unknown) { super(app); }
  onOpen() {
    this.titleEl.setText(this.heading);
    this.contentEl.addClass('qlm-modal');
    const input = this.multiline ? this.contentEl.createEl('textarea', { cls: 'qlm-edit-detail' }) : this.contentEl.createEl('input', { type: 'text' });
    input.value = this.value; input.setAttr('aria-label', this.heading);
    if (this.multiline) this.contentEl.createEl('p', { text: '支持 Markdown、[[笔记链接]] 和 ![[本地图片]]。⌘ Enter 保存。', cls: 'qlm-muted' });
    const actions = this.contentEl.createDiv('qlm-modal-actions');
    const save = () => { const value = input.value; this.close(); Promise.resolve(this.done(value)).catch(reportError); };
    button(actions, '取消', () => this.close()); button(actions, '保存', save, '保存', 'mod-cta');
    input.addEventListener('keydown', event => { const e = event as KeyboardEvent; if (e.key === 'Enter' && (!this.multiline || e.metaKey || e.ctrlKey) && !e.isComposing) { e.preventDefault(); save(); } });
    input.focus(); if (!this.multiline) input.select();
  }
}
class ImagePreview extends Modal {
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
function appearance(el: HTMLElement, plugin: MindMapPlugin) {
  el.addClass('qlm-appearance');
  new Setting(el).setName('画布与节点').setHeading();
  const update = async () => {
    await plugin.persist();
    for (const leaf of plugin.app.workspace.getLeavesOfType(VIEW)) {
      if (leaf.view instanceof MindMapView) leaf.view.render();
    }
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
class AppearanceModal extends Modal {
  constructor(app: App, private plugin: MindMapPlugin) { super(app); }
  onOpen() { this.modalEl.addClass('qlm-appearance-modal'); this.titleEl.setText('导图格式与样式'); appearance(this.contentEl.createDiv(), this.plugin); button(this.contentEl, '关闭', () => this.close()); }
}
class FolderPicker extends FuzzySuggestModal<TFolder> {
  constructor(app: App, private chosen: (path: string) => unknown) { super(app); this.setPlaceholder('搜索默认保存文件夹…'); }
  getItems() { return this.app.vault.getAllLoadedFiles().filter((f): f is TFolder => f instanceof TFolder); }
  getItemText(folder: TFolder) { return folder.isRoot() ? '仓库根目录' : folder.path; }
  onChooseItem(folder: TFolder) { this.chosen(folder.isRoot() ? '' : folder.path); }
}
class FilePicker extends FuzzySuggestModal<TFile> {
  constructor(app: App, private filter: (f: TFile) => boolean, private chosen: (f: TFile) => unknown) { super(app); this.setPlaceholder('搜索笔记或附件…'); }
  getItems() { return this.app.vault.getFiles().filter(this.filter); }
  getItemText(file: TFile) { return file.path; }
  onChooseItem(file: TFile) { Promise.resolve(this.chosen(file)).catch(reportError); }
}

export default class MindMapPlugin extends Plugin {
  prefs: Preferences = structuredClone(DEFAULTS);
  private settingsQueue: Promise<unknown> = Promise.resolve();
  private opening = new WeakSet<WorkspaceLeaf>();
  sourceLeaves = new WeakSet<WorkspaceLeaf>();
  private immersiveTimer?: number;
  private immersive?: { owner: WorkspaceLeaf; leftCollapsed: boolean; rightCollapsed: boolean };
  isImmersive(leaf: WorkspaceLeaf) { return this.immersive?.owner === leaf; }
  toggleImmersive(leaf: WorkspaceLeaf) {
    if (this.isImmersive(leaf)) { this.exitImmersive(); return; }
    this.enterImmersive(leaf);
  }
  enterImmersive(leaf: WorkspaceLeaf) {
    if (this.isImmersive(leaf) || this.app.workspace.getActiveViewOfType(MindMapView)?.leaf !== leaf) return;
    this.exitImmersive();
    const { leftSplit, rightSplit } = this.app.workspace;
    this.immersive = { owner: leaf, leftCollapsed: leftSplit.collapsed, rightCollapsed: rightSplit.collapsed };
    leftSplit.collapse(); rightSplit.collapse(); this.refreshImmersiveButtons();
  }
  exitImmersive(owner?: WorkspaceLeaf) {
    if (this.immersiveTimer !== undefined) { window.clearTimeout(this.immersiveTimer); this.immersiveTimer = undefined; }
    const state = this.immersive; if (!state || (owner && owner !== state.owner)) return;
    this.immersive = undefined;
    const { leftSplit, rightSplit } = this.app.workspace;
    state.leftCollapsed ? leftSplit.collapse() : leftSplit.expand();
    state.rightCollapsed ? rightSplit.collapse() : rightSplit.expand();
    this.refreshImmersiveButtons();
  }
  private refreshImmersiveButtons() {
    this.app.workspace.getLeavesOfType(VIEW).forEach(leaf => {
      if (!(leaf.view instanceof MindMapView)) return;
      const el = leaf.view.contentEl.querySelector<HTMLElement>('.qlm-immersive-toggle');
      const active = this.isImmersive(leaf);
      if (el) { el.setText(active ? '退出全屏' : '全屏'); el.toggleClass('is-active', active); el.setAttr('aria-pressed', String(active)); el.setAttr('aria-label', active ? '退出沉浸模式，恢复边栏' : '沉浸模式，隐藏左右边栏'); }
    });
  }
  async onload() {
    this.prefs = { ...structuredClone(DEFAULTS), ...(await this.loadData()) };
    this.registerView(VIEW, leaf => new MindMapView(leaf, this));
    this.registerObsidianProtocolHandler('ql-mindmap', async params => {
      if (params.vault && params.vault !== this.app.vault.getName()) return;
      const file = this.app.vault.getAbstractFileByPath(params.file || '');
      if (!(file instanceof TFile) || !isOwnMap(await this.app.vault.read(file))) return;
      const view = await this.openMap(file);
      if (params.node) view.focusNode(params.node);
    });
    this.addRibbonIcon('git-branch', '新建导图（QL Mind Map）', () => this.createMap().catch(reportError));
    this.addCommand({ id: 'new-map', name: '新建思维导图', callback: () => this.createMap().catch(reportError) });
    this.addCommand({ id: 'import-map', name: '从当前笔记 / 28 Notes 导入副本', callback: () => {
      const file = this.app.workspace.getActiveFile();
      if (file?.extension === 'md') this.importFile(file).catch(reportError);
      else new FilePicker(this.app, f => f.extension === 'md', f => this.importFile(f)).open();
    } });
    this.addCommand({ id: 'choose-import', name: '选择 Markdown 笔记导入副本', callback: () => new FilePicker(this.app, f => f.extension === 'md', f => this.importFile(f)).open() });
    this.addCommand({ id: 'open-map', name: '打开当前 QL 导图', callback: async () => {
      const file = this.app.workspace.getActiveFile();
      if (!file) return;
      if (isOwnMap(await this.app.vault.read(file))) await this.openMap(file);
      else await this.importFile(file);
    } });
    this.addSettingTab(new MindMapSettings(this.app, this));
    this.registerEvent(this.app.workspace.on('file-menu', (menu, file) => {
      if (!(file instanceof TFile) || file.extension !== 'md') return;
      menu.addItem(i => i.setTitle('QL Mind Map：导入副本').setIcon('git-branch').onClick(() => this.importFile(file).catch(reportError)));
    }));
    this.registerEvent(this.app.workspace.on('file-open', () => this.autoOpenMaps()));
    let lastActive = this.app.workspace.getActiveViewOfType(MindMapView)?.leaf ?? null;
    this.registerEvent(this.app.workspace.on('active-leaf-change', leaf => {
      if (this.immersive && leaf !== this.immersive.owner) this.exitImmersive();
      if (leaf && leaf !== lastActive) {
        // Wait for activation to settle; timers also run when the window is not painting.
        if (this.immersiveTimer !== undefined) window.clearTimeout(this.immersiveTimer);
        this.immersiveTimer = window.setTimeout(() => { this.immersiveTimer = undefined; this.enterImmersive(leaf); }, 0);
      }
      lastActive = leaf; this.autoOpenMaps();
    }));
    this.app.workspace.onLayoutReady(() => {
      this.autoOpenMaps();
      const view = this.app.workspace.getActiveViewOfType(MindMapView);
      if (view) this.enterImmersive(view.leaf);
    });
    this.registerEvent(this.app.vault.on('rename', (file, oldPath) => {
      if (this.prefs.files[oldPath]) { this.prefs.files[file.path] = this.prefs.files[oldPath]; delete this.prefs.files[oldPath]; }
      if (this.prefs.history[oldPath]) { this.prefs.history[file.path] = this.prefs.history[oldPath]; delete this.prefs.history[oldPath]; }
      void this.persist();
    }));
  }
  private autoOpenMaps() {
    for (const leaf of [...this.app.workspace.getLeavesOfType('markdown'), ...this.app.workspace.getLeavesOfType(VIEW)]) {
      const file = (leaf.view as FileView).file;
      if (!file || this.opening.has(leaf)) continue;
      this.opening.add(leaf);
      this.app.vault.cachedRead(file).then(async text => {
        if ((leaf.view as FileView).file?.path !== file.path) return;
        const type = leaf.view.getViewType();
        if (type === VIEW && !isOwnMap(text)) {
          this.exitImmersive(leaf);
          await leaf.setViewState({ type: 'markdown', state: { file: file.path } });
        } else if (type === 'markdown' && this.prefs.autoOpen && !this.sourceLeaves.has(leaf) && isOwnMap(text)) {
          // Keep background leaves in the background when restoring a workspace.
          await leaf.setViewState({ type: VIEW, state: { file: file.path } });
        }
      }).catch(reportError).finally(() => this.opening.delete(leaf));
    }
  }
  onunload() {
    this.exitImmersive();
    this.app.workspace.getLeavesOfType(VIEW).forEach(leaf => {
      const file = (leaf.view as MindMapView).file;
      if (file) void leaf.setViewState({ type: 'markdown', state: { file: file.path } });
    });
  }
  persist() { this.settingsQueue = this.settingsQueue.catch(() => {}).then(() => this.saveData(this.prefs)); return this.settingsQueue; }
  async ensureFolder(folder: string) {
    if (!folder) return;
    const parts = normalizePath(folder).split('/');
    let path = '';
    for (const part of parts) { path = path ? path + '/' + part : part; if (!this.app.vault.getAbstractFileByPath(path)) await this.app.vault.createFolder(path); }
  }
  uniquePath(folder: string, basename: string, extension = 'md') {
    const safe = basename.replace(/[\\/:*?"<>|#^\[\]]/g, '-').trim() || '未命名导图';
    let path = normalizePath(`${folder ? folder + '/' : ''}${safe}.${extension}`), i = 2;
    while (this.app.vault.getAbstractFileByPath(path)) path = normalizePath(`${folder ? folder + '/' : ''}${safe} ${i++}.${extension}`);
    return path;
  }
  async createMap() {
    await this.ensureFolder(this.prefs.folder);
    const file = await this.app.vault.create(this.uniquePath(this.prefs.folder, '未命名导图'), template(''));
    const view = await this.openMap(file);
    view.edit();
  }
  async importFile(file: TFile) {
    const original = await this.app.vault.read(file);
    const doc = importMarkdown(original, file.basename);
    const copy = await this.app.vault.create(this.uniquePath(file.parent?.path || '', file.basename + ' - QL副本'), serialize(doc));
    await this.openMap(copy);
    new Notice('已创建 QL 导图副本：' + copy.basename);
  }
  async openMap(file: TFile, leaf?: WorkspaceLeaf) {
    const target = leaf || this.app.workspace.getLeaf(false);
    this.sourceLeaves.delete(target);
    await target.setViewState({ type: VIEW, state: { file: file.path }, active: true });
    // Deferred views and the asynchronous revealLeaf signature arrived in 1.7.2.
    if (requireApiVersion('1.7.2')) {
      await this.app.workspace.revealLeaf(target);
    } else {
      this.app.workspace.setActiveLeaf(target, { focus: true });
    }
    if (!(target.view instanceof MindMapView)) throw new Error('导图视图未能加载。');
    this.enterImmersive(target);
    target.view.contentEl.focus({ preventScroll: true });
    return target.view;
  }
  async snapshot(path: string, text: string, label: string) {
    const list = this.prefs.history[path] ||= [];
    if (list.at(-1)?.text === text) return;
    list.push({ time: Date.now(), text, label });
    if (list.length > 30) list.splice(0, list.length - 30);
    await this.persist();
  }
}

class MindMapSettings extends PluginSettingTab {
  constructor(app: App, private plugin: MindMapPlugin) { super(app, plugin); }
  display() {
    const { containerEl: el } = this; el.empty();
    el.createEl('p', { text: '用思维导图整理想法、规划项目与安排生活。支持自由拖动、待办进度、跨分支关系线，以及备注、图片和笔记双链；提供专注视图与多种配色。内容保存在本地 Markdown 文件中，随时可以回到笔记继续编辑。' });
    new Setting(el).setName('文件与打开方式').setHeading();
    new Setting(el).setName('默认保存文件夹').setDesc('新建脑图保存在此文件夹。可选择已有文件夹，或输入新路径；留空保存到仓库根目录。').addText(t => t.setPlaceholder('例如：笔记/思维导图').setValue(this.plugin.prefs.folder).onChange(async value => { this.plugin.prefs.folder = value.trim().replace(/^\/+|\/+$/g, ''); await this.plugin.persist(); })).addButton(b => b.setButtonText('选择文件夹').onClick(() => new FolderPicker(this.app, async path => { this.plugin.prefs.folder = path; await this.plugin.persist(); this.display(); }).open()));
    new Setting(el).setName('自动打开 QL 导图').setDesc('只识别 ql-mindmap: true 的笔记。').addToggle(t => t.setValue(this.plugin.prefs.autoOpen).onChange(async value => { this.plugin.prefs.autoOpen = value; await this.plugin.persist(); }));
    appearance(el.createDiv(), this.plugin);
    el.createEl('p', { cls: 'setting-item-description', text: '第一次使用？打开导图右上角“⋯ → 操作说明”，可按功能查看和搜索。当前版本：' + this.plugin.manifest.version });
  }
}

class MindMapView extends FileView {
  doc: MapDocument = parse('');
  private selection = new Set<string>();
  private widths: Record<string, number> = {};
  private cancelResize?: () => void;
  private freeLayout = false;
  private foldOffsets: Record<string, number> = {};
  private positions: Record<string, { x: number; y: number }> = {};
  private spotlight = false;
  private spotlightView?: { pan: { x: number; y: number }; zoom: number };
  selected = ''; collapsed = new Set<string>(); taskFilter: TaskFilter = 'all'; markerFilter: Marker | '' = ''; outline = false;
  query = ''; zoom = 1; pan = { x: 0, y: 0 }; private size = { w: 900, h: 600 };
  private loadedBase = '';
  private get base() { return this.saver?.base ?? this.loadedBase; }
  private set base(value: string) { this.loadedBase = value; if (this.saver) this.saver.base = value; }
  private undoStack: string[] = []; private redoStack: string[] = [];
  private quickToolsId = '';
  private quickLastClick = '';
  private viewHistory: ViewState[] = [];
  private viewSaveTimer?: number;
  private progress = new Map<string, TaskProgress>();
  private relationSource = '';
  private selectedRelation = '';
  private relationPointer?: {x:number;y:number};
  private relationLayer?: SVGSVGElement;
  private relationLabels?: HTMLElement;
  private saver?: SaveCoordinator;
  private get saveQueue() { return this.saver?.settled || Promise.resolve(); }
  private get pending() { return this.saver?.pending || false; }
  private get conflict() { return this.saver?.blocked || false; }
  private toolbar!: HTMLElement; private canvas!: HTMLElement; private world!: HTMLElement; private status!: HTMLElement; private crumb!: HTMLElement;
  private renderComponent = new Component(); private observer?: ResizeObserver; private recoveryPath = '';
  private clipboard: MapNode | null = null; private readonlyMode = false;
  private cancelDrag?: () => void;
  private finishLayoutAnimation?: () => void;
  private restoreEditLayout?: () => void;
  private suppressCanvasDoubleClickUntil = 0;
  private dropAnimation?: Map<string, { x: number; y: number }>;
  private suppressClickUntil = 0;
  private spaceHeld = false;
  private parentEvents = new WeakSet<KeyboardEvent>();
  private inlineEditor?: { id: string; input: HTMLTextAreaElement; title: HTMLElement; node: HTMLElement; original: string };
  constructor(leaf: WorkspaceLeaf, public plugin: MindMapPlugin) {
    super(leaf);
    this.scope = new Scope(this.app.scope);
    this.scope.register(['Ctrl', 'Shift'], 'Enter', event => { if (this.parentKey(event)) return false; });
    this.scope.register(['Shift'], 'Enter', event => { if (this.parentKey(event)) return false; });
    // The 1.5.7 types allow a wildcard key but require an explicit modifier list.
    const combinations: Modifier[][] = [[]];
    for (const modifier of ['Ctrl', 'Meta', 'Alt', 'Shift'] as const) {
      combinations.push(...combinations.map(keys => [...keys, modifier]));
    }
    const handleKey = (event: KeyboardEvent) => { this.keydown(event); if (event.defaultPrevented) return false; };
    for (const keys of combinations) this.scope.register(keys, null, handleKey);
  }
  getViewType() { return VIEW; }
  getDisplayText() { return this.file?.basename || 'QL Mind Map'; }
  getIcon() { return 'git-branch'; }
  // Let Obsidian open newly chosen files in their native view first.
  // autoOpenMaps switches only explicitly marked QL files back to this view.
  canAcceptExtension(_extension: string) { return false; }
  async onOpen() {
    this.contentEl.empty(); this.contentEl.addClass('qlm-view'); this.contentEl.tabIndex = 0;
    this.toolbar = this.contentEl.createDiv('qlm-toolbar');
    this.crumb = this.contentEl.createDiv('qlm-breadcrumb');
    this.canvas = this.contentEl.createDiv('qlm-canvas');
    this.canvas.setAttr('aria-label', '思维导图画布');
    this.registerDomEvent(this.canvas,'pointermove',(e:PointerEvent)=>{if(this.relationSource){this.relationPointer={x:e.clientX,y:e.clientY};this.paintRelationPreview();}});
    this.status = this.contentEl.createDiv('qlm-status');
    this.addChild(this.renderComponent);
    this.registerEvent(this.app.workspace.on('css-change', () => this.applyLineStyle()));
    const themeObserver = new MutationObserver(() => this.applyLineStyle());
    themeObserver.observe(this.contentEl.ownerDocument.body, { attributes: true, attributeFilter: ['class', 'style'] });
    this.register(() => themeObserver.disconnect());
    this.registerDomEvent(this.contentEl, 'keydown', e => { if (e.key === 'Enter' && e.shiftKey) this.parentKey(e); }, true);
    this.registerDomEvent(this.canvas, 'wheel', e => {
      e.preventDefault();
      if (e.ctrlKey || e.metaKey) this.zoomAt(this.zoom * Math.exp(-e.deltaY * .008), e.clientX, e.clientY);
      else { this.pan.x -= e.deltaX; this.pan.y -= e.deltaY; this.transform(); }
    }, { passive: false });
    this.registerDomEvent(this.contentEl.ownerDocument, 'keyup', e => { if (e.code === 'Space' || e.key === ' ') this.releaseSpace(); });
    this.registerDomEvent(this.contentEl.win, 'blur', () => this.releaseSpace());
    this.registerDomEvent(this.contentEl, 'focusout', e => { if (!this.contentEl.contains(e.relatedTarget as Node)) this.releaseSpace(); });
    this.registerDomEvent(this.canvas, 'pointerdown', e => this.pointerDown(e));
    this.registerDomEvent(this.canvas, 'dblclick', e => { if (Date.now() >= this.suppressCanvasDoubleClickUntil && !(e.target as Element).closest('.qlm-node,button,a,input,textarea,svg,.qlm-relation-labels')) this.fit(); });
    this.registerDomEvent(this.contentEl, 'paste', e => this.paste(e));
    this.registerDomEvent(this.contentEl, 'dragover', e => { if (e.dataTransfer?.types.includes('Files')) e.preventDefault(); });
    this.registerDomEvent(this.contentEl, 'drop', e => {
      if (!e.dataTransfer?.files.length) return;
      e.preventDefault(); const selected = this.selected;
      for (const f of Array.from(e.dataTransfer.files)) if (f.type.startsWith('image/')) this.attachImage(f, selected).catch(reportError);
    });
    this.registerEvent(this.app.vault.on('modify', file => {
      if (file !== this.file || this.pending || this.conflict || this.inlineEditor) return;
      this.app.vault.read(file as TFile).then(text => {
        if (file !== this.file || this.pending || this.conflict || this.inlineEditor || text === this.base) return;
        this.base = text; this.readonlyMode = !isOwnMap(text); this.doc = parse(text); this.undoStack = []; this.redoStack = [];
        this.selected = locate(this.doc, this.selected)?.node.id || this.doc.roots[0]?.id || '';
        this.render(); this.setStatus('已同步外部修改');
      }).catch(reportError);
    }));
    let lastWidth = 0, lastHeight = 0;
    this.observer = new ResizeObserver(() => {
      const width = this.canvas.clientWidth, height = this.canvas.clientHeight;
      if (!width || !height) { lastWidth = 0; lastHeight = 0; return; }
      if (width !== lastWidth || height !== lastHeight) {
        lastWidth = width; lastHeight = height;
        // Selection/status text can change the available height. Resizing the
        // viewport must not replace the user's zoom or interrupt a gesture.
        if (!this.inlineEditor && !this.cancelDrag) {
          this.renderMap();
          this.transform();
        }
      }
    }); this.observer.observe(this.canvas);
  }
  async onLoadFile(file: TFile) {
    this.viewHistory = []; this.relationSource = '';this.selectedRelation='';this.quickToolsId='';this.quickLastClick='';this.outline=false;this.zoom=1;this.pan={x:0,y:0};
    this.spotlight = false; this.spotlightView = undefined;
    this.selection.clear();
    await this.saveQueue;
    this.saver = undefined;
    this.base = await this.app.vault.read(file); this.doc = parse(this.base);
    this.saver = new SaveCoordinator(this.base, {
      snapshot: base => this.plugin.snapshot(file.path, base, '编辑前自动快照'),
      process: update => this.app.vault.process(file, update),
      status: state => { if (state === 'saving') this.setStatus('正在保存…'); else if (state === 'saved') this.setStatus('已保存 · ' + allNodes(this.doc).length + ' 个节点'); },
      recover: async (latest, error) => {
        try {
          const recovery = await this.app.vault.create(this.plugin.uniquePath(file.parent?.path || '', file.basename + ' - 恢复 ' + Date.now()), latest);
          this.recoveryPath = recovery.path;
          this.setStatus('保存冲突：你的修改已保留在恢复副本'); this.renderToolbar();
          new Notice('原文件有外部修改。已保留你的修改到：' + recovery.basename, 10000);
        } catch (recoveryError) { reportError(recoveryError); this.setStatus('保存失败，请从菜单导出 Markdown 保留修改'); }
        console.warn('[QL Mind Map] save interrupted', error);
      }
    });
    this.readonlyMode = !isOwnMap(this.base);
    this.undoStack = []; this.redoStack = []; this.recoveryPath = '';
    const prefs = this.plugin.prefs.files[file.path] || {};
    this.widths = { ...(prefs.widths || {}) };
    this.freeLayout = prefs.freeLayout || false; this.positions = structuredClone(prefs.positions || {}); this.foldOffsets = { ...prefs.foldOffsets };
    this.collapsed = new Set(prefs.collapsed || []); this.query = ''; this.taskFilter = 'all'; this.markerFilter = '';
    this.selected = this.doc.roots[0]?.id || '';
    if (prefs.viewport) this.restoreView(prefs.viewport);
    this.plugin.enterImmersive(this.leaf);
    this.render(); if (!prefs.viewport) this.fit();
  }
  async onUnloadFile() { this.clearViewTimer(); this.cancelRelation(); this.cancelResize?.(); this.cancelDrag?.(); this.finishLayoutAnimation?.(); this.plugin.exitImmersive(this.leaf); this.finishEdit(true); this.releaseSpace(); await this.saveQueue; await this.storeView(); }
  async onClose() { this.cancelRelation(); this.clearViewTimer(); this.cancelResize?.(); this.cancelDrag?.(); this.finishLayoutAnimation?.(); this.plugin.exitImmersive(this.leaf); this.finishEdit(true); this.releaseSpace(); await this.saveQueue; this.observer?.disconnect(); this.renderComponent.unload(); }
  private arrangeOverlaps(force = false, anchorId = '', dragPositions?: Map<string, { x: number; y: number }>) {
    if (!this.freeLayout || this.outline) return;
    const elements = Array.from(this.world.querySelectorAll<HTMLElement>('.qlm-node'));
    const before = dragPositions || new Map(elements.map(el => { const r=el.getBoundingClientRect(); return [el.dataset.nodeId!, { x:r.x,y:r.y }] as const; }));
    const boxes = elements.map(el => ({ id:el.dataset.nodeId!, x:parseFloat(el.style.left), y:parseFloat(el.style.top), w:el.offsetWidth+36, h:el.offsetHeight }));
    const anchor = boxes.find(box => box.id === anchorId);
    const anchorRoot = anchor ? pathTo(this.doc, anchorId)[0]?.id : undefined;
    const affected = new Set<string>();
    if (force) this.doc.roots.forEach(n => affected.add(n.id));
    for (let i=0;i<boxes.length;i++) for(let j=0;j<i;j++) {
      const a=boxes[i], b=boxes[j];
      if(a.x<b.x+b.w+18 && a.x+a.w+18>b.x && a.y<b.y+b.h+18 && a.y+a.h+18>b.y) {
        for(const box of [a,b]) { const root=pathTo(this.doc,box.id)[0]; if(root)affected.add(root.id); }
      }
    }
    // Relax the moved branch even when it has left the collision area. Its own
    // offset stays free; only descendant offsets from an earlier layout reset.
    const movedBranch = anchorId ? locate(this.doc, anchorId)?.node : undefined;
    if (movedBranch) for (const n of allNodes(movedBranch)) if (n.id !== anchorId) delete this.positions[n.id];
    if (!affected.size && !movedBranch && !force) return;
    // Restore a balanced tree inside affected groups, keeping each root's free placement.
    for(const root of this.doc.roots) if(affected.has(root.id) && root.id !== anchorRoot) for(const n of allNodes(root)) if(n.id!==root.id) delete this.positions[n.id];
    this.renderMap();
    if (anchor && movedBranch) {
      const current = Array.from(this.world.querySelectorAll<HTMLElement>('.qlm-node')).map(el => ({ id: el.dataset.nodeId!, parent: null, x: parseFloat(el.style.left), y: parseFloat(el.style.top), w: el.offsetWidth + 36, h: el.offsetHeight }));
      for (const [id, dy] of settleAroundBranch(this.doc.roots, current, anchorId)) {
        const old = this.positions[id] || { x: 0, y: 0 }; this.positions[id] = { x: old.x, y: old.y + dy };
      }
      this.dropAnimation = before; this.renderMap(); this.dropAnimation = undefined; return;
    }
    const groups = this.doc.roots.map(root => {
      const ids=new Set(allNodes(root).map(n=>n.id));
      const nodes=Array.from(this.world.querySelectorAll<HTMLElement>('.qlm-node')).filter(el=>ids.has(el.dataset.nodeId!));
      if(!nodes.length)return null;
      const left=Math.min(...nodes.map(el=>parseFloat(el.style.left))), top=Math.min(...nodes.map(el=>parseFloat(el.style.top)));
      const right=Math.max(...nodes.map(el=>parseFloat(el.style.left)+el.offsetWidth+36)), bottom=Math.max(...nodes.map(el=>parseFloat(el.style.top)+el.offsetHeight));
      return {id:root.id,parent:null,x:left,y:top,w:right-left,h:bottom-top};
    }).filter((box): box is NonNullable<typeof box> => !!box);
    // The just-dropped tree stays put; other complete trees yield to it.
    groups.sort((a,b) => (anchorRoot ? Number(b.id === anchorRoot) - Number(a.id === anchorRoot) : 0) || a.y - b.y);
    for(const [id,y] of separateOverlaps(groups,36)) {const old=this.positions[id] || {x:0,y:0};this.positions[id]={x:old.x,y:old.y+y};}
    this.dropAnimation=before; this.renderMap(); this.dropAnimation=undefined;
  }
  private captureView(): ViewState {
    return {zoom:this.zoom,pan:{...this.pan},collapsed:[...this.collapsed],query:this.query,outline:this.outline,taskFilter:this.taskFilter,markerFilter:this.markerFilter,foldOffsets:{...this.foldOffsets}};
  }
  private restoreView(s: ViewState) {
    if (Number.isFinite(s.zoom) && s.zoom > 0) this.zoom = Math.max(.15,Math.min(3,s.zoom));
    if (s.pan && Number.isFinite(s.pan.x) && Number.isFinite(s.pan.y)) this.pan = {...s.pan};
    this.collapsed = new Set(s.collapsed || []);
    this.query = s.query || ''; this.outline = !!s.outline; this.taskFilter = s.taskFilter || 'all'; this.markerFilter = s.markerFilter || ''; this.foldOffsets = {...s.foldOffsets};
  }
  private rememberView() {
    this.finishEdit(true); this.cancelDrag?.(); this.finishLayoutAnimation?.();
    const current = this.captureView();
    if (JSON.stringify(this.viewHistory.at(-1)) !== JSON.stringify(current)) this.viewHistory.push(current);
    if (this.viewHistory.length > 40) this.viewHistory.shift();
  }
  private backView() {
    this.finishEdit(true); this.cancelDrag?.(); this.finishLayoutAnimation?.();
    const previous = this.viewHistory.pop(); if (!previous) return;
    this.restoreView(previous); this.render(); void this.storeView();
  }
  private clearViewTimer() { if (this.viewSaveTimer) this.contentEl.win.clearTimeout(this.viewSaveTimer); this.viewSaveTimer = undefined; }
  private scheduleViewSave() {
    this.clearViewTimer();
    this.viewSaveTimer = this.contentEl.win.setTimeout(() => { this.viewSaveTimer = undefined; void this.storeView(); }, 350);
  }
  private renderTask(n: MapNode, el: HTMLElement) {
    const progress = this.progress.get(n.id); if (!progress?.total) return;
    const aggregate = n.children.some(c => (this.progress.get(c.id)?.total || 0) > 0);
    const row = el.createDiv('qlm-task-row');
    row.addEventListener('pointerdown', e => e.stopPropagation()); row.addEventListener('click', e => e.stopPropagation());
    if (n.task !== undefined) {
      const box = row.createEl('input', {type:'checkbox',attr:{'aria-label':aggregate?'子任务汇总':'完成待办'}});
      box.checked = aggregate ? progress.done === progress.total : n.task; box.disabled = aggregate;
      box.indeterminate = aggregate && progress.done > 0 && progress.done < progress.total;
      box.addEventListener('change', () => { this.change(() => { n.task = box.checked; }); });
    }
    if (aggregate) {
      row.createSpan({text:progress.done+'/'+progress.total,cls:'qlm-task-count',attr:{title:'已完成的末级待办 / 全部末级待办'}});
      const bar = row.createEl('progress',{attr:{max:String(progress.total),value:String(progress.done),'aria-label':'分支任务进度'}});
      bar.title = `${progress.done}/${progress.total}`; bar.hidden = this.plugin.prefs.taskProgressBar === false;
    }
    el.toggleClass('is-task-done', n.task !== undefined && progress.done === progress.total);
  }
  private beginRelation(id: string) {
    this.finishEdit(true); this.cancelDrag?.(); this.finishLayoutAnimation?.();
    if (!locate(this.doc,id) || !this.editable()) return;
    this.relationSource=id; this.relationPointer=undefined;
    this.renderQuickTools(); this.paintRelationPreview();
    this.contentEl.focus({preventScroll:true});
    this.setStatus('移动鼠标选择目标节点，点击连接 · Esc 取消');
  }
  private cancelRelation() {
    this.relationSource=''; this.relationPointer=undefined;
    this.paintRelationPreview(); this.renderQuickTools();
  }
  private paintRelationPreview() {
    this.canvas?.querySelector('.qlm-relation-preview')?.remove();
    this.canvas?.querySelector('.qlm-relation-preview-hint')?.remove();
    this.world?.querySelectorAll('.is-relation-target').forEach(el=>el.removeClass('is-relation-target'));
    this.canvas?.toggleClass('is-linking',!!this.relationSource);
    if (!this.relationSource || !this.world) return;
    const origin=this.world.querySelector<HTMLElement>(`[data-node-id="${this.relationSource}"]`);if(!origin)return;
    const bounds=this.canvas.getBoundingClientRect(),r=origin.getBoundingClientRect();
    const point=this.relationPointer || {x:r.right+80,y:r.top+r.height/2};
    const target=Array.from(this.world.querySelectorAll<HTMLElement>('.qlm-node')).find(el=>{const box=el.getBoundingClientRect();return el!==origin&&point.x>=box.left&&point.x<=box.right&&point.y>=box.top&&point.y<=box.bottom;});
    target?.addClass('is-relation-target');
    const right=point.x>=r.left+r.width/2,sx=(right?r.right:r.left)-bounds.left,sy=r.top+r.height/2-bounds.top;
    const t=target?.getBoundingClientRect();
    const tx=(t?(right?t.left:t.right):point.x)-bounds.left,ty=(t?t.top+t.height/2:point.y)-bounds.top;
    const dir=right?1:-1,bend=Math.max(35,Math.abs(tx-sx)*.4);
    const svg=this.canvas.createSvg('svg',{cls:'qlm-relation-preview',attr:{width:String(this.canvas.clientWidth),height:String(this.canvas.clientHeight),'aria-hidden':'true'}});
    svg.createSvg('path',{attr:{d:`M ${sx} ${sy} C ${sx+dir*bend} ${sy}, ${tx-dir*bend} ${ty}, ${tx} ${ty}`}});
    svg.createSvg('path',{attr:{d:`M ${tx-dir*9} ${ty-5} L ${tx} ${ty} L ${tx-dir*9} ${ty+5}`}});
    const hint=this.canvas.createDiv({cls:'qlm-relation-preview-hint',text:target?'点击连接到「'+(target.getAttribute('aria-label')||'节点')+'」':'选择目标节点 · Esc 取消'});
    setPosition(hint,
      Math.max(8, Math.min(this.canvas.clientWidth - hint.offsetWidth - 8, point.x - bounds.left + 14)),
      Math.max(8, Math.min(this.canvas.clientHeight - hint.offsetHeight - 8, point.y - bounds.top + 18)));
  }

  private newRelation(from: string, to: string) {
    if (!locate(this.doc,from) || !locate(this.doc,to) || from === to) return;
    this.change(() => { (this.doc.relations ||= []).push({id:uid(),from,to,label:''}); });
  }

  private nodeRelations(id: string) {
    const modal = new Modal(this.app); modal.titleEl.setText('节点关系');
    const relations = (this.doc.relations || []).filter(r => (r.from===id || r.to===id) && locate(this.doc,r.from) && locate(this.doc,r.to));
    if (!relations.length) modal.contentEl.createEl('p',{text:'暂无关系。右键节点，选择“添加跨分支关系”。'});
    relations.forEach(r => button(modal.contentEl, `${locate(this.doc,r.from)!.node.text} → ${r.label} → ${locate(this.doc,r.to)!.node.text}`, () => { modal.close(); this.editRelation(r); }));
    modal.open();
  }
  private editRelation(r: Relation) {
    const modal = new Modal(this.app), file = this.file; modal.titleEl.setText(r.label ? '编辑关系标签' : '添加关系标签'); modal.contentEl.addClass('qlm-modal');
    const label = modal.contentEl.createEl('input',{type:'text',attr:{'aria-label':'自定义标签',placeholder:'输入标签，可留空'}}); label.value = r.label;
    const presets = modal.contentEl.createDiv('qlm-relation-presets'); ['依赖','影响','支持','冲突'].forEach(text=>button(presets,text,()=>{label.value=text;}));
    const update = (action:(current:Relation)=>void) => {
      if (this.file!==file) return;
      const current = this.doc.relations?.find(x=>x.id===r.id); if (!current) return;
      this.change(()=>action(current)); modal.close();
    };
    button(presets,'自定义',()=>{label.focus();label.select();});
    button(modal.contentEl,'保存标签',()=>update(current=>{current.label=label.value.trim();}));
    button(modal.contentEl,'清空标签',()=>update(current=>{current.label='';}));
    button(modal.contentEl,'反转箭头',()=>update(current=>{[current.from,current.to]=[current.to,current.from];}));
    button(modal.contentEl,'展开并定位目标',()=>{if(this.file===file)this.revealRelation(r);modal.close();});
    button(modal.contentEl,'删除关系线（保留节点）',()=>update(()=>{this.doc.relations=this.doc.relations!.filter(x=>x.id!==r.id);})); modal.open();
  }
  private revealRelation(r: Relation) {
    this.rememberView(); this.query='';this.taskFilter='all';this.markerFilter='';this.outline=false;
    for(const id of [r.from,r.to]) pathTo(this.doc,id).forEach(n=>this.collapsed.delete(n.id));
    this.selected=r.to;this.selection.clear();this.render();
    const target=this.world.querySelector<HTMLElement>(`[data-node-id="${r.to}"]`);
    if(target){this.pan={x:this.canvas.clientWidth/2-(parseFloat(target.style.left)+target.offsetWidth/2)*this.zoom,y:this.canvas.clientHeight/2-(parseFloat(target.style.top)+target.offsetHeight/2)*this.zoom};this.transform();}
    void this.storeView();
  }
  private selectRelation(id: string) {
    this.selectedRelation=id;this.selection.clear();this.selected='';
    this.paintSelection();this.renderToolbar();this.paintRelationSelection();
    this.contentEl.focus({preventScroll:true});this.setStatus('已选中关系线 · Delete 删除 · Esc 取消选择');
  }
  private paintRelationSelection() {
    this.world?.querySelectorAll<HTMLElement>('[data-relation-id]').forEach(el=>{
      const selected=el.dataset.relationId===this.selectedRelation;
      el.classList.toggle('is-relation-selected',selected);
      if(el.tagName==='BUTTON')el.setAttribute('aria-pressed',String(selected));
    });
  }
  private dragRelation(r: Relation, event: PointerEvent) {
    if (event.button !== 0 || !this.editable()) return;
    event.preventDefault(); event.stopPropagation(); this.cancelDrag?.(); this.finishLayoutAnimation?.(); this.selectRelation(r.id);
    const current=this.doc.relations?.find(x=>x.id===r.id);if(!current)return;
    const before=current.offset ? {...current.offset} : undefined, start={x:event.clientX,y:event.clientY}, zoom=this.zoom;
    const doc=this.contentEl.ownerDocument,win=this.contentEl.win;
    let moved=false;
    const restore=()=>{if(before)current.offset={...before};else delete current.offset;};
    const move=(e:PointerEvent)=>{if(e.pointerId!==event.pointerId)return;const dx=(e.clientX-start.x)/zoom,dy=(e.clientY-start.y)/zoom;if(!moved&&Math.hypot(e.clientX-start.x,e.clientY-start.y)<3)return;moved=true;e.preventDefault();current.offset={x:(before?.x||0)+dx,y:(before?.y||0)+dy};this.renderRelations();};
    const cleanup=()=>{doc.removeEventListener('pointermove',move);doc.removeEventListener('pointerup',up);doc.removeEventListener('pointercancel',cancel);doc.removeEventListener('keydown',key,true);win.removeEventListener('blur',cancel);this.cancelDrag=undefined;};
    const cancel=()=>{cleanup();restore();this.renderRelations();};
    const up=(e:PointerEvent)=>{if(e.pointerId!==event.pointerId)return;move(e);const after=current.offset?{...current.offset}:undefined;cleanup();restore();if(moved)this.change(()=>{current.offset=after;});this.renderRelations();};
    const key=(e:KeyboardEvent)=>{if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();cancel();}};
    this.cancelDrag=cancel;doc.addEventListener('pointermove',move);doc.addEventListener('pointerup',up);doc.addEventListener('pointercancel',cancel);doc.addEventListener('keydown',key,true);win.addEventListener('blur',cancel);
  }

  private renderRelations(overrides?: Map<string,{x:number;y:number}>) {
    if (!this.world || this.outline) return;
    const relations=this.doc.relations || []; if(!relations.length && !this.relationLayer)return;
    if(!this.relationLayer) {
      this.relationLayer=this.world.createSvg('svg',{cls:'qlm-relations',attr:{width:'1',height:'1','aria-label':'跨分支关系'}});
      this.relationLabels=this.world.createDiv('qlm-relation-labels');
    }
    this.relationLayer.replaceChildren();this.relationLabels!.empty();
    const els=new Map(Array.from(this.world.querySelectorAll<HTMLElement>('.qlm-node')).map(el=>[el.dataset.nodeId!,el]));
    const representatives=new Map<string,string | undefined>();
    const visit=(nodes:MapNode[],visible?:string)=>{for(const n of nodes){const nearest=els.has(n.id)?n.id:visible;representatives.set(n.id,nearest);visit(n.children,nearest);}};
    visit(this.doc.roots);
    const representative=(id:string)=>representatives.get(id);
    const linksByNode=new Map<string,string[]>();
    for(const r of relations)for(const id of new Set([representative(r.from),representative(r.to)])){if(id){const list=linksByNode.get(id)||[];list.push(r.id);linksByNode.set(id,list);}}
    const ports=new Map<string,Map<string,number>>();
    for(const [id,links] of linksByNode)ports.set(id,new Map(links.map((rid,i)=>[rid,.3+.4*(i+1)/(links.length+1)])));
    const boxes=new Map<string,{x:number;y:number;w:number;h:number}>();
    const worldRect=this.world.getBoundingClientRect();
    const box=(id:string)=>{let result=boxes.get(id);if(!result){const el=els.get(id)!,rect=el.getBoundingClientRect(),override=overrides?.get(id);result={x:(rect.x-worldRect.x)/this.zoom+(override?.x||0),y:(rect.y-worldRect.y)/this.zoom+(override?.y||0),w:rect.width/this.zoom,h:rect.height/this.zoom};boxes.set(id,result);}return result;};
    // Read geometry before appending paths/buttons to avoid repeated synchronous layout.
    for(const id of linksByNode.keys())if(els.has(id))box(id);
    const badges=new Map<string,Relation[]>();
    for(const r of relations){
      const from=representative(r.from),to=representative(r.to);if(!from||!to)continue;
      const hidden=from!==r.from||to!==r.to;
      if(hidden){for(const id of new Set([...(from!==r.from?[from]:[]),...(to!==r.to?[to]:[])])){const list=badges.get(id)||[];list.push(r);badges.set(id,list);}}
      if(from===to)continue;
      const port=(id:string)=>ports.get(id)?.get(r.id)||.5;
      const route=relationRoute(box(from),box(to),r.offset,port(from),port(to));
      const {d,mx,my}=route;
      const path=this.relationLayer.createSvg('path',{attr:{d,class:'qlm-relation-path','data-relation-id':r.id}});
      path.addEventListener('pointerdown',e=>e.stopPropagation());path.addEventListener('click',e=>{e.stopPropagation();this.editRelation(r);});
      this.relationLayer.createSvg('path',{attr:{d:route.arrow,class:'qlm-relation-arrow','data-relation-id':r.id}});
      path.addEventListener('contextmenu',e=>{e.preventDefault();e.stopPropagation();const menu=new Menu();menu.addItem(item=>item.setTitle(r.label?'编辑标签':'添加标签').onClick(()=>this.editRelation(r)));menu.showAtMouseEvent(e);});
      path.createSvg('title').textContent = r.label || '点击添加标签';
      const handle=button(this.relationLabels!,'',()=>this.selectRelation(r.id),'点击选中，Delete 删除关系线；拖动调整；双击恢复默认','qlm-relation-handle');
      setPosition(handle, mx, my);
      handle.dataset.relationId=r.id;
      handle.addEventListener('pointerdown',e=>this.dragRelation(r,e));
      handle.addEventListener('dblclick',e=>{e.preventDefault();e.stopPropagation();this.change(()=>{delete r.offset;});});
      if (r.label) {
      const label=button(this.relationLabels!,r.label+(hidden?' · 展开':''),()=>hidden?this.revealRelation(r):this.editRelation(r),'关系：'+r.label,'qlm-relation-label');
      setPosition(label, mx, my - 22);
      label.addEventListener('pointerdown',e=>e.stopPropagation());
      }
    }
    this.paintRelationSelection();
    for (const [id, items] of badges) {
      const b = box(id);
      const badge = button(this.relationLabels!, `↗ ${items.length}`, () => this.revealRelation(items[0]), '展开隐藏节点的关系', 'qlm-relation-badge');
      setPosition(badge, b.x + b.w, b.y - 18);
      badge.addEventListener('pointerdown', e => e.stopPropagation());
    }
  }

  private storeView() {
    if (!this.file) return;
    const p = this.plugin.prefs.files[this.file.path] ||= {};
    p.viewport = this.captureView();
    p.widths = { ...this.widths };
    p.freeLayout = this.freeLayout; p.positions = structuredClone(this.positions); p.foldOffsets = { ...this.foldOffsets };
    p.collapsed = [...this.collapsed]; delete p.focus;
    return this.plugin.persist();
  }
  private setStatus(text: string) { if (this.status) this.status.setText(text); }
  private editable() {
    if (this.readonlyMode) { new Notice('请使用“导入副本”后编辑。'); return false; }
    if (this.conflict) { new Notice('检测到文件冲突，请打开已保留的恢复副本。'); return false; }
    return true;
  }
  private change(action: () => void) {
    if (!this.editable()) return;
    const before = serialize(this.doc);
    action();
    const desired = serialize(this.doc);
    if (before === desired) return;
    this.undoStack.push(before); if (this.undoStack.length > 100) this.undoStack.shift(); this.redoStack = [];
    this.render(); this.arrangeOverlaps(); void this.storeView(); this.queueSave(desired);
  }
  private queueSave(desired = serialize(this.doc)) {
    if (!this.file || this.readonlyMode || this.conflict) return;
    void this.saver?.enqueue(desired).catch(reportError);
  }

  private undo(redo = false) {
    if (!this.editable()) return;
    this.finishEdit(true); this.cancelDrag?.(); this.finishLayoutAnimation?.();this.cancelRelation();this.selectedRelation='';
    const from = redo ? this.redoStack : this.undoStack, to = redo ? this.undoStack : this.redoStack;
    const text = from.pop(); if (!text) return;
    to.push(serialize(this.doc)); this.doc = parse(text);
    if (!locate(this.doc, this.selected)) this.selected = this.doc.roots[0]?.id || '';
    this.render(); this.arrangeOverlaps(); void this.storeView(); this.queueSave();
  }
  render() {
    if (!this.canvas) return;
    if (!this.selection.has(this.selected)) this.selection.clear();
    this.selection = new Set([...this.selection].filter(id => locate(this.doc, id)));
    this.contentEl.dataset.theme = this.plugin.prefs.theme;
    const prefs = this.plugin.prefs;
    const customColor = (value?: string) => value && /^#[0-9a-f]{6}$/i.test(value) ? value : '';
    this.contentEl.setCssProps({
      '--ql-bg': customColor(prefs.background),
      '--ql-surface': customColor(prefs.surface),
      '--ql-ink': customColor(prefs.ink),
      '--ql-font-size': (prefs.fontSize || 13) + 'px',
    });
    this.applyLineStyle();
    this.renderToolbar(); this.renderBreadcrumb(); this.renderMap();
    if (!this.pending && !this.conflict) this.setStatus(`${allNodes(this.doc).length} 个节点 · Tab 子节点 · Enter 同级 · 双击编辑 · ⌘ 滚轮缩放`);
  }
  private applyLineStyle() {
    if (!this.contentEl.isConnected) return;
    const p = this.plugin.prefs;
    const bg = this.contentEl.win.getComputedStyle(this.contentEl).backgroundColor;
    const width = Math.max(1, Math.min(5, p.lineWidth || 2));
    this.contentEl.setCssProps({
      '--ql-edge': lineColor(bg, p.lineMode, p.lineColor),
      '--ql-fold-border': lineColor(bg),
      '--ql-fold-ink': contrast(rgb(bg), [255, 255, 255]) > contrast(rgb(bg), [0, 0, 0]) ? '#ffffff' : '#202124',
      '--ql-edge-width': String(width),
      '--ql-edge-dash': p.linePattern === 'dash' ? `${width * 4} ${width * 3}` : p.linePattern === 'dot' ? `0 ${width * 3}` : 'none',
    });
    this.applyPalette();
  }
  private applyPalette() {
    if (!this.world || !this.doc) return;
    const colors = palettes[this.plugin.prefs.palette || 'theme']?.colors || [];
    const bg = this.contentEl.win.getComputedStyle(this.contentEl).backgroundColor;
    const byId = new Map<string, string>();
    const nodesById = new Map(allNodes(this.doc).map(n => [n.id, n]));
    const readable = colors.map(color => readableColor(color, bg));
    const fill = (n: MapNode, depth: number) => {
      byId.set(n.id, readable[depth % readable.length]);
      n.children.forEach(c => fill(c, depth + 1));
    };
    if (colors.length) this.doc.roots.forEach(root => fill(root, 0));
    this.world.querySelectorAll<HTMLElement>('.qlm-node').forEach(el => {
      const color = byId.get(el.dataset.nodeId!); const n = nodesById.get(el.dataset.nodeId!);
      el.setCssProps({ '--ql-branch': color || '' });
      el.toggleClass('has-palette', !!color && !n?.color);
      el.toggleClass('has-palette-fill', !!color && !this.plugin.prefs.surface);
    });
    const auto = !this.plugin.prefs.lineMode || this.plugin.prefs.lineMode === 'auto';
    this.world.querySelectorAll<SVGPathElement>('.qlm-edges path').forEach(el => {
      const color = byId.get(el.dataset.color || el.dataset.to!);
      el.setCssStyles({ stroke: auto && color ? color : '' });
    });
  }
  private renderToolbar() {
    this.toolbar.empty();
    const brand = this.toolbar.createDiv('qlm-brand'); brand.createSpan({ text: 'QL', cls: 'qlm-logo' }); brand.createSpan({ text: 'Mind Map' });
    const actions = this.toolbar.createDiv('qlm-actions');
    button(actions, '＋ 父级分支', () => { this.finishEdit(true); this.addParent(); }, '另起父级分支 · Shift Enter');
    button(actions, '＋ 子节点', () => this.add('child'), '添加子节点 · Tab');
    button(actions, this.spotlight ? '退出专注' : '专注', () => this.toggleSpotlight(), '淡化其他分支 · ⌘Shift F', this.spotlight ? 'is-active' : '');
    button(actions, this.freeLayout ? '自由移动 ✓' : '自动布局', () => { this.finishEdit(true); this.cancelDrag?.(); this.freeLayout = !this.freeLayout; this.render(); void this.storeView(); }, '切换自由移动与自动排序', this.freeLayout ? 'is-active' : '');
    this.renderMarkers(actions);
    const immersive = this.plugin.isImmersive(this.leaf);
    button(actions, immersive ? '退出全屏' : '全屏', () => this.plugin.toggleImmersive(this.leaf), immersive ? '退出沉浸模式，恢复边栏' : '沉浸模式，隐藏左右边栏', 'qlm-immersive-toggle' + (immersive ? ' is-active' : '')).setAttr('aria-pressed', String(immersive));
    button(actions, '样式', () => new AppearanceModal(this.app, this.plugin).open(), '导图格式与样式');
    button(actions, this.outline ? '导图' : '大纲', () => { this.rememberView(); this.outline = !this.outline; this.render(); void this.storeView(); });
    const search = actions.createEl('input', { type: 'search', placeholder: '搜索节点…', cls: 'qlm-search', attr: { 'aria-label': '搜索节点' } });
    search.value = this.query;
    let searching = false;
    search.addEventListener('input', () => { if (!searching) { this.rememberView(); searching = true; } this.query = search.value; this.renderMap(); this.renderBreadcrumb(); void this.storeView(); });
    button(actions, '•••', () => this.moreMenu(actions), '更多：历史、主题、导出、快捷入口');
    if (this.conflict && this.recoveryPath) button(actions, '打开恢复副本', async () => { const file = this.app.vault.getAbstractFileByPath(this.recoveryPath); if (file instanceof TFile) await this.plugin.openMap(file); }, '打开恢复副本', 'mod-cta');
    if (this.readonlyMode) button(actions, '导入副本', () => this.file && this.plugin.importFile(this.file));
    this.renderBatchActions();
  }
  private renderBatchActions() {
    this.contentEl.querySelector('.qlm-batch-actions')?.remove();
    const nodes = this.selectedNodes();
    if (nodes.length < 2) return;
    const bar = this.contentEl.createDiv({ cls: 'qlm-batch-actions', attr: { role: 'group', 'aria-label': '批量节点操作' } });
    bar.createSpan({ text: `已选 ${nodes.length} 个`, cls: 'qlm-selection-count' });
    this.renderMarkers(bar);
    const tasks = button(bar, '待办 ▾', () => {}, '批量设置待办与完成状态');
    tasks.addEventListener('click', e => this.taskMenu(e));
    button(bar, '删除', () => this.remove(), '删除所有选中节点及其分支', 'qlm-batch-delete');
    button(bar, '×', () => { this.selection.clear(); this.selected = ''; this.paintSelection(); this.renderToolbar(); this.setStatus('已取消选择'); }, '取消选择');
  }
  private renderBreadcrumb() {
    this.crumb.empty(); const back = button(this.crumb, '← 返回', () => this.backView(), '返回上一视图'); back.disabled = !this.viewHistory.length; button(this.crumb, '全部', () => this.resetFilters());
    for (const [value, label] of [['all', '全部状态'], ['open', '未完成'], ['done', '已完成']] as const) {
      button(this.crumb, label, () => this.setFilter(value, this.markerFilter), '筛选待办：' + label, this.taskFilter === value ? 'is-active' : '').setAttr('aria-pressed', String(this.taskFilter === value));
    }
    const colors = this.crumb.createEl('select', { cls: 'qlm-marker-filter', attr: { 'aria-label': '按颜色标记筛选' } });
    colors.createEl('option', { text: '所有标记', value: '' });
    for (const [value, m] of Object.entries(markers)) colors.createEl('option', { text: m.label + '标记', value });
    colors.value = this.markerFilter;
    colors.addEventListener('change', () => this.setFilter(this.taskFilter, colors.value as Marker | ''));
    const right = this.crumb.createDiv('qlm-levels'); right.createSpan({ text: '层级', cls: 'qlm-muted' });
    for (const level of [1, 2, 3, 4]) button(right, String(level), () => this.foldLevel(level));
    button(right, '全部', () => this.updateFolds(() => this.collapsed.clear()), '展开全部层级');
  }
  private shownTree(): { n: MapNode; children: ReturnType<MindMapView['shownTree']> }[] {
    return filterTree(this.doc.roots, this.progress, this.collapsed, this.query, this.taskFilter, this.markerFilter);
  }

  private nodeCache = new Map<string, { node: MapNode; key: string; el: HTMLElement }>();
  private renderMap() {
    // Hidden tabs have no measurable node dimensions. Keep their existing layout
    // until ResizeObserver rebuilds it with real sizes on becoming visible.
    if (!this.canvas.clientWidth || !this.canvas.clientHeight) return;
    this.finishLayoutAnimation?.();
    this.finishEdit(true);
    this.cancelDrag?.();
    this.renderComponent.unload(); this.renderComponent = new Component(); this.renderComponent.load();
    this.progress = taskProgress(this.doc);
    this.relationLayer = undefined; this.relationLabels = undefined;
    const reuse = !this.outline && this.world?.isConnected && !this.canvas.hasClass('is-outline');
    if (!reuse) { this.nodeCache.clear(); this.canvas.empty(); this.world = this.canvas.createDiv('qlm-world'); }
    else this.world.querySelectorAll('.qlm-edges,.qlm-relations,.qlm-relation-labels,.qlm-empty').forEach(el => el.remove());
    this.canvas.toggleClass('is-outline', this.outline);
    const tree = this.shownTree();
    if (!tree.length) { this.nodeCache.clear(); this.world.empty(); this.world.createDiv({ text: '没有匹配的节点。试试清除搜索或筛选。', cls: 'qlm-empty' }); this.size = { w: 700, h: 400 }; this.transform(); return; }
    if (this.outline) {
      const list = this.world.createDiv('qlm-outline');
      const draw = (items: typeof tree, parent: HTMLElement, depth: number) => {
        for (const item of items) {
          const row = parent.createDiv('qlm-outline-row');
          row.setCssStyles({ paddingLeft: depth * 28 + 'px' });
          this.makeNode(item.n, row);
          draw(item.children, parent, depth + 1);
        }
      };
      draw(tree, list, 0);
      this.size = { w: 800, h: list.offsetHeight }; this.animateDrop(); this.applyPalette(); this.paintSpotlight(); return;
    }
    const svg = this.world.createSvg('svg', { cls: 'qlm-edges', attr: { 'aria-hidden': 'true' } });
    this.world.prepend(svg);
    const elements = new Map<string,HTMLElement>();
    const visible = new Set<string>();
    const build = (item: typeof tree[number]): LayoutTree => {
      const n = item.n; visible.add(n.id);
      // Event handlers capture the model object: replace after undo/external reload
      // even when the visible text is identical. Child text is not part of this key.
      const key = JSON.stringify([n.text,n.detail,n.task,n.color,nodeMarker(n),n.children.map(c=>c.id),this.progress.get(n.id),this.collapsed.has(n.id),this.widths[n.id],this.doc.roots.includes(n),this.plugin.prefs.taskProgressBar]);
      let cached = this.nodeCache.get(n.id);
      if (!cached || cached.el.parentElement !== this.world || cached.node !== n || cached.key !== key) {
        cached?.el.remove();
        cached = {node:n,key,el:this.makeNode(n,this.world,false)}; this.nodeCache.set(n.id,cached);
      }
      cached.el.toggleClass('is-selected', this.isSelected(n.id)); cached.el.setAttr('aria-selected', String(this.isSelected(n.id)));
      elements.set(n.id,cached.el);
      return {id:item.n.id,children:item.children.map(build)};
    };
    const roots=tree.map(build);
    for (const [id, cached] of this.nodeCache) if (!visible.has(id)) { cached.el.remove(); this.nodeCache.delete(id); }
    let previous: Element = svg;
    for (const el of elements.values()) { if (previous.nextElementSibling !== el) previous.after(el); previous = el; }
    roots.forEach(root => elements.get(root.id)!.addClass('is-root'));
    // Complete DOM writes before measuring. This avoids a layout flush per node.
    const sizes=new Map<string,{w:number;h:number}>();
    const multiline: {title:HTMLElement;value:boolean}[]=[];
    for(const [id,el] of elements){
      sizes.set(id,{w:el.offsetWidth||150,h:el.offsetHeight||42});
      const title=el.querySelector<HTMLElement>('.qlm-node-title')!;
      multiline.push({title,value:title.offsetHeight>parseFloat(this.contentEl.win.getComputedStyle(title).lineHeight)*1.5});
    }
    const layout=layoutTree(roots,sizes,this.freeLayout?this.positions:{},this.foldOffsets);
    multiline.forEach(({title,value})=>title.toggleClass('is-multiline',value));
    for (const n of layout.nodes) setPosition(elements.get(n.id)!, n.x, n.y);
    for(const edge of layout.edges){const [a,b,c,d]=edge.points;
      svg.createSvg('path',{attr:{class:edge.stem?'qlm-edge-stem'+(edge.color?' qlm-edge-outgoing':''):'',d:edgePath(a,b,c,d,edge.stem?'straight':this.plugin.prefs.lineShape),'data-from':edge.from,'data-to':edge.to,...(edge.color?{'data-color':edge.color}:{}),'data-points':edge.points.join(',')}});
    }
    this.size=layout.size;
    svg.setAttribute('width', String(this.size.w)); svg.setAttribute('height', String(this.size.h));
    this.world.setCssStyles({ width: this.size.w + 'px', height: this.size.h + 'px' });
    this.canvas.querySelector('.qlm-zoom-controls')?.remove();
    const controls = this.canvas.createDiv('qlm-zoom-controls');
    button(controls, '−', () => this.zoomAt(this.zoom / 1.2), '缩小');
    button(controls, Math.round(this.zoom * 100) + '%', () => this.fit(), '适应画布', 'qlm-zoom-label');
    button(controls, '＋', () => this.zoomAt(this.zoom * 1.2), '放大');
    button(controls, '居中', () => this.fit());
    this.transform();
    this.renderRelations(); this.animateDrop(); this.applyPalette(); this.paintSpotlight();
  }
  private animateDrop() {
    const previous = this.dropAnimation; this.dropAnimation = undefined;
    if (!previous || this.plugin.prefs.smoothMotion === false) return;
    const zoom = this.outline ? 1 : this.zoom;
    const world = this.world, win = this.contentEl.win;
    const offsets = new Map<string, { x: number; y: number }>();
    const nodes = Array.from(world.querySelectorAll<HTMLElement>('.qlm-node'));
    nodes.forEach(el => {
      const from = previous.get(el.dataset.nodeId!); if (!from) return;
      const to = el.getBoundingClientRect();
      offsets.set(el.dataset.nodeId!, { x: (from.x - to.x) / zoom, y: (from.y - to.y) / zoom });
    });
    const paths = Array.from(world.querySelectorAll<SVGPathElement>('.qlm-edges path')).map(path => ({ path, points: path.dataset.points!.split(',').map(Number) }));
    const start = win.performance.now();
    let active = true, frame = 0;
    this.finishLayoutAnimation = () => {
      active = false; win.cancelAnimationFrame(frame);
      nodes.forEach(el => el.setCssStyles({ transform: '' }));
      paths.forEach(({path,points:[a,b,c,d]}) => path.setAttribute('d', edgePath(a,b,c,d,path.classList.contains('qlm-edge-stem')?'straight':this.plugin.prefs.lineShape)));
      this.finishLayoutAnimation = undefined; this.renderRelations();
    };
    const paint = (now: number) => {
      if (!active || this.world !== world) return;
      const remaining = Math.pow(1 - Math.min(1, (now - start) / 260), 3);
      nodes.forEach(el => {
        const offset = offsets.get(el.dataset.nodeId!);
        if (offset) el.setCssStyles({ transform: remaining ? `translate(${offset.x * remaining}px, ${offset.y * remaining}px)` : '' });
      });
      for (const {path, points:[a,b,c,d]} of paths) {
        const from=offsets.get(path.dataset.from!), to=offsets.get(path.dataset.to!);
        path.setAttribute('d', edgePath(a+(from?.x || 0)*remaining,b+(from?.y || 0)*remaining,c+(to?.x || 0)*remaining,d+(to?.y || 0)*remaining,path.classList.contains('qlm-edge-stem')?'straight':this.plugin.prefs.lineShape));
      }
      this.renderRelations();
      if (remaining) frame = win.requestAnimationFrame(paint);
      else this.finishLayoutAnimation = undefined;
    };
    paint(start);
  }

  private makeNode(n: MapNode, parent: HTMLElement, measure = true) {
    const el = parent.createDiv({ cls: 'qlm-node', attr: { 'data-node-id': n.id, role: 'treeitem', 'aria-label': n.text || '空节点', 'aria-selected': String(this.isSelected(n.id)), tabindex: '-1' } });
    if (this.widths[n.id]) {
      el.addClass('has-custom-width');
      el.setCssStyles({ width: Math.max(64, Math.min(600, this.widths[n.id])) + 'px' });
    }
    el.toggleClass('is-root', this.doc.roots.some(root => root.id === n.id));
    el.toggleClass('is-selected', this.isSelected(n.id));
    if (n.color && /^#[0-9a-f]{3,8}$|^(red|blue|green|yellow|purple|orange|pink|gray)$/i.test(n.color)) el.setCssProps({ '--node-accent': n.color });
    this.renderTask(n, el);
    const title = el.createDiv('qlm-node-title');
    const marker = nodeMarker(n);
    if (marker) {
      const label = markers[marker].label + '标记';
      title.createSpan({ text: '●', cls: 'qlm-marker-dot', attr: { title: label, 'aria-label': label } })
        .setCssProps({ '--ql-marker': markers[marker].color });
    }
    this.renderInline(title, n.text || '空节点');
    const images = this.images(n);
    if (images.length) {
      const strip = el.createDiv('qlm-images');
      for (const path of images) {
        const target = this.app.metadataCache.getFirstLinkpathDest(path, this.file?.path || '');
        if (target) { const img = strip.createEl('img', { attr: { src: this.app.vault.getResourcePath(target), alt: target.basename, draggable: 'false' } }); img.addEventListener('dblclick', e => { e.stopPropagation(); new ImagePreview(this.app, target).open(); }); }
        else strip.createSpan({ text: '▧ ' + path, cls: 'qlm-muted' });
      }
    }
    if (n.detail.some(l => l.trim() && !/^\s*!\[\[.*\]\]\s*$/.test(l))) {
      const preview = n.detail.join('\n').replace(/!\[\[[^\]]*\]\]/g,'').replace(/!\[[^\]]*\]\([^)]*\)/g,'')
        .replace(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g,(_,path,label)=>label || path)
        .replace(/\[([^\]]+)\]\([^)]*\)/g,'$1').replace(/<[^>]*>/g,'')
        .split('\n').map(line=>line.trim().replace(/^#{1,6}\s+|^>\s*|^[-*+]\s+/g,'')).filter(Boolean).join('\n')
        .replace(/[*_`~]/g,'').slice(0,400);
      const note = button(el, preview || '查看备注内容', () => this.showNote(n), '查看完整备注', 'qlm-note-preview');
      note.title = '点击查看完整备注';
      note.addEventListener('pointerdown', e => e.stopPropagation());
    }
    const add = button(el, '+', () => { this.select(n.id); this.add('child'); }, '添加子节点 · Tab', 'qlm-node-add');
    add.addEventListener('pointerdown', e => e.stopPropagation());
    if (n.children.length) {
      const collapse = button(el, this.collapsed.has(n.id) ? '+' + n.children.length : '−', () => { this.toggleFold(n.id); }, '展开 / 折叠 ' + n.children.length + ' 个子节点', 'qlm-fold');
      collapse.setAttr('aria-expanded', String(!this.collapsed.has(n.id)));
      collapse.toggleClass('is-collapsed', this.collapsed.has(n.id));
      collapse.addEventListener('pointerdown', e => e.stopPropagation());
    }
    el.addEventListener('click', e => { if (this.spaceHeld || Date.now() < this.suppressClickUntil || (e.target as Element).closest('button,a,input,textarea')) return; const repeated=this.quickLastClick===n.id; this.select(n.id); this.quickLastClick=n.id; if(repeated)this.quickToolsId=n.id;this.renderQuickTools(); });
    el.addEventListener('dblclick', e => { if ((e.target as Element).closest('button,a,input,img,textarea')) return; e.stopPropagation(); this.edit(n.id); });
    el.addEventListener('contextmenu', e => { e.preventDefault(); if (!this.isSelected(n.id)) this.select(n.id); this.nodeMenu(n, e); });
    for (const side of [-1, 1]) {
      const grip = button(el, '', () => {}, '拖动调整宽度；双击恢复自动宽度', 'qlm-resize-grip ' + (side < 0 ? 'is-left' : 'is-right'));
      grip.addEventListener('pointerdown', e => this.resizeNode(n.id, el, side, e));
      grip.addEventListener('dblclick', e => { e.stopPropagation(); delete this.widths[n.id]; this.renderMap(); void this.storeView(); });
    }
    if (measure) { const lineHeight=parseFloat(this.contentEl.win.getComputedStyle(title).lineHeight);title.toggleClass('is-multiline',title.offsetHeight>lineHeight*1.5); }
    return el;
  }
  private resizeNode(id: string, el: HTMLElement, side: number, event: PointerEvent) {
    event.preventDefault(); event.stopPropagation();
    if (event.button !== 0 || !this.editable()) return;
    this.cancelResize?.(); this.cancelDrag?.(); this.finishEdit(true);
    const before = this.widths[id], start = event.clientX, width = el.offsetWidth, zoom = this.outline ? 1 : this.zoom;
    const doc = this.contentEl.ownerDocument;
    const move = (e: PointerEvent) => {
      if (e.pointerId !== event.pointerId) return;
      if (Math.abs(e.clientX - start) < 1 && this.widths[id] === before) return;
      e.preventDefault(); this.widths[id] = Math.max(64, Math.min(600, width + side * (e.clientX - start) / zoom));
      this.renderMap();
    };
    const cleanup = () => { doc.removeEventListener('pointermove', move); doc.removeEventListener('pointerup', up); doc.removeEventListener('pointercancel', cancel); doc.removeEventListener('keydown', key, true); this.contentEl.win.removeEventListener('blur', cancel); this.cancelResize = undefined; };
    const cancel = () => { cleanup(); if (before === undefined) delete this.widths[id]; else this.widths[id] = before; this.renderMap(); };
    const up = (e: PointerEvent) => { if (e.pointerId !== event.pointerId) return; move(e); cleanup(); this.arrangeOverlaps(false, id); this.suppressClickUntil = Date.now() + 250; void this.storeView(); };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); cancel(); } };
    this.cancelResize = cancel;
    doc.addEventListener('pointermove', move); doc.addEventListener('pointerup', up); doc.addEventListener('pointercancel', cancel); doc.addEventListener('keydown', key, true); this.contentEl.win.addEventListener('blur', cancel);
  }
  private renderInline(parent: HTMLElement, text: string) {
    const expression = /(!?\[\[([^\]]+)\]\]|\[([^\]]+)\]\(([^)]+)\))/g;
    let last = 0;
    for (const m of text.matchAll(expression)) {
      parent.appendText(text.slice(last, m.index));
      const wiki = m[2], url = wiki ? wiki.split('|')[0] : m[4];
      const label = wiki ? wiki.split('|')[1] || wiki : m[3];
      if (m[1].startsWith('!')) parent.appendText('▧ ' + (label || '图片'));
      else {
        const a = parent.createEl('a', { text: label, attr: { href: '#', title: url } });
        a.addEventListener('click', e => { e.preventDefault(); e.stopPropagation(); this.openLink(url, e.metaKey || e.ctrlKey); });
        a.addEventListener('pointerdown', e => e.stopPropagation());
      }
      last = m.index! + m[0].length;
    }
    parent.appendText(text.slice(last).replace(/<!--[^>]*-->/g, ''));
  }
  private openLink(path: string, newLeaf = false) {
    if (/^https?:\/\//i.test(path)) { window.open(path); return; }
    if (/^[a-z][a-z\d+.-]*:/i.test(path)) { new Notice('此处支持笔记链接和 http/https 链接。'); return; }
    this.app.workspace.openLinkText(path, this.file?.path || '', newLeaf).catch(reportError);
  }
  private images(n: MapNode) { return [...(n.text + '\n' + n.detail.join('\n')).matchAll(/!\[\[([^\]|]+)(?:\|[^\]]*)?\]\]/g)].map(m => m[1]).slice(0, 4); }
  private isSelected(id: string) { return this.selection.size ? this.selection.has(id) : id === this.selected; }
  private selectedNodes() { return allNodes(this.doc).filter(n => this.isSelected(n.id)); }
  private taskAction(action: TaskAction) {
    this.finishEdit(true);
    const ids = new Set(this.selectedNodes().map(n => n.id)); if (!ids.size) return;
    this.change(() => applyTaskAction(this.doc, ids, action));
  }
  private addTaskMenuItems(menu: Menu) {
    const nodes = this.selectedNodes(), batch = nodes.length > 1 ? `所选 ${nodes.length} 个节点：` : '';
    const hasTask = nodes.some(n => n.task !== undefined);
    for (const [action, label, enabled] of [
      ['convert', '转为待办', nodes.some(n => n.task === undefined)],
      ['done', '设为完成', hasTask], ['open', '设为未完成', hasTask],
      ['remove', '取消待办', hasTask]
    ] as const) menu.addItem(i => i.setTitle(batch + label).setIcon('check-square').setDisabled(!enabled).onClick(() => this.taskAction(action)));
    if (nodes.some(n => n.task !== undefined && n.children.some(c => (this.progress.get(c.id)?.total || 0) > 0))) {
      menu.addItem(i => i.setTitle('完成状态会同步至汇总节点的子待办').setDisabled(true));
    }
  }
  private taskMenu(event: MouseEvent) {
    const menu = new Menu(); this.addTaskMenuItems(menu); menu.showAtMouseEvent(event);
  }
  private renderQuickTools() {
    this.canvas?.querySelector('.qlm-node-tools')?.remove();
    if (!this.canvas || !this.world || this.outline || this.inlineEditor || this.readonlyMode || this.relationSource || this.canvas.hasClass('is-drag-active')) return;
    const nodes = this.selectedNodes(); if (nodes.length !== 1) return;
    const n = nodes[0];
    if (this.plugin.prefs.nodeTools === 'off' || (this.plugin.prefs.nodeTools === 'repeat' && this.quickToolsId !== n.id)) return;
    const node = this.world.querySelector<HTMLElement>(`[data-node-id="${n.id}"]`); if (!node) return;
    const r = node.getBoundingClientRect(), c = this.canvas.getBoundingClientRect();
    if (r.right < c.left || r.left > c.right || r.bottom < c.top || r.top > c.bottom) return;
    const bar = this.canvas.createDiv({cls:'qlm-node-tools',attr:{role:'toolbar','aria-label':'节点快捷工具条'}});
    bar.addEventListener('pointerdown', e => e.stopPropagation()); bar.addEventListener('click', e => e.stopPropagation()); bar.addEventListener('dblclick', e => e.stopPropagation());
    button(bar,'＋ 子节点',()=>this.add('child'),'快捷添加子节点');
    const tasks = button(bar, '待办 ▾', () => {}, '设置待办与完成状态');
    tasks.addEventListener('click', e => this.taskMenu(e));
    button(bar,'备注',()=>this.editNote(n),'编辑节点备注');
    button(bar,'关系线',()=>this.beginRelation(n.id),'添加关系线');
    const style = button(bar,'样式',()=>{},'节点样式');
    style.addEventListener('click',e=>this.colorMenu(n,e));
    bar.setCssStyles({ maxWidth: Math.max(0, c.width - 16) + 'px' });
    const x=Math.max(8,Math.min(c.width-bar.offsetWidth-8,r.left-c.left+(r.width-bar.offsetWidth)/2));
    const above=r.top-c.top-bar.offsetHeight-10;
    setPosition(bar, x, Math.max(8, Math.min(c.height - bar.offsetHeight - 8, above >= 8 ? above : r.bottom - c.top + 10)));
  }

  private paintSelection() {
    this.world.querySelectorAll<HTMLElement>('.qlm-node').forEach(el => { const selected = this.isSelected(el.dataset.nodeId!); el.toggleClass('is-selected', selected); el.setAttr('aria-selected', String(selected)); });
    this.renderQuickTools();
  }
  private select(id: string) {
    this.selectedRelation='';this.paintRelationSelection();
    if (this.selected !== id) { this.quickToolsId=''; this.quickLastClick=''; }
    this.selection = new Set(id ? [id] : []); this.selected = id;
    this.paintSelection(); this.paintSpotlight(); this.renderToolbar(); this.contentEl.focus({ preventScroll: true });
  }
  private marquee(e: PointerEvent) {
    this.selectedRelation='';this.paintRelationSelection();
    e.preventDefault(); this.contentEl.focus({ preventScroll: true });
    const doc = this.contentEl.ownerDocument, win = this.contentEl.win;
    const bounds = this.canvas.getBoundingClientRect(), start = { x: e.clientX, y: e.clientY };
    const previous = new Set(this.selectedNodes().map(n => n.id)); const primary = this.selected;
    const items = Array.from(this.world.querySelectorAll<HTMLElement>('.qlm-node')).map(el => ({ id: el.dataset.nodeId!, rect: el.getBoundingClientRect() }));
    const box = this.canvas.createDiv({ cls: 'qlm-marquee', attr: { 'aria-hidden': 'true' } });
    this.canvas.addClass('is-marquee-active'); let moved = false;
    const move = (event: PointerEvent) => {
      if (event.pointerId !== e.pointerId) return;
      event.preventDefault();
      if (!moved && Math.hypot(event.clientX-start.x,event.clientY-start.y)<4) return;
      moved = true;
      const x = Math.max(bounds.left, Math.min(bounds.right,event.clientX)), y = Math.max(bounds.top,Math.min(bounds.bottom,event.clientY));
      const rect = { left: Math.min(start.x,x), right: Math.max(start.x,x), top: Math.min(start.y,y), bottom: Math.max(start.y,y) };
      box.setCssStyles({ left: rect.left-bounds.left+'px', top: rect.top-bounds.top+'px', width: rect.right-rect.left+'px', height: rect.bottom-rect.top+'px' });
      this.selection = new Set(e.shiftKey ? previous : []);
      items.forEach(item=>{ if(intersects(rect,item.rect))this.selection.add(item.id); });
      this.selected = this.selection.values().next().value || ''; this.paintSelection(); this.setStatus(`已框选 ${this.selection.size} 个节点 · Delete 删除 · 点击颜色圆点批量标记`);
    };
    const cleanup = () => { doc.removeEventListener('pointermove',move);doc.removeEventListener('pointerup',up);doc.removeEventListener('pointercancel',cancel);win.removeEventListener('blur',cancel);box.remove();this.canvas.removeClass('is-marquee-active');this.cancelDrag=undefined; };
    const cancel = () => { cleanup();this.selection=previous;this.selected=primary;this.paintSelection();this.renderToolbar();this.setStatus('已取消框选'); };
    const up = (event: PointerEvent) => { if(event.pointerId!==e.pointerId)return;move(event);cleanup();if(moved)this.suppressCanvasDoubleClickUntil=Date.now()+600;if(!moved&&!e.shiftKey){this.selection.clear();this.selected='';}this.paintSelection();this.renderToolbar();this.suppressClickUntil=Date.now()+300; };
    this.cancelDrag=cancel;doc.addEventListener('pointermove',move);doc.addEventListener('pointerup',up);doc.addEventListener('pointercancel',cancel);win.addEventListener('blur',cancel);
  }
  private releaseSpace() { this.spaceHeld = false; this.canvas?.removeClass('is-space-pan'); }
  private prepareEditLayout(id: string): () => void {
    if (this.outline) return () => {};
    const nodes = Array.from(this.world.querySelectorAll<HTMLElement>('.qlm-node')).map(el => ({ el, id: el.dataset.nodeId!, parent: locate(this.doc, el.dataset.nodeId!)?.parent?.id || null, x: parseFloat(el.style.left), y: parseFloat(el.style.top), w: el.offsetWidth, h: el.offsetHeight }));
    const edited = nodes.find(n => n.id === id);
    const model = locate(this.doc, id)?.node;
    if (!edited || !model) return () => {};
    const descendants = new Set(allNodes(model).filter(n => n.id !== id).map(n => n.id));
    const originalMinWidth = edited.el.style.minWidth;
    const paths = Array.from(this.world.querySelectorAll<SVGPathElement>('.qlm-edges path')).map(path => ({ path, original: path.getAttribute('d')!, points: path.dataset.points!.split(',').map(Number) }));
    this.restoreEditLayout = () => {
      edited.el.setCssStyles({ minWidth: originalMinWidth });
      nodes.forEach(n => setPosition(n.el, n.x, n.y));
      paths.forEach(({ path, original, points }) => { path.setAttribute('d', original); path.dataset.points = points.join(','); }); this.renderRelations();
    };
    return () => {
      const dw = edited.el.offsetWidth - edited.w, dh = edited.el.offsetHeight - edited.h;
      const boxes = nodes.map(n => ({ ...n, x: n.x + (descendants.has(n.id) ? dw : 0), y: n.y + (descendants.has(n.id) ? dh / 2 : 0), w: (n.id === id ? edited.el.offsetWidth : n.w) + 36, h: n.id === id ? edited.el.offsetHeight : n.h }));
      const avoidance = previewAvoidance(boxes, new Set([id]), 0, 0);
      const shifts = new Map(nodes.map(n => [n.id, { x: (descendants.has(n.id) ? dw : 0) + (avoidance.get(n.id)?.x || 0), y: (descendants.has(n.id) ? dh / 2 : 0) + (avoidance.get(n.id)?.y || 0) }]));
      nodes.forEach(n => {
        const shift = shifts.get(n.id)!;
        setPosition(n.el, n.x + shift.x, n.y + shift.y);
      });
      for (const {path, points:[a,b,c,d]} of paths) {
        const from = shifts.get(path.dataset.from!), to = shifts.get(path.dataset.to!);
        const stem = path.classList.contains('qlm-edge-stem');
        const points: [number,number,number,number] = [a+(from?.x || 0)+(path.dataset.from===id?dw:0), b+(from?.y || 0)+(path.dataset.from===id?dh/2:0), c+(to?.x || 0)+(stem && path.dataset.to===id?dw:0), d+(to?.y || 0)+(path.dataset.to===id?dh/2:0)];
        path.dataset.points = points.join(',');
        path.setAttribute('d', edgePath(...points, stem?'straight':this.plugin.prefs.lineShape));
      }
      this.renderRelations();
    };
  }
  edit(id = this.selected, initial?: string) {
    if (this.inlineEditor?.id === id) return;
    this.finishEdit(true);
    const n = locate(this.doc, id)?.node; if (!n || !this.editable()) return;
    const el = this.world.querySelector<HTMLElement>(`[data-node-id="${id}"]`);
    const title = el?.querySelector<HTMLElement>('.qlm-node-title'); if (!el || !title) return;
    this.releaseSpace(); this.cancelDrag?.(); this.finishLayoutAnimation?.();
    const updateLayout = this.prepareEditLayout(id);
    this.selected = id;
    const input = el.createEl('textarea', { cls: 'qlm-inline-editor', attr: { 'aria-label': '编辑节点文字', rows: '1', spellcheck: 'false' } });
    input.value = initial ?? n.text;
    const inputWidth = Math.max(120, title.offsetWidth);
    input.setCssStyles({ width: inputWidth + 'px' });
    const style = this.contentEl.win.getComputedStyle(el);
    if (!this.outline) el.setCssStyles({ minWidth: Math.max(el.offsetWidth, inputWidth + parseFloat(style.paddingLeft) + parseFloat(style.paddingRight) + 2) + 'px' });
    title.hidden = true; el.addClass('is-editing');
    this.inlineEditor = { id, input, title, node: el, original: n.text }; this.renderQuickTools();
    const resize = () => {
      this.finishLayoutAnimation?.();
      // Clear the previous height so deleting lines can shrink the editor.
      input.setCssStyles({ height: '' });
      input.setCssStyles({ height: Math.max(22, input.scrollHeight) + 'px' });
      updateLayout();
    };
    input.addEventListener('input', resize);
    input.addEventListener('pointerdown', e => e.stopPropagation());
    input.addEventListener('click', e => e.stopPropagation());
    input.addEventListener('blur', () => this.finishEdit(true));
    input.addEventListener('keydown', e => {
      e.stopPropagation();
      if (e.isComposing || e.keyCode === 229) return;
      if (e.key === 'Escape') { e.preventDefault(); this.finishEdit(false); this.contentEl.focus(); }
      else if (e.key === 'Enter') { if (e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey) return; e.preventDefault(); this.finishEdit(true); this.contentEl.focus(); }
      else if (e.key === 'Tab') { e.preventDefault(); this.finishEdit(true); this.contentEl.focus({ preventScroll: true }); }
    });
    input.focus({ preventScroll: true });
    if (initial === undefined) input.select(); else input.setSelectionRange(input.value.length, input.value.length);
    resize();
  }
  private finishEdit(commit: boolean) {
    const edit = this.inlineEditor; if (!edit) return;
    this.finishLayoutAnimation?.();
    this.inlineEditor = undefined;
    this.restoreEditLayout?.(); this.restoreEditLayout = undefined;
    const value = edit.input.value.replace(/\r\n?/g, '\n');
    edit.input.remove(); edit.title.hidden = false; edit.node.removeClass('is-editing');
    const n = locate(this.doc, edit.id)?.node;
    if (commit && n && value !== edit.original) this.change(() => { n.text = value; });
    this.renderQuickTools();
  }
  private add(where: 'child' | 'sibling') {
    const at = locate(this.doc, this.selected); if (!at || !this.editable()) return;
    this.finishLayoutAnimation?.();
    const previous = !this.outline && where === 'sibling'
      ? new Map(Array.from(this.world.querySelectorAll<HTMLElement>('.qlm-node')).map(el => {
        const r = el.getBoundingClientRect(); return [el.dataset.nodeId!, { x: r.x, y: r.y }] as const;
      })) : undefined;
    const origin = previous?.get(at.node.id);
    const added = node();
    if (where === 'sibling' && at.node.task !== undefined) added.task = false;
    this.change(() => { if (where === 'child') { at.node.children.push(added); this.collapsed.delete(at.node.id); } else at.siblings.splice(at.index + 1, 0, added); this.selected = added.id; });
    this.edit(added.id);
    if (origin && previous && this.inlineEditor?.id === added.id) {
      // Keep the next typing position steady without changing the zoom or tree geometry.
      const rect = this.inlineEditor.node.getBoundingClientRect();
      this.pan.y += origin.y - rect.y;
      this.transform();
      previous.set(added.id, { x: rect.x, y: origin.y });
      this.dropAnimation = previous; this.animateDrop();
      void this.storeView();
    }
  }
  private parentKey(e: KeyboardEvent): boolean {
    if (this.parentEvents.has(e)) return true;
    if (e.isComposing || e.keyCode === 229 || e.metaKey || e.altKey) return false;
    if (this.inlineEditor && !e.ctrlKey) return false;
    const target = e.target;
    if (target instanceof this.contentEl.ownerDocument.defaultView!.Element && target.closest('input,textarea,[contenteditable=true]') && target !== this.inlineEditor?.input) return false;
    this.parentEvents.add(e); e.preventDefault(); e.stopPropagation();
    if (e.repeat) return true;
    this.cancelDrag?.(); this.finishEdit(true); if (e.ctrlKey) this.addRootBranch(); else this.addParent(); return true;
  }
  private addRootBranch() {
    if (!this.editable()) return;
    const branch = node('新分支');
    this.change(() => {
      this.doc.roots.push(branch); this.selection.clear(); this.selected = branch.id;
      this.query = ''; this.taskFilter = 'all'; this.markerFilter = '';
    });
    this.fit(); this.edit(branch.id);
  }
  private detachBranch(id: string) {
    this.finishEdit(true);
    const at = locate(this.doc, id), root = pathTo(this.doc, id)[0];
    if (!at?.parent || !root || !this.editable()) return;
    this.change(() => {
      moveNode(this.doc, id, root.id, 'after');
      this.selected = id; this.selection.clear();
      this.query = ''; this.taskFilter = 'all'; this.markerFilter = '';
    });
    this.contentEl.focus({ preventScroll: true });
  }
  private addParent() {
    const at = locate(this.doc, this.selected);
    if (!at) { this.addRootBranch(); return; }
    if (!this.editable()) return;
    const level = at.parent ? locate(this.doc, at.parent.id)! : at;
    const branch = node('新分支');
    this.change(() => {
      level.siblings.splice(level.index + 1, 0, branch);
      this.selected = branch.id; this.selection.clear();
      // Clear filters so the new branch is visible.
      this.query = ''; this.taskFilter = 'all'; this.markerFilter = '';
      if (level.parent) this.collapsed.delete(level.parent.id);
    });
    this.edit(branch.id);
  }
  private renderMarkers(parent: HTMLElement) {
    const group = parent.createDiv({ cls: 'qlm-markers', attr: { role: 'group', 'aria-label': '颜色标记' } });
    const nodes = this.selectedNodes();
    for (const [kind, m] of Object.entries(markers)) {
      const active = nodes.length > 0 && nodes.every(n => nodeMarker(n) === kind);
      const control = button(group, '●', () => this.mark(kind as Marker), m.label + '标记（再次点击取消）', 'qlm-marker-button' + (active ? ' is-active' : ''));
      control.setCssProps({ '--ql-marker': m.color }); control.setAttr('aria-label', m.label + '标记'); control.setAttr('aria-pressed', String(active)); control.disabled = !nodes.length;
    }
  }
  private mark(kind: Marker, id = this.selected) {
    const nodes = this.isSelected(id) ? this.selectedNodes() : [locate(this.doc, id)?.node].filter((n): n is MapNode => !!n); if (!nodes.length) return;
    this.finishEdit(true);
    const clear = nodes.every(n => nodeMarker(n) === kind);
    this.markerFilter = '';
    this.change(() => { for (const n of nodes) { n.marker = clear ? undefined : kind; n.now = false; n.minor = false; } });
  }
  private setFilter(task: TaskFilter, marker: Marker | '') {
    this.finishEdit(true); this.cancelDrag?.(); this.rememberView();
    this.taskFilter = task; this.markerFilter = marker;
    this.render(); void this.storeView();
  }
  private remove() {
    const nodes = this.selectedNodes(); if (!nodes.length) return;
    this.change(() => { const kept = deleteSelection(this.doc, new Set(nodes.map(n => n.id))); this.selection.clear();this.selected=this.doc.roots[0]?.id || ''; if(kept)new Notice('保留一个中心节点，其他选中分支已删除。'); });
  }
  private toggleSpotlight() {
    this.finishEdit(true); this.cancelDrag?.();
    if (!this.spotlight) {
      if (!locate(this.doc, this.selected)) {
        const bounds = this.canvas.getBoundingClientRect();
        const center = { x: bounds.left + bounds.width / 2, y: bounds.top + bounds.height / 2 };
        const nodes = Array.from(this.world.querySelectorAll<HTMLElement>('.qlm-node'));
        nodes.sort((a, b) => { const distance = (el: HTMLElement) => { const r = el.getBoundingClientRect(); return Math.hypot(r.left + r.width / 2 - center.x, r.top + r.height / 2 - center.y); }; return distance(a) - distance(b); });
        this.selected = nodes[0]?.dataset.nodeId || this.doc.roots[0]?.id || '';
      }
      this.spotlightView = { pan: { ...this.pan }, zoom: this.zoom };
      this.spotlight = true;
      this.render();
    } else {
      this.spotlight = false;
      const previous = this.spotlightView; this.spotlightView = undefined;
      if (previous) { this.pan = previous.pan; this.zoom = previous.zoom; }
      this.render();
    }
  }
  private paintSpotlight() {
    const selected = locate(this.doc, this.selected)?.node;
    const bright = new Set(selected ? [...allNodes(selected).map(n => n.id), ...pathTo(this.doc, selected.id).map(n => n.id)] : []);
    this.world.querySelectorAll<HTMLElement>('.qlm-node').forEach(el => el.toggleClass('is-unfocused', this.spotlight && !!selected && !bright.has(el.dataset.nodeId!)));
    this.world.querySelectorAll<SVGPathElement>('.qlm-edges path').forEach(el => el.classList.toggle('is-unfocused', this.spotlight && !!selected && !bright.has(el.dataset.to!)));
  }
  private resetFilters() { this.rememberView(); this.query = ''; this.taskFilter = 'all'; this.markerFilter = ''; this.render(); void this.storeView(); }
  focusNode(id: string) {
    if (!locate(this.doc, id)) { new Notice('节点已删除或 ID 已变化'); return; }
    this.rememberView(); this.query = ''; this.taskFilter = 'all'; this.markerFilter = ''; this.outline = false;
    for (const n of pathTo(this.doc, id)) this.collapsed.delete(n.id);
    this.render(); this.select(id);
    const el = this.world.querySelector<HTMLElement>(`[data-node-id="${id}"]`);
    if (el) { this.pan = { x: this.canvas.clientWidth / 2 - (el.offsetLeft + el.offsetWidth / 2) * this.zoom, y: this.canvas.clientHeight / 2 - (el.offsetTop + el.offsetHeight / 2) * this.zoom }; this.transform(); }
    void this.storeView();
  }
  private updateFolds(action: () => void) {
    this.finishEdit(true); this.cancelDrag?.(); this.finishLayoutAnimation?.();
    if (this.outline) { action(); this.renderMap(); void this.storeView(); return; }
    const zoom = this.zoom, pan = { ...this.pan };
    const roots = this.doc.roots.map(n => n.id);
    const before = new Map<string, number>();
    roots.forEach(id => { const el = this.world.querySelector<HTMLElement>(`[data-node-id="${id}"]`); if (el) before.set(id, parseFloat(el.style.top)); });
    const count = this.world.querySelectorAll('.qlm-node').length;
    action(); this.renderMap();
    for (const [id, y] of before) {
      const el = this.world.querySelector<HTMLElement>(`[data-node-id="${id}"]`);
      if (el) this.foldOffsets[id] = (this.foldOffsets[id] || 0) + y - parseFloat(el.style.top);
    }
    this.renderMap();
    if (this.world.querySelectorAll('.qlm-node').length > count) this.arrangeOverlaps();
    this.zoom = zoom; this.pan = pan; this.transform(); void this.storeView();
  }
  private toggleFold(id: string) { this.updateFolds(() => { this.collapsed.has(id) ? this.collapsed.delete(id) : this.collapsed.add(id); }); }
  private foldLevel(level: number) {
    this.updateFolds(() => {
      this.collapsed.clear();
      const walk = (n: MapNode, depth: number) => { if (depth >= level && n.children.length) this.collapsed.add(n.id); n.children.forEach(c => walk(c, depth + 1)); };
      this.doc.roots.forEach(n => walk(n, 1));
    });
  }
  private transform() {
    if (!this.world || this.outline) return;
    this.scheduleViewSave();
    this.world.setCssStyles({ transform: `translate(${this.pan.x}px, ${this.pan.y}px) scale(${this.zoom})` });
    const label = this.canvas.querySelector('.qlm-zoom-label'); if (label) label.textContent = Math.round(this.zoom * 100) + '%';
    this.renderQuickTools(); this.paintRelationPreview();
  }
  private visibleBounds() {
    return contentBounds(Array.from(this.world?.querySelectorAll<HTMLElement>('.qlm-node') || []).map(el => ({ x: parseFloat(el.style.left), y: parseFloat(el.style.top), w: el.offsetWidth + 36, h: el.offsetHeight })));
  }
  fit() {
    if (!this.canvas || this.outline) return;
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight;
    if (w < 100 || h < 100) return;
    const bounds = this.visibleBounds();
    this.zoom = Math.max(.15, Math.min(1.15, (w - 80) / bounds.w, (h - 80) / bounds.h));
    this.pan = { x: (w - bounds.w * this.zoom) / 2 - bounds.x * this.zoom, y: (h - bounds.h * this.zoom) / 2 - bounds.y * this.zoom }; this.transform();
  }
  private zoomAt(value: number, clientX?: number, clientY?: number) {
    if (this.outline) return;
    const rect = this.canvas.getBoundingClientRect(), x = clientX == null ? rect.width / 2 : clientX - rect.left, y = clientY == null ? rect.height / 2 : clientY - rect.top;
    const next = Math.max(.15, Math.min(3, value)), ratio = next / this.zoom;
    this.pan = { x: x - (x - this.pan.x) * ratio, y: y - (y - this.pan.y) * ratio }; this.zoom = next; this.transform();
  }
  private pointerDown(e: PointerEvent) {
    if (e.button !== 0 || (e.target as Element).closest('textarea,input')) return;
    if (!this.spaceHeld && (e.target as Element).closest('button,a')) return;
    this.cancelDrag?.(); this.finishLayoutAnimation?.();
    const nodeEl = this.spaceHeld ? null : (e.target as Element).closest<HTMLElement>('.qlm-node');
    const source = nodeEl?.dataset.nodeId;
    if (this.relationSource) { e.preventDefault(); e.stopPropagation(); const from=this.relationSource; if(source && from!==source){this.cancelRelation();this.newRelation(from,source);this.suppressClickUntil=Date.now()+300;} return; }
    if (!source && !this.spaceHeld) { this.marquee(e); return; }
    if (source && e.shiftKey) { e.preventDefault(); const ids = new Set(this.selectedNodes().map(n=>n.id)); ids.has(source) ? ids.delete(source) : ids.add(source); this.selection=ids; this.selected=ids.values().next().value || '';this.paintSelection();this.renderToolbar();this.suppressClickUntil=Date.now()+300;return; }
    if (source) this.select(source);
    if (source && !this.editable()) return;
    if (this.outline && !source) return;
    const start = { x: e.clientX, y: e.clientY }, pan = { ...this.pan }; let dragging = false;
    const document = this.contentEl.ownerDocument;
    const win = document.defaultView!;
    let ghost: HTMLElement | undefined, indicator: HTMLElement | undefined, hint: HTMLElement | undefined;
    let intent: DropIntent | null = null, frame = 0;
    let pointer = { x: e.clientX, y: e.clientY, alt: e.altKey };
    const sourceNode = source ? locate(this.doc, source)?.node : undefined;
    const excluded = new Set(sourceNode ? allNodes(sourceNode).map(n => n.id) : []);
    const sourceRect = nodeEl?.getBoundingClientRect();
    const zoom = this.outline ? 1 : this.zoom;
    const movingEdges = Array.from(this.world.querySelectorAll<SVGPathElement>('.qlm-edges path')).filter(path => source && (this.freeLayout || excluded.has(path.dataset.from!) || excluded.has(path.dataset.to!))).map(path => ({ path, original: path.getAttribute('d')!, points: path.dataset.points!.split(',').map(Number) }));
    const parentIds=new Map<string,string|null>();
    const indexParents=(nodes:MapNode[],parent:string|null)=>{for(const n of nodes){parentIds.set(n.id,parent);indexParents(n.children,n.id);}};indexParents(this.doc.roots,null);
    const previewNodes = Array.from(this.world.querySelectorAll<HTMLElement>('.qlm-node')).map(el => ({ el, transform: el.style.transform, id: el.dataset.nodeId!, parent: parentIds.get(el.dataset.nodeId!) || null, x: parseFloat(el.style.left), y: parseFloat(el.style.top), w: el.offsetWidth + 36, h: el.offsetHeight }));
    const movingChildren = previewNodes.filter(({ id }) => id !== source && excluded.has(id));
    const boxes = (): DropBox[] => Array.from(this.world.querySelectorAll<HTMLElement>('.qlm-node')).map(el => {
      const r = el.getBoundingClientRect(); const id = el.dataset.nodeId!;
      return { id, parent: parentIds.get(id) || null, left: r.left, top: r.top, width: r.width, height: r.height };
    });
    const paint = () => {
      frame = 0;
      if (!dragging || !source || !ghost || !sourceRect) return;
      const bounds = this.canvas.getBoundingClientRect();
      const drift = this.outline ? { x: 0, y: 0 } : edgePan(pointer.x - bounds.left, pointer.y - bounds.top, bounds.width, bounds.height);
      if (drift.x || drift.y) { this.pan.x += drift.x; this.pan.y += drift.y; this.transform(); frame = win.requestAnimationFrame(paint); }
      ghost.setCssStyles({ transform: `translate(${pointer.x - bounds.left - (start.x - sourceRect.left)}px, ${pointer.y - bounds.top - (start.y - sourceRect.top)}px) scale(${zoom})` });
      const dx = (pointer.x - start.x - (this.pan.x - pan.x)) / zoom, dy = (pointer.y - start.y - (this.pan.y - pan.y)) / zoom;
      const stableBoxes = previewNodes.map(n=>({id:n.id,parent:n.parent,left:bounds.left+this.pan.x+n.x*zoom,top:bounds.top+this.pan.y+n.y*zoom,width:(n.w-36)*zoom,height:n.h*zoom}));
      const freeDrop = this.freeLayout && !this.outline && !pointer.alt ? resolveFreeDrop(pointer.x,pointer.y,stableBoxes,excluded,12,intent?.id) : null;
      // Only the dragged branch follows the pointer. Resolve collisions after release.
      const shifts = new Map([...excluded].map(id => [id, { x: dx, y: dy }]));
      previewNodes.forEach(({ el, id, transform }) => {
        const shift = shifts.get(id);
        if (id !== source) el.setCssStyles({ transform: shift ? `translate(${shift.x}px, ${shift.y}px)` : transform });
      });
      for (const { path, points: [a, b, c, d] } of movingEdges) {
        const from = shifts.get(path.dataset.from!), to = shifts.get(path.dataset.to!);
        path.setAttribute('d', edgePath(a + (from?.x || 0), b + (from?.y || 0), c + (to?.x || 0), d + (to?.y || 0), path.classList.contains('qlm-edge-stem') ? 'straight' : this.plugin.prefs.lineShape));
      }
      const inside = pointer.x >= bounds.left && pointer.x <= bounds.right && pointer.y >= bounds.top && pointer.y <= bounds.bottom;
      const items = (!this.freeLayout || this.outline) ? boxes() : []; const origin = items.find(b => b.id === source);
      intent = freeDrop || ((!this.freeLayout || this.outline) && inside && origin ? resolveDrop(pointer.x, pointer.y, items, origin, excluded, pointer.alt) : null);
      this.renderRelations(new Map([[source,{x:dx,y:dy}]]));
      this.world.querySelectorAll('.is-drop-target').forEach(el => el.removeClass('is-drop-target'));
      indicator!.hidden = !intent || intent.position === 'child';
      ghost.toggleClass('is-invalid', !intent && !this.freeLayout);
      const target = intent ? this.world.querySelector<HTMLElement>(`[data-node-id="${intent.id}"]`) : null;
      if (target && intent) {
        const r = target.getBoundingClientRect();
        if (intent.position === 'child') target.addClass('is-drop-target');
        else {
          indicator!.setCssStyles({
            left: (r.left - bounds.left - 5) + 'px',
            top: ((intent.position === 'before' ? r.top - 8 : r.bottom + 8) - bounds.top) + 'px',
            width: (r.width + 10) + 'px',
          });
        }
        const title = locate(this.doc, intent.id)?.node.text || '空节点';
        hint!.textContent = intent.position === 'child' ? `移入「${title}」` : `插到「${title}」${intent.position === 'before' ? '前面' : '后面'}`;
      } else hint!.textContent = this.freeLayout ? '拖到目标节点上移入 · Option 仅移动 · Esc 取消' : '移到同级空隙排序 · 移到节点右侧可移入 · Esc 取消';
      setPosition(hint!,
        Math.max(8, Math.min(bounds.width - hint!.offsetWidth - 8, pointer.x - bounds.left + 16)),
        Math.max(8, Math.min(bounds.height - 36, pointer.y - bounds.top + 24)));
    };
    const begin = () => {
      dragging = true; this.canvas.addClass('is-drag-active'); this.renderQuickTools();
      if (!source || !nodeEl || !sourceRect) return;
      e.preventDefault();
      ghost = nodeEl.cloneNode(true) as HTMLElement;
      ghost.classList.remove('is-selected', 'is-dragging'); ghost.classList.add('qlm-drag-ghost'); ghost.removeAttribute('data-node-id'); ghost.removeAttribute('role'); ghost.setAttribute('aria-hidden', 'true');
      ghost.querySelectorAll('button').forEach(el => el.remove());
      // Drop the cloned node's layout coordinates before positioning the preview.
      const width = nodeEl.offsetWidth + 'px';
      ghost.setCssStyles({ left: '', top: '', width, minWidth: width });
      this.canvas.appendChild(ghost);
      movingChildren.forEach(({ el }) => el.addClass('is-branch-moving'));
      indicator = this.canvas.createDiv({ cls: 'qlm-drop-line', attr: { 'aria-hidden': 'true' } });
      hint = this.canvas.createDiv({ cls: 'qlm-drag-hint', attr: { role: 'status' } });
      this.world.querySelectorAll<HTMLElement>('.qlm-node').forEach(el => { if (el.dataset.nodeId === source) el.addClass('is-dragging'); });
    };
    const move = (event: PointerEvent) => {
      if (Math.hypot(event.clientX - start.x, event.clientY - start.y) < 6 && !dragging) return;
      if (!dragging) begin();
      event.preventDefault();
      pointer = { x: event.clientX, y: event.clientY, alt: event.altKey };
      if (!source) { this.pan = { x: pan.x + event.clientX - start.x, y: pan.y + event.clientY - start.y }; this.transform(); }
      else if (!frame) frame = win.requestAnimationFrame(paint);
    };
    const up = (event: PointerEvent) => {
      if (frame) win.cancelAnimationFrame(frame);
      pointer = { x: event.clientX, y: event.clientY, alt: event.altKey }; paint();
      const drop = intent;
      const previous = new Map<string, { x: number; y: number }>();
      this.world.querySelectorAll<HTMLElement>('.qlm-node').forEach(el => { const r = el.getBoundingClientRect(); previous.set(el.dataset.nodeId!, { x: r.x, y: r.y }); });
      if (ghost && source) { const r = ghost.getBoundingClientRect(); previous.set(source, { x: r.x, y: r.y }); }
      const moved = dragging; cancel();
      if (moved) this.suppressClickUntil = Date.now() + 300;
      if (moved && source && drop) {
        this.dropAnimation = previous;
        this.change(() => {
          const branch = locate(this.doc,source)?.node;
          if (moveNode(this.doc,source,drop.id,drop.position)) { if (branch) allNodes(branch).forEach(n=>delete this.positions[n.id]); if (drop.position==='child') this.collapsed.delete(drop.id); }
        });
        this.dropAnimation = undefined;
      } else if (moved && source && this.freeLayout && !this.outline) {
        const before = this.positions[source] || { x: 0, y: 0 };
        this.positions[source] = { x: before.x + (pointer.x - start.x - (this.pan.x - pan.x)) / zoom, y: before.y + (pointer.y - start.y - (this.pan.y - pan.y)) / zoom };
        this.renderMap(); this.arrangeOverlaps(false, source, previous); void this.storeView();
      }
    };
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') { event.preventDefault(); event.stopImmediatePropagation(); cancel(); } };
    const cancel = () => {
      dragging = false;
      if (frame) win.cancelAnimationFrame(frame); frame = 0;
      document.removeEventListener('pointermove', move); document.removeEventListener('pointerup', up); document.removeEventListener('pointercancel', cancel); document.removeEventListener('keydown', escape, true); win.removeEventListener('blur', cancel);
      movingChildren.forEach(({ el }) => el.removeClass('is-branch-moving'));
      previewNodes.forEach(({ el, transform }) => el.setCssStyles({ transform }));
      movingEdges.forEach(({ path, original }) => path.setAttribute('d', original));
      ghost?.remove(); indicator?.remove(); hint?.remove(); this.canvas.removeClass('is-drag-active');
      this.world.querySelectorAll('.is-dragging,.is-drop-target').forEach(el => el.removeClass('is-dragging', 'is-drop-target'));
      this.cancelDrag = undefined; this.renderRelations(); this.renderQuickTools();
    };
    this.cancelDrag = cancel;
    document.addEventListener('pointermove', move); document.addEventListener('pointerup', up); document.addEventListener('pointercancel', cancel); document.addEventListener('keydown', escape, true); win.addEventListener('blur', cancel);
  }
  private keydown(e: KeyboardEvent) {
    if (this.selectedRelation && !this.inlineEditor && !this.contentEl.ownerDocument.querySelector('.modal') && !(e.target instanceof this.contentEl.ownerDocument.defaultView!.Element && e.target.closest('input,textarea,[contenteditable=true]'))) {
      if (e.key==='Delete' || e.key==='Backspace') {
        e.preventDefault();e.stopPropagation();this.cancelDrag?.();const id=this.selectedRelation;
        this.change(()=>{this.doc.relations=(this.doc.relations||[]).filter(r=>r.id!==id);this.selectedRelation='';});return;
      }
      if(e.key==='Escape'&&!this.cancelDrag){e.preventDefault();this.selectedRelation='';this.paintRelationSelection();this.setStatus('已取消选择关系线');return;}
    }
    if (e.key === 'Enter' && e.shiftKey && this.parentKey(e)) return;
    if (e.key === 'Escape' && this.relationSource) { e.preventDefault(); this.cancelRelation(); this.setStatus('已取消添加关系'); return; }
    if (e.altKey && e.key === 'ArrowLeft' && this.viewHistory.length) { e.preventDefault(); this.backView(); return; }
    if (e.key === 'Escape' && this.cancelDrag) { e.preventDefault(); e.stopPropagation();this.cancelDrag();return; }
    if (this.inlineEditor || (e.target instanceof this.contentEl.ownerDocument.defaultView!.Element && e.target.closest('button,input,textarea,[contenteditable=true]'))) return;
    if ((e.key === 'Process' || e.keyCode === 229 || e.isComposing) && !e.metaKey && !e.ctrlKey) { this.edit(this.selected, ''); return; }
    const mod = e.metaKey || e.ctrlKey, key = e.key.toLowerCase(), at = locate(this.doc, this.selected);
    let handled = true;
    if (mod && key === 'z') this.undo(e.shiftKey);
    else if (mod && key === 's') this.queueSave();
    else if (mod && e.shiftKey && key === 'f') this.toggleSpotlight();
    else if (mod && key === 'f') this.toolbar.querySelector<HTMLInputElement>('input')?.focus();
    else if (mod && key === 'c' && at) { this.clipboard = structuredClone(at.node); void navigator.clipboard.writeText(this.branchMarkdown(at.node)).catch(reportError); }
    else if (mod && key === 'v') { handled = false; }
    else if (mod && key === 'd' && at) this.change(() => at.siblings.splice(at.index + 1, 0, duplicateNode(at.node)));
    else if (e.key === 'Tab') { if (e.shiftKey && at?.parent) this.change(() => { moveNode(this.doc, at.node.id, at.parent!.id, 'after'); }); else this.add('child'); }
    else if (e.key === 'Enter') { if (mod && !e.shiftKey) this.edit(); else if (e.shiftKey) this.addParent(); else this.add('sibling'); }
    else if ((e.code === 'Space' || e.key === ' ') && !mod) { this.spaceHeld = true; this.canvas.addClass('is-space-pan'); }
    else if (e.key === 'F2') this.edit();
    else if (!mod && !e.altKey && e.key.length === 1) this.edit(this.selected, e.key);
    else if (e.key === 'Delete' || e.key === 'Backspace') this.remove();
    else if (e.key === 'Escape') { if (this.spotlight) this.toggleSpotlight(); else if (this.plugin.isImmersive(this.leaf)) this.plugin.exitImmersive(this.leaf); else if (this.viewHistory.length) this.backView(); else this.resetFilters(); }
    else if (e.key === 'ArrowLeft' && at) { if (at.node.children.length && !this.collapsed.has(at.node.id)) this.toggleFold(at.node.id); else if (at.parent) this.select(at.parent.id); }
    else if (e.key === 'ArrowRight' && at) { if (this.collapsed.has(at.node.id)) this.toggleFold(at.node.id); else if (at.node.children.length) this.select(at.node.children[0].id); }
    else if ((e.key === 'ArrowUp' || e.key === 'ArrowDown') && at) {
      const index = at.index + (e.key === 'ArrowUp' ? -1 : 1), other = at.siblings[index];
      if (other) { if (e.altKey || mod) this.change(() => { moveNode(this.doc, at.node.id, other.id, e.key === 'ArrowUp' ? 'before' : 'after'); }); else this.select(other.id); }
    }
    else handled = false;
    if (handled) { e.preventDefault(); e.stopPropagation(); }
  }
  private nodeMenu(n: MapNode, event: MouseEvent) {
    const menu = new Menu();
    const item = (title: string, action: () => unknown, icon?: string, checked?: boolean) => menu.addItem(i => { i.setTitle(title).onClick(() => { Promise.resolve(action()).catch(reportError); }); if (icon) i.setIcon(icon); if (checked !== undefined) i.setChecked(checked); });
    if (this.selectedNodes().length > 1) { item(`批量删除 ${this.selectedNodes().length} 个节点及其分支`, () => this.remove(), 'trash'); menu.addSeparator(); }
    this.addTaskMenuItems(menu);
    item('添加跨分支关系…', () => this.beginRelation(n.id), 'arrow-up-right');
    item('管理此节点的关系…', () => this.nodeRelations(n.id), 'link');
    item('恢复自动宽度', () => { delete this.widths[n.id]; this.renderMap(); void this.storeView(); });
    if (locate(this.doc, n.id)?.parent) item('拆为独立分支（包含子节点）', () => this.detachBranch(n.id), 'git-branch');
    item('新建顶层分支 · Ctrl Shift Enter', () => this.addRootBranch(), 'plus');
    item('编辑节点', () => this.edit(n.id), 'pencil'); item('添加子节点 · Tab', () => this.add('child'), 'plus'); item('添加同级 · Enter', () => this.add('sibling')); item('另起父级分支 · Shift Enter', () => this.addParent());
    menu.addSeparator();
    for (const [kind, m] of Object.entries(markers)) item(m.label + '标记', () => this.mark(kind as Marker, n.id), 'circle', nodeMarker(n) === kind);
    item('展开 / 折叠', () => this.toggleFold(n.id));
    item('保存为快捷入口', async () => {
      if (!this.file) return;
      const prefs = this.plugin.prefs.files[this.file.path] ||= {}; const bookmarks = prefs.bookmarks ||= [];
      if (!bookmarks.some(b => b.id === n.id)) bookmarks.push({ id: n.id, label: n.text });
      // Persist stable IDs before saving a bookmark.
      this.queueSave(); await this.saveQueue; await this.plugin.persist(); new Notice('已保存到“更多 → 快捷入口”');
    }, 'bookmark');
    menu.addSeparator(); item('编辑备注 / Markdown', () => this.editNote(n), 'sticky-note'); item('插入笔记双链', () => this.insertLink(n), 'link');
    item('插入库内图片', () => new FilePicker(this.app, f => /^(png|jpe?g|gif|webp|svg|avif)$/i.test(f.extension), this.nodeUpdate<TFile>(n, (current, f) => current.detail.push('\t![[' + f.path + ']]'))).open(), 'image');
    item('从电脑插入图片', () => this.pickImage(n.id), 'image-plus');
    item('节点颜色', () => this.colorMenu(n, event), 'palette');
    menu.addSeparator(); item('复制分支', () => { this.clipboard = structuredClone(n); return navigator.clipboard.writeText(this.branchMarkdown(n)); }, 'copy');
    item('复制 AI 定位信息', async () => { this.queueSave(); await this.saveQueue; await navigator.clipboard.writeText(this.location(n)); new Notice('已复制节点路径和稳定 ID'); }, 'crosshair');
    item('复制节点链接', async () => { this.queueSave(); await this.saveQueue; const params = new URLSearchParams({ vault: this.app.vault.getName(), file: this.file?.path || '', node: n.id }); await navigator.clipboard.writeText('obsidian://ql-mindmap?' + params.toString()); new Notice('已复制可打开此节点的链接'); }, 'link-2');
    item('复制此分支为同级', () => this.change(() => { const at = locate(this.doc, n.id)!; at.siblings.splice(at.index + 1, 0, duplicateNode(n)); }));
    item('删除分支 · 可撤销', () => this.remove(), 'trash'); menu.showAtMouseEvent(event);
  }
  private colorMenu(n: MapNode, event: MouseEvent) {
    const menu = new Menu();
    for (const [name, color] of [['默认', ''], ['红', 'red'], ['蓝', 'blue'], ['绿', 'green'], ['橙', 'orange'], ['紫', 'purple']]) menu.addItem(i => i.setTitle(name).setChecked(n.color === color).onClick(() => this.change(() => { n.color = color; })));
    menu.showAtMouseEvent(event);
  }
  private location(n: MapNode) { return `文件：${this.file?.path}\n节点路径：${pathTo(this.doc, n.id).map(x => x.text || '空节点').join(' > ')}\n节点 ID：${n.id}\n定位：<!--ql:id=${n.id}（元数据可能还有其他字段）\n请保留 frontmatter、缩进和节点 ID，仅修改目标分支。`; }
  private branchMarkdown(n: MapNode) { return serialize({ roots: [n], prefix: [], frontmatter: '', newline: '\n' }); }
  private nodeUpdate<T>(n: MapNode, action: (current: MapNode, value: T) => void) {
    const file = this.file;
    return (value: T) => {
      const current = this.file === file ? locate(this.doc, n.id)?.node : undefined;
      if (!current) { new Notice('原节点已删除或文件已切换，请重新选择节点。'); return; }
      this.change(() => action(current, value));
    };
  }
  private editNote(n: MapNode) { new EditModal(this.app, '编辑备注', n.detail.map(l => l.replace(/^\t|^ {1,4}/, '')).join('\n'), true, this.nodeUpdate<string>(n, (current, value) => { current.detail = value ? value.split('\n').map(l => '\t' + l) : []; })).open(); }
  private showNote(n: MapNode) {
    const modal = new Modal(this.app); modal.titleEl.setText(n.text || '节点备注'); modal.contentEl.addClass('qlm-modal');
    const content = modal.contentEl.createDiv('qlm-note-content');
    MarkdownRenderer.render(this.app, n.detail.map(l => l.replace(/^\t|^ {1,4}/, '')).join('\n'), content, this.file?.path || '', this.renderComponent).catch(reportError);
    button(modal.contentEl, '编辑备注', () => { modal.close(); this.editNote(n); }); modal.open();
  }
  private insertLink(n: MapNode) { new FilePicker(this.app, f => f.extension === 'md', this.nodeUpdate<TFile>(n, (current, file) => { current.text += ` [[${file.path}|${file.basename}]]`; })).open(); }
  private pickImage(id: string) {
    const input = this.contentEl.createEl('input', { type: 'file', attr: { accept: 'image/*' }, cls: 'qlm-file-input' });
    input.addEventListener('change', () => { for (const file of Array.from(input.files || [])) this.attachImage(file, id).catch(reportError); input.remove(); }); input.click();
  }
  private async attachImage(blob: File | Blob, id: string) {
    if (!this.editable()) return;
    const mapFile = this.file, n = locate(this.doc, id)?.node; if (!n || !mapFile) return;
    const folder = 'QL-MindMaps/附件'; await this.plugin.ensureFolder(folder);
    const ext = ({ 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif', 'image/svg+xml': 'svg', 'image/avif': 'avif' } as Record<string, string>)[blob.type];
    if (!ext) { new Notice('暂不支持这种图片格式'); return; }
    if (blob.size > 25 * 1024 * 1024) { new Notice('请选择小于 25 MB 的图片'); return; }
    const file = await this.app.vault.createBinary(this.plugin.uniquePath(folder, '图片-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6), ext), await blob.arrayBuffer());
    const current = locate(this.doc, id)?.node;
    if (this.file !== mapFile || !current) { new Notice('图片已保存到附件目录，请在目标导图插入。'); return; }
    this.change(() => current.detail.push('\t![[' + file.path + ']]'));
  }
  private paste(e: ClipboardEvent) {
    if (e.target instanceof this.contentEl.ownerDocument.defaultView!.Element && e.target.closest('input,textarea,[contenteditable=true]')) return;
    const image = Array.from(e.clipboardData?.items || []).find(i => i.type.startsWith('image/'))?.getAsFile();
    if (image) { e.preventDefault(); this.attachImage(image, this.selected).catch(reportError); return; }
    const text = e.clipboardData?.getData('text/plain');
    const at = locate(this.doc, this.selected); if (!text || !at) return;
    e.preventDefault();
    this.change(() => {
      if (this.clipboard && text === this.branchMarkdown(this.clipboard)) at.node.children.push(duplicateNode(this.clipboard));
      else { const doc = parse(text); if (doc.roots.length && !doc.prefix.some(l => l.trim())) doc.roots.forEach(n => at.node.children.push(duplicateNode(n))); else text.trim().split('\n').filter(l => l.trim()).forEach(l => at.node.children.push(node(l.trim()))); }
      this.collapsed.delete(at.node.id);
    });
  }
  private moreMenu(anchor: HTMLElement) {
    const menu = new Menu();
    const item = (title: string, action: () => unknown) => menu.addItem(i => i.setTitle(title).onClick(() => { Promise.resolve(action()).catch(reportError); }));
    item('整理重叠并舒展分支', () => { this.finishEdit(true); this.cancelDrag?.(); this.arrangeOverlaps(true); void this.storeView(); });
    item('重置自由布局位置', () => { this.positions = {}; this.foldOffsets = {}; this.renderMap(); this.arrangeOverlaps(); this.fit(); void this.storeView(); });
    item('撤销 · ⌘Z', () => this.undo()); item('重做 · ⌘⇧Z', () => this.undo(true));
    menu.addSeparator();
    item('重命名导图', () => { if (!this.file) return; const f = this.file; new EditModal(this.app, '重命名导图', f.basename, false, async value => { if (value.trim() && value.trim() !== f.basename) { await this.saveQueue; await this.app.fileManager.renameFile(f, this.plugin.uniquePath(f.parent?.path || '', value)); } }).open(); });
    item('打开 Markdown 源文件', async () => { if (!this.file) return; await this.saveQueue; const leaf = this.app.workspace.getLeaf('tab'); this.plugin.sourceLeaves.add(leaf); await leaf.openFile(this.file); });
    item('新建导图', () => this.plugin.createMap()); item('选择笔记导入副本', () => new FilePicker(this.app, f => f.extension === 'md', f => this.plugin.importFile(f)).open());
    menu.addSeparator();
    item('保存历史快照', async () => { if (this.file) { await this.saveQueue; await this.plugin.snapshot(this.file.path, serialize(this.doc), '手动快照'); new Notice('快照已保存'); } });
    item('查看 / 恢复历史', () => this.history()); item('快捷入口', () => this.bookmarks());
    menu.addSeparator();
    for (const [name, theme] of [['跟随 Obsidian 主题', 'auto'], ['纸白主题', 'paper'], ['暖纸主题', 'warm'], ['深色主题', 'dark']]) item(name, async () => { this.plugin.prefs.theme = theme; await this.plugin.persist(); this.render(); });
    menu.addSeparator(); item('导出 Markdown 副本', () => this.exportMarkdown()); item('导出 SVG（当前可见导图）', () => this.exportSvg()); item('操作说明', () => this.help());
    const rect = anchor.getBoundingClientRect(); menu.showAtPosition({ x: rect.right - 220, y: rect.bottom });
  }
  private history() {
    if (!this.file) return;
    const modal = new Modal(this.app); modal.titleEl.setText('历史快照'); modal.contentEl.addClass('qlm-modal');
    const items = this.plugin.prefs.history[this.file.path] || [];
    if (!items.length) modal.contentEl.createEl('p', { text: '首次编辑前自动保存一份。也可在“更多”中手动保存，最多保留 30 份。' });
    for (const snapshot of [...items].reverse()) {
      const row = modal.contentEl.createDiv('qlm-history-row');
      row.createSpan({ text: new Date(snapshot.time).toLocaleString() + ' · ' + snapshot.label });
      button(row, '预览', () => { const view = new Modal(this.app); view.titleEl.setText('快照预览'); view.contentEl.createEl('pre', { text: snapshot.text, cls: 'qlm-snapshot-preview' }); view.open(); });
      button(row, '恢复', async () => { if (!this.file) return; await this.plugin.snapshot(this.file.path, serialize(this.doc), '恢复前备份'); this.change(() => { this.doc = parse(snapshot.text); this.selected = this.doc.roots[0]?.id || ''; }); modal.close(); this.fit(); });
    }
    modal.open();
  }
  private bookmarks() {
    if (!this.file) return;
    const modal = new Modal(this.app); modal.titleEl.setText('快捷入口');
    const prefs = this.plugin.prefs.files[this.file.path] ||= {}, bookmarks = prefs.bookmarks ||= [];
    if (!bookmarks.length) modal.contentEl.createEl('p', { text: '右键节点 → 保存为快捷入口。' });
    for (const bookmark of bookmarks) {
      const row = modal.contentEl.createDiv('qlm-history-row');
      const exists = locate(this.doc, bookmark.id);
      button(row, exists?.node.text || bookmark.label + '（节点已删除）', () => { if (exists) { this.focusNode(bookmark.id); modal.close(); } });
      button(row, '移除', async () => { prefs.bookmarks = bookmarks.filter(b => b.id !== bookmark.id); await this.plugin.persist(); modal.close(); this.bookmarks(); });
    }
    modal.open();
  }
  private async exportMarkdown() {
    if (!this.file) return;
    const path = this.plugin.uniquePath(this.file.parent?.path || '', this.file.basename + ' - 导出');
    await this.app.vault.create(path, serialize(this.doc)); new Notice('已导出：' + path);
  }
  private async exportSvg() {
    if (!this.file || this.outline) { new Notice('请先切换到导图视图。'); return; }
    const escape = (text: string) => text.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[c]!));
    this.applyLineStyle();
    const style = this.contentEl.win.getComputedStyle(this.contentEl);
    this.finishLayoutAnimation?.();
    const bounds = this.visibleBounds();
    const edges = Array.from(this.world.querySelectorAll<SVGPathElement>('.qlm-edges path')).map(path => {
      const copy = path.cloneNode(true) as SVGPathElement, paint = this.contentEl.win.getComputedStyle(path);
      for (const key of ['stroke', 'stroke-width', 'stroke-dasharray', 'opacity']) copy.setAttribute(key, paint.getPropertyValue(key));
      return copy.outerHTML;
    }).join('');
    const boxes = Array.from(this.world.querySelectorAll<HTMLElement>('.qlm-node')).map(el => {
      const n = locate(this.doc, el.dataset.nodeId!)!.node, x = parseFloat(el.style.left), y = parseFloat(el.style.top);
      const lines = (n.text || '空节点').match(/.{1,20}/gu) || [''];
      return `<g><rect x="${x}" y="${y}" width="${el.offsetWidth}" height="${el.offsetHeight}" rx="10" fill="${escape(this.contentEl.win.getComputedStyle(el).backgroundColor)}" stroke="#d4d4d8"/><text x="${x + 12}" y="${y + 24}" font-size="14" font-family="system-ui, sans-serif" fill="${escape(this.contentEl.win.getComputedStyle(el).color)}">${lines.map((line, i) => `<tspan x="${x + 12}" dy="${i ? 19 : 0}">${escape(line)}</tspan>`).join('')}</text></g>`;
    }).join('');
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${bounds.w}" height="${bounds.h}" viewBox="${bounds.x} ${bounds.y} ${bounds.w} ${bounds.h}"><rect x="${bounds.x}" y="${bounds.y}" width="${bounds.w}" height="${bounds.h}" fill="${escape(style.backgroundColor)}"/><g fill="none" stroke="${escape(style.getPropertyValue('--ql-edge'))}" stroke-width="${escape(style.getPropertyValue('--ql-edge-width'))}" stroke-dasharray="${escape(style.getPropertyValue('--ql-edge-dash'))}" stroke-linecap="round" stroke-linejoin="round">${edges}</g>${boxes}</svg>`;
    const folder = 'QL-MindMaps/导出'; await this.plugin.ensureFolder(folder);
    const path = this.plugin.uniquePath(folder, this.file.basename, 'svg'); await this.app.vault.create(path, svg); new Notice('已导出 SVG：' + path + '（文字与结构；图片请使用 Markdown 副本）');
  }
  private help() {
    const modal = new Modal(this.app); modal.titleEl.setText('QL Mind Map · 操作说明');
    modal.contentEl.addClass('qlm-help');
    modal.contentEl.createEl('p', {text:'先看第一节就能开始使用。其他功能按需要展开，也可以搜索“拖动”“待办”“关系线”等关键词。'});
    const search = modal.contentEl.createEl('input', {type:'search', attr:{placeholder:'搜索功能或操作…','aria-label':'搜索操作说明'}});
    const empty = modal.contentEl.createEl('p',{text:'没有找到相关说明，试试换一个关键词。'}); empty.hidden=true;
    const panels = helpSections.map((section,index)=>{
      const details=modal.contentEl.createEl('details'); details.open=index===0;
      details.createEl('summary',{text:section.title});
      const list=details.createEl('ul');section.items.forEach(text=>list.createEl('li',{text}));
      return {details,text:section.title+' '+section.items.join(' ')};
    });
    search.addEventListener('input',()=>{const query=search.value.trim().toLocaleLowerCase();let count=0;
      panels.forEach(({details,text},index)=>{details.hidden=!!query&&!text.toLocaleLowerCase().includes(query);details.open=!!query||index===0;if(!details.hidden)count++;});empty.hidden=count>0;
    });
    modal.contentEl.createEl('p',{cls:'setting-item-description',text:'QL Mind Map '+this.plugin.manifest.version});modal.open();
  }
}
