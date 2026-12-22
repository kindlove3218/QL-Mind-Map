import { FileView, Notice, Plugin, TFile, TFolder, WorkspaceLeaf, normalizePath, requireApiVersion } from 'obsidian';
import { FilePicker, reportError } from './dialogs';
import { MindMapSettings } from './settings';
import { importMarkdown, isOwnMap, serialize, template } from './model';
import { Preferences, relocateMaps, archiveMap, addSnapshot } from './storage';
import { MindMapView, VIEW } from './mind-map-view';

const DEFAULTS: Preferences = { theme: 'auto', folder: 'QL-MindMaps', autoOpen: true, files: {}, history: {} };

export default class MindMapPlugin extends Plugin {
  prefs: Preferences = structuredClone(DEFAULTS);
  private settingsQueue: Promise<unknown> = Promise.resolve();
  private opening = new WeakMap<WorkspaceLeaf, TFile>();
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
      if (relocateMaps(this.prefs, oldPath, file.path, file instanceof TFolder)) {
        void this.persist().catch(reportError);
      }
    }));
    this.registerEvent(this.app.vault.on('delete', file => {
      if (archiveMap(this.prefs, file.path)) void this.persist().catch(reportError);
    }));
  }
  private autoOpenMaps() {
    for (const leaf of [...this.app.workspace.getLeavesOfType('markdown'), ...this.app.workspace.getLeavesOfType(VIEW)]) {
      const file = (leaf.view as FileView).file;
      if (!file || this.opening.get(leaf) === file) continue;
      this.opening.set(leaf, file);
      this.app.vault.cachedRead(file).then(async text => {
        if (this.opening.get(leaf) !== file || (leaf.view as FileView).file !== file) return;
        const type = leaf.view.getViewType();
        if (type === VIEW && !isOwnMap(text)) {
          this.exitImmersive(leaf);
          await leaf.setViewState({ type: 'markdown', state: { file: file.path } });
        } else if (type === 'markdown' && this.prefs.autoOpen && !this.sourceLeaves.has(leaf) && isOwnMap(text)) {
          // Keep background leaves in the background when restoring a workspace.
          await leaf.setViewState({ type: VIEW, state: { file: file.path } });
        }
      }).catch(reportError).finally(() => { if (this.opening.get(leaf) === file) this.opening.delete(leaf); });
    }
  }
  onunload() {
    this.exitImmersive();
    this.app.workspace.getLeavesOfType(VIEW).forEach(leaf => {
      const file = (leaf.view as MindMapView).file;
      if (file) void leaf.setViewState({ type: 'markdown', state: { file: file.path } });
    });
  }
  private persistPending = false;
  private persistFailed = false;
  whenPersisted() {
    return this.persistFailed ? this.persist() : this.settingsQueue;
  }
  persist() {
    // Combine requests that target the same pending write. A change made while
    // saveData runs always queues a subsequent write and gets its own promise.
    if (this.persistPending) return this.settingsQueue;
    this.persistPending = true;
    this.settingsQueue = this.settingsQueue.catch(() => {}).then(async () => {
      this.persistPending = false;
      try {
        await this.saveData(this.prefs);
        this.persistFailed = false;
      } catch (error) {
        this.persistFailed = true;
        throw error;
      }
    });
    return this.settingsQueue;
  }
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
  refreshViews() {
    for (const leaf of this.app.workspace.getLeavesOfType(VIEW)) {
      if (leaf.view instanceof MindMapView) leaf.view.render();
    }
  }
  async snapshot(path: string, text: string, label: string) {
    if (addSnapshot(this.prefs, path, text, label)) await this.persist();
    else await this.whenPersisted();
  }
}
