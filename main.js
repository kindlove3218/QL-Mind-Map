"use strict";
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// src/main.ts
var main_exports = {};
__export(main_exports, {
  default: () => MindMapPlugin
});
module.exports = __toCommonJS(main_exports);
var import_obsidian5 = require("obsidian");

// src/dialogs.ts
var import_obsidian = require("obsidian");
function button(parent, label, action, hint = label, cls = "") {
  const el = parent.createEl("button", { text: label, cls, attr: { "aria-label": hint } });
  el.addEventListener("click", () => {
    Promise.resolve(action()).catch(reportError);
  });
  return el;
}
function reportError(error) {
  console.error("[QL Mind Map]", error);
  new import_obsidian.Notice("QL Mind Map\uFF1A" + (error instanceof Error ? error.message : String(error)), 8e3);
}
var EditModal = class extends import_obsidian.Modal {
  constructor(app, heading, value, multiline, done) {
    super(app);
    this.heading = heading;
    this.value = value;
    this.multiline = multiline;
    this.done = done;
  }
  onOpen() {
    this.titleEl.setText(this.heading);
    this.contentEl.addClass("qlm-modal");
    const input = this.multiline ? this.contentEl.createEl("textarea", { cls: "qlm-edit-detail" }) : this.contentEl.createEl("input", { type: "text" });
    input.value = this.value;
    input.setAttr("aria-label", this.heading);
    if (this.multiline) this.contentEl.createEl("p", { text: "\u652F\u6301 Markdown\u3001[[\u7B14\u8BB0\u94FE\u63A5]] \u548C ![[\u672C\u5730\u56FE\u7247]]\u3002\u2318 Enter \u4FDD\u5B58\u3002", cls: "qlm-muted" });
    const actions = this.contentEl.createDiv("qlm-modal-actions");
    const save = () => {
      const result = this.done(input.value);
      if (result === false) return;
      this.close();
      Promise.resolve(result).catch(reportError);
    };
    button(actions, "\u53D6\u6D88", () => this.close());
    button(actions, "\u4FDD\u5B58", save, "\u4FDD\u5B58", "mod-cta");
    input.addEventListener("keydown", (event) => {
      const e = event;
      if (e.key === "Enter" && (!this.multiline || e.metaKey || e.ctrlKey) && !e.isComposing) {
        e.preventDefault();
        save();
      }
    });
    input.focus();
    if (!this.multiline) input.select();
  }
};
var ImagePreview = class extends import_obsidian.Modal {
  constructor(app, file) {
    super(app);
    this.file = file;
  }
  onOpen() {
    this.modalEl.addClass("qlm-image-modal");
    this.titleEl.setText(this.file.basename);
    const controls = this.contentEl.createDiv("qlm-preview-controls");
    const frame = this.contentEl.createDiv("qlm-preview-frame");
    const img = frame.createEl("img", { attr: { src: this.app.vault.getResourcePath(this.file), alt: this.file.basename } });
    button(controls, "\u9002\u5E94\u7A97\u53E3", () => frame.removeClass("is-actual"));
    button(controls, "\u539F\u59CB\u5C3A\u5BF8", () => frame.addClass("is-actual"));
    button(controls, "\u5173\u95ED", () => this.close());
    img.addEventListener("dblclick", () => frame.toggleClass("is-actual", !frame.hasClass("is-actual")));
  }
};
var FilePicker = class extends import_obsidian.FuzzySuggestModal {
  constructor(app, filter, chosen) {
    super(app);
    this.filter = filter;
    this.chosen = chosen;
    this.setPlaceholder("\u641C\u7D22\u7B14\u8BB0\u6216\u9644\u4EF6\u2026");
  }
  getItems() {
    return this.app.vault.getFiles().filter(this.filter);
  }
  getItemText(file) {
    return file.path;
  }
  onChooseItem(file) {
    Promise.resolve(this.chosen(file)).catch(reportError);
  }
};

// src/settings.ts
var import_obsidian2 = require("obsidian");

// src/lines.ts
function rgb(value) {
  const hex = value.match(/^#([0-9a-f]{6}|[0-9a-f]{3})$/i)?.[1];
  if (hex) {
    const h = hex.length === 3 ? [...hex].map((c) => c + c).join("") : hex;
    return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
  }
  const normalized = value.startsWith("color(srgb") ? value.replace("color(srgb", "") : value.replace(/^rgba?\(/, "");
  const numbers = normalized.match(/[\d.]+/g)?.slice(0, 3).map(Number);
  return numbers?.length === 3 ? numbers.map((n) => Math.round(Math.max(0, Math.min(255, n * (value.startsWith("color(srgb") ? 255 : 1))))) : [255, 255, 255];
}
function contrast(a, b) {
  const lum = (c) => c.map((x2) => {
    const s = x2 / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  }).reduce((s, x2, i) => s + x2 * [0.2126, 0.7152, 0.0722][i], 0);
  const x = lum(a), y = lum(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}
function lineColor(background, mode = "auto", custom) {
  if (mode === "custom" && custom && /^#[0-9a-f]{6}$/i.test(custom)) return custom;
  const bg = rgb(background), black = [0, 0, 0], white = [255, 255, 255];
  const end = contrast(bg, black) > contrast(bg, white) ? black : white;
  let color = bg.map((n) => 255 - n);
  if (mode !== "inverse" || contrast(bg, color) < 3) {
    color = end;
    for (let alpha = 0.5; alpha <= 1; alpha += 0.025) {
      const candidate = bg.map((n, i) => Math.round(n + (end[i] - n) * alpha));
      if (contrast(bg, candidate) >= 3) {
        color = candidate;
        break;
      }
    }
  }
  return "#" + color.map((n) => n.toString(16).padStart(2, "0")).join("");
}
function edgePath(a, b, c, d, shape = "curve") {
  if (shape === "straight") return `M ${a} ${b} L ${c} ${d}`;
  if (shape === "elbow") {
    const mid = (a + c) / 2;
    return `M ${a} ${b} H ${mid} V ${d} H ${c}`;
  }
  return `M ${a} ${b} C ${a + (c - a) / 2} ${b}, ${c - (c - a) / 2} ${d}, ${c} ${d}`;
}

// src/palettes.ts
var palettes = {
  theme: { name: "\u8DDF\u968F\u4E3B\u9898", colors: [] },
  meadow: { name: "\u6797\u95F4", colors: ["#478568", "#5687a6", "#b88a47", "#9372a6", "#ac6666"] },
  ocean: { name: "\u6D77\u5CB8", colors: ["#347eac", "#458f92", "#6676ad", "#429575", "#937fa8"] },
  sunset: { name: "\u65E5\u843D", colors: ["#c47546", "#bf657d", "#a18145", "#9271a6", "#65888c"] },
  candy: { name: "\u7F24\u7EB7", colors: ["#bd6080", "#648ac4", "#7e9e50", "#b58b3e", "#9670b5"] },
  graphite: { name: "\u77F3\u58A8", colors: ["#717985", "#8a7e73", "#6f8682", "#80788d"] }
};
function readableColor(color, background) {
  const original = rgb(color), bg = rgb(background), end = contrast(bg, [0, 0, 0]) > contrast(bg, [255, 255, 255]) ? 0 : 255;
  for (let step = 0; step <= 20; step++) {
    const c = original.map((n) => Math.round(n + (end - n) * step / 20));
    if (contrast(c, bg) >= 3) return "#" + c.map((n) => n.toString(16).padStart(2, "0")).join("");
  }
  return end ? "#ffffff" : "#000000";
}

// src/settings.ts
function appearance(el, plugin) {
  el.addClass("qlm-appearance");
  new import_obsidian2.Setting(el).setName("\u753B\u5E03\u4E0E\u8282\u70B9").setHeading();
  const update = async () => {
    await plugin.persist();
    plugin.refreshViews();
  };
  const addSlider = (setting, key, min, max, step, fallback) => {
    setting.addSlider((slider) => {
      slider.setLimits(min, max, step).setValue(plugin.prefs[key] || fallback);
      if (!(0, import_obsidian2.requireApiVersion)("1.13.0")) {
        const input = slider.sliderEl;
        const value = setting.controlEl.createEl("output", { text: input.value });
        input.addEventListener("input", () => {
          value.value = input.value;
        });
      }
      slider.onChange(async (value) => {
        plugin.prefs[key] = value;
        await update();
      });
    });
  };
  const schemes = el.createDiv("qlm-palettes");
  for (const [id, scheme] of Object.entries(palettes)) {
    const card = schemes.createEl("button", { cls: "qlm-palette-card", attr: { "aria-pressed": String((plugin.prefs.palette || "theme") === id) } });
    card.createSpan({ text: scheme.name });
    const dots = card.createSpan("qlm-palette-dots");
    for (const color of scheme.colors) dots.createSpan().setCssStyles({ backgroundColor: color });
    card.addEventListener("click", async () => {
      plugin.prefs.palette = id;
      await update();
      el.empty();
      appearance(el, plugin);
    });
  }
  el.createEl("p", { cls: "setting-item-description", text: "\u914D\u8272\u6309\u5C42\u7EA7\u5E94\u7528\u4E8E\u6240\u6709\u5BFC\u56FE\uFF1A\u540C\u5C42\u8282\u70B9\u540C\u8272\uFF0C\u4E0D\u540C\u5C42\u7EA7\u4F9D\u6B21\u533A\u5206\u3002\u81EA\u5B9A\u4E49\u8282\u70B9\u989C\u8272\u3001\u8282\u70B9\u80CC\u666F\u53CA\u8FDE\u7EBF\u989C\u8272\u8BBE\u7F6E\u4F18\u5148\u3002" });
  new import_obsidian2.Setting(el).setName("\u753B\u5E03\u4E3B\u9898").setDesc("\u8DDF\u968F\u4E3B\u9898\u65F6\uFF0C\u80CC\u666F\u4E0E\u6587\u5B57\u4F1A\u968F Obsidian \u7684\u660E\u6697\u6A21\u5F0F\u548C\u4E3B\u9898\u81EA\u52A8\u53D8\u5316\u3002").addDropdown((d) => d.addOptions({ auto: "\u8DDF\u968F Obsidian \u4E3B\u9898", paper: "\u7EB8\u767D", warm: "\u6696\u7EB8", dark: "\u6DF1\u8272" }).setValue(plugin.prefs.theme).onChange(async (v) => {
    plugin.prefs.theme = v;
    await update();
  }));
  for (const [key, label, fallback] of [["background", "\u753B\u5E03\u80CC\u666F", "#ffffff"], ["surface", "\u8282\u70B9\u80CC\u666F", "#f5f5f6"], ["ink", "\u6587\u5B57\u989C\u8272", "#30343b"]]) {
    new import_obsidian2.Setting(el).setName(label).setDesc(plugin.prefs[key] ? "\u5DF2\u4F7F\u7528\u81EA\u5B9A\u4E49\u989C\u8272" : "\u4F7F\u7528\u6240\u9009\u4E3B\u9898\u7684\u989C\u8272").addColorPicker((c) => c.setValue(plugin.prefs[key] || fallback).onChange(async (v) => {
      plugin.prefs[key] = v;
      await update();
    })).addButton((b) => b.setButtonText("\u6062\u590D\u4E3B\u9898").onClick(async () => {
      delete plugin.prefs[key];
      await update();
      el.empty();
      appearance(el, plugin);
    }));
  }
  new import_obsidian2.Setting(el).setName("\u677E\u624B\u540E\u5E73\u6ED1\u6574\u7406").setDesc("\u62D6\u52A8\u65F6\u5176\u4ED6\u8282\u70B9\u4FDD\u6301\u539F\u4F4D\uFF0C\u677E\u624B\u540E\u81EA\u52A8\u6574\u7406\u91CD\u53E0\u5E76\u8212\u5C55\u5206\u652F\u3002\u6B64\u5F00\u5173\u63A7\u5236\u6574\u7406\u52A8\u753B\u3002").addToggle((t) => t.setValue(plugin.prefs.smoothMotion !== false).onChange(async (value) => {
    plugin.prefs.smoothMotion = value;
    await update();
  }));
  new import_obsidian2.Setting(el).setName("\u8282\u70B9\u5FEB\u6377\u5DE5\u5177\u6761").setDesc("\u5728\u9009\u4E2D\u8282\u70B9\u65C1\u663E\u793A\u5B50\u8282\u70B9\u3001\u5F85\u529E\u3001\u5907\u6CE8\u3001\u5173\u7CFB\u7EBF\u548C\u6837\u5F0F\uFF1B\u7F16\u8F91\u548C\u62D6\u52A8\u65F6\u9690\u85CF\u3002").addDropdown((d) => d.addOptions({ select: "\u9009\u4E2D\u65F6\u663E\u793A", repeat: "\u518D\u6B21\u70B9\u51FB\u8282\u70B9\u65F6\u663E\u793A", off: "\u5173\u95ED" }).setValue(plugin.prefs.nodeTools || "select").onChange(async (value) => {
    plugin.prefs.nodeTools = value;
    await update();
  }));
  new import_obsidian2.Setting(el).setName("\u5F85\u529E\u8FDB\u5EA6\u6761").setDesc("\u663E\u793A\u6BCD\u8282\u70B9\u7684\u6C47\u603B\u8FDB\u5EA6\u6761\uFF1B\u5173\u95ED\u540E\u4ECD\u663E\u793A\u5B8C\u6210\u6570\u91CF\u3002").addToggle((t) => t.setValue(plugin.prefs.taskProgressBar !== false).onChange(async (value) => {
    plugin.prefs.taskProgressBar = value;
    await update();
  }));
  addSlider(new import_obsidian2.Setting(el).setName("\u8282\u70B9\u5B57\u53F7"), "fontSize", 11, 24, 1, 13);
  new import_obsidian2.Setting(el).setName("\u8FDE\u63A5\u7EBF").setHeading();
  new import_obsidian2.Setting(el).setName("\u8FDE\u7EBF\u989C\u8272\u6A21\u5F0F").setDesc("\u81EA\u52A8\u53CD\u5DEE\u4F1A\u968F\u5B9E\u9645\u753B\u5E03\u80CC\u666F\u66F4\u65B0\uFF1B\u53CD\u8272\u5728\u7070\u8272\u80CC\u666F\u4E0A\u4F1A\u81EA\u52A8\u589E\u5F3A\u5BF9\u6BD4\u3002").addDropdown((d) => d.addOptions({ auto: "\u81EA\u52A8\u53CD\u5DEE\uFF08\u63A8\u8350\uFF09", inverse: "\u80CC\u666F\u53CD\u8272", custom: "\u81EA\u5B9A\u4E49\u989C\u8272" }).setValue(plugin.prefs.lineMode || "auto").onChange(async (value) => {
    plugin.prefs.lineMode = value;
    await update();
  }));
  new import_obsidian2.Setting(el).setName("\u81EA\u5B9A\u4E49\u8FDE\u7EBF\u989C\u8272").setDesc("\u9009\u62E9\u989C\u8272\u540E\u5207\u6362\u4E3A\u81EA\u5B9A\u4E49\u6A21\u5F0F\u3002").addColorPicker((c) => c.setValue(plugin.prefs.lineColor || "#9aa8bd").onChange(async (value) => {
    plugin.prefs.lineColor = value;
    plugin.prefs.lineMode = "custom";
    await update();
  }));
  addSlider(new import_obsidian2.Setting(el).setName("\u8FDE\u7EBF\u7C97\u7EC6").setDesc("\u7F29\u653E\u753B\u5E03\u65F6\u4FDD\u6301\u5C4F\u5E55\u4E0A\u7684\u7EBF\u6761\u7C97\u7EC6\u3002"), "lineWidth", 1, 5, 0.5, 2);
  new import_obsidian2.Setting(el).setName("\u8FDE\u7EBF\u5F62\u72B6").addDropdown((d) => d.addOptions({ curve: "\u5E73\u6ED1\u66F2\u7EBF", straight: "\u76F4\u7EBF", elbow: "\u6298\u7EBF" }).setValue(plugin.prefs.lineShape || "curve").onChange(async (value) => {
    plugin.prefs.lineShape = value;
    await update();
  }));
  new import_obsidian2.Setting(el).setName("\u7EBF\u578B").addDropdown((d) => d.addOptions({ solid: "\u5B9E\u7EBF", dash: "\u865A\u7EBF", dot: "\u70B9\u7EBF" }).setValue(plugin.prefs.linePattern || "solid").onChange(async (value) => {
    plugin.prefs.linePattern = value;
    await update();
  }));
  new import_obsidian2.Setting(el).setName("\u91CD\u7F6E\u6837\u5F0F").addButton((b) => b.setButtonText("\u5168\u90E8\u8DDF\u968F\u4E3B\u9898").onClick(async () => {
    plugin.prefs.theme = "auto";
    delete plugin.prefs.palette;
    delete plugin.prefs.background;
    delete plugin.prefs.surface;
    delete plugin.prefs.ink;
    delete plugin.prefs.fontSize;
    delete plugin.prefs.lineMode;
    delete plugin.prefs.lineColor;
    delete plugin.prefs.lineWidth;
    delete plugin.prefs.lineShape;
    delete plugin.prefs.linePattern;
    await update();
    el.empty();
    appearance(el, plugin);
  }));
}
var AppearanceModal = class extends import_obsidian2.Modal {
  constructor(app, plugin) {
    super(app);
    this.plugin = plugin;
  }
  onOpen() {
    this.modalEl.addClass("qlm-appearance-modal");
    this.titleEl.setText("\u5BFC\u56FE\u683C\u5F0F\u4E0E\u6837\u5F0F");
    appearance(this.contentEl.createDiv(), this.plugin);
    button(this.contentEl, "\u5173\u95ED", () => this.close());
  }
};
var FolderPicker = class extends import_obsidian2.FuzzySuggestModal {
  constructor(app, chosen) {
    super(app);
    this.chosen = chosen;
    this.setPlaceholder("\u641C\u7D22\u9ED8\u8BA4\u4FDD\u5B58\u6587\u4EF6\u5939\u2026");
  }
  getItems() {
    return this.app.vault.getAllLoadedFiles().filter((f) => f instanceof import_obsidian2.TFolder);
  }
  getItemText(folder) {
    return folder.isRoot() ? "\u4ED3\u5E93\u6839\u76EE\u5F55" : folder.path;
  }
  onChooseItem(folder) {
    this.chosen(folder.isRoot() ? "" : folder.path);
  }
};
function showArchived(plugin) {
  const modal = new import_obsidian2.Modal(plugin.app);
  modal.titleEl.setText("\u5DF2\u79FB\u9664\u5BFC\u56FE\u7684\u8BB0\u5F55");
  const items = plugin.prefs.archived || [];
  if (!items.length) modal.contentEl.createEl("p", { text: "\u6CA1\u6709\u5DF2\u79FB\u9664\u7684\u8BB0\u5F55\u3002" });
  for (const item of [...items].reverse()) {
    const row = modal.contentEl.createDiv("qlm-history-row");
    row.createSpan({ text: item.path + " \xB7 " + new Date(item.removedAt).toLocaleString() });
    if (item.snapshots.length) {
      button(row, "\u67E5\u770B\u5FEB\u7167", () => {
        const list = new import_obsidian2.Modal(plugin.app);
        list.titleEl.setText(item.path);
        for (const snapshot of [...item.snapshots].reverse()) {
          const entry = list.contentEl.createDiv("qlm-history-row");
          entry.createSpan({ text: new Date(snapshot.time).toLocaleString() + " \xB7 " + snapshot.label });
          button(entry, "\u9884\u89C8", () => {
            const view = new import_obsidian2.Modal(plugin.app);
            view.contentEl.createEl("pre", { text: snapshot.text, cls: "qlm-snapshot-preview" });
            view.open();
          });
          button(entry, "\u53E6\u5B58\u4E3A\u65B0\u5BFC\u56FE", async () => {
            await plugin.ensureFolder(plugin.prefs.folder);
            const title = item.path.split("/").pop().replace(/\.md$/i, "");
            const path = plugin.uniquePath(plugin.prefs.folder, title + " - \u627E\u56DE");
            const copy = await plugin.app.vault.create(path, snapshot.text);
            if (item.prefs) plugin.prefs.files[copy.path] = structuredClone(item.prefs);
            plugin.prefs.history[copy.path] = structuredClone(item.snapshots);
            await plugin.persist();
            new import_obsidian2.Notice("\u5DF2\u53E6\u5B58\u4E3A " + copy.path);
          });
        }
        list.open();
      });
    }
    button(row, "\u79FB\u9664\u8BB0\u5F55", () => {
      const confirm = new import_obsidian2.Modal(plugin.app);
      confirm.titleEl.setText("\u6C38\u4E45\u79FB\u9664\u6B64\u8BB0\u5F55\u548C\u6240\u6709\u5FEB\u7167\uFF1F");
      confirm.contentEl.createEl("p", { text: item.path + " \xB7 \u4E0D\u4F1A\u4FEE\u6539 Markdown \u6587\u4EF6\u3002" });
      button(confirm.contentEl, "\u53D6\u6D88", () => confirm.close());
      button(confirm.contentEl, "\u786E\u8BA4\u79FB\u9664", async () => {
        const index = items.indexOf(item);
        if (index === -1) return;
        items.splice(index, 1);
        try {
          await plugin.persist();
        } catch (error) {
          items.splice(index, 0, item);
          throw error;
        }
        confirm.close();
        modal.close();
        showArchived(plugin);
      }, "\u6C38\u4E45\u79FB\u9664", "mod-warning");
      confirm.open();
    });
  }
  modal.open();
}
var MindMapSettings = class extends import_obsidian2.PluginSettingTab {
  constructor(app, plugin) {
    super(app, plugin);
    this.plugin = plugin;
  }
  display() {
    const { containerEl: el } = this;
    el.empty();
    el.createEl("p", { text: "\u7528\u601D\u7EF4\u5BFC\u56FE\u6574\u7406\u60F3\u6CD5\u3001\u89C4\u5212\u9879\u76EE\u4E0E\u5B89\u6392\u751F\u6D3B\u3002\u652F\u6301\u81EA\u7531\u62D6\u52A8\u3001\u5F85\u529E\u8FDB\u5EA6\u3001\u8DE8\u5206\u652F\u5173\u7CFB\u7EBF\uFF0C\u4EE5\u53CA\u5907\u6CE8\u3001\u56FE\u7247\u548C\u7B14\u8BB0\u53CC\u94FE\uFF1B\u63D0\u4F9B\u4E13\u6CE8\u89C6\u56FE\u4E0E\u591A\u79CD\u914D\u8272\u3002\u5185\u5BB9\u4FDD\u5B58\u5728\u672C\u5730 Markdown \u6587\u4EF6\u4E2D\uFF0C\u968F\u65F6\u53EF\u4EE5\u56DE\u5230\u7B14\u8BB0\u7EE7\u7EED\u7F16\u8F91\u3002" });
    new import_obsidian2.Setting(el).setName("\u6587\u4EF6\u4E0E\u6253\u5F00\u65B9\u5F0F").setHeading();
    new import_obsidian2.Setting(el).setName("\u9ED8\u8BA4\u4FDD\u5B58\u6587\u4EF6\u5939").setDesc("\u65B0\u5EFA\u8111\u56FE\u4FDD\u5B58\u5728\u6B64\u6587\u4EF6\u5939\u3002\u53EF\u9009\u62E9\u5DF2\u6709\u6587\u4EF6\u5939\uFF0C\u6216\u8F93\u5165\u65B0\u8DEF\u5F84\uFF1B\u7559\u7A7A\u4FDD\u5B58\u5230\u4ED3\u5E93\u6839\u76EE\u5F55\u3002").addText((t) => t.setPlaceholder("\u4F8B\u5982\uFF1A\u7B14\u8BB0/\u601D\u7EF4\u5BFC\u56FE").setValue(this.plugin.prefs.folder).onChange(async (value) => {
      this.plugin.prefs.folder = value.trim().replace(/^\/+|\/+$/g, "");
      await this.plugin.persist();
    })).addButton((b) => b.setButtonText("\u9009\u62E9\u6587\u4EF6\u5939").onClick(() => new FolderPicker(this.app, async (path) => {
      this.plugin.prefs.folder = path;
      await this.plugin.persist();
      this.display();
    }).open()));
    new import_obsidian2.Setting(el).setName("\u81EA\u52A8\u6253\u5F00 QL \u5BFC\u56FE").setDesc("\u53EA\u8BC6\u522B ql-mindmap: true \u7684\u7B14\u8BB0\u3002").addToggle((t) => t.setValue(this.plugin.prefs.autoOpen).onChange(async (value) => {
      this.plugin.prefs.autoOpen = value;
      await this.plugin.persist();
    }));
    new import_obsidian2.Setting(el).setName("\u5DF2\u79FB\u9664\u5BFC\u56FE\u7684\u8BB0\u5F55").setDesc("\u67E5\u770B\u3001\u53E6\u5B58\u6216\u6E05\u7406\u5220\u9664\u5BFC\u56FE\u540E\u4FDD\u7559\u7684\u5386\u53F2\u8BB0\u5F55\u3002").addButton((b) => b.setButtonText("\u7BA1\u7406\u8BB0\u5F55").onClick(() => showArchived(this.plugin)));
    appearance(el.createDiv(), this.plugin);
    el.createEl("p", { cls: "setting-item-description", text: "\u7B2C\u4E00\u6B21\u4F7F\u7528\uFF1F\u6253\u5F00\u5BFC\u56FE\u53F3\u4E0A\u89D2\u201C\u22EF \u2192 \u64CD\u4F5C\u8BF4\u660E\u201D\uFF0C\u53EF\u6309\u529F\u80FD\u67E5\u770B\u548C\u641C\u7D22\u3002\u5F53\u524D\u7248\u672C\uFF1A" + this.plugin.manifest.version });
  }
};

// src/model.ts
var uid = () => "n" + crypto.randomUUID().replace(/-/g, "").slice(0, 16);
function node(text = "\u65B0\u8282\u70B9") {
  return { id: uid(), text, detail: [], children: [], now: false, minor: false, color: "" };
}
function splitFrontmatter(text) {
  const match = text.match(/^\uFEFF?---\r?\n[\s\S]*?\r?\n---(?:\r?\n|$)/);
  return { frontmatter: match?.[0] || "", body: text.slice(match?.[0].length || 0) };
}
function isOwnMap(text) {
  return /^ql-mindmap:\s*true\s*$/m.test(splitFrontmatter(text).frontmatter);
}
function indentWidth(s) {
  return s.replace(/\t/g, "    ").length;
}
function removeIndent(s, width) {
  let i = 0, count = 0;
  while (i < s.length && /[ \t]/.test(s[i]) && count < width) count += s[i++] === "	" ? 4 : 1;
  return s.slice(i);
}
function noteLine(line) {
  return /^(?:<!--\/?ql-note-->|<!--ql-note-text:)/.test(line.trim()) ? "<!--ql-note-text:" + encodeURIComponent(line) + "-->" : line;
}
function readNoteLine(line) {
  const match = line.match(/^<!--ql-note-text:(.*)-->$/);
  if (match) {
    try {
      const decoded = decodeURIComponent(match[1]);
      if (noteLine(decoded) === line) return decoded;
    } catch {
    }
  }
  return line;
}
function parse(text) {
  const { frontmatter, body } = splitFrontmatter(text);
  const doc = { frontmatter, roots: [], prefix: [], newline: text.includes("\r\n") ? "\r\n" : "\n" };
  const stack = [];
  const used = /* @__PURE__ */ new Set();
  let current;
  let fence = "";
  let noteBlock = false;
  const lines = body.replace(/\r\n/g, "\n").split("\n");
  if (lines.at(-1) === "") lines.pop();
  for (const line of lines) {
    if (current && !fence && line.trim() === "<!--ql-note-->") {
      noteBlock = true;
      continue;
    }
    if (noteBlock && line.trim() === "<!--/ql-note-->") {
      noteBlock = false;
      continue;
    }
    if (noteBlock && current) {
      current.node.detail.push(readNoteLine(removeIndent(line, current.indent)));
      continue;
    }
    if (!fence && /^<!--ql-rel:.*-->$/.test(line.trim())) {
      try {
        const r = JSON.parse(decodeURIComponent(line.trim().slice(11, -3)));
        if (r && ["id", "from", "to"].every((k) => typeof r[k] === "string" && /^[\w-]+$/.test(r[k])) && typeof r.label === "string" && r.from !== r.to) {
          if (r.offset && (!Number.isFinite(r.offset.x) || !Number.isFinite(r.offset.y))) delete r.offset;
          if (!(doc.relations || []).some((x) => x.id === r.id)) (doc.relations ||= []).push(r);
          continue;
        }
      } catch {
      }
    }
    const fenceMatch = line.trimStart().match(/^(`{3,}|~{3,})/);
    const isFenced = !!fence;
    if (fenceMatch) {
      if (!fence) fence = fenceMatch[1];
      else if (fenceMatch[1][0] === fence[0] && fenceMatch[1].length >= fence.length && line.trim() === fenceMatch[1]) fence = "";
    }
    const bullet = !isFenced && !fenceMatch ? line.match(/^([ \t]*)(?:[-+*]|\d+[.)])(?:[ \t]+(.*)|$)/) : null;
    if (!bullet) {
      if (current) current.node.detail.push(removeIndent(line, current.indent));
      else doc.prefix.push(line);
      continue;
    }
    const item = node(bullet[2] || "");
    item.text = item.text.replace(/^\[([ xX])\](?:[ \t]+|$)/, (_all, done) => {
      item.task = done.toLowerCase() === "x";
      return "";
    });
    let multiline = false, literal = false;
    item.text = item.text.replace(/\s*<!--ql:([^>]*?)-->/g, (_all, attrs) => {
      for (const part of attrs.split(";")) {
        if (/^id=[\w-]+$/.test(part)) item.id = part.slice(3);
        if (/^marker=(red|yellow|green|blue)$/.test(part)) item.marker = part.slice(7);
        if (part === "literal") literal = true;
        if (part === "multiline") multiline = true;
        if (part === "now") item.now = true;
        if (part === "minor") item.minor = true;
        if (/^color=[a-zA-Z0-9#]+$/.test(part)) item.color = part.slice(6);
      }
      return "";
    });
    item.text = item.text.replace(/\s*<!--color:([\w#]+)-->/g, (_all, color) => {
      item.color ||= color;
      return "";
    });
    if (multiline) item.text = item.text.replace(/<br>/g, "\n");
    if (literal) item.text = item.text.replace(/&#91;/g, "[").replace(/&#32;/g, " ").replace(/&#9;/g, "	");
    if (multiline || literal) item.text = item.text.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
    if (used.has(item.id)) item.id = uid();
    used.add(item.id);
    const indent = indentWidth(bullet[1]);
    while (stack.length && stack.at(-1).indent >= indent) stack.pop();
    (stack.at(-1)?.node.children || doc.roots).push(item);
    current = { node: item, indent };
    stack.push(current);
  }
  return doc;
}
function serialize(doc) {
  const ids = new Set(allNodes(doc).map((n) => n.id));
  const lines = [...doc.prefix, ...(doc.relations || []).filter((r) => ids.has(r.from) && ids.has(r.to)).map((r) => "<!--ql-rel:" + encodeURIComponent(JSON.stringify(r)) + "-->")];
  function visit(n, depth) {
    const metadata = [`id=${n.id}`, ...n.marker ? [`marker=${n.marker}`] : [], ...n.now ? ["now"] : [], ...n.minor ? ["minor"] : [], ...n.color ? [`color=${n.color}`] : []];
    const multiline = /[\r\n]/.test(n.text);
    if (multiline) metadata.push("multiline");
    const literal = /^\[[ xX]\]|<!--(?:ql|color):|^[ \t]|[ \t]$/.test(n.text);
    let title = n.text;
    if (multiline || literal) {
      title = title.replace(/\r\n?/g, "\n").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/\n/g, "<br>");
    }
    if (literal) {
      metadata.push("literal");
      title = title.replace(/^\[/, "&#91;").replace(/^[ \t]+|[ \t]+$/g, (spaces) => spaces.replace(/ /g, "&#32;").replace(/\t/g, "&#9;"));
    }
    lines.push(`${"	".repeat(depth)}- ${n.task === void 0 ? "" : n.task ? "[x] " : "[ ] "}${title} <!--ql:${metadata.join(";")}-->`);
    if (n.detail.length) {
      lines.push("	".repeat(depth + 1) + "<!--ql-note-->");
      for (const detail of n.detail) lines.push(detail ? "	".repeat(depth) + noteLine(detail) : "");
      lines.push("	".repeat(depth + 1) + "<!--/ql-note-->");
    }
    for (const child of n.children) visit(child, depth + 1);
  }
  for (const root of doc.roots) visit(root, 0);
  const fm = doc.frontmatter.replace(/\r\n/g, "\n");
  return ((fm ? fm.replace(/\n?$/, "\n") : "") + lines.join("\n") + "\n").replace(/\n/g, doc.newline);
}
function allNodes(doc) {
  const result = [];
  const visit = (n) => {
    result.push(n);
    n.children.forEach(visit);
  };
  ("roots" in doc ? doc.roots : [doc]).forEach(visit);
  return result;
}
function locate(doc, id) {
  function walk(siblings, parent) {
    for (let index = 0; index < siblings.length; index++) {
      const item = siblings[index];
      if (item.id === id) return { node: item, parent, siblings, index };
      const nested = walk(item.children, item);
      if (nested) return nested;
    }
  }
  return walk(doc.roots, null);
}
function pathTo(doc, id) {
  const result = [];
  let at = locate(doc, id);
  while (at) {
    result.unshift(at.node);
    at = at.parent ? locate(doc, at.parent.id) : void 0;
  }
  return result;
}
function moveNode(doc, id, targetId, position = "child") {
  const source = locate(doc, id), target = locate(doc, targetId);
  if (!source || !target || allNodes(source.node).some((n) => n.id === targetId)) return false;
  source.siblings.splice(source.index, 1);
  if (position === "child") target.node.children.push(source.node);
  else {
    const fresh = locate(doc, targetId);
    fresh.siblings.splice(fresh.index + (position === "after" ? 1 : 0), 0, source.node);
  }
  return true;
}
function copyBranches(doc, roots, relations = []) {
  const copies = structuredClone(roots);
  const ids = /* @__PURE__ */ new Map();
  for (const root of copies) for (const n of allNodes(root)) {
    const next = uid();
    ids.set(n.id, next);
    n.id = next;
  }
  for (const edge of [...relations]) {
    const from = ids.get(edge.from), to = ids.get(edge.to);
    if (from && to) (doc.relations ||= []).push({ ...structuredClone(edge), id: uid(), from, to });
  }
  return copies;
}
function importMarkdown(text, title) {
  let doc = parse(text);
  const fmLines = doc.frontmatter.replace(/\r\n/g, "\n").split("\n").filter((l) => l !== "---" && l.trim() && !/^(28notes(?:-id)?|ai|ql-mindmap):/.test(l));
  doc.frontmatter = ["---", "ql-mindmap: true", ...fmLines, "---", ""].join("\n");
  if (doc.prefix.some((l) => l.trim()) || !doc.roots.length) {
    const root = node(title);
    root.detail = splitFrontmatter(text).body.replace(/\r\n/g, "\n").split("\n").map((l) => "	" + l);
    doc.roots = [root];
    doc.prefix = [];
  }
  return doc;
}
function canSave(currentDisk, base, desired) {
  return currentDisk === base || currentDisk === desired;
}
function template(title) {
  const root = node(title);
  return serialize({ frontmatter: "---\nql-mindmap: true\n---\n", prefix: [], roots: [root], newline: "\n" });
}

// src/storage.ts
function archiveMap(prefs, path) {
  const settings = prefs.files[path], snapshots = prefs.history[path];
  if (!settings && !snapshots) return false;
  (prefs.archived ||= []).push({ path, removedAt: Date.now(), prefs: settings, snapshots: snapshots || [] });
  delete prefs.files[path];
  delete prefs.history[path];
  return true;
}
function relocateMaps(prefs, oldPath, next, folder) {
  if (oldPath === next) return false;
  const paths = folder ? [.../* @__PURE__ */ new Set([...Object.keys(prefs.files), ...Object.keys(prefs.history)])].filter((p) => p.startsWith(oldPath + "/")) : [oldPath];
  let changed = false;
  for (const path of paths) {
    const target = next + path.slice(oldPath.length);
    if (!prefs.files[path] && !prefs.history[path]) continue;
    archiveMap(prefs, target);
    if (prefs.files[path]) prefs.files[target] = prefs.files[path];
    if (prefs.history[path]) prefs.history[target] = prefs.history[path];
    delete prefs.files[path];
    delete prefs.history[path];
    changed = true;
  }
  return changed;
}
function addSnapshot(prefs, path, text, label) {
  const list = prefs.history[path] ||= [];
  if (list.at(-1)?.text === text) return false;
  list.push({ time: Date.now(), text, label });
  if (list.length > 30) list.splice(0, list.length - 30);
  return true;
}

// src/collisions.ts
function separateOverlaps(input, gap = 18) {
  const offsets = /* @__PURE__ */ new Map();
  const inherited = /* @__PURE__ */ new Map();
  const band = 128;
  const bins = /* @__PURE__ */ new Map(), tall = [], placed = [];
  for (const original of input) {
    const parentShift = original.parent ? inherited.get(original.parent) || 0 : 0;
    const origin = original.y + parentShift;
    const box = { ...original, y: origin };
    const large = box.h + gap * 2 > band * 32;
    for (let pass = 0; pass <= placed.length; pass++) {
      let target = box.y;
      const check = (others) => {
        if (!others) return;
        for (const other of others) {
          if (box.x < other.x + other.w + gap && box.x + box.w + gap > other.x && box.y < other.y + other.h + gap && box.y + box.h + gap > other.y) {
            target = Math.max(target, other.y + other.h + gap);
          }
        }
      };
      if (large || !(Math.abs(box.y) < 1e15)) check(placed);
      else {
        check(tall);
        const high = Math.floor((box.y + box.h + gap) / band);
        for (let i = Math.floor((box.y - gap) / band); i <= high; i++) check(bins.get(i));
      }
      if (target === box.y) break;
      box.y = target;
    }
    const delta = box.y - origin;
    if (delta) offsets.set(box.id, delta);
    inherited.set(box.id, parentShift + delta);
    placed.push(box);
    if (large || !(Math.abs(box.y) < 1e15)) tall.push(box);
    else {
      const high = Math.floor((box.y + box.h) / band);
      for (let i = Math.floor(box.y / band); i <= high; i++) {
        const bin = bins.get(i);
        if (bin) bin.push(box);
        else bins.set(i, [box]);
      }
    }
  }
  return offsets;
}
function previewAvoidance(input, moving, dx, dy) {
  const boxes = input.map((b) => ({ ...b, parent: moving.has(b.id) && !moving.has(b.parent || "") ? null : b.parent, x: b.x + (moving.has(b.id) ? dx : 0), y: b.y + (moving.has(b.id) ? dy : 0) }));
  boxes.sort((a, b) => Number(moving.has(b.id)) - Number(moving.has(a.id)));
  const offsets = separateOverlaps(boxes), byId = new Map(boxes.map((b) => [b.id, b]));
  return new Map(boxes.map((b) => {
    if (moving.has(b.id)) return [b.id, { x: dx, y: dy }];
    let y = 0, p = b;
    while (p) {
      y += offsets.get(p.id) || 0;
      p = p.parent ? byId.get(p.parent) : void 0;
    }
    return [b.id, { x: 0, y }];
  }));
}
function settleAroundBranch(roots, input, anchorId, gap = 36) {
  const boxes = new Map(input.map((b) => [b.id, b])), parents = /* @__PURE__ */ new Map(), path = /* @__PURE__ */ new Set();
  const index = (n, parent) => {
    if (parent) parents.set(n.id, parent);
    const children = n.children.map((c) => index(c, n.id));
    const contains = n.id === anchorId || children.some(Boolean);
    if (contains) path.add(n.id);
    return contains;
  };
  roots.forEach((n) => index(n));
  const groups = [], membership = /* @__PURE__ */ new Map();
  const add = (n, whole) => {
    const ids = [];
    const collect = (x2) => {
      if (boxes.has(x2.id)) ids.push(x2.id);
      if (whole) x2.children.forEach(collect);
    };
    collect(n);
    if (!ids.length) return;
    ids.forEach((id) => membership.set(id, n.id));
    const b = ids.map((id) => boxes.get(id));
    const x = Math.min(...b.map((v) => v.x)), y = Math.min(...b.map((v) => v.y));
    groups.push({ id: n.id, parent: null, x, y, w: Math.max(...b.map((v) => v.x + v.w)) - x, h: Math.max(...b.map((v) => v.y + v.h)) - y });
  };
  const partition = (n) => {
    if (n.id === anchorId || !path.has(n.id)) add(n, true);
    else {
      add(n, false);
      n.children.forEach(partition);
    }
  };
  roots.forEach(partition);
  groups.sort((a, b) => Number(b.id === anchorId) - Number(a.id === anchorId) || a.y - b.y);
  const shifts = separateOverlaps(groups, gap), globalShift = (id) => shifts.get(membership.get(id) || "") || 0, result = /* @__PURE__ */ new Map();
  for (const id of membership.keys()) {
    const delta = globalShift(id) - globalShift(parents.get(id) || "");
    if (delta) result.set(id, delta);
  }
  return result;
}

// src/edit-layout.ts
function beginTitleLayout(world, model, parents, lineShape, paintRelations) {
  const id = model.id;
  const nodes = Array.from(world.querySelectorAll(".qlm-node"), (el) => ({
    el,
    id: el.dataset.nodeId,
    parent: parents.get(el.dataset.nodeId) ?? null,
    x: parseFloat(el.style.left),
    y: parseFloat(el.style.top),
    w: el.offsetWidth,
    h: el.offsetHeight,
    dx: 0,
    dy: 0
  }));
  const edited = nodes.find((n) => n.id === id);
  if (!edited) return;
  const descendants = new Set(allNodes(model).slice(1).map((n) => n.id));
  const minWidth = edited.el.style.minWidth;
  const paths = Array.from(world.querySelectorAll(".qlm-edges path"), (path) => ({
    path,
    from: path.dataset.from,
    to: path.dataset.to,
    stem: path.classList.contains("qlm-edge-stem"),
    original: path.getAttribute("d"),
    points: path.dataset.points.split(",").map(Number),
    moved: false
  }));
  let lastWidth, lastHeight;
  function restore() {
    edited.el.setCssStyles({ minWidth });
    for (const n of nodes) if (n.dx || n.dy) n.el.setCssStyles({ left: n.x + "px", top: n.y + "px" });
    for (const p of paths) if (p.moved) {
      p.path.setAttribute("d", p.original);
      p.path.dataset.points = p.points.join(",");
    }
    paintRelations();
  }
  function update() {
    const width = edited.el.offsetWidth, height = edited.el.offsetHeight;
    if (lastWidth === width && lastHeight === height) return;
    lastWidth = width;
    lastHeight = height;
    const dw = width - edited.w, dh = height - edited.h;
    const boxes = nodes.map((n) => ({
      id: n.id,
      parent: n.parent,
      x: n.x + (descendants.has(n.id) ? dw : 0),
      y: n.y + (descendants.has(n.id) ? dh / 2 : 0),
      w: (n.id === id ? width : n.w) + 36,
      h: n.id === id ? height : n.h
    }));
    const shifts = previewAvoidance(boxes, /* @__PURE__ */ new Set([id]), 0, 0);
    for (const n of nodes) {
      const shift = shifts.get(n.id);
      const dx = shift.x + (descendants.has(n.id) ? dw : 0);
      const dy = shift.y + (descendants.has(n.id) ? dh / 2 : 0);
      if (dx !== shift.x || dy !== shift.y) shifts.set(n.id, { x: dx, y: dy });
      if (dx === n.dx && dy === n.dy) continue;
      n.dx = dx;
      n.dy = dy;
      n.el.setCssStyles({ left: n.x + n.dx + "px", top: n.y + n.dy + "px" });
    }
    for (const p of paths) {
      const from = shifts.get(p.from), to = shifts.get(p.to);
      const active = !!(from.x || from.y || to.x || to.y || p.from === id || p.to === id);
      if (!active && !p.moved) continue;
      p.moved = active;
      const [a, b, c, d] = p.points;
      const points = [
        a + from.x + (p.from === id ? dw : 0),
        b + from.y + (p.from === id ? dh / 2 : 0),
        c + to.x + (p.stem && p.to === id ? dw : 0),
        d + to.y + (p.to === id ? dh / 2 : 0)
      ];
      p.path.dataset.points = points.join(",");
      p.path.setAttribute("d", edgePath(...points, p.stem ? "straight" : lineShape));
    }
    paintRelations();
  }
  return { update, restore };
}

// src/save-coordinator.ts
var SaveCoordinator = class {
  constructor(base, port) {
    this.port = port;
    this.base = this.latest = base;
  }
  base;
  blocked = false;
  latest;
  queued;
  running;
  snapshotted = false;
  acceptExternal(text) {
    if (this.blocked || this.running) throw Error("Cannot replace an active save");
    this.base = this.latest = text;
    this.snapshotted = false;
  }
  get pending() {
    return !!this.running;
  }
  get settled() {
    return this.running || Promise.resolve();
  }
  enqueue(text) {
    if (this.blocked) return this.settled;
    this.latest = text;
    this.queued = text;
    if (!this.running) {
      this.port.status("saving");
      this.running = Promise.resolve().then(() => this.drain()).finally(() => {
        this.running = void 0;
        if (this.queued !== void 0 && !this.blocked) return this.enqueue(this.queued);
      });
    }
    return this.running;
  }
  checkFile() {
    if (!this.port.isCurrentFile()) throw new Error("\u539F\u6587\u4EF6\u5DF2\u5220\u9664\u6216\u88AB\u66FF\u6362");
  }
  async drain() {
    try {
      while (this.queued !== void 0) {
        const desired = this.queued;
        this.queued = void 0;
        if (desired === this.base) continue;
        if (!this.snapshotted) {
          this.checkFile();
          await this.port.snapshot(this.base);
          this.snapshotted = true;
        }
        this.checkFile();
        await this.port.process((disk) => {
          this.checkFile();
          if (!canSave(disk, this.base, desired)) throw new Error("\u6587\u4EF6\u88AB\u5176\u4ED6\u7A97\u53E3\u6216\u540C\u6B65\u7A0B\u5E8F\u4FEE\u6539");
          return desired;
        });
        this.base = desired;
      }
      this.port.status("saved");
    } catch (error) {
      this.blocked = true;
      this.queued = void 0;
      this.port.status("blocked");
      await this.port.recover(this.latest, error);
    }
  }
};

// src/filters.ts
var markers = { red: { label: "\u7EA2\u8272", color: "#cc5368" }, yellow: { label: "\u9EC4\u8272", color: "#b58a27" }, green: { label: "\u7EFF\u8272", color: "#368568" }, blue: { label: "\u84DD\u8272", color: "#487fc4" } };
function nodeMarker(n) {
  return n.marker || (n.now ? "red" : n.minor ? "blue" : "");
}
function filterTree(roots, progress, collapsed, query, task, marker) {
  query = query.trim().toLocaleLowerCase();
  const filtering = !!query || task !== "all" || !!marker;
  const walk = (n, searchAncestor = false) => {
    const searchMatch = !query || (n.text + "\n" + n.detail.join("\n")).toLocaleLowerCase().includes(query);
    const p = progress.get(n.id);
    const statusMatch = task === "all" || n.task !== void 0 && !!p?.total && (task === "done" ? p.done === p.total : p.done < p.total);
    const self = (searchMatch || searchAncestor) && statusMatch && (!marker || nodeMarker(n) === marker);
    const children = n.children.map((c) => walk(c, searchAncestor || searchMatch)).filter((x) => !!x);
    if (filtering && !self && !children.length) return null;
    return { n, children: !filtering && collapsed.has(n.id) ? [] : children };
  };
  return roots.map((n) => walk(n)).filter((x) => !!x);
}

// src/layout.ts
function layoutTree(roots, sizes, positions = {}, foldOffsets = {}) {
  const heights = /* @__PURE__ */ new Map();
  const measure = (n) => {
    const own = sizes.get(n.id);
    const children = n.children.map(measure);
    const height = Math.max(own.h, children.reduce((a, b) => a + b, 0) + Math.max(0, children.length - 1) * 28);
    heights.set(n.id, height);
    return height;
  };
  roots.forEach(measure);
  const nodes = [], edges = [];
  let maxX = 0, maxY = 0, top = 50;
  const place = (n, x, y) => {
    const size = sizes.get(n.id), offset = positions[n.id] || { x: 0, y: 0 };
    const node2 = { id: n.id, ...size, x: x + offset.x, y: y + (heights.get(n.id) - size.h) / 2 + offset.y };
    nodes.push(node2);
    maxX = Math.max(maxX, node2.x + size.w);
    maxY = Math.max(maxY, node2.y + size.h);
    const a = node2.x + size.w, b = node2.y + size.h / 2;
    if (n.children.length) {
      edges.push({ from: n.id, to: n.id, stem: true, points: [a, b, a + 20, b] }, { from: n.id, to: n.id, color: n.children[0].id, stem: true, points: [a + 20, b, a + 40, b] });
    }
    let childY = y + offset.y;
    for (const child of n.children) {
      const c = place(child, node2.x + size.w + 88, childY);
      edges.push({ from: n.id, to: child.id, stem: false, points: [a + 40, b, c.x, c.y + c.h / 2] });
      childY += heights.get(child.id) + 28;
    }
    return node2;
  };
  for (const root of roots) {
    place(root, 50, top + (foldOffsets[root.id] || 0));
    top += heights.get(root.id) + 50;
  }
  return { nodes, edges, size: { w: maxX + 50, h: maxY + 50 } };
}

// src/canvas-renderer.ts
function setPosition(el, x, y) {
  el.setCssStyles({ left: x + "px", top: y + "px" });
}
var CanvasRenderer = class {
  nodeCache = /* @__PURE__ */ new Map();
  clear() {
    this.nodeCache.clear();
  }
  draw(world, tree, state) {
    const svg = world.createSvg("svg", { cls: "qlm-edges", attr: { "aria-hidden": "true" } });
    world.prepend(svg);
    const elements = /* @__PURE__ */ new Map();
    const { visible } = state;
    const build = (item) => {
      const n = item.n;
      const key = JSON.stringify([n.text, n.detail, n.task, n.color, nodeMarker(n), n.children.map((c) => c.id), state.progress.get(n.id), state.collapsed.has(n.id), state.widths[n.id], state.parents.get(n.id) === null, state.taskProgressBar]);
      let cached = this.nodeCache.get(n.id);
      if (!cached || cached.el.parentElement !== world || cached.node !== n || cached.key !== key) {
        cached?.el.remove();
        cached = { node: n, key, el: state.create(n) };
        this.nodeCache.set(n.id, cached);
      }
      cached.el.toggleClass("is-selected", state.selected(n.id));
      cached.el.setAttr("aria-selected", String(state.selected(n.id)));
      elements.set(n.id, cached.el);
      return { id: item.n.id, children: item.children.map(build) };
    };
    const roots = tree.map(build);
    for (const [id, cached] of this.nodeCache) if (!visible.has(id)) {
      cached.el.remove();
      this.nodeCache.delete(id);
    }
    let previous = svg;
    for (const el of elements.values()) {
      if (previous.nextElementSibling !== el) previous.after(el);
      previous = el;
    }
    roots.forEach((root) => elements.get(root.id).addClass("is-root"));
    const sizes = /* @__PURE__ */ new Map();
    const multiline = [];
    for (const [id, el] of elements) {
      sizes.set(id, { w: el.offsetWidth || 150, h: el.offsetHeight || 42 });
      const title = el.querySelector(".qlm-node-title");
      multiline.push({ title, value: title.offsetHeight > parseFloat(world.win.getComputedStyle(title).lineHeight) * 1.5 });
    }
    const layout = layoutTree(roots, sizes, state.positions, state.foldOffsets);
    multiline.forEach(({ title, value }) => title.toggleClass("is-multiline", value));
    for (const n of layout.nodes) setPosition(elements.get(n.id), n.x, n.y);
    for (const edge of layout.edges) {
      const [a, b, c, d] = edge.points;
      svg.createSvg("path", { attr: { class: edge.stem ? "qlm-edge-stem" + (edge.color ? " qlm-edge-outgoing" : "") : "", d: edgePath(a, b, c, d, edge.stem ? "straight" : state.lineShape), "data-from": edge.from, "data-to": edge.to, ...edge.color ? { "data-color": edge.color } : {}, "data-points": edge.points.join(",") } });
    }
    const size = layout.size;
    svg.setAttribute("width", String(size.w));
    svg.setAttribute("height", String(size.h));
    world.setCssStyles({ width: size.w + "px", height: size.h + "px" });
  }
};

// src/help.ts
var helpSections = [
  {
    "title": "\u5148\u8BD5\u8FD9\u51E0\u6B65\uFF1A\u505A\u4E00\u5F20\u65C5\u884C\u8BA1\u5212",
    "items": [
      "\u70B9\u51FB\u5DE6\u4FA7\u201C\u65B0\u5EFA\u5BFC\u56FE\u201D\u56FE\u6807\uFF0C\u6216\u6309 \u2318P \u641C\u7D22\u201CQL Mind Map\u201D\u5E76\u9009\u62E9\u65B0\u5EFA\u5BFC\u56FE\u3002\u65B0\u56FE\u53EA\u6709\u4E00\u4E2A\u7A7A\u767D\u8D77\u59CB\u8282\u70B9\uFF0C\u8F93\u5165\u201C\u65C5\u884C\u8BA1\u5212\u201D\uFF0C\u6309 Enter \u5B8C\u6210\u7F16\u8F91\u3002",
      "\u9009\u4E2D\u201C\u65C5\u884C\u8BA1\u5212\u201D\u540E\u6309 Tab\uFF0C\u8F93\u5165\u201C\u8BA2\u673A\u7968\u201D\uFF0C\u518D\u6309 Enter \u5B8C\u6210\u7F16\u8F91\u3002\u518D\u6309\u4E00\u6B21 Enter\uFF0C\u53EF\u4EE5\u6DFB\u52A0\u4E0E\u201C\u8BA2\u673A\u7968\u201D\u5E76\u5217\u7684\u201C\u8BA2\u9152\u5E97\u201D\u3002",
      "\u60F3\u8865\u5145\u4E0B\u4E00\u7EA7\u5185\u5BB9\uFF0C\u5C31\u9009\u4E2D\u5BF9\u5E94\u8282\u70B9\u540E\u6309 Tab\uFF1B\u60F3\u6539\u6587\u5B57\uFF0C\u5C31\u53CC\u51FB\u8282\u70B9\u3002\u4FEE\u6539\u4F1A\u81EA\u52A8\u4FDD\u5B58\uFF0C\u4E0D\u9700\u8981\u53E6\u70B9\u4FDD\u5B58\u6309\u94AE\u3002"
    ]
  },
  {
    "title": "\u6DFB\u52A0\u3001\u4FEE\u6539\u548C\u62C6\u5206\u8282\u70B9",
    "items": [
      "\u201C\u5B50\u8282\u70B9\u201D\u662F\u5F53\u524D\u8282\u70B9\u4E0B\u9762\u7684\u7EC6\u5206\u5185\u5BB9\uFF1B\u201C\u540C\u7EA7\u8282\u70B9\u201D\u662F\u4E0E\u5B83\u5E76\u5217\u7684\u5185\u5BB9\u3002\u4F8B\u5982\u201C\u65C5\u884C\u8BA1\u5212\u201D\u4E0B\u9762\u7684\u201C\u8BA2\u673A\u7968\u201D\u548C\u201C\u8BA2\u9152\u5E97\u201D\u4E92\u4E3A\u540C\u7EA7\u3002",
      "\u9009\u4E2D\u8282\u70B9\u4F46\u6CA1\u6709\u5728\u6253\u5B57\u65F6\uFF1ATab \u6DFB\u52A0\u5B50\u8282\u70B9\uFF0CEnter \u6DFB\u52A0\u540C\u7EA7\u8282\u70B9\u3002\u82E5\u5F53\u524D\u662F\u5F85\u529E\uFF0C\u65B0\u540C\u7EA7\u8282\u70B9\u4E5F\u4F1A\u662F\u672A\u5B8C\u6210\u7684\u5F85\u529E\u3002\u6B63\u5728\u7F16\u8F91\u6587\u5B57\u65F6\uFF1ATab \u6216 Enter \u53EA\u4FDD\u5B58\u6587\u5B57\u5E76\u9000\u51FA\u7F16\u8F91\uFF0C\u4E0D\u4F1A\u65B0\u5EFA\u8282\u70B9\uFF1BEsc \u653E\u5F03\u8FD9\u6B21\u6587\u5B57\u4FEE\u6539\u3002",
      "\u53CC\u51FB\u8282\u70B9\u3001\u6309 F2 \u6216 \u2318Enter \u53EF\u4EE5\u4FEE\u6539\u73B0\u6709\u6587\u5B57\u3002\u9009\u4E2D\u540E\u76F4\u63A5\u6253\u5B57\uFF0C\u4F1A\u66FF\u6362\u539F\u6765\u7684\u6807\u9898\uFF1B\u957F\u8BF4\u660E\u5EFA\u8BAE\u5199\u5230\u5907\u6CE8\u91CC\u3002",
      "\u7F16\u8F91\u8282\u70B9\u65F6\uFF0CShift+Enter \u6362\u884C\uFF1B\u672A\u7F16\u8F91\u65F6\uFF0CShift+Enter \u53E6\u8D77\u4E00\u4E2A\u7236\u7EA7\u5206\u652F\uFF1B\u672A\u9009\u4E2D\u8282\u70B9\u65F6\uFF0C\u65B0\u5EFA\u9876\u5C42\u5206\u652F\u3002\u4F8B\u5982\u9009\u4E2D\u201C\u8BA2\u673A\u7968\u201D\u91CC\u7684\u201C\u6BD4\u8F83\u4EF7\u683C\u201D\uFF0C\u4F1A\u65B0\u5EFA\u4E0E\u201C\u8BA2\u673A\u7968\u201D\u5E76\u5217\u7684\u5206\u652F\uFF0C\u4E0D\u4F1A\u642C\u8D70\u539F\u6765\u7684\u5185\u5BB9\u3002",
      "Control+Shift+Enter \u65E0\u9700\u9009\u62E9\u8282\u70B9\uFF0C\u76F4\u63A5\u65B0\u5EFA\u4E00\u4E2A\u72EC\u7ACB\u7684\u9876\u5C42\u5206\u652F\u3002Mac \u8FD9\u91CC\u7528 Control\uFF08\u2303\uFF09\uFF0C\u4E0D\u662F Command\uFF08\u2318\uFF09\u3002",
      "\u60F3\u628A\u73B0\u6709\u5185\u5BB9\u5355\u72EC\u62FF\u51FA\u6765\uFF1A\u53F3\u952E\u8282\u70B9 \u2192\u201C\u62C6\u4E3A\u72EC\u7ACB\u5206\u652F\uFF08\u5305\u542B\u5B50\u8282\u70B9\uFF09\u201D\u3002\u5F53\u524D\u8282\u70B9\u53CA\u5176\u6240\u6709\u4E0B\u7EA7\u5185\u5BB9\u4F1A\u4E00\u8D77\u62C6\u51FA\u3002"
    ]
  },
  {
    "title": "\u62D6\u52A8\u3001\u79FB\u5165\u548C\u6574\u7406\u4F4D\u7F6E",
    "items": [
      "\u5728\u9876\u90E8\u5F00\u542F\u201C\u81EA\u7531\u79FB\u52A8\u201D\u540E\uFF0C\u62D6\u52A8\u4E00\u4E2A\u8282\u70B9\uFF0C\u5B83\u7684\u5B50\u8282\u70B9\u548C\u8FDE\u7EBF\u4E5F\u4F1A\u8DDF\u7740\u8D70\u3002\u62D6\u52A8\u8FC7\u7A0B\u4E2D\u5176\u4ED6\u8282\u70B9\u4FDD\u6301\u539F\u4F4D\uFF0C\u6682\u65F6\u91CD\u53E0\u6CA1\u6709\u5173\u7CFB\u3002",
      "\u60F3\u628A\u5B83\u653E\u5230\u53E6\u4E00\u4E2A\u8282\u70B9\u4E0B\u9762\uFF1A\u628A\u9F20\u6807\u62D6\u5230\u76EE\u6807\u8282\u70B9\u4E0A\uFF0C\u770B\u5230\u76EE\u6807\u9AD8\u4EAE\u548C\u201C\u79FB\u5165\u201D\u63D0\u793A\u540E\u677E\u624B\uFF0C\u5B83\u5C31\u4F1A\u6210\u4E3A\u76EE\u6807\u7684\u5B50\u8282\u70B9\u3002\u4E0D\u80FD\u62D6\u5165\u81EA\u5DF1\u6216\u81EA\u5DF1\u7684\u5B50\u8282\u70B9\u3002",
      "\u60F3\u5355\u7EAF\u8C03\u6574\u4F4D\u7F6E\uFF1A\u677E\u624B\u653E\u5728\u7A7A\u767D\u5904\u3002\u6309\u4F4F Option \u62D6\u52A8\u65F6\uFF0C\u5373\u4F7F\u505C\u5728\u53E6\u4E00\u4E2A\u8282\u70B9\u4E0A\u4E5F\u4E0D\u4F1A\u79FB\u5165\u3002\u677E\u624B\u540E\u7CFB\u7EDF\u4F1A\u5904\u7406\u91CD\u53E0\u5E76\u8212\u5C55\u5206\u652F\u3002",
      "\u60F3\u8C03\u6574\u4E0A\u4E0B\u987A\u5E8F\uFF1A\u5173\u95ED\u201C\u81EA\u7531\u79FB\u52A8\u201D\uFF0C\u628A\u8282\u70B9\u62D6\u5230\u540C\u7EA7\u8282\u70B9\u524D\u540E\uFF0C\u770B\u5230\u63D2\u5165\u7EBF\u518D\u677E\u624B\u3002\u4E5F\u53EF\u4EE5\u9009\u4E2D\u8282\u70B9\u540E\u6309 Option+\u2191/\u2193\uFF1BShift+Tab \u5C06\u8282\u70B9\u63D0\u5347\u4E00\u7EA7\u3002",
      "\u5E03\u5C40\u6BD4\u8F83\u4E71\u65F6\uFF1A\u53F3\u4E0A\u89D2\u201C\u22EF\u201D\u2192\u201C\u6574\u7406\u91CD\u53E0\u5E76\u8212\u5C55\u5206\u652F\u201D\u3002\u201C\u91CD\u7F6E\u81EA\u7531\u5E03\u5C40\u4F4D\u7F6E\u201D\u4F1A\u6E05\u9664\u624B\u52A8\u6446\u653E\u4F4D\u7F6E\u3002\u62D6\u52A8\u9014\u4E2D\u6309 Esc \u53EF\u4EE5\u53D6\u6D88\u3002"
    ]
  },
  {
    "title": "\u79FB\u52A8\u753B\u5E03\u3001\u6846\u9009\u548C\u6279\u91CF\u64CD\u4F5C",
    "items": [
      "\u6309\u4F4F\u7A7A\u683C\u5E76\u62D6\u52A8\u9F20\u6807\uFF0C\u53EF\u4EE5\u79FB\u52A8\u6574\u4E2A\u753B\u5E03\u3002Mac \u89E6\u6478\u677F\u53CC\u6307\u6ED1\u52A8\u4E5F\u80FD\u79FB\u52A8\u753B\u5E03\uFF1B\u6309\u4F4F \u2318 \u6EDA\u52A8\u53EF\u7F29\u653E\uFF0C\u4E5F\u53EF\u4EE5\u4F7F\u7528\u53F3\u4E0B\u89D2\u7684 \u2212 / + \u6309\u94AE\u3002",
      "\u4E0D\u6309\u7A7A\u683C\uFF0C\u5728\u7A7A\u767D\u5904\u62D6\u51FA\u4E00\u4E2A\u6846\uFF0C\u53EF\u4EE5\u9009\u4E2D\u591A\u4E2A\u8282\u70B9\u3002\u6309\u4F4F Shift \u6846\u9009\u53EF\u8FFD\u52A0\uFF1BShift+\u5355\u51FB\u53EF\u589E\u52A0\u6216\u53D6\u6D88\u4E00\u4E2A\u8282\u70B9\u3002\u5355\u51FB\u7A7A\u767D\u5904\u6E05\u7A7A\u9009\u62E9\u3002",
      "\u9009\u4E2D\u591A\u4E2A\u8282\u70B9\u540E\uFF0C\u53EF\u5728\u53F3\u952E\u83DC\u5355\u6216\u6279\u91CF\u5DE5\u5177\u6761\u7684\u201C\u5F85\u529E\u201D\u83DC\u5355\u4E2D\u4E00\u8D77\u8F6C\u4E3A\u5F85\u529E\u3001\u8BBE\u4E3A\u5B8C\u6210\u3001\u8BBE\u4E3A\u672A\u5B8C\u6210\u6216\u53D6\u6D88\u5F85\u529E\uFF0C\u4E5F\u53EF\u4EE5\u6279\u91CF\u6DFB\u52A0\u989C\u8272\u6807\u8BB0\u6216\u5220\u9664\u3002\u5B8C\u6210\u6C47\u603B\u5F85\u529E\u65F6\u4F1A\u540C\u6B65\u5176\u5B50\u5F85\u529E\uFF1B\u53D6\u6D88\u5F85\u529E\u53EA\u53D6\u6D88\u9009\u4E2D\u8282\u70B9\u7684\u5F85\u529E\u8EAB\u4EFD\uFF0C\u4E0D\u5220\u9664\u6587\u5B57\u6216\u66F4\u6539\u672A\u9009\u4E2D\u7684\u5B50\u8282\u70B9\u3002\u5220\u9664\u8282\u70B9\u4F1A\u8FDE\u540C\u5B83\u7684\u5B50\u8282\u70B9\u4E00\u8D77\u5220\u9664\u3002\u5982\u679C\u5206\u652F\u5305\u542B\u5DF2\u9690\u85CF\u7684\u5B50\u8282\u70B9\uFF0C\u4F1A\u5148\u63D0\u793A\u6570\u91CF\u3002\u63D2\u4EF6\u4F1A\u4FDD\u7559\u81F3\u5C11\u4E00\u4E2A\u4E2D\u5FC3\u8282\u70B9\u3002",
      "\u8BEF\u5220\u6216\u8BEF\u6539\u53EF\u6309 \u2318Z \u64A4\u9500\uFF0C\u2318Shift+Z \u91CD\u505A\u3002\u624B\u52A8\u6446\u653E\u4F4D\u7F6E\u548C\u8C03\u6574\u5BBD\u5EA6\u4E0D\u5C5E\u4E8E\u540C\u4E00\u5957\u5185\u5BB9\u64A4\u9500\u8BB0\u5F55\u3002",
      "\u627E\u4E0D\u5230\u5185\u5BB9\u65F6\uFF0C\u70B9\u51FB\u53F3\u4E0B\u89D2\u7684\u9002\u5E94\u753B\u5E03\u6309\u94AE\uFF08\u663E\u793A\u7F29\u653E\u767E\u5206\u6BD4\uFF09\uFF0C\u6216\u53CC\u51FB\u7A7A\u767D\u5904\uFF0C\u663E\u793A\u6574\u5F20\u56FE\uFF1B\u201C\u5C45\u4E2D\u201D\u7528\u4E8E\u91CD\u65B0\u5BF9\u51C6\u5185\u5BB9\u3002"
    ]
  },
  {
    "title": "\u628A\u8282\u70B9\u53D8\u6210\u5F85\u529E",
    "items": [
      "\u9009\u4E2D\u8282\u70B9\uFF0C\u70B9\u51FB\u65C1\u8FB9\u5DE5\u5177\u6761\u7684\u201C\u5F85\u529E \u2192 \u8F6C\u4E3A\u5F85\u529E\u201D\uFF0C\u6216\u53F3\u952E \u2192\u201C\u8F6C\u4E3A\u5F85\u529E\u201D\u3002\u8282\u70B9\u4F1A\u51FA\u73B0\u52FE\u9009\u6846\uFF0C\u5B8C\u6210\u540E\u70B9\u51FB\u6253\u52FE\uFF1B\u518D\u6B21\u9009\u62E9\u201C\u53D6\u6D88\u5F85\u529E\u201D\u53EF\u6062\u590D\u666E\u901A\u8282\u70B9\u3002",
      "\u7236\u8282\u70B9\u4F1A\u6C47\u603B\u4E0B\u7EA7\u4EFB\u52A1\uFF0C\u4F8B\u5982\u201C3/5\u201D\u8868\u793A 5 \u9879\u4EFB\u52A1\u5B8C\u6210\u4E86 3 \u9879\u3002\u6CA1\u6709\u8F6C\u4E3A\u5F85\u529E\u7684\u8282\u70B9\u4E0D\u8BA1\u5165\uFF1B\u7236\u4EFB\u52A1\u6709\u4E0B\u7EA7\u4EFB\u52A1\u65F6\u6309\u4E0B\u7EA7\u7EDF\u8BA1\uFF0C\u907F\u514D\u91CD\u590D\u8BA1\u6570\u3002",
      "\u5728\u201C\u6837\u5F0F\u201D\u4E2D\u53EF\u4EE5\u5173\u95ED\u8FDB\u5EA6\u6761\uFF0C\u5B8C\u6210\u6570\u91CF\u4ECD\u7136\u663E\u793A\u3002\u9002\u5408\u8BA2\u673A\u7968\u3001\u6536\u62FE\u884C\u674E\u3001\u9879\u76EE\u68C0\u67E5\u7B49\u6E05\u5355\u3002"
    ]
  },
  {
    "title": "\u7528\u5173\u7CFB\u7EBF\u8FDE\u63A5\u4E0D\u540C\u5206\u652F",
    "items": [
      "\u9009\u4E2D\u8D77\u70B9\uFF0C\u70B9\u51FB\u9644\u8FD1\u5DE5\u5177\u6761\u7684\u201C\u5173\u7CFB\u7EBF\u201D\uFF0C\u6216\u53F3\u952E \u2192\u201C\u6DFB\u52A0\u8DE8\u5206\u652F\u5173\u7CFB\u2026\u201D\u3002\u51FA\u73B0\u534A\u900F\u660E\u9884\u89C8\u7EBF\u540E\uFF0C\u70B9\u51FB\u53E6\u4E00\u4E2A\u8282\u70B9\u5B8C\u6210\u8FDE\u63A5\uFF1BEsc \u53D6\u6D88\u3002",
      "\u5173\u7CFB\u7EBF\u53EA\u8868\u8FBE\u8054\u7CFB\uFF0C\u4E0D\u6539\u53D8\u7236\u5B50\u5C42\u7EA7\u3002\u9ED8\u8BA4\u6CA1\u6709\u6807\u7B7E\uFF1B\u70B9\u51FB\u7EBF\u6761\u6216\u53F3\u952E\u6DFB\u52A0\u6807\u7B7E\uFF0C\u53EF\u4EE5\u586B\u5199\u201C\u4F9D\u8D56\u201D\u201C\u652F\u6301\u201D\u7B49\u4EFB\u610F\u6587\u5B57\uFF0C\u4E5F\u53EF\u4EE5\u7559\u7A7A\u3002",
      "\u62D6\u52A8\u7EBF\u6761\u4E2D\u95F4\u7684\u5C0F\u5706\u70B9\uFF0C\u53EF\u4EE5\u8C03\u6574\u5F2F\u66F2\u4F4D\u7F6E\uFF1B\u53CC\u51FB\u5C0F\u5706\u70B9\u6062\u590D\u9ED8\u8BA4\u5F62\u72B6\u3002\u8C03\u6574\u540E\u7684\u4F4D\u7F6E\u4F1A\u4FDD\u5B58\u3002",
      "\u70B9\u51FB\u5C0F\u5706\u70B9\u9009\u4E2D\u5173\u7CFB\u7EBF\uFF0C\u518D\u6309 Delete \u6216 Backspace\uFF0C\u53EA\u5220\u9664\u8FD9\u6761\u7EBF\uFF0C\u4E0D\u5220\u9664\u8282\u70B9\uFF1B\u2318Z \u53EF\u64A4\u9500\u3002\u53F3\u952E\u8282\u70B9 \u2192\u201C\u7BA1\u7406\u6B64\u8282\u70B9\u7684\u5173\u7CFB\u2026\u201D\u4E5F\u53EF\u7F16\u8F91\u3001\u53CD\u8F6C\u6216\u5220\u9664\u5173\u7CFB\u3002",
      "\u7EBF\u6761\u592A\u591A\u65F6\u53EF\u80FD\u4EA4\u53C9\uFF0C\u53EF\u4EE5\u62D6\u52A8\u63A7\u5236\u70B9\u907F\u5F00\u3002\u5173\u8054\u8282\u70B9\u88AB\u6298\u53E0\u65F6\uFF0C\u53EF\u70B9\u51FB\u5E26\u201C\u5C55\u5F00\u201D\u7684\u5173\u7CFB\u63D0\u793A\u5B9A\u4F4D\u3002"
    ]
  },
  {
    "title": "\u5907\u6CE8\u3001\u56FE\u7247\u3001\u7B14\u8BB0\u94FE\u63A5\u548C\u5FEB\u6377\u5DE5\u5177\u6761",
    "items": [
      "\u53F3\u952E\u8282\u70B9 \u2192\u201C\u7F16\u8F91\u5907\u6CE8 / Markdown\u201D\uFF0C\u5199\u4E0B\u8865\u5145\u8BF4\u660E\u3002\u6807\u9898\u4E0B\u4F1A\u663E\u793A\u6700\u591A\u4E09\u884C\u7684\u5C0F\u5B57\u9884\u89C8\uFF0C\u70B9\u51FB\u9884\u89C8\u67E5\u770B\u5B8C\u6574\u5185\u5BB9\u6216\u7EE7\u7EED\u7F16\u8F91\u3002",
      "\u53F3\u952E\u53EF\u9009\u62E9\u201C\u63D2\u5165\u5E93\u5185\u56FE\u7247\u201D\u6216\u201C\u4ECE\u7535\u8111\u63D2\u5165\u56FE\u7247\u201D\uFF1B\u4E5F\u53EF\u4EE5\u9009\u4E2D\u8282\u70B9\u540E\u7C98\u8D34\u622A\u56FE\u3001\u62D6\u5165\u56FE\u7247\u3002\u53CC\u51FB\u8282\u70B9\u4E2D\u7684\u56FE\u7247\uFF0C\u4F1A\u5F39\u51FA\u653E\u5927\u9884\u89C8\u3002",
      "\u53F3\u952E \u2192\u201C\u63D2\u5165\u7B14\u8BB0\u53CC\u94FE\u201D\uFF0C\u628A\u5DF2\u6709 Obsidian \u7B14\u8BB0\u8FDE\u5230\u8282\u70B9\u4E0A\uFF1B\u70B9\u51FB\u94FE\u63A5\u53EF\u6253\u5F00\u5BF9\u5E94\u7B14\u8BB0\u3002",
      "\u8282\u70B9\u65C1\u7684\u5FEB\u6377\u5DE5\u5177\u6761\u63D0\u4F9B\u201C\u5B50\u8282\u70B9\u3001\u5F85\u529E\u3001\u5907\u6CE8\u3001\u5173\u7CFB\u7EBF\u3001\u6837\u5F0F\u201D\u3002\u5728\u8BBE\u7F6E\u4E2D\u53EF\u4EE5\u6539\u4E3A\u518D\u6B21\u70B9\u51FB\u8282\u70B9\u624D\u663E\u793A\uFF0C\u6216\u5173\u95ED\uFF1B\u7F16\u8F91\u3001\u62D6\u52A8\u548C\u591A\u9009\u65F6\u4F1A\u9690\u85CF\u3002"
    ]
  },
  {
    "title": "\u989C\u8272\u6807\u8BB0\u3001\u5F85\u529E\u7B5B\u9009\u3001\u4E13\u6CE8\u548C\u89C6\u56FE\u8FD4\u56DE",
    "items": [
      "\u6298\u53E0\u6216\u7B5B\u9009\u540E\uFF0C\u9690\u85CF\u8282\u70B9\u4F1A\u9000\u51FA\u9009\u533A\u3002\u65B0\u589E\u5B50\u8282\u70B9\u6216\u540C\u7EA7\u8282\u70B9\u65F6\u4F1A\u6E05\u9664\u7B5B\u9009\uFF0C\u70B9\u201C\u2190 \u8FD4\u56DE\u201D\u53EF\u56DE\u5230\u4E4B\u524D\u7684\u89C6\u56FE\u3002",
      "\u9009\u4E2D\u8282\u70B9\u540E\uFF0C\u70B9\u51FB\u9876\u90E8\u7684\u7EA2\u3001\u9EC4\u3001\u7EFF\u3001\u84DD\u5706\u70B9\u6DFB\u52A0\u6807\u8BB0\uFF1B\u540C\u4E00\u8282\u70B9\u53EA\u80FD\u6709\u4E00\u79CD\u6807\u8BB0\uFF0C\u518D\u70B9\u540C\u8272\u53EF\u53D6\u6D88\u3002\u989C\u8272\u542B\u4E49\u7531\u4F60\u51B3\u5B9A\uFF0C\u4E0D\u5F71\u54CD\u5C42\u7EA7\u914D\u8272\u3002\u65E7\u7248\u201C\u91CD\u70B9\u201D\u663E\u793A\u4E3A\u7EA2\u8272\u6807\u8BB0\uFF0C\u201C\u6B21\u8981\u201D\u663E\u793A\u4E3A\u84DD\u8272\u6807\u8BB0\u3002\u9876\u90E8\u53EF\u7B5B\u9009\u201C\u5168\u90E8\u72B6\u6001\u3001\u672A\u5B8C\u6210\u3001\u5DF2\u5B8C\u6210\u201D\uFF0C\u4E5F\u53EF\u53E0\u52A0\u989C\u8272\u7B5B\u9009\u3002\u7B5B\u9009\u4FDD\u7559\u7236\u7EA7\u8DEF\u5F84\uFF1B\u7236\u7EA7\u7684\u8FDB\u5EA6\u4ECD\u6309\u5168\u90E8\u5B50\u4EFB\u52A1\u7EDF\u8BA1\u3002\u9009\u62E9\u201C\u5168\u90E8\u72B6\u6001\u201D\u548C\u201C\u6240\u6709\u6807\u8BB0\u201D\u5373\u53EF\u6E05\u9664\u7B5B\u9009\u3002",
      "\u201C\u4E13\u6CE8\u201D\u4F1A\u6DE1\u5316\u5176\u4ED6\u5206\u652F\uFF0C\u4ECD\u4FDD\u7559\u5168\u56FE\u3002\u6CA1\u6709\u9009\u4E2D\u8282\u70B9\u65F6\uFF0C\u4E5F\u53EF\u4EE5\u76F4\u63A5\u5F00\u542F\uFF0C\u7CFB\u7EDF\u4F1A\u9009\u62E9\u753B\u9762\u4E2D\u592E\u9644\u8FD1\u7684\u8282\u70B9\uFF1B\u518D\u6B21\u70B9\u51FB\u9000\u51FA\u3002",
      "\u9876\u90E8\u641C\u7D22\u6846\u53EF\u67E5\u627E\u8282\u70B9\uFF0C\u201C\u5927\u7EB2\u201D\u53EF\u5207\u6362\u6210\u5217\u8868\u67E5\u770B\u3002\u641C\u7D22\u3001\u5207\u6362\u5927\u7EB2\u540E\u53EF\u4EE5\u70B9\u51FB\u201C\u2190 \u8FD4\u56DE\u201D\u6216\u6309 Option+\u2190 \u8FD4\u56DE\u4E4B\u524D\u7684\u89C6\u56FE\uFF1B\u91CD\u5F00\u6587\u4EF6\u4F1A\u8BB0\u4F4F\u539F\u6765\u7684\u7F29\u653E\u3001\u4F4D\u7F6E\u548C\u6298\u53E0\u72B6\u6001\u3002",
      "\u8282\u70B9\u53F3\u4FA7 \u2212 / + \u53EF\u6298\u53E0\u6216\u5C55\u5F00\u4E0B\u7EA7\u5185\u5BB9\uFF1B\u9876\u90E8\u201C\u5C42\u7EA7\u201D\u6309\u94AE\u63A7\u5236\u5C55\u5F00\u5230\u7B2C\u51E0\u5C42\u3002\u65B0\u5EFA\u6216\u6253\u5F00\u5BFC\u56FE\u9ED8\u8BA4\u5168\u5C4F\uFF0C\u9690\u85CF\u5DE6\u53F3\u8FB9\u680F\u3002\u70B9\u51FB\u201C\u9000\u51FA\u5168\u5C4F\u201D\u6216\u5207\u6362\u5230\u666E\u901A\u7B14\u8BB0\u4F1A\u6062\u590D\u539F\u6765\u7684\u8FB9\u680F\u72B6\u6001\u3002"
    ]
  },
  {
    "title": "\u989C\u8272\u3001\u5927\u5C0F\u548C\u9ED8\u8BA4\u8BBE\u7F6E",
    "items": [
      "\u70B9\u51FB\u9876\u90E8\u201C\u6837\u5F0F\u201D\u6216\u6253\u5F00 Obsidian \u8BBE\u7F6E \u2192\u201CQL Mind Map\u201D\u3002\u53EF\u9009\u62E9\u8DDF\u968F\u4E3B\u9898\u3001\u7EB8\u767D\u3001\u6696\u7EB8\u6216\u6DF1\u8272\u80CC\u666F\uFF0C\u5E76\u8C03\u6574\u80CC\u666F\u3001\u6587\u5B57\u3001\u8FDE\u7EBF\u989C\u8272\u3001\u7EBF\u5BBD\u548C\u7EBF\u578B\u3002",
      "\u63D0\u4F9B\u6797\u95F4\u3001\u6D77\u5CB8\u3001\u65E5\u843D\u3001\u7F24\u7EB7\u3001\u77F3\u58A8\u914D\u8272\u3002\u540C\u4E00\u5C42\u7EA7\u4F7F\u7528\u540C\u4E00\u79CD\u989C\u8272\uFF1B\u81EA\u5B9A\u4E49\u8282\u70B9\u989C\u8272\u3001\u80CC\u666F\u548C\u8FDE\u7EBF\u989C\u8272\u4F18\u5148\u4E8E\u914D\u8272\u65B9\u6848\u3002",
      "\u9009\u4E2D\u8282\u70B9\u540E\u62D6\u52A8\u5DE6\u53F3\u8FB9\u7F18\uFF0C\u53EF\u8C03\u6574\u6846\u7684\u5BBD\u5EA6\uFF1B\u9AD8\u5EA6\u968F\u6587\u5B57\u81EA\u52A8\u53D8\u5316\u3002\u53CC\u51FB\u8FB9\u7F18\u6216\u53F3\u952E \u2192\u201C\u6062\u590D\u81EA\u52A8\u5BBD\u5EA6\u201D\u8FD8\u539F\u3002\u591A\u884C\u6587\u5B57\u5DE6\u5BF9\u9F50\uFF0C\u5355\u884C\u5C45\u4E2D\u3002",
      "\u201C\u9ED8\u8BA4\u4FDD\u5B58\u6587\u4EF6\u5939\u201D\u51B3\u5B9A\u65B0\u5BFC\u56FE\u4FDD\u5B58\u5728\u54EA\u91CC\uFF0C\u53EF\u9009\u62E9\u5DF2\u6709\u6587\u4EF6\u5939\u6216\u8F93\u5165\u65B0\u8DEF\u5F84\uFF1B\u7559\u7A7A\u5219\u653E\u5728\u7B14\u8BB0\u5E93\u6839\u76EE\u5F55\u3002\u201C\u81EA\u52A8\u6253\u5F00 QL \u5BFC\u56FE\u201D\u53EA\u5F71\u54CD\u5E26\u5BFC\u56FE\u6807\u8BB0\u7684\u7B14\u8BB0\uFF0C\u4E0D\u4F1A\u628A\u666E\u901A\u7B14\u8BB0\u90FD\u53D8\u6210\u5BFC\u56FE\u3002"
    ]
  },
  {
    "title": "\u590D\u5236\u3001\u5FEB\u6377\u5165\u53E3\u3001\u5BFC\u5165\u548C\u5BFC\u51FA",
    "items": [
      "\u53F3\u952E \u2192\u201C\u590D\u5236\u5206\u652F\u201D\uFF0C\u518D\u9009\u4E2D\u53E6\u4E00\u4E2A\u8282\u70B9\u7C98\u8D34\uFF0C\u53EF\u4F5C\u4E3A\u5B83\u7684\u5B50\u5206\u652F\uFF1B\u201C\u590D\u5236\u6B64\u5206\u652F\u4E3A\u540C\u7EA7\u201D\u76F4\u63A5\u751F\u6210\u4E00\u4EFD\u5E76\u5217\u526F\u672C\u3002",
      "\u5E38\u7528\u5185\u5BB9\u53EF\u4EE5\u53F3\u952E \u2192\u201C\u4FDD\u5B58\u4E3A\u5FEB\u6377\u5165\u53E3\u201D\uFF0C\u4EE5\u540E\u4ECE\u201C\u22EF\u201D\u2192\u201C\u5FEB\u6377\u5165\u53E3\u201D\u6253\u5F00\u3002\u201C\u590D\u5236\u8282\u70B9\u94FE\u63A5\u201D\u65B9\u4FBF\u5728\u540C\u4E00\u7B14\u8BB0\u5E93\u5185\u8DF3\u8F6C\uFF1B\u670B\u53CB\u9700\u8981\u6709\u5BF9\u5E94\u7B14\u8BB0\u5E93\u548C\u6587\u4EF6\u624D\u80FD\u4F7F\u7528\u3002",
      "\u201C\u590D\u5236 AI \u5B9A\u4F4D\u4FE1\u606F\u201D\u53EA\u590D\u5236\u6587\u4EF6\u8DEF\u5F84\u548C\u8282\u70B9\u4FE1\u606F\uFF0C\u4F9B\u4F60\u81EA\u884C\u4EA4\u7ED9 AI\uFF1B\u63D2\u4EF6\u4E0D\u4F1A\u81EA\u52A8\u628A\u5185\u5BB9\u53D1\u9001\u7ED9 AI\u3002",
      "\u60F3\u56DE\u5230\u666E\u901A\u7B14\u8BB0\u754C\u9762\uFF1A\u201C\u22EF\u201D\u2192\u201C\u6253\u5F00 Markdown \u6E90\u6587\u4EF6\u201D\u3002\u540C\u4E00\u83DC\u5355\u4E2D\u4E5F\u53EF\u4EE5\u91CD\u547D\u540D\u3001\u65B0\u5EFA\u5BFC\u56FE\u6216\u201C\u9009\u62E9\u7B14\u8BB0\u5BFC\u5165\u526F\u672C\u201D\uFF1B\u5BFC\u5165\u521B\u5EFA\u526F\u672C\uFF0C\u4E0D\u6539\u539F\u7B14\u8BB0\u3002",
      "\u201C\u5BFC\u51FA Markdown \u526F\u672C\u201D\u4FDD\u7559\u5B8C\u6574\u5185\u5BB9\u53CA\u9644\u4EF6\u5F15\u7528\uFF1B\u5206\u4EAB\u5E26\u56FE\u7247\u7684\u5BFC\u56FE\u65F6\uFF0C\u9700\u8981\u540C\u65F6\u63D0\u4F9B\u5BF9\u5E94\u56FE\u7247\u9644\u4EF6\u3002SVG \u5BFC\u51FA\u4EC5\u542B\u5F53\u524D\u53EF\u89C1\u7684\u8282\u70B9\u6587\u5B57\u548C\u6811\u5F62\u7ED3\u6784\uFF0C\u4E0D\u5305\u542B\u56FE\u7247\u3001\u5173\u7CFB\u7EBF\u53CA\u5F85\u529E\u63A7\u4EF6\uFF1B\u5C1A\u4E0D\u63D0\u4F9B PNG/PDF \u5BFC\u51FA\u3002"
    ]
  },
  {
    "title": "\u81EA\u52A8\u4FDD\u5B58\u3001\u5386\u53F2\u548C\u5206\u4EAB\u5B89\u88C5",
    "items": [
      "\u5185\u5BB9\u4FDD\u5B58\u5728\u672C\u5730 Markdown \u6587\u4EF6\u91CC\uFF0C\u4FEE\u6539\u540E\u81EA\u52A8\u4FDD\u5B58\u3002\u6BCF\u6B21\u6253\u5F00\u540E\u7684\u9996\u6B21\u7F16\u8F91\u524D\u4F1A\u7559\u4E00\u4EFD\u5386\u53F2\u5FEB\u7167\uFF1B\u4E5F\u53EF\u4EE5\u4ECE\u201C\u22EF\u201D\u2192\u201C\u4FDD\u5B58\u5386\u53F2\u5FEB\u7167\u201D\u624B\u52A8\u7559\u6863\uFF0C\u518D\u4ECE\u201C\u67E5\u770B / \u6062\u590D\u5386\u53F2\u201D\u627E\u56DE\uFF0C\u6700\u591A\u4FDD\u7559 30 \u4EFD\u3002",
      "\u63D2\u4EF6\u6536\u5230\u5220\u9664\u4E8B\u4EF6\u540E\uFF0C\u5DF2\u6709\u5FEB\u7167\u4F1A\u5355\u72EC\u7559\u5B58\u3002\u53EF\u5728\u201C\u8BBE\u7F6E \u2192 QL Mind Map \u2192 \u7BA1\u7406\u8BB0\u5F55\u201D\u4E2D\u9884\u89C8\u3001\u53E6\u5B58\u6216\u6C38\u4E45\u79FB\u9664\u3002\u53E6\u5B58\u5FEB\u7167\u4E0D\u4F1A\u8986\u76D6\u540C\u540D\u6587\u4EF6\u3002",
      "\u5982\u679C\u5176\u4ED6\u7A97\u53E3\u6216\u540C\u6B65\u7A0B\u5E8F\u540C\u65F6\u6539\u4E86\u6587\u4EF6\uFF0C\u63D2\u4EF6\u4F1A\u4FDD\u7559\u5916\u90E8\u7248\u672C\uFF0C\u5E76\u628A\u672C\u7A97\u53E3\u7684\u4FEE\u6539\u5199\u5230\u6062\u590D\u526F\u672C\u4E2D\uFF0C\u907F\u514D\u76F4\u63A5\u8986\u76D6\u3002",
      "\u624B\u52A8\u5B89\u88C5\u65F6\uFF0C\u5C06\u540C\u4E00\u53D1\u5E03\u7248\u672C\u7684 main.js\u3001manifest.json \u548C styles.css \u653E\u5230\u7B14\u8BB0\u5E93\u7684 .obsidian/plugins/ql-mindmap/ \u4E0B\uFF0C\u91CD\u542F Obsidian\uFF0C\u5728\u201C\u7B2C\u4E09\u65B9\u63D2\u4EF6\u201D\u4E2D\u542F\u7528 QL Mind Map\u3002\u5206\u4EAB\u63D2\u4EF6\u65F6\u8BF7\u52FF\u9644\u5E26\u542B\u6709\u4E2A\u4EBA\u8BBE\u7F6E\u548C\u5386\u53F2\u5FEB\u7167\u7684 data.json\u3002",
      "\u5F53\u524D\u9762\u5411\u684C\u9762\u7248 Obsidian\uFF1BMac \u5DF2\u9A8C\u8BC1\uFF0CWindows \u5C1A\u672A\u5B8C\u6210\u5B8C\u6574\u6D4B\u8BD5\u3002\u672C\u6587\u4E2D\u7684 \u2318 \u5728 Windows \u901A\u5E38\u5BF9\u5E94 Ctrl\uFF0COption \u5BF9\u5E94 Alt\u3002\u5FEB\u6377\u952E\u9700\u5728\u5BFC\u56FE\u5185\u4F7F\u7528\uFF1B\u5728\u641C\u7D22\u6846\u6216\u5907\u6CE8\u8F93\u5165\u6846\u4E2D\u4ECD\u6309\u8F93\u5165\u6846\u7684\u89C4\u5219\u64CD\u4F5C\u3002"
    ]
  }
];

// src/relation-layer.ts
var import_obsidian3 = require("obsidian");

// src/relation-route.ts
function relationRoute(a, b, offset = { x: 0, y: 0 }, fromPort = 0.5, toPort = 0.5) {
  const below = b.y >= a.y + a.h + 16, above = a.y >= b.y + b.h + 16;
  const sn = below ? 1 : -1, tn = above ? 1 : -1;
  const sx = a.x + a.w * fromPort, sy = (sn === 1 ? a.y + a.h : a.y) + sn * 3;
  const tx = b.x + b.w * toPort, ty = (tn === 1 ? b.y + b.h : b.y) + tn * 3;
  const startY = sy + sn * 12, endY = ty + tn * 12;
  const bend = Math.max(28, Math.min(110, Math.abs(tx - sx) * 0.22 + Math.abs(ty - sy) * 0.18));
  const c1x = sx + offset.x * 4 / 3, c2x = tx + offset.x * 4 / 3;
  const c1y = startY + sn * bend + offset.y * 4 / 3, c2y = endY + tn * bend + offset.y * 4 / 3;
  const mx = (sx + 3 * c1x + 3 * c2x + tx) / 8, my = (startY + 3 * c1y + 3 * c2y + endY) / 8;
  return { sx, sy, tx, ty, mx, my, d: `M ${sx} ${sy} L ${sx} ${startY} C ${c1x} ${c1y}, ${c2x} ${c2y}, ${tx} ${endY} L ${tx} ${ty}`, arrow: `M ${tx - 4} ${ty + tn * 7} L ${tx} ${ty} L ${tx + 4} ${ty + tn * 7}` };
}

// src/relation-layer.ts
function drawRelations(world, layer, labels, roots, relations, zoom, overrides, actions) {
  const els = new Map(Array.from(world.querySelectorAll(".qlm-node")).map((el) => [el.dataset.nodeId, el]));
  const representatives = /* @__PURE__ */ new Map();
  const visit = (nodes, visible) => {
    for (const n of nodes) {
      const nearest = els.has(n.id) ? n.id : visible;
      representatives.set(n.id, nearest);
      visit(n.children, nearest);
    }
  };
  visit(roots);
  const representative = (id) => representatives.get(id);
  const linksByNode = /* @__PURE__ */ new Map();
  for (const r of relations) for (const id of /* @__PURE__ */ new Set([representative(r.from), representative(r.to)])) {
    if (id) {
      const list = linksByNode.get(id) || [];
      list.push(r.id);
      linksByNode.set(id, list);
    }
  }
  const ports = /* @__PURE__ */ new Map();
  for (const [id, links] of linksByNode) ports.set(id, new Map(links.map((rid, i) => [rid, 0.3 + 0.4 * (i + 1) / (links.length + 1)])));
  const boxes = /* @__PURE__ */ new Map();
  const worldRect = world.getBoundingClientRect();
  const box = (id) => {
    let result = boxes.get(id);
    if (!result) {
      const el = els.get(id), rect = el.getBoundingClientRect(), override = overrides?.get(id);
      result = { x: (rect.x - worldRect.x) / zoom + (override?.x || 0), y: (rect.y - worldRect.y) / zoom + (override?.y || 0), w: rect.width / zoom, h: rect.height / zoom };
      boxes.set(id, result);
    }
    return result;
  };
  for (const id of linksByNode.keys()) if (els.has(id)) box(id);
  const badges = /* @__PURE__ */ new Map();
  for (const r of relations) {
    const from = representative(r.from), to = representative(r.to);
    if (!from || !to) continue;
    const hidden = from !== r.from || to !== r.to;
    if (hidden) {
      for (const id of /* @__PURE__ */ new Set([...from !== r.from ? [from] : [], ...to !== r.to ? [to] : []])) {
        const list = badges.get(id) || [];
        list.push(r);
        badges.set(id, list);
      }
    }
    if (from === to) continue;
    const port = (id) => ports.get(id)?.get(r.id) || 0.5;
    const route = relationRoute(box(from), box(to), r.offset, port(from), port(to));
    const { d, mx, my } = route;
    const path = layer.createSvg("path", { attr: { d, class: "qlm-relation-path", "data-relation-id": r.id } });
    path.addEventListener("pointerdown", (e) => e.stopPropagation());
    path.addEventListener("click", (e) => {
      e.stopPropagation();
      actions.edit(r);
    });
    layer.createSvg("path", { attr: { d: route.arrow, class: "qlm-relation-arrow", "data-relation-id": r.id } });
    path.addEventListener("contextmenu", (e) => {
      e.preventDefault();
      e.stopPropagation();
      const menu = new import_obsidian3.Menu();
      menu.addItem((item) => item.setTitle(r.label ? "\u7F16\u8F91\u6807\u7B7E" : "\u6DFB\u52A0\u6807\u7B7E").onClick(() => actions.edit(r)));
      menu.showAtMouseEvent(e);
    });
    path.createSvg("title").textContent = r.label || "\u70B9\u51FB\u6DFB\u52A0\u6807\u7B7E";
    const handle = button(labels, "", () => actions.select(r.id), "\u70B9\u51FB\u9009\u4E2D\uFF0CDelete \u5220\u9664\u5173\u7CFB\u7EBF\uFF1B\u62D6\u52A8\u8C03\u6574\uFF1B\u53CC\u51FB\u6062\u590D\u9ED8\u8BA4", "qlm-relation-handle");
    setPosition(handle, mx, my);
    handle.dataset.relationId = r.id;
    handle.addEventListener("pointerdown", (e) => actions.drag(r, e));
    handle.addEventListener("dblclick", (e) => {
      e.preventDefault();
      e.stopPropagation();
      actions.reset(r);
    });
    if (r.label) {
      const label = button(labels, r.label + (hidden ? " \xB7 \u5C55\u5F00" : ""), () => hidden ? actions.reveal(r) : actions.edit(r), "\u5173\u7CFB\uFF1A" + r.label, "qlm-relation-label");
      setPosition(label, mx, my - 22);
      label.addEventListener("pointerdown", (e) => e.stopPropagation());
    }
  }
  for (const [id, items] of badges) {
    const b = box(id);
    const badge = button(labels, `\u2197 ${items.length}`, () => actions.reveal(items[0]), "\u5C55\u5F00\u9690\u85CF\u8282\u70B9\u7684\u5173\u7CFB", "qlm-relation-badge");
    setPosition(badge, b.x + b.w, b.y - 18);
    badge.addEventListener("pointerdown", (e) => e.stopPropagation());
  }
}

// src/viewport.ts
function isTitleClipped(box, style) {
  if (!box.clientWidth || !box.clientHeight) return false;
  return style.overflowX !== "visible" && box.scrollWidth > box.clientWidth || style.overflowY !== "visible" && box.scrollHeight > box.clientHeight;
}
function revealAxis(start, end, min, max) {
  const slack = max - min - (end - start);
  if (slack < 0) return min - start;
  const inset = Math.min(8, slack);
  if (start < min) return min + inset - start;
  if (end > max) return max - inset - end;
  return 0;
}
function revealOffset(node2, view, zoomControls) {
  if (node2.right <= node2.left || node2.bottom <= node2.top || view.right <= view.left || view.bottom <= view.top) {
    return { x: 0, y: 0 };
  }
  const x = revealAxis(node2.left, node2.right, view.left, view.right);
  const y = revealAxis(node2.top, node2.bottom, view.top, view.bottom);
  const bar = zoomControls;
  if (!bar || node2.right + x <= bar.left || node2.left + x >= bar.right || node2.bottom + y <= bar.top || node2.top + y >= bar.bottom) return { x, y };
  const choices = [];
  for (const [min, max] of [[view.left, bar.left], [bar.right, view.right]]) {
    if (max - min >= node2.right - node2.left) choices.push({ x: revealAxis(node2.left, node2.right, min, max), y });
  }
  for (const [min, max] of [[view.top, bar.top], [bar.bottom, view.bottom]]) {
    if (max - min >= node2.bottom - node2.top) choices.push({ x, y: revealAxis(node2.top, node2.bottom, min, max) });
  }
  return choices.sort((a, b) => Math.hypot(a.x, a.y) - Math.hypot(b.x, b.y))[0] ?? { x, y };
}
function edgePan(x, y, width, height) {
  if (x < 0 || y < 0 || x > width || y > height) return { x: 0, y: 0 };
  const speed = (p, size) => {
    const band = Math.min(56, size / 4);
    return p < band ? 10 * (1 - p / band) : p > size - band ? -10 * (1 - (size - p) / band) : 0;
  };
  return { x: speed(x, width), y: speed(y, height) };
}
function contentBounds(boxes, padding = 50) {
  const valid = boxes.filter((b) => [b.x, b.y, b.w, b.h].every(Number.isFinite));
  if (!valid.length) return { x: 0, y: 0, w: 700, h: 400 };
  let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity;
  for (const b of valid) {
    left = Math.min(left, b.x);
    top = Math.min(top, b.y);
    right = Math.max(right, b.x + b.w);
    bottom = Math.max(bottom, b.y + b.h);
  }
  return { x: left - padding, y: top - padding, w: right - left + padding * 2, h: bottom - top + padding * 2 };
}

// src/tasks.ts
function taskProgress(doc) {
  const result = /* @__PURE__ */ new Map();
  const walk = (n) => {
    const child = n.children.map(walk).reduce((a, b) => ({ done: a.done + b.done, total: a.total + b.total }), { done: 0, total: 0 });
    const progress = child.total ? child : { done: n.task === true ? 1 : 0, total: n.task === void 0 ? 0 : 1 };
    result.set(n.id, progress);
    return progress;
  };
  doc.roots.forEach(walk);
  return result;
}
function applyTaskAction(doc, ids, action) {
  const converted = [];
  const visit = (n, inherited = false) => {
    const selected = ids.has(n.id);
    const completion = action === "done" || action === "open";
    const apply = selected || completion && inherited;
    if (apply) {
      if (action === "convert" && n.task === void 0) {
        n.task = false;
        if (n.children.length) converted.push(n);
      } else if (action === "remove") delete n.task;
      else if (completion && n.task !== void 0) n.task = action === "done";
    }
    n.children.forEach((c) => visit(c, completion && (inherited || selected && n.task !== void 0)));
  };
  doc.roots.forEach((n) => visit(n));
  if (converted.length) {
    const progress = taskProgress(doc);
    for (const n of converted) {
      const p = progress.get(n.id);
      n.task = p.done === p.total;
    }
  }
}
function syncChangedSummaries(doc, before) {
  const after = taskProgress(doc);
  const visit = (n) => {
    if (n.task !== void 0 && n.children.some((c) => after.get(c.id)?.total)) {
      const p = after.get(n.id), prev = before.get(n.id);
      if (!prev || p.done !== prev.done || p.total !== prev.total) n.task = p.done === p.total;
    }
    n.children.forEach(visit);
  };
  doc.roots.forEach(visit);
  return after;
}

// src/mind-map-view.ts
var import_obsidian4 = require("obsidian");

// src/edit-session.ts
function recoveryText(doc, latest, draft) {
  if (!draft) return latest;
  const node2 = locate(doc, draft.id)?.node;
  if (!node2) return latest;
  node2.text = draft.text;
  return serialize(doc);
}
var EditSession = class {
  undoStack = [];
  redoStack = [];
  document;
  nodes = /* @__PURE__ */ new Map();
  parents = /* @__PURE__ */ new Map();
  progress;
  constructor(text = "") {
    this.document = parse(text);
    this.progress = taskProgress(this.document);
    this.reindex();
  }
  get doc() {
    return this.document;
  }
  // IDs survive reloads and undo. Only the original object is a valid target
  // for a delayed action. A note editor must also preserve concurrent inserts.
  isCurrent(node2, detail) {
    return this.nodes.get(node2.id) === node2 && (!detail || node2.detail.length === detail.length && detail.every((line, i) => line === node2.detail[i]));
  }
  reindex() {
    this.nodes.clear();
    this.parents.clear();
    const index = (nodes, parent) => {
      for (const node2 of nodes) {
        this.nodes.set(node2.id, node2);
        this.parents.set(node2.id, parent);
        index(node2.children, node2.id);
      }
    };
    index(this.doc.roots, null);
  }
  // Only call from change() when restoring a snapshot, or from undo/redo.
  replace(text) {
    this.document = parse(text);
    this.progress = taskProgress(this.document);
    this.reindex();
  }
  change(action) {
    const prior = this.doc;
    const before = serialize(prior);
    action();
    if (prior === this.doc) {
      this.progress = syncChangedSummaries(this.doc, this.progress);
      this.reindex();
    }
    const after = serialize(this.doc);
    if (after === before) return;
    this.undoStack.push(before);
    if (this.undoStack.length > 100) this.undoStack.shift();
    this.redoStack.length = 0;
    return after;
  }
  step(redo) {
    const from = redo ? this.redoStack : this.undoStack;
    const to = redo ? this.undoStack : this.redoStack;
    const text = from.pop();
    if (text === void 0) return;
    to.push(serialize(this.doc));
    this.replace(text);
    return text;
  }
};

// src/selection.ts
function intersects(a, b) {
  return a.left <= b.right && a.right >= b.left && a.top <= b.bottom && a.bottom >= b.top;
}
function deleteSelection(doc, selected) {
  const ids = new Set(selected);
  const protectedRoot = doc.roots.length > 0 && doc.roots.every((n) => ids.has(n.id)) ? doc.roots[0].id : "";
  ids.delete(protectedRoot);
  const prune = (nodes) => nodes.filter((n) => !ids.has(n.id)).map((n) => {
    n.children = prune(n.children);
    return n;
  });
  doc.roots = prune(doc.roots);
  return protectedRoot;
}
function visibleSelection(primary, selection, visible) {
  const ids = new Set([...selection].filter((id) => visible.has(id)));
  return { ids, primary: visible.has(primary) ? primary : ids.values().next().value || "" };
}
function hiddenDeletions(doc, selected, visible) {
  const keep = doc.roots.every((n) => selected.has(n.id)) ? doc.roots[0]?.id : void 0;
  let count = 0;
  function visit(n, deleting) {
    const remove = deleting || n.id !== keep && selected.has(n.id);
    if (remove && !visible.has(n.id)) count++;
    for (const child of n.children) visit(child, remove);
  }
  for (const root of doc.roots) visit(root, false);
  return count;
}

// src/drag.ts
function resolveDrop(x, y, boxes, source, excluded, alt = false) {
  const hit = boxes.find((b) => x >= b.left && x <= b.left + b.width && y >= b.top && y <= b.top + b.height);
  if (hit) {
    if (excluded.has(hit.id)) return null;
    const vertical = (y - hit.top) / hit.height;
    if (alt) return { id: hit.id, position: "after" };
    if (hit.parent === source.parent && x < hit.left + hit.width * 0.75) return { id: hit.id, position: vertical < 0.5 ? "before" : "after" };
    return { id: hit.id, position: vertical < 0.23 ? "before" : vertical > 0.77 ? "after" : "child" };
  }
  const candidates = boxes.filter((b) => !excluded.has(b.id) && b.parent === source.parent && x >= b.left - b.width * 0.35 && x <= b.left + b.width * 1.25);
  const nearest = candidates.sort((a, b) => Math.abs(y - a.top - a.height / 2) - Math.abs(y - b.top - b.height / 2))[0];
  return nearest ? { id: nearest.id, position: y < nearest.top + nearest.height / 2 ? "before" : "after" } : null;
}
function resolveFreeDrop(x, y, boxes, excluded, padding = 12, retained) {
  const eligible = boxes.filter((b) => !excluded.has(b.id));
  const contains = (b, pad) => x >= b.left - pad && x <= b.left + b.width + pad && y >= b.top - pad && y <= b.top + b.height + pad;
  const direct = eligible.find((b) => contains(b, 0));
  const held = eligible.find((b) => b.id === retained && contains(b, padding * 1.5));
  const nearby = eligible.filter((b) => contains(b, padding)).sort((a, b) => Math.hypot(x - a.left - a.width / 2, y - a.top - a.height / 2) - Math.hypot(x - b.left - b.width / 2, y - b.top - b.height / 2))[0];
  const hit = direct || held || nearby;
  return hit ? { id: hit.id, position: "child" } : null;
}

// src/mind-map-view.ts
var VIEW = "ql-mindmap-view";
var MindMapView = class extends import_obsidian4.FileView {
  constructor(leaf, plugin) {
    super(leaf);
    this.plugin = plugin;
    this.scope = new import_obsidian4.Scope(this.app.scope);
    this.scope.register(["Ctrl", "Shift"], "Enter", (event) => {
      if (this.parentKey(event)) return false;
    });
    this.scope.register(["Shift"], "Enter", (event) => {
      if (this.parentKey(event)) return false;
    });
    const combinations = [[]];
    for (const modifier of ["Ctrl", "Meta", "Alt", "Shift"]) {
      combinations.push(...combinations.map((keys) => [...keys, modifier]));
    }
    const handleKey = (event) => {
      this.keydown(event);
      if (event.defaultPrevented) return false;
    };
    for (const keys of combinations) this.scope.register(keys, null, handleKey);
  }
  session = new EditSession();
  get doc() {
    return this.session.doc;
  }
  get progress() {
    return this.session.progress;
  }
  unloading = false;
  selection = /* @__PURE__ */ new Set();
  visibleIds = /* @__PURE__ */ new Set();
  redrawAfterEdit = false;
  widths = {};
  cancelResize;
  freeLayout = false;
  foldOffsets = {};
  positions = {};
  spotlight = false;
  spotlightView;
  selected = "";
  collapsed = /* @__PURE__ */ new Set();
  taskFilter = "all";
  markerFilter = "";
  outline = false;
  query = "";
  zoom = 1;
  pan = { x: 0, y: 0 };
  quickToolsId = "";
  quickLastClick = "";
  viewHistory = [];
  viewSaveTimer;
  relationSource = "";
  selectedRelation = "";
  relationPointer;
  relationLayer;
  relationLabels;
  saver;
  get saveQueue() {
    return this.saver?.settled || Promise.resolve();
  }
  get pending() {
    return this.saver?.pending || false;
  }
  get conflict() {
    return this.saver?.blocked || false;
  }
  toolbar;
  canvas;
  world;
  status;
  crumb;
  renderComponent = new import_obsidian4.Component();
  observer;
  recoveryPath = "";
  readonlyMode = false;
  cancelDrag;
  finishLayoutAnimation;
  restoreEditLayout;
  suppressCanvasDoubleClickUntil = 0;
  dropAnimation;
  suppressClickUntil = 0;
  spaceHeld = false;
  parentEvents = /* @__PURE__ */ new WeakSet();
  inlineEditor;
  getViewType() {
    return VIEW;
  }
  getDisplayText() {
    return this.file?.basename || "QL Mind Map";
  }
  getIcon() {
    return "git-branch";
  }
  // Let Obsidian open newly chosen files in their native view first.
  // autoOpenMaps switches only explicitly marked QL files back to this view.
  canAcceptExtension(_extension) {
    return false;
  }
  async onOpen() {
    this.contentEl.empty();
    this.contentEl.addClass("qlm-view");
    this.contentEl.tabIndex = 0;
    this.toolbar = this.contentEl.createDiv("qlm-toolbar");
    this.crumb = this.contentEl.createDiv("qlm-breadcrumb");
    this.canvas = this.contentEl.createDiv("qlm-canvas");
    this.canvas.setAttr("aria-label", "\u601D\u7EF4\u5BFC\u56FE\u753B\u5E03");
    this.registerDomEvent(this.canvas, "pointerover", (event) => {
      const target = event.target;
      if (!(target instanceof this.contentEl.ownerDocument.defaultView.Element)) return;
      const node2 = target.closest(".qlm-node");
      if (!node2) return;
      const title = node2.querySelector(".qlm-node-title");
      const plain = target === node2 || target === title;
      node2.toggleClass("is-title-clipped", !!title && plain && isTitleClipped(title, title.win.getComputedStyle(title)));
    });
    this.registerDomEvent(this.canvas, "pointermove", (e) => {
      if (this.relationSource) {
        this.relationPointer = { x: e.clientX, y: e.clientY };
        this.paintRelationPreview();
      }
    });
    this.status = this.contentEl.createDiv("qlm-status");
    this.addChild(this.renderComponent);
    this.registerEvent(this.app.workspace.on("css-change", () => this.applyLineStyle()));
    const themeObserver = new MutationObserver(() => this.applyLineStyle());
    themeObserver.observe(this.contentEl.ownerDocument.body, { attributes: true, attributeFilter: ["class", "style"] });
    this.register(() => themeObserver.disconnect());
    this.registerDomEvent(this.contentEl, "keydown", (e) => {
      if (e.key === "Enter" && e.shiftKey) this.parentKey(e);
    }, true);
    this.registerDomEvent(this.canvas, "wheel", (e) => {
      e.preventDefault();
      if (e.ctrlKey || e.metaKey) this.zoomAt(this.zoom * Math.exp(-e.deltaY * 8e-3), e.clientX, e.clientY);
      else {
        this.pan.x -= e.deltaX;
        this.pan.y -= e.deltaY;
        this.transform();
      }
    }, { passive: false });
    this.registerDomEvent(this.contentEl.ownerDocument, "keyup", (e) => {
      if (e.code === "Space" || e.key === " ") this.releaseSpace();
    });
    this.registerDomEvent(this.contentEl.win, "blur", () => this.releaseSpace());
    this.registerDomEvent(this.contentEl, "focusout", (e) => {
      if (!this.contentEl.contains(e.relatedTarget)) this.releaseSpace();
    });
    this.registerDomEvent(this.canvas, "pointerdown", (e) => this.pointerDown(e));
    this.registerDomEvent(this.canvas, "dblclick", (e) => {
      if (Date.now() >= this.suppressCanvasDoubleClickUntil && !e.target.closest(".qlm-node,button,a,input,textarea,svg,.qlm-relation-labels")) this.fit();
    });
    this.registerDomEvent(this.contentEl, "paste", (e) => this.paste(e));
    this.registerDomEvent(this.contentEl, "dragover", (e) => {
      if (e.dataTransfer?.types.includes("Files")) e.preventDefault();
    });
    this.registerDomEvent(this.contentEl, "drop", (e) => {
      if (!e.dataTransfer?.files.length) return;
      e.preventDefault();
      const selected = this.selected;
      for (const f of Array.from(e.dataTransfer.files)) if (f.type.startsWith("image/")) this.attachImage(f, selected).catch(reportError);
    });
    this.registerEvent(this.app.vault.on("modify", (file) => {
      if (this.unloading || file !== this.file || this.conflict) return;
      this.externalDirty = true;
      void this.syncExternal().catch(reportError);
    }));
    let lastWidth = 0, lastHeight = 0;
    this.observer = new ResizeObserver(() => {
      const width = this.canvas.clientWidth, height = this.canvas.clientHeight;
      if (!width || !height) {
        lastWidth = 0;
        lastHeight = 0;
        return;
      }
      if (width !== lastWidth || height !== lastHeight) {
        lastWidth = width;
        lastHeight = height;
        if (!this.inlineEditor && !this.cancelDrag) {
          this.renderMap();
          this.transform();
        }
      }
    });
    this.observer.observe(this.canvas);
  }
  externalDirty = false;
  externalRead = 0;
  async syncExternal() {
    const file = this.file, session = this.saver;
    if (this.unloading || !file || !session || !this.externalDirty || this.inlineEditor || this.conflict) return;
    const token = ++this.externalRead;
    await session.settled;
    if (token !== this.externalRead || file !== this.file || session !== this.saver || this.conflict) return;
    const text = await this.app.vault.read(file);
    if (token !== this.externalRead || file !== this.file || session !== this.saver || this.conflict || this.inlineEditor) return;
    if (this.pending) {
      void this.syncExternal().catch(reportError);
      return;
    }
    this.externalDirty = false;
    if (text === session.base) return;
    session.acceptExternal(text);
    this.readonlyMode = !isOwnMap(text);
    this.session = new EditSession(text);
    this.selected = locate(this.doc, this.selected)?.node.id || this.doc.roots[0]?.id || "";
    this.render();
    this.setStatus("\u5DF2\u540C\u6B65\u5916\u90E8\u4FEE\u6539");
  }
  async onLoadFile(file) {
    this.unloading = false;
    this.externalDirty = false;
    this.externalRead++;
    this.visibleIds.clear();
    this.viewHistory = [];
    this.relationSource = "";
    this.selectedRelation = "";
    this.quickToolsId = "";
    this.quickLastClick = "";
    this.outline = false;
    this.zoom = 1;
    this.pan = { x: 0, y: 0 };
    this.spotlight = false;
    this.spotlightView = void 0;
    this.selection.clear();
    await this.saveQueue;
    this.saver = void 0;
    const base = await this.app.vault.read(file);
    this.session = new EditSession(base);
    this.saver = new SaveCoordinator(base, {
      isCurrentFile: () => this.app.vault.getAbstractFileByPath(file.path) === file,
      snapshot: (base2) => this.plugin.snapshot(file.path, base2, "\u7F16\u8F91\u524D\u81EA\u52A8\u5FEB\u7167"),
      process: (update) => this.app.vault.process(file, update),
      status: (state) => {
        if (state === "saving") this.setStatus("\u6B63\u5728\u4FDD\u5B58\u2026");
        else if (state === "saved") this.setStatus(this.inlineEditor ? "\u6B63\u5728\u7F16\u8F91 \xB7 \u6807\u9898\u5C1A\u672A\u63D0\u4EA4" : "\u5DF2\u4FDD\u5B58 \xB7 " + allNodes(this.doc).length + " \u4E2A\u8282\u70B9");
      },
      recover: async (latest, error) => {
        const draft = this.takeEditor();
        const text = recoveryText(this.doc, latest, draft);
        this.redrawAfterEdit = false;
        if (draft) this.render();
        try {
          const recovery = await this.app.vault.create(this.plugin.uniquePath(file.parent?.path || "", file.basename + " - \u6062\u590D " + Date.now()), text);
          this.recoveryPath = recovery.path;
          this.setStatus("\u4FDD\u5B58\u51B2\u7A81\uFF1A\u4F60\u7684\u4FEE\u6539\u5DF2\u4FDD\u7559\u5728\u6062\u590D\u526F\u672C");
          this.renderToolbar();
          new import_obsidian4.Notice("\u539F\u6587\u4EF6\u6709\u5916\u90E8\u4FEE\u6539\u3002\u5DF2\u4FDD\u7559\u4F60\u7684\u4FEE\u6539\u5230\uFF1A" + recovery.basename, 1e4);
        } catch (recoveryError) {
          reportError(recoveryError);
          this.setStatus("\u4FDD\u5B58\u5931\u8D25\uFF0C\u8BF7\u4ECE\u83DC\u5355\u5BFC\u51FA Markdown \u4FDD\u7559\u4FEE\u6539");
        }
        console.warn("[QL Mind Map] save interrupted", error);
      }
    });
    this.readonlyMode = !isOwnMap(base);
    this.recoveryPath = "";
    const prefs = this.plugin.prefs.files[file.path] || {};
    this.widths = { ...prefs.widths || {} };
    this.freeLayout = prefs.freeLayout || false;
    this.positions = structuredClone(prefs.positions || {});
    this.foldOffsets = { ...prefs.foldOffsets };
    this.collapsed = new Set(prefs.collapsed || []);
    this.query = "";
    this.taskFilter = "all";
    this.markerFilter = "";
    this.selected = this.doc.roots[0]?.id || "";
    if (prefs.viewport) this.restoreView(prefs.viewport);
    this.plugin.enterImmersive(this.leaf);
    this.render();
    if (!prefs.viewport) this.fit();
  }
  async endSession() {
    this.unloading = true;
    this.externalRead++;
    this.cancelRelation();
    this.cancelResize?.();
    this.cancelDrag?.();
    this.finishLayoutAnimation?.();
    this.plugin.exitImmersive(this.leaf);
    this.finishEdit(true);
    this.releaseSpace();
    this.clearViewTimer();
    await this.saveQueue;
  }
  async onUnloadFile() {
    await this.endSession();
    await this.storeView();
  }
  async onClose() {
    await this.endSession();
    this.observer?.disconnect();
    this.renderComponent.unload();
  }
  arrangeOverlaps(force = false, anchorId = "", dragPositions) {
    if (!this.freeLayout || this.outline) return;
    const elements = Array.from(this.world.querySelectorAll(".qlm-node"));
    const before = dragPositions || new Map(elements.map((el) => {
      const r = el.getBoundingClientRect();
      return [el.dataset.nodeId, { x: r.x, y: r.y }];
    }));
    const boxes = elements.map((el) => ({ id: el.dataset.nodeId, x: parseFloat(el.style.left), y: parseFloat(el.style.top), w: el.offsetWidth + 36, h: el.offsetHeight }));
    const anchor = boxes.find((box) => box.id === anchorId);
    const anchorRoot = anchor ? pathTo(this.doc, anchorId)[0]?.id : void 0;
    const affected = /* @__PURE__ */ new Set();
    if (force) this.doc.roots.forEach((n) => affected.add(n.id));
    for (let i = 0; i < boxes.length; i++) for (let j = 0; j < i; j++) {
      const a = boxes[i], b = boxes[j];
      if (a.x < b.x + b.w + 18 && a.x + a.w + 18 > b.x && a.y < b.y + b.h + 18 && a.y + a.h + 18 > b.y) {
        for (const box of [a, b]) {
          const root = pathTo(this.doc, box.id)[0];
          if (root) affected.add(root.id);
        }
      }
    }
    const movedBranch = anchorId ? locate(this.doc, anchorId)?.node : void 0;
    if (movedBranch) {
      for (const n of allNodes(movedBranch)) if (n.id !== anchorId) delete this.positions[n.id];
    }
    if (!affected.size && !movedBranch && !force) return;
    for (const root of this.doc.roots) if (affected.has(root.id) && root.id !== anchorRoot) {
      for (const n of allNodes(root)) if (n.id !== root.id) delete this.positions[n.id];
    }
    this.renderMap();
    if (anchor && movedBranch) {
      const current = Array.from(this.world.querySelectorAll(".qlm-node")).map((el) => ({ id: el.dataset.nodeId, parent: null, x: parseFloat(el.style.left), y: parseFloat(el.style.top), w: el.offsetWidth + 36, h: el.offsetHeight }));
      for (const [id, dy] of settleAroundBranch(this.doc.roots, current, anchorId)) {
        const old = this.positions[id] || { x: 0, y: 0 };
        this.positions[id] = { x: old.x, y: old.y + dy };
      }
      this.dropAnimation = before;
      this.renderMap();
      this.dropAnimation = void 0;
      return;
    }
    const groups = this.doc.roots.map((root) => {
      const ids = new Set(allNodes(root).map((n) => n.id));
      const nodes = Array.from(this.world.querySelectorAll(".qlm-node")).filter((el) => ids.has(el.dataset.nodeId));
      if (!nodes.length) return null;
      const left = Math.min(...nodes.map((el) => parseFloat(el.style.left))), top = Math.min(...nodes.map((el) => parseFloat(el.style.top)));
      const right = Math.max(...nodes.map((el) => parseFloat(el.style.left) + el.offsetWidth + 36)), bottom = Math.max(...nodes.map((el) => parseFloat(el.style.top) + el.offsetHeight));
      return { id: root.id, parent: null, x: left, y: top, w: right - left, h: bottom - top };
    }).filter((box) => !!box);
    groups.sort((a, b) => (anchorRoot ? Number(b.id === anchorRoot) - Number(a.id === anchorRoot) : 0) || a.y - b.y);
    for (const [id, y] of separateOverlaps(groups, 36)) {
      const old = this.positions[id] || { x: 0, y: 0 };
      this.positions[id] = { x: old.x, y: old.y + y };
    }
    this.dropAnimation = before;
    this.renderMap();
    this.dropAnimation = void 0;
  }
  captureView() {
    return { zoom: this.zoom, pan: { ...this.pan }, collapsed: [...this.collapsed], query: this.query, outline: this.outline, taskFilter: this.taskFilter, markerFilter: this.markerFilter, foldOffsets: { ...this.foldOffsets } };
  }
  restoreView(s) {
    if (Number.isFinite(s.zoom) && s.zoom > 0) this.zoom = Math.max(0.15, Math.min(3, s.zoom));
    if (s.pan && Number.isFinite(s.pan.x) && Number.isFinite(s.pan.y)) this.pan = { ...s.pan };
    this.collapsed = new Set(s.collapsed || []);
    this.query = s.query || "";
    this.outline = !!s.outline;
    this.taskFilter = s.taskFilter || "all";
    this.markerFilter = s.markerFilter || "";
    this.foldOffsets = { ...s.foldOffsets };
  }
  rememberView() {
    this.finishEdit(true);
    this.cancelDrag?.();
    this.finishLayoutAnimation?.();
    const current = this.captureView();
    if (JSON.stringify(this.viewHistory.at(-1)) !== JSON.stringify(current)) this.viewHistory.push(current);
    if (this.viewHistory.length > 40) this.viewHistory.shift();
  }
  backView() {
    this.finishEdit(true);
    this.cancelDrag?.();
    this.finishLayoutAnimation?.();
    const previous = this.viewHistory.pop();
    if (!previous) return;
    this.restoreView(previous);
    this.render();
    void this.storeView();
  }
  clearViewTimer() {
    if (this.viewSaveTimer) this.contentEl.win.clearTimeout(this.viewSaveTimer);
    this.viewSaveTimer = void 0;
  }
  scheduleViewSave() {
    this.clearViewTimer();
    this.viewSaveTimer = this.contentEl.win.setTimeout(() => {
      this.viewSaveTimer = void 0;
      void this.storeView();
    }, 350);
  }
  renderTask(n, el) {
    const progress = this.progress.get(n.id);
    if (!progress?.total) return;
    const aggregate = n.children.some((c) => (this.progress.get(c.id)?.total || 0) > 0);
    const row = el.createDiv("qlm-task-row");
    row.addEventListener("pointerdown", (e) => e.stopPropagation());
    row.addEventListener("click", (e) => e.stopPropagation());
    if (n.task !== void 0) {
      const box = row.createEl("input", { type: "checkbox", attr: { "aria-label": aggregate ? "\u5B50\u4EFB\u52A1\u6C47\u603B" : "\u5B8C\u6210\u5F85\u529E" } });
      box.checked = aggregate ? progress.done === progress.total : n.task;
      box.disabled = aggregate;
      box.indeterminate = aggregate && progress.done > 0 && progress.done < progress.total;
      box.addEventListener("change", () => {
        this.change(() => {
          n.task = box.checked;
        });
      });
    }
    if (aggregate) {
      const count = progress.done + "/" + progress.total;
      row.createSpan({ text: count, cls: "qlm-task-count", attr: { "aria-label": "\u5DF2\u5B8C\u6210\u7684\u672B\u7EA7\u5F85\u529E / \u5168\u90E8\u672B\u7EA7\u5F85\u529E" } });
      const bar = row.createEl("progress", { attr: { max: String(progress.total), value: String(progress.done), "aria-label": "\u5206\u652F\u4EFB\u52A1\u8FDB\u5EA6 " + count } });
      bar.hidden = this.plugin.prefs.taskProgressBar === false;
    }
    el.toggleClass("is-task-done", n.task !== void 0 && progress.done === progress.total);
  }
  beginRelation(id) {
    this.finishEdit(true);
    this.cancelDrag?.();
    this.finishLayoutAnimation?.();
    if (!locate(this.doc, id) || !this.editable()) return;
    this.relationSource = id;
    this.relationPointer = void 0;
    this.renderQuickTools();
    this.paintRelationPreview();
    this.contentEl.focus({ preventScroll: true });
    this.setStatus("\u79FB\u52A8\u9F20\u6807\u9009\u62E9\u76EE\u6807\u8282\u70B9\uFF0C\u70B9\u51FB\u8FDE\u63A5 \xB7 Esc \u53D6\u6D88");
  }
  cancelRelation() {
    this.relationSource = "";
    this.relationPointer = void 0;
    this.paintRelationPreview();
    this.renderQuickTools();
  }
  paintRelationPreview() {
    this.canvas?.querySelector(".qlm-relation-preview")?.remove();
    this.canvas?.querySelector(".qlm-relation-preview-hint")?.remove();
    this.world?.querySelectorAll(".is-relation-target").forEach((el) => el.removeClass("is-relation-target"));
    this.canvas?.toggleClass("is-linking", !!this.relationSource);
    if (!this.relationSource || !this.world) return;
    const origin = this.world.querySelector(`[data-node-id="${this.relationSource}"]`);
    if (!origin) return;
    const bounds = this.canvas.getBoundingClientRect(), r = origin.getBoundingClientRect();
    const point = this.relationPointer || { x: r.right + 80, y: r.top + r.height / 2 };
    const target = Array.from(this.world.querySelectorAll(".qlm-node")).find((el) => {
      const box = el.getBoundingClientRect();
      return el !== origin && point.x >= box.left && point.x <= box.right && point.y >= box.top && point.y <= box.bottom;
    });
    target?.addClass("is-relation-target");
    const right = point.x >= r.left + r.width / 2, sx = (right ? r.right : r.left) - bounds.left, sy = r.top + r.height / 2 - bounds.top;
    const t = target?.getBoundingClientRect();
    const tx = (t ? right ? t.left : t.right : point.x) - bounds.left, ty = (t ? t.top + t.height / 2 : point.y) - bounds.top;
    const dir = right ? 1 : -1, bend = Math.max(35, Math.abs(tx - sx) * 0.4);
    const svg = this.canvas.createSvg("svg", { cls: "qlm-relation-preview", attr: { width: String(this.canvas.clientWidth), height: String(this.canvas.clientHeight), "aria-hidden": "true" } });
    svg.createSvg("path", { attr: { d: `M ${sx} ${sy} C ${sx + dir * bend} ${sy}, ${tx - dir * bend} ${ty}, ${tx} ${ty}` } });
    svg.createSvg("path", { attr: { d: `M ${tx - dir * 9} ${ty - 5} L ${tx} ${ty} L ${tx - dir * 9} ${ty + 5}` } });
    const hint = this.canvas.createDiv({ cls: "qlm-relation-preview-hint", text: target ? "\u70B9\u51FB\u8FDE\u63A5\u5230\u300C" + (target.getAttribute("aria-label") || "\u8282\u70B9") + "\u300D" : "\u9009\u62E9\u76EE\u6807\u8282\u70B9 \xB7 Esc \u53D6\u6D88" });
    setPosition(
      hint,
      Math.max(8, Math.min(this.canvas.clientWidth - hint.offsetWidth - 8, point.x - bounds.left + 14)),
      Math.max(8, Math.min(this.canvas.clientHeight - hint.offsetHeight - 8, point.y - bounds.top + 18))
    );
  }
  newRelation(from, to) {
    if (!locate(this.doc, from) || !locate(this.doc, to) || from === to) return;
    this.change(() => {
      (this.doc.relations ||= []).push({ id: uid(), from, to, label: "" });
    });
  }
  nodeRelations(id) {
    const modal = new import_obsidian4.Modal(this.app);
    modal.titleEl.setText("\u8282\u70B9\u5173\u7CFB");
    const relations = (this.doc.relations || []).filter((r) => (r.from === id || r.to === id) && locate(this.doc, r.from) && locate(this.doc, r.to));
    if (!relations.length) modal.contentEl.createEl("p", { text: "\u6682\u65E0\u5173\u7CFB\u3002\u53F3\u952E\u8282\u70B9\uFF0C\u9009\u62E9\u201C\u6DFB\u52A0\u8DE8\u5206\u652F\u5173\u7CFB\u201D\u3002" });
    relations.forEach((r) => button(modal.contentEl, `${locate(this.doc, r.from).node.text} \u2192 ${r.label} \u2192 ${locate(this.doc, r.to).node.text}`, () => {
      modal.close();
      this.editRelation(r);
    }));
    modal.open();
  }
  editRelation(r) {
    const modal = new import_obsidian4.Modal(this.app), original = r.label;
    modal.titleEl.setText(r.label ? "\u7F16\u8F91\u5173\u7CFB\u6807\u7B7E" : "\u6DFB\u52A0\u5173\u7CFB\u6807\u7B7E");
    modal.contentEl.addClass("qlm-modal");
    const label = modal.contentEl.createEl("input", { type: "text", attr: { "aria-label": "\u81EA\u5B9A\u4E49\u6807\u7B7E", placeholder: "\u8F93\u5165\u6807\u7B7E\uFF0C\u53EF\u7559\u7A7A" } });
    label.value = r.label;
    const presets = modal.contentEl.createDiv("qlm-relation-presets");
    ["\u4F9D\u8D56", "\u5F71\u54CD", "\u652F\u6301", "\u51B2\u7A81"].forEach((text) => button(presets, text, () => {
      label.value = text;
    }));
    const update = (action) => {
      if (this.unloading || !this.doc.relations?.includes(r) || r.label !== original) {
        new import_obsidian4.Notice("\u5173\u7CFB\u5DF2\u53D8\u5316\uFF0C\u672A\u4FDD\u5B58\u3002\u8BF7\u590D\u5236\u6807\u7B7E\u540E\u91CD\u65B0\u6253\u5F00\u3002");
        return;
      }
      if (!this.editable()) return;
      this.change(() => action(r));
      modal.close();
    };
    button(presets, "\u81EA\u5B9A\u4E49", () => {
      label.focus();
      label.select();
    });
    button(modal.contentEl, "\u4FDD\u5B58\u6807\u7B7E", () => update((current) => {
      current.label = label.value.trim();
    }));
    button(modal.contentEl, "\u6E05\u7A7A\u6807\u7B7E", () => update((current) => {
      current.label = "";
    }));
    button(modal.contentEl, "\u53CD\u8F6C\u7BAD\u5934", () => update((current) => {
      [current.from, current.to] = [current.to, current.from];
    }));
    button(modal.contentEl, "\u5C55\u5F00\u5E76\u5B9A\u4F4D\u76EE\u6807", () => {
      if (!this.unloading && this.doc.relations?.includes(r)) this.revealRelation(r);
      modal.close();
    });
    button(modal.contentEl, "\u5220\u9664\u5173\u7CFB\u7EBF\uFF08\u4FDD\u7559\u8282\u70B9\uFF09", () => update(() => {
      this.doc.relations = this.doc.relations.filter((x) => x.id !== r.id);
    }));
    modal.open();
  }
  revealRelation(r) {
    this.rememberView();
    this.query = "";
    this.taskFilter = "all";
    this.markerFilter = "";
    this.outline = false;
    for (const id of [r.from, r.to]) pathTo(this.doc, id).forEach((n) => this.collapsed.delete(n.id));
    this.selected = r.to;
    this.selection.clear();
    this.render();
    const target = this.world.querySelector(`[data-node-id="${r.to}"]`);
    if (target) {
      this.pan = { x: this.canvas.clientWidth / 2 - (parseFloat(target.style.left) + target.offsetWidth / 2) * this.zoom, y: this.canvas.clientHeight / 2 - (parseFloat(target.style.top) + target.offsetHeight / 2) * this.zoom };
      this.transform();
    }
    void this.storeView();
  }
  selectRelation(id) {
    this.selectedRelation = id;
    this.selection.clear();
    this.selected = "";
    this.paintSelection();
    this.renderToolbar();
    this.paintRelationSelection();
    this.contentEl.focus({ preventScroll: true });
    this.setStatus("\u5DF2\u9009\u4E2D\u5173\u7CFB\u7EBF \xB7 Delete \u5220\u9664 \xB7 Esc \u53D6\u6D88\u9009\u62E9");
  }
  paintRelationSelection() {
    this.world?.querySelectorAll("[data-relation-id]").forEach((el) => {
      const selected = el.dataset.relationId === this.selectedRelation;
      el.classList.toggle("is-relation-selected", selected);
      if (el.tagName === "BUTTON") el.setAttribute("aria-pressed", String(selected));
    });
  }
  dragRelation(r, event) {
    if (event.button !== 0 || !this.editable()) return;
    event.preventDefault();
    event.stopPropagation();
    this.cancelDrag?.();
    this.finishLayoutAnimation?.();
    this.selectRelation(r.id);
    const current = this.doc.relations?.find((x) => x.id === r.id);
    if (!current) return;
    const before = current.offset ? { ...current.offset } : void 0, start = { x: event.clientX, y: event.clientY }, zoom = this.zoom;
    const doc = this.contentEl.ownerDocument, win = this.contentEl.win;
    let moved = false;
    const restore = () => {
      if (before) current.offset = { ...before };
      else delete current.offset;
    };
    const move = (e) => {
      if (e.pointerId !== event.pointerId) return;
      const dx = (e.clientX - start.x) / zoom, dy = (e.clientY - start.y) / zoom;
      if (!moved && Math.hypot(e.clientX - start.x, e.clientY - start.y) < 3) return;
      moved = true;
      e.preventDefault();
      current.offset = { x: (before?.x || 0) + dx, y: (before?.y || 0) + dy };
      this.renderRelations();
    };
    const cleanup = () => {
      doc.removeEventListener("pointermove", move);
      doc.removeEventListener("pointerup", up);
      doc.removeEventListener("pointercancel", cancel);
      doc.removeEventListener("keydown", key, true);
      win.removeEventListener("blur", cancel);
      this.cancelDrag = void 0;
    };
    const cancel = () => {
      cleanup();
      restore();
      this.renderRelations();
    };
    const up = (e) => {
      if (e.pointerId !== event.pointerId) return;
      move(e);
      const after = current.offset ? { ...current.offset } : void 0;
      cleanup();
      restore();
      if (moved) this.change(() => {
        current.offset = after;
      });
      this.renderRelations();
    };
    const key = (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopImmediatePropagation();
        cancel();
      }
    };
    this.cancelDrag = cancel;
    doc.addEventListener("pointermove", move);
    doc.addEventListener("pointerup", up);
    doc.addEventListener("pointercancel", cancel);
    doc.addEventListener("keydown", key, true);
    win.addEventListener("blur", cancel);
  }
  renderRelations(overrides) {
    if (!this.world || this.outline) return;
    const relations = this.doc.relations || [];
    if (!relations.length && !this.relationLayer) return;
    if (!this.relationLayer) {
      this.relationLayer = this.world.createSvg("svg", { cls: "qlm-relations", attr: { width: "1", height: "1", "aria-label": "\u8DE8\u5206\u652F\u5173\u7CFB" } });
      this.relationLabels = this.world.createDiv("qlm-relation-labels");
    }
    this.relationLayer.replaceChildren();
    this.relationLabels.empty();
    drawRelations(
      this.world,
      this.relationLayer,
      this.relationLabels,
      this.doc.roots,
      relations,
      this.zoom,
      overrides,
      {
        select: (id) => this.selectRelation(id),
        edit: (r) => this.editRelation(r),
        reveal: (r) => this.revealRelation(r),
        drag: (r, e) => this.dragRelation(r, e),
        reset: (r) => this.change(() => {
          delete r.offset;
        })
      }
    );
    this.paintRelationSelection();
  }
  storeView() {
    this.clearViewTimer();
    if (!this.file || this.app.vault.getAbstractFileByPath(this.file.path) !== this.file) return;
    const p = this.plugin.prefs.files[this.file.path] ||= {};
    const next = {
      ...p,
      viewport: this.captureView(),
      widths: { ...this.widths },
      freeLayout: this.freeLayout,
      positions: structuredClone(this.positions),
      foldOffsets: { ...this.foldOffsets },
      collapsed: [...this.collapsed]
    };
    delete next.focus;
    if (JSON.stringify(p) === JSON.stringify(next)) return this.plugin.whenPersisted().catch(reportError);
    Object.assign(p, next);
    delete p.focus;
    return this.plugin.persist().catch(reportError);
  }
  setStatus(text) {
    if (this.status) this.status.setText(text);
  }
  editable() {
    if (this.readonlyMode) {
      new import_obsidian4.Notice("\u8BF7\u4F7F\u7528\u201C\u5BFC\u5165\u526F\u672C\u201D\u540E\u7F16\u8F91\u3002");
      return false;
    }
    if (this.conflict) {
      new import_obsidian4.Notice(this.recoveryPath ? "\u68C0\u6D4B\u5230\u6587\u4EF6\u51B2\u7A81\uFF0C\u8BF7\u6253\u5F00\u5DF2\u4FDD\u7559\u7684\u6062\u590D\u526F\u672C\u3002" : "\u5199\u5165\u5DF2\u505C\u6B62\uFF0C\u8BF7\u5148\u5BFC\u51FA Markdown \u526F\u672C\u4FDD\u7559\u4FEE\u6539\u3002");
      return false;
    }
    return true;
  }
  change(action) {
    if (!this.editable()) return;
    const desired = this.session.change(action);
    if (desired === void 0) return;
    this.queueSave(desired);
    if (this.inlineEditor) {
      this.redrawAfterEdit = true;
      return;
    }
    this.render();
    this.arrangeOverlaps();
    void this.storeView();
  }
  queueSave(desired = serialize(this.doc)) {
    if (!this.file || this.readonlyMode || this.conflict) return;
    void this.saver?.enqueue(desired).catch(reportError);
  }
  undo(redo = false) {
    if (!this.editable()) return;
    this.finishEdit(true);
    this.cancelDrag?.();
    this.finishLayoutAnimation?.();
    this.cancelRelation();
    this.selectedRelation = "";
    const desired = this.session.step(redo);
    if (desired === void 0) return;
    if (!this.session.nodes.has(this.selected)) this.selected = this.doc.roots[0]?.id || "";
    this.queueSave(desired);
    this.render();
    this.arrangeOverlaps();
    void this.storeView();
  }
  render() {
    if (!this.canvas) return;
    if (!this.selection.has(this.selected)) this.selection.clear();
    this.selection = new Set([...this.selection].filter((id) => this.session.nodes.has(id)));
    this.contentEl.dataset.theme = this.plugin.prefs.theme;
    const prefs = this.plugin.prefs;
    const customColor = (value) => value && /^#[0-9a-f]{6}$/i.test(value) ? value : "";
    this.contentEl.setCssProps({
      "--ql-bg": customColor(prefs.background),
      "--ql-surface": customColor(prefs.surface),
      "--ql-ink": customColor(prefs.ink),
      "--ql-font-size": (prefs.fontSize || 13) + "px"
    });
    this.applyLineStyle();
    this.renderMap();
    this.renderToolbar();
    this.renderBreadcrumb();
    if (!this.pending && !this.conflict) this.setStatus(`${allNodes(this.doc).length} \u4E2A\u8282\u70B9 \xB7 Tab \u5B50\u8282\u70B9 \xB7 Enter \u540C\u7EA7 \xB7 \u53CC\u51FB\u7F16\u8F91 \xB7 \u2318 \u6EDA\u8F6E\u7F29\u653E`);
  }
  applyLineStyle() {
    if (!this.contentEl.isConnected) return;
    const p = this.plugin.prefs;
    const bg = this.contentEl.win.getComputedStyle(this.contentEl).backgroundColor;
    const width = Math.max(1, Math.min(5, p.lineWidth || 2));
    this.contentEl.setCssProps({
      "--ql-edge": lineColor(bg, p.lineMode, p.lineColor),
      "--ql-fold-border": lineColor(bg),
      "--ql-fold-ink": contrast(rgb(bg), [255, 255, 255]) > contrast(rgb(bg), [0, 0, 0]) ? "#ffffff" : "#202124",
      "--ql-edge-width": String(width),
      "--ql-edge-dash": p.linePattern === "dash" ? `${width * 4} ${width * 3}` : p.linePattern === "dot" ? `0 ${width * 3}` : "none"
    });
    this.applyPalette();
  }
  applyPalette() {
    if (!this.world || !this.doc) return;
    const colors = palettes[this.plugin.prefs.palette || "theme"]?.colors || [];
    const bg = this.contentEl.win.getComputedStyle(this.contentEl).backgroundColor;
    const byId = /* @__PURE__ */ new Map();
    const nodesById = this.session.nodes;
    const readable = colors.map((color) => readableColor(color, bg));
    const fill = (n, depth) => {
      byId.set(n.id, readable[depth % readable.length]);
      n.children.forEach((c) => fill(c, depth + 1));
    };
    if (colors.length) this.doc.roots.forEach((root) => fill(root, 0));
    this.world.querySelectorAll(".qlm-node").forEach((el) => {
      const color = byId.get(el.dataset.nodeId);
      const n = nodesById.get(el.dataset.nodeId);
      el.setCssProps({ "--ql-branch": color || "" });
      el.toggleClass("has-palette", !!color && !n?.color);
      el.toggleClass("has-palette-fill", !!color && !this.plugin.prefs.surface);
    });
    const auto = !this.plugin.prefs.lineMode || this.plugin.prefs.lineMode === "auto";
    this.world.querySelectorAll(".qlm-edges path").forEach((el) => {
      const color = byId.get(el.dataset.color || el.dataset.to);
      el.setCssStyles({ stroke: auto && color ? color : "" });
    });
  }
  renderToolbar() {
    this.toolbar.empty();
    const brand = this.toolbar.createDiv("qlm-brand");
    brand.createSpan({ text: "QL", cls: "qlm-logo" });
    brand.createSpan({ text: "Mind Map" });
    const actions = this.toolbar.createDiv("qlm-actions");
    button(actions, "\uFF0B \u7236\u7EA7\u5206\u652F", () => {
      this.finishEdit(true);
      this.addParent();
    }, "\u53E6\u8D77\u7236\u7EA7\u5206\u652F \xB7 Shift Enter");
    button(actions, "\uFF0B \u5B50\u8282\u70B9", () => this.add("child"), "\u6DFB\u52A0\u5B50\u8282\u70B9 \xB7 Tab");
    button(actions, this.spotlight ? "\u9000\u51FA\u4E13\u6CE8" : "\u4E13\u6CE8", () => this.toggleSpotlight(), "\u6DE1\u5316\u5176\u4ED6\u5206\u652F \xB7 \u2318Shift F", this.spotlight ? "is-active" : "");
    button(actions, this.freeLayout ? "\u81EA\u7531\u79FB\u52A8 \u2713" : "\u81EA\u52A8\u5E03\u5C40", () => {
      this.finishEdit(true);
      this.cancelDrag?.();
      this.freeLayout = !this.freeLayout;
      this.render();
      void this.storeView();
    }, "\u5207\u6362\u81EA\u7531\u79FB\u52A8\u4E0E\u81EA\u52A8\u6392\u5E8F", this.freeLayout ? "is-active" : "");
    this.renderMarkers(actions);
    const immersive = this.plugin.isImmersive(this.leaf);
    button(actions, immersive ? "\u9000\u51FA\u5168\u5C4F" : "\u5168\u5C4F", () => this.plugin.toggleImmersive(this.leaf), immersive ? "\u9000\u51FA\u6C89\u6D78\u6A21\u5F0F\uFF0C\u6062\u590D\u8FB9\u680F" : "\u6C89\u6D78\u6A21\u5F0F\uFF0C\u9690\u85CF\u5DE6\u53F3\u8FB9\u680F", "qlm-immersive-toggle" + (immersive ? " is-active" : "")).setAttr("aria-pressed", String(immersive));
    button(actions, "\u6837\u5F0F", () => new AppearanceModal(this.app, this.plugin).open(), "\u5BFC\u56FE\u683C\u5F0F\u4E0E\u6837\u5F0F");
    button(actions, this.outline ? "\u5BFC\u56FE" : "\u5927\u7EB2", () => {
      this.rememberView();
      this.outline = !this.outline;
      this.render();
      void this.storeView();
    });
    const search = actions.createEl("input", { type: "search", placeholder: "\u641C\u7D22\u8282\u70B9\u2026", cls: "qlm-search", attr: { "aria-label": "\u641C\u7D22\u8282\u70B9" } });
    search.value = this.query;
    let searching = false;
    search.addEventListener("input", () => {
      if (!searching) {
        this.rememberView();
        searching = true;
      }
      this.query = search.value;
      this.renderMap();
      this.renderBreadcrumb();
      this.scheduleViewSave();
    });
    button(actions, "\u2022\u2022\u2022", () => this.moreMenu(actions), "\u66F4\u591A\uFF1A\u5386\u53F2\u3001\u4E3B\u9898\u3001\u5BFC\u51FA\u3001\u5FEB\u6377\u5165\u53E3");
    if (this.conflict && this.recoveryPath) button(actions, "\u6253\u5F00\u6062\u590D\u526F\u672C", async () => {
      const file = this.app.vault.getAbstractFileByPath(this.recoveryPath);
      if (file instanceof import_obsidian4.TFile) await this.plugin.openMap(file);
    }, "\u6253\u5F00\u6062\u590D\u526F\u672C", "mod-cta");
    if (this.readonlyMode) button(actions, "\u5BFC\u5165\u526F\u672C", () => this.file && this.plugin.importFile(this.file));
    this.renderBatchActions();
  }
  renderBatchActions() {
    this.contentEl.querySelector(".qlm-batch-actions")?.remove();
    const nodes = this.selectedNodes();
    if (nodes.length < 2) return;
    const bar = this.contentEl.createDiv({ cls: "qlm-batch-actions", attr: { role: "group", "aria-label": "\u6279\u91CF\u8282\u70B9\u64CD\u4F5C" } });
    bar.createSpan({ text: `\u5DF2\u9009 ${nodes.length} \u4E2A`, cls: "qlm-selection-count" });
    this.renderMarkers(bar);
    const tasks = button(bar, "\u5F85\u529E \u25BE", () => {
    }, "\u6279\u91CF\u8BBE\u7F6E\u5F85\u529E\u4E0E\u5B8C\u6210\u72B6\u6001");
    tasks.addEventListener("click", (e) => this.taskMenu(e));
    button(bar, "\u5220\u9664", () => this.remove(), "\u5220\u9664\u6240\u6709\u9009\u4E2D\u8282\u70B9\u53CA\u5176\u5206\u652F", "qlm-batch-delete");
    button(bar, "\xD7", () => {
      this.selection.clear();
      this.selected = "";
      this.paintSelection();
      this.renderToolbar();
      this.setStatus("\u5DF2\u53D6\u6D88\u9009\u62E9");
    }, "\u53D6\u6D88\u9009\u62E9");
  }
  renderBreadcrumb() {
    this.crumb.empty();
    const back = button(this.crumb, "\u2190 \u8FD4\u56DE", () => this.backView(), "\u8FD4\u56DE\u4E0A\u4E00\u89C6\u56FE");
    back.disabled = !this.viewHistory.length;
    button(this.crumb, "\u5168\u90E8", () => this.resetFilters(), "\u6E05\u9664\u7B5B\u9009\uFF0C\u663E\u793A\u5168\u90E8\u8282\u70B9");
    for (const [value, label] of [["all", "\u5168\u90E8\u72B6\u6001"], ["open", "\u672A\u5B8C\u6210"], ["done", "\u5DF2\u5B8C\u6210"]]) {
      button(this.crumb, label, () => this.setFilter(value, this.markerFilter), "\u7B5B\u9009\u5F85\u529E\uFF1A" + label, this.taskFilter === value ? "is-active" : "").setAttr("aria-pressed", String(this.taskFilter === value));
    }
    const colors = this.crumb.createEl("select", { cls: "qlm-marker-filter", attr: { "aria-label": "\u6309\u989C\u8272\u6807\u8BB0\u7B5B\u9009" } });
    colors.createEl("option", { text: "\u6240\u6709\u6807\u8BB0", value: "" });
    for (const [value, m] of Object.entries(markers)) colors.createEl("option", { text: m.label + "\u6807\u8BB0", value });
    colors.value = this.markerFilter;
    colors.addEventListener("change", () => this.setFilter(this.taskFilter, colors.value));
    const right = this.crumb.createDiv("qlm-levels");
    right.createSpan({ text: "\u5C42\u7EA7", cls: "qlm-muted" });
    for (const level of [1, 2, 3, 4]) button(right, String(level), () => this.foldLevel(level), "\u5C55\u5F00\u5230\u7B2C " + level + " \u5C42");
    button(right, "\u5168\u90E8", () => this.updateFolds(() => this.collapsed.clear()), "\u5C55\u5F00\u5168\u90E8\u5C42\u7EA7");
  }
  shownTree() {
    return filterTree(this.doc.roots, this.progress, this.collapsed, this.query, this.taskFilter, this.markerFilter);
  }
  renderer = new CanvasRenderer();
  renderMap() {
    if (!this.canvas.clientWidth || !this.canvas.clientHeight) return;
    if (this.inlineEditor) {
      this.redrawAfterEdit = true;
      return;
    }
    this.finishLayoutAnimation?.();
    this.cancelDrag?.();
    this.renderComponent.unload();
    this.renderComponent = new import_obsidian4.Component();
    this.renderComponent.load();
    this.relationLayer = void 0;
    this.relationLabels = void 0;
    const reuse = !this.outline && this.world?.isConnected && !this.canvas.hasClass("is-outline");
    if (!reuse) {
      this.renderer.clear();
      this.canvas.empty();
      this.world = this.canvas.createDiv("qlm-world");
    } else this.world.querySelectorAll(".qlm-edges,.qlm-relations,.qlm-relation-labels,.qlm-empty").forEach((el) => el.remove());
    this.canvas.toggleClass("is-outline", this.outline);
    const tree = this.shownTree();
    this.visibleIds.clear();
    const collect = (items) => {
      for (const item of items) {
        this.visibleIds.add(item.n.id);
        collect(item.children);
      }
    };
    collect(tree);
    if (this.selectedRelation) {
      const edge = this.doc.relations?.find((r) => r.id === this.selectedRelation);
      if (this.outline || !edge || !this.visibleIds.has(edge.from) || !this.visibleIds.has(edge.to)) {
        this.selectedRelation = "";
      }
    }
    const next = visibleSelection(this.selected, this.selection, this.visibleIds);
    if (next.primary !== this.selected || next.ids.size !== this.selection.size) {
      this.selected = next.primary;
      this.selection = next.ids;
      this.quickToolsId = this.quickLastClick = "";
      this.renderBatchActions();
    }
    if (!tree.length) {
      this.renderer.clear();
      this.world.empty();
      this.world.createDiv({ text: "\u6CA1\u6709\u5339\u914D\u7684\u8282\u70B9\u3002\u8BD5\u8BD5\u6E05\u9664\u641C\u7D22\u6216\u7B5B\u9009\u3002", cls: "qlm-empty" });
      this.transform();
      return;
    }
    if (this.outline) {
      const list = this.world.createDiv("qlm-outline");
      const draw = (items, parent, depth) => {
        for (const item of items) {
          const row = parent.createDiv("qlm-outline-row");
          row.setCssStyles({ paddingLeft: depth * 28 + "px" });
          this.makeNode(item.n, row);
          draw(item.children, parent, depth + 1);
        }
      };
      draw(tree, list, 0);
      this.animateDrop();
      this.applyPalette();
      this.paintSpotlight();
      return;
    }
    this.renderer.draw(this.world, tree, {
      visible: this.visibleIds,
      collapsed: this.collapsed,
      widths: this.widths,
      parents: this.session.parents,
      progress: this.progress,
      positions: this.freeLayout ? this.positions : {},
      foldOffsets: this.foldOffsets,
      lineShape: this.plugin.prefs.lineShape,
      taskProgressBar: this.plugin.prefs.taskProgressBar,
      selected: (id) => this.isSelected(id),
      create: (node2) => this.makeNode(node2, this.world, false)
    });
    this.canvas.querySelector(".qlm-zoom-controls")?.remove();
    const controls = this.canvas.createDiv("qlm-zoom-controls");
    button(controls, "\u2212", () => this.zoomAt(this.zoom / 1.2), "\u7F29\u5C0F");
    button(controls, Math.round(this.zoom * 100) + "%", () => this.fit(), "\u9002\u5E94\u753B\u5E03", "qlm-zoom-label");
    button(controls, "\uFF0B", () => this.zoomAt(this.zoom * 1.2), "\u653E\u5927");
    button(controls, "\u5C45\u4E2D", () => this.fit());
    this.transform();
    this.renderRelations();
    this.animateDrop();
    this.applyPalette();
    this.paintSpotlight();
  }
  animateDrop() {
    const previous = this.dropAnimation;
    this.dropAnimation = void 0;
    if (!previous || this.plugin.prefs.smoothMotion === false) return;
    const zoom = this.outline ? 1 : this.zoom;
    const world = this.world, win = this.contentEl.win;
    const offsets = /* @__PURE__ */ new Map();
    const nodes = Array.from(world.querySelectorAll(".qlm-node"));
    nodes.forEach((el) => {
      const from = previous.get(el.dataset.nodeId);
      if (!from) return;
      const to = el.getBoundingClientRect();
      offsets.set(el.dataset.nodeId, { x: (from.x - to.x) / zoom, y: (from.y - to.y) / zoom });
    });
    const paths = Array.from(world.querySelectorAll(".qlm-edges path")).map((path) => ({ path, points: path.dataset.points.split(",").map(Number) }));
    const start = win.performance.now();
    let active = true, frame = 0;
    this.finishLayoutAnimation = () => {
      active = false;
      win.cancelAnimationFrame(frame);
      nodes.forEach((el) => el.setCssStyles({ transform: "" }));
      paths.forEach(({ path, points: [a, b, c, d] }) => path.setAttribute("d", edgePath(a, b, c, d, path.classList.contains("qlm-edge-stem") ? "straight" : this.plugin.prefs.lineShape)));
      this.finishLayoutAnimation = void 0;
      this.renderRelations();
    };
    const paint = (now) => {
      if (!active || this.world !== world) return;
      const remaining = Math.pow(1 - Math.min(1, (now - start) / 260), 3);
      nodes.forEach((el) => {
        const offset = offsets.get(el.dataset.nodeId);
        if (offset) el.setCssStyles({ transform: remaining ? `translate(${offset.x * remaining}px, ${offset.y * remaining}px)` : "" });
      });
      for (const { path, points: [a, b, c, d] } of paths) {
        const from = offsets.get(path.dataset.from), to = offsets.get(path.dataset.to);
        path.setAttribute("d", edgePath(a + (from?.x || 0) * remaining, b + (from?.y || 0) * remaining, c + (to?.x || 0) * remaining, d + (to?.y || 0) * remaining, path.classList.contains("qlm-edge-stem") ? "straight" : this.plugin.prefs.lineShape));
      }
      this.renderRelations();
      if (remaining) frame = win.requestAnimationFrame(paint);
      else this.finishLayoutAnimation = void 0;
    };
    paint(start);
  }
  makeNode(n, parent, measure = true) {
    const el = parent.createDiv({ cls: "qlm-node", attr: { "data-node-id": n.id, role: "treeitem", "aria-label": n.text || "\u7A7A\u8282\u70B9", "aria-selected": String(this.isSelected(n.id)), tabindex: "-1" } });
    if (this.widths[n.id]) {
      el.addClass("has-custom-width");
      el.setCssStyles({ width: Math.max(64, Math.min(600, this.widths[n.id])) + "px" });
    }
    el.toggleClass("is-root", this.session.parents.get(n.id) === null);
    el.toggleClass("is-selected", this.isSelected(n.id));
    if (n.color && /^#[0-9a-f]{3,8}$|^(red|blue|green|yellow|purple|orange|pink|gray)$/i.test(n.color)) el.setCssProps({ "--node-accent": n.color });
    this.renderTask(n, el);
    const title = el.createDiv("qlm-node-title");
    const marker = nodeMarker(n);
    if (marker) {
      const label = markers[marker].label + "\u6807\u8BB0";
      title.createSpan({ text: "\u25CF", cls: "qlm-marker-dot", attr: { "aria-label": label } }).setCssProps({ "--ql-marker": markers[marker].color });
    }
    this.renderInline(title, n.text || "\u7A7A\u8282\u70B9");
    const images = this.images(n);
    if (images.length) {
      const strip = el.createDiv("qlm-images");
      for (const path of images) {
        const target = this.app.metadataCache.getFirstLinkpathDest(path, this.file?.path || "");
        if (target) {
          const img = strip.createEl("img", { attr: { src: this.app.vault.getResourcePath(target), alt: target.basename, draggable: "false" } });
          img.addEventListener("dblclick", (e) => {
            e.stopPropagation();
            new ImagePreview(this.app, target).open();
          });
        } else strip.createSpan({ text: "\u25A7 " + path, cls: "qlm-muted" });
      }
    }
    if (n.detail.some((l) => l.trim() && !/^\s*!\[\[.*\]\]\s*$/.test(l))) {
      const preview = n.detail.join("\n").replace(/!\[\[[^\]]*\]\]/g, "").replace(/!\[[^\]]*\]\([^)]*\)/g, "").replace(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, (_, path, label) => label || path).replace(/\[([^\]]+)\]\([^)]*\)/g, "$1").replace(/<[^>]*>/g, "").split("\n").map((line) => line.trim().replace(/^#{1,6}\s+|^>\s*|^[-*+]\s+/g, "")).filter(Boolean).join("\n").replace(/[*_`~]/g, "").slice(0, 400);
      const note = button(el, preview || "\u67E5\u770B\u5907\u6CE8\u5185\u5BB9", () => this.showNote(n), "\u67E5\u770B\u5B8C\u6574\u5907\u6CE8", "qlm-note-preview");
      note.addEventListener("pointerdown", (e) => e.stopPropagation());
    }
    const add = button(el, "+", () => {
      this.select(n.id);
      this.add("child");
    }, "\u6DFB\u52A0\u5B50\u8282\u70B9 \xB7 Tab", "qlm-node-add");
    add.addEventListener("pointerdown", (e) => e.stopPropagation());
    if (n.children.length) {
      const folded = this.collapsed.has(n.id);
      const hint = (folded ? "\u5C55\u5F00 " : "\u6298\u53E0 ") + n.children.length + " \u4E2A\u5B50\u8282\u70B9";
      const collapse = button(el, folded ? "+" + n.children.length : "\u2212", () => this.toggleFold(n.id), hint, "qlm-fold");
      collapse.setAttr("aria-expanded", String(!folded));
      collapse.toggleClass("is-collapsed", folded);
      collapse.addEventListener("pointerdown", (e) => e.stopPropagation());
    }
    el.addEventListener("click", (e) => {
      if (this.spaceHeld || Date.now() < this.suppressClickUntil || e.target.closest("button,a,input,textarea")) return;
      const repeated = this.quickLastClick === n.id;
      this.select(n.id);
      this.quickLastClick = n.id;
      if (repeated) this.quickToolsId = n.id;
      this.renderQuickTools();
    });
    el.addEventListener("dblclick", (e) => {
      if (e.target.closest("button,a,input,img,textarea")) return;
      e.stopPropagation();
      this.edit(n.id);
    });
    el.addEventListener("contextmenu", (e) => {
      e.preventDefault();
      if (!this.isSelected(n.id)) this.select(n.id);
      this.nodeMenu(n, e);
    });
    for (const side of [-1, 1]) {
      const grip = button(el, "", () => {
      }, "\u62D6\u52A8\u8C03\u6574\u5BBD\u5EA6\uFF1B\u53CC\u51FB\u6062\u590D\u81EA\u52A8\u5BBD\u5EA6", "qlm-resize-grip " + (side < 0 ? "is-left" : "is-right"));
      grip.addEventListener("pointerdown", (e) => this.resizeNode(n.id, el, side, e));
      grip.addEventListener("dblclick", (e) => {
        e.stopPropagation();
        delete this.widths[n.id];
        this.renderMap();
        void this.storeView();
      });
    }
    if (measure) {
      const lineHeight = parseFloat(this.contentEl.win.getComputedStyle(title).lineHeight);
      title.toggleClass("is-multiline", title.offsetHeight > lineHeight * 1.5);
    }
    return el;
  }
  resizeNode(id, el, side, event) {
    event.preventDefault();
    event.stopPropagation();
    if (event.button !== 0 || !this.editable()) return;
    this.cancelResize?.();
    this.cancelDrag?.();
    this.finishEdit(true);
    const before = this.widths[id], start = event.clientX, width = el.offsetWidth, zoom = this.outline ? 1 : this.zoom;
    const doc = this.contentEl.ownerDocument;
    const move = (e) => {
      if (e.pointerId !== event.pointerId) return;
      if (Math.abs(e.clientX - start) < 1 && this.widths[id] === before) return;
      e.preventDefault();
      this.widths[id] = Math.max(64, Math.min(600, width + side * (e.clientX - start) / zoom));
      this.renderMap();
    };
    const cleanup = () => {
      doc.removeEventListener("pointermove", move);
      doc.removeEventListener("pointerup", up);
      doc.removeEventListener("pointercancel", cancel);
      doc.removeEventListener("keydown", key, true);
      this.contentEl.win.removeEventListener("blur", cancel);
      this.cancelResize = void 0;
    };
    const cancel = () => {
      cleanup();
      if (before === void 0) delete this.widths[id];
      else this.widths[id] = before;
      this.renderMap();
    };
    const up = (e) => {
      if (e.pointerId !== event.pointerId) return;
      move(e);
      cleanup();
      this.arrangeOverlaps(false, id);
      this.suppressClickUntil = Date.now() + 250;
      void this.storeView();
    };
    const key = (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopImmediatePropagation();
        cancel();
      }
    };
    this.cancelResize = cancel;
    doc.addEventListener("pointermove", move);
    doc.addEventListener("pointerup", up);
    doc.addEventListener("pointercancel", cancel);
    doc.addEventListener("keydown", key, true);
    this.contentEl.win.addEventListener("blur", cancel);
  }
  renderInline(parent, text) {
    const expression = /(!?\[\[([^\]]+)\]\]|\[([^\]]+)\]\(([^)]+)\))/g;
    let last = 0;
    for (const m of text.matchAll(expression)) {
      parent.appendText(text.slice(last, m.index));
      const wiki = m[2], url = wiki ? wiki.split("|")[0] : m[4];
      const label = wiki ? wiki.split("|")[1] || wiki : m[3];
      if (m[1].startsWith("!")) parent.appendText("\u25A7 " + (label || "\u56FE\u7247"));
      else {
        const a = parent.createEl("a", { text: label, attr: { href: "#", title: url } });
        a.addEventListener("click", (e) => {
          e.preventDefault();
          e.stopPropagation();
          this.openLink(url, e.metaKey || e.ctrlKey);
        });
        a.addEventListener("pointerdown", (e) => e.stopPropagation());
      }
      last = m.index + m[0].length;
    }
    parent.appendText(text.slice(last));
  }
  openLink(path, newLeaf = false) {
    if (/^https?:\/\//i.test(path)) {
      window.open(path);
      return;
    }
    if (/^[a-z][a-z\d+.-]*:/i.test(path)) {
      new import_obsidian4.Notice("\u6B64\u5904\u652F\u6301\u7B14\u8BB0\u94FE\u63A5\u548C http/https \u94FE\u63A5\u3002");
      return;
    }
    this.app.workspace.openLinkText(path, this.file?.path || "", newLeaf).catch(reportError);
  }
  images(n) {
    return [...(n.text + "\n" + n.detail.join("\n")).matchAll(/!\[\[([^\]|]+)(?:\|[^\]]*)?\]\]/g)].map((m) => m[1]).slice(0, 4);
  }
  isSelected(id) {
    return this.selection.size ? this.selection.has(id) : id === this.selected;
  }
  selectedNodes() {
    const ids = this.selection.size ? this.selection : [this.selected];
    const nodes = [];
    for (const id of ids) {
      const node2 = this.session.nodes.get(id);
      if (node2 && this.visibleIds.has(id)) nodes.push(node2);
    }
    return nodes;
  }
  taskAction(action) {
    this.finishEdit(true);
    const ids = new Set(this.selectedNodes().map((n) => n.id));
    if (!ids.size) return;
    this.change(() => applyTaskAction(this.doc, ids, action));
  }
  addTaskMenuItems(menu) {
    const nodes = this.selectedNodes(), batch = nodes.length > 1 ? `\u6240\u9009 ${nodes.length} \u4E2A\u8282\u70B9\uFF1A` : "";
    const hasTask = nodes.some((n) => n.task !== void 0);
    for (const [action, label, enabled] of [
      ["convert", "\u8F6C\u4E3A\u5F85\u529E", nodes.some((n) => n.task === void 0)],
      ["done", "\u8BBE\u4E3A\u5B8C\u6210", hasTask],
      ["open", "\u8BBE\u4E3A\u672A\u5B8C\u6210", hasTask],
      ["remove", "\u53D6\u6D88\u5F85\u529E", hasTask]
    ]) menu.addItem((i) => i.setTitle(batch + label).setIcon("check-square").setDisabled(!enabled).onClick(() => this.taskAction(action)));
    if (nodes.some((n) => n.task !== void 0 && n.children.some((c) => (this.progress.get(c.id)?.total || 0) > 0))) {
      menu.addItem((i) => i.setTitle("\u5B8C\u6210\u72B6\u6001\u4F1A\u540C\u6B65\u81F3\u6C47\u603B\u8282\u70B9\u7684\u5B50\u5F85\u529E").setDisabled(true));
    }
  }
  taskMenu(event) {
    const menu = new import_obsidian4.Menu();
    this.addTaskMenuItems(menu);
    menu.showAtMouseEvent(event);
  }
  renderQuickTools() {
    this.canvas?.querySelector(".qlm-node-tools")?.remove();
    if (!this.canvas || !this.world || this.outline || this.inlineEditor || this.readonlyMode || this.relationSource || this.canvas.hasClass("is-drag-active")) return;
    const nodes = this.selectedNodes();
    if (nodes.length !== 1) return;
    const n = nodes[0];
    if (this.plugin.prefs.nodeTools === "off" || this.plugin.prefs.nodeTools === "repeat" && this.quickToolsId !== n.id) return;
    const node2 = this.world.querySelector(`[data-node-id="${n.id}"]`);
    if (!node2) return;
    const r = node2.getBoundingClientRect(), c = this.canvas.getBoundingClientRect();
    if (r.right < c.left || r.left > c.right || r.bottom < c.top || r.top > c.bottom) return;
    const bar = this.canvas.createDiv({ cls: "qlm-node-tools", attr: { role: "toolbar", "aria-label": "\u8282\u70B9\u5FEB\u6377\u5DE5\u5177\u6761" } });
    bar.addEventListener("pointerdown", (e) => e.stopPropagation());
    bar.addEventListener("click", (e) => e.stopPropagation());
    bar.addEventListener("dblclick", (e) => e.stopPropagation());
    button(bar, "\uFF0B \u5B50\u8282\u70B9", () => this.add("child"), "\u5FEB\u6377\u6DFB\u52A0\u5B50\u8282\u70B9");
    const tasks = button(bar, "\u5F85\u529E \u25BE", () => {
    }, "\u8BBE\u7F6E\u5F85\u529E\u4E0E\u5B8C\u6210\u72B6\u6001");
    tasks.addEventListener("click", (e) => this.taskMenu(e));
    button(bar, "\u5907\u6CE8", () => this.editNote(n), "\u7F16\u8F91\u8282\u70B9\u5907\u6CE8");
    button(bar, "\u5173\u7CFB\u7EBF", () => this.beginRelation(n.id), "\u6DFB\u52A0\u5173\u7CFB\u7EBF");
    const style = button(bar, "\u6837\u5F0F", () => {
    }, "\u8282\u70B9\u6837\u5F0F");
    style.addEventListener("click", (e) => this.colorMenu(n, e));
    bar.setCssStyles({ maxWidth: Math.max(0, c.width - 16) + "px" });
    const x = Math.max(8, Math.min(c.width - bar.offsetWidth - 8, r.left - c.left + (r.width - bar.offsetWidth) / 2));
    const above = r.top - c.top - bar.offsetHeight - 10;
    setPosition(bar, x, Math.max(8, Math.min(c.height - bar.offsetHeight - 8, above >= 8 ? above : r.bottom - c.top + 10)));
  }
  paintSelection() {
    this.world.querySelectorAll(".qlm-node").forEach((el) => {
      const selected = this.isSelected(el.dataset.nodeId);
      el.toggleClass("is-selected", selected);
      el.setAttr("aria-selected", String(selected));
    });
    this.renderQuickTools();
  }
  select(id) {
    if (id && !this.visibleIds.has(id)) return;
    this.selectedRelation = "";
    this.paintRelationSelection();
    if (this.selected !== id) {
      this.quickToolsId = "";
      this.quickLastClick = "";
    }
    this.selection = new Set(id ? [id] : []);
    this.selected = id;
    this.paintSelection();
    this.paintSpotlight();
    this.renderToolbar();
    this.contentEl.focus({ preventScroll: true });
  }
  revealKeyboardSelection() {
    this.finishLayoutAnimation?.();
    const node2 = this.world?.querySelector(`[data-node-id="${this.selected}"]`);
    if (!node2 || !this.canvas.clientWidth || !this.canvas.clientHeight) return;
    const canvas = this.canvas.getBoundingClientRect();
    const pane = this.contentEl.getBoundingClientRect();
    const win = this.contentEl.win;
    const left = canvas.left + this.canvas.clientLeft, top = canvas.top + this.canvas.clientTop;
    const view = {
      left: Math.max(left, pane.left, 0),
      top: Math.max(top, pane.top, 0),
      right: Math.min(left + this.canvas.clientWidth, canvas.right, pane.right, win.innerWidth),
      bottom: Math.min(top + this.canvas.clientHeight, canvas.bottom, pane.bottom, win.innerHeight)
    };
    const controls = this.canvas.querySelector(".qlm-zoom-controls")?.getBoundingClientRect();
    const { x, y } = revealOffset(node2.getBoundingClientRect(), view, controls);
    if (this.outline) {
      if (x) this.canvas.scrollLeft -= x;
      if (y) this.canvas.scrollTop -= y;
      return;
    }
    if (x || y) {
      this.pan = { x: this.pan.x + x, y: this.pan.y + y };
      this.transform();
    }
    const tools = this.canvas.querySelector(".qlm-node-tools");
    if (!tools) return;
    const r = node2.getBoundingClientRect(), bar = tools.getBoundingClientRect();
    if (!intersects(r, bar)) return;
    const side = r.right + 10 + bar.width <= view.right ? r.right + 10 : r.left - 10 - bar.width;
    if (side >= view.left && (!controls || side + bar.width <= controls.left || bar.bottom <= controls.top)) {
      setPosition(tools, side - left, bar.top - top);
    } else {
      tools.remove();
    }
  }
  marquee(e) {
    this.selectedRelation = "";
    this.paintRelationSelection();
    e.preventDefault();
    this.contentEl.focus({ preventScroll: true });
    const doc = this.contentEl.ownerDocument, win = this.contentEl.win;
    const bounds = this.canvas.getBoundingClientRect(), start = { x: e.clientX, y: e.clientY };
    const previous = new Set(this.selectedNodes().map((n) => n.id));
    const primary = this.selected;
    const items = Array.from(this.world.querySelectorAll(".qlm-node")).map((el) => ({ id: el.dataset.nodeId, rect: el.getBoundingClientRect() }));
    const box = this.canvas.createDiv({ cls: "qlm-marquee", attr: { "aria-hidden": "true" } });
    this.canvas.addClass("is-marquee-active");
    let moved = false;
    const move = (event) => {
      if (event.pointerId !== e.pointerId) return;
      event.preventDefault();
      if (!moved && Math.hypot(event.clientX - start.x, event.clientY - start.y) < 4) return;
      moved = true;
      const x = Math.max(bounds.left, Math.min(bounds.right, event.clientX)), y = Math.max(bounds.top, Math.min(bounds.bottom, event.clientY));
      const rect = { left: Math.min(start.x, x), right: Math.max(start.x, x), top: Math.min(start.y, y), bottom: Math.max(start.y, y) };
      box.setCssStyles({ left: rect.left - bounds.left + "px", top: rect.top - bounds.top + "px", width: rect.right - rect.left + "px", height: rect.bottom - rect.top + "px" });
      this.selection = new Set(e.shiftKey ? previous : []);
      items.forEach((item) => {
        if (intersects(rect, item.rect)) this.selection.add(item.id);
      });
      this.selected = this.selection.values().next().value || "";
      this.paintSelection();
      this.setStatus(`\u5DF2\u6846\u9009 ${this.selection.size} \u4E2A\u8282\u70B9 \xB7 Delete \u5220\u9664 \xB7 \u70B9\u51FB\u989C\u8272\u5706\u70B9\u6279\u91CF\u6807\u8BB0`);
    };
    const cleanup = () => {
      doc.removeEventListener("pointermove", move);
      doc.removeEventListener("pointerup", up);
      doc.removeEventListener("pointercancel", cancel);
      win.removeEventListener("blur", cancel);
      box.remove();
      this.canvas.removeClass("is-marquee-active");
      this.cancelDrag = void 0;
    };
    const cancel = () => {
      cleanup();
      this.selection = previous;
      this.selected = primary;
      this.paintSelection();
      this.renderToolbar();
      this.setStatus("\u5DF2\u53D6\u6D88\u6846\u9009");
    };
    const up = (event) => {
      if (event.pointerId !== e.pointerId) return;
      move(event);
      cleanup();
      if (moved) this.suppressCanvasDoubleClickUntil = Date.now() + 600;
      if (!moved && !e.shiftKey) {
        this.selection.clear();
        this.selected = "";
      }
      this.paintSelection();
      this.renderToolbar();
      this.suppressClickUntil = Date.now() + 300;
    };
    this.cancelDrag = cancel;
    doc.addEventListener("pointermove", move);
    doc.addEventListener("pointerup", up);
    doc.addEventListener("pointercancel", cancel);
    win.addEventListener("blur", cancel);
  }
  releaseSpace() {
    this.spaceHeld = false;
    this.canvas?.removeClass("is-space-pan");
  }
  edit(id = this.selected, initial) {
    if (this.inlineEditor?.id === id) return;
    this.finishEdit(true);
    const n = locate(this.doc, id)?.node;
    if (!n || !this.editable()) return;
    const el = this.world.querySelector(`[data-node-id="${id}"]`);
    const title = el?.querySelector(".qlm-node-title");
    if (!el || !title) return;
    this.releaseSpace();
    this.cancelDrag?.();
    this.finishLayoutAnimation?.();
    const layout = this.outline ? void 0 : beginTitleLayout(
      this.world,
      n,
      this.session.parents,
      this.plugin.prefs.lineShape,
      () => this.renderRelations()
    );
    this.restoreEditLayout = layout?.restore;
    this.selected = id;
    const input = el.createEl("textarea", { cls: "qlm-inline-editor", attr: { "aria-label": "\u7F16\u8F91\u8282\u70B9\u6587\u5B57", rows: "1", spellcheck: "false" } });
    input.value = initial ?? n.text;
    const inputWidth = Math.max(120, title.offsetWidth);
    input.setCssStyles({ width: inputWidth + "px" });
    const style = this.contentEl.win.getComputedStyle(el);
    if (!this.outline) el.setCssStyles({ minWidth: Math.max(el.offsetWidth, inputWidth + parseFloat(style.paddingLeft) + parseFloat(style.paddingRight) + 2) + "px" });
    title.hidden = true;
    el.addClass("is-editing");
    this.inlineEditor = { id, input, title, node: el, original: n.text };
    this.renderQuickTools();
    const resize = () => {
      this.finishLayoutAnimation?.();
      input.setCssStyles({ height: "" });
      input.setCssStyles({ height: Math.max(22, input.scrollHeight) + "px" });
      layout?.update();
    };
    input.addEventListener("input", resize);
    input.addEventListener("pointerdown", (e) => e.stopPropagation());
    input.addEventListener("click", (e) => e.stopPropagation());
    input.addEventListener("blur", () => this.finishEdit(true));
    input.addEventListener("keydown", (e) => {
      e.stopPropagation();
      if (e.isComposing || e.keyCode === 229) return;
      if (e.key === "Escape") {
        e.preventDefault();
        this.finishEdit(false);
        this.contentEl.focus();
      } else if (e.key === "Enter") {
        if (e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey) return;
        e.preventDefault();
        this.finishEdit(true);
        this.contentEl.focus();
      } else if (e.key === "Tab") {
        e.preventDefault();
        this.finishEdit(true);
        this.contentEl.focus({ preventScroll: true });
      }
    });
    input.focus({ preventScroll: true });
    if (initial === void 0) input.select();
    else input.setSelectionRange(input.value.length, input.value.length);
    resize();
  }
  takeEditor() {
    const edit = this.inlineEditor;
    if (!edit) return;
    this.finishLayoutAnimation?.();
    this.inlineEditor = void 0;
    this.restoreEditLayout?.();
    this.restoreEditLayout = void 0;
    const value = edit.input.value.replace(/\r\n?/g, "\n");
    edit.input.remove();
    edit.title.hidden = false;
    edit.node.removeClass("is-editing");
    return value === edit.original ? void 0 : { id: edit.id, text: value };
  }
  finishEdit(commit) {
    if (!this.inlineEditor) return;
    const draft = this.takeEditor();
    const redraw = this.redrawAfterEdit;
    this.redrawAfterEdit = false;
    const n = draft && locate(this.doc, draft.id)?.node;
    if (commit && n && draft) this.change(() => {
      n.text = draft.text;
    });
    else if (redraw) {
      this.render();
      this.arrangeOverlaps();
    }
    this.renderQuickTools();
    if (this.externalDirty) void this.syncExternal().catch(reportError);
  }
  add(where) {
    const at = locate(this.doc, this.selected);
    if (!at || !this.editable()) return;
    this.finishLayoutAnimation?.();
    const previous = !this.outline && where === "sibling" ? new Map(Array.from(this.world.querySelectorAll(".qlm-node")).map((el) => {
      const r = el.getBoundingClientRect();
      return [el.dataset.nodeId, { x: r.x, y: r.y }];
    })) : void 0;
    const origin = previous?.get(at.node.id);
    if (this.query || this.taskFilter !== "all" || this.markerFilter) {
      this.rememberView();
      this.query = "";
      this.taskFilter = "all";
      this.markerFilter = "";
    }
    const added = node();
    if (where === "sibling" && at.node.task !== void 0) added.task = false;
    this.change(() => {
      if (where === "child") {
        at.node.children.push(added);
        this.collapsed.delete(at.node.id);
      } else at.siblings.splice(at.index + 1, 0, added);
      this.selected = added.id;
    });
    this.edit(added.id);
    if (origin && previous && this.inlineEditor?.id === added.id) {
      const rect = this.inlineEditor.node.getBoundingClientRect();
      this.pan.y += origin.y - rect.y;
      this.transform();
      previous.set(added.id, { x: rect.x, y: origin.y });
      this.dropAnimation = previous;
      this.animateDrop();
      void this.storeView();
    }
  }
  parentKey(e) {
    if (this.parentEvents.has(e)) return true;
    if (e.isComposing || e.keyCode === 229 || e.metaKey || e.altKey) return false;
    if (this.inlineEditor && !e.ctrlKey) return false;
    const target = e.target;
    if (target instanceof this.contentEl.ownerDocument.defaultView.Element && target.closest("input,textarea,[contenteditable=true]") && target !== this.inlineEditor?.input) return false;
    this.parentEvents.add(e);
    e.preventDefault();
    e.stopPropagation();
    if (e.repeat) return true;
    this.cancelDrag?.();
    this.finishEdit(true);
    if (e.ctrlKey) this.addRootBranch();
    else this.addParent();
    return true;
  }
  addRootBranch() {
    if (!this.editable()) return;
    const branch = node("\u65B0\u5206\u652F");
    this.change(() => {
      this.doc.roots.push(branch);
      this.selection.clear();
      this.selected = branch.id;
      this.query = "";
      this.taskFilter = "all";
      this.markerFilter = "";
    });
    this.fit();
    this.edit(branch.id);
  }
  detachBranch(id) {
    this.finishEdit(true);
    const at = locate(this.doc, id), root = pathTo(this.doc, id)[0];
    if (!at?.parent || !root || !this.editable()) return;
    this.change(() => {
      moveNode(this.doc, id, root.id, "after");
      this.selected = id;
      this.selection.clear();
      this.query = "";
      this.taskFilter = "all";
      this.markerFilter = "";
    });
    this.contentEl.focus({ preventScroll: true });
  }
  addParent() {
    const at = locate(this.doc, this.selected);
    if (!at) {
      this.addRootBranch();
      return;
    }
    if (!this.editable()) return;
    const level = at.parent ? locate(this.doc, at.parent.id) : at;
    const branch = node("\u65B0\u5206\u652F");
    this.change(() => {
      level.siblings.splice(level.index + 1, 0, branch);
      this.selected = branch.id;
      this.selection.clear();
      this.query = "";
      this.taskFilter = "all";
      this.markerFilter = "";
      if (level.parent) this.collapsed.delete(level.parent.id);
    });
    this.edit(branch.id);
  }
  renderMarkers(parent) {
    const group = parent.createDiv({ cls: "qlm-markers", attr: { role: "group", "aria-label": "\u989C\u8272\u6807\u8BB0" } });
    const nodes = this.selectedNodes();
    for (const [kind, m] of Object.entries(markers)) {
      const active = nodes.length > 0 && nodes.every((n) => nodeMarker(n) === kind);
      const control = button(group, "\u25CF", () => this.mark(kind), m.label + "\u6807\u8BB0\uFF08\u518D\u6B21\u70B9\u51FB\u53D6\u6D88\uFF09", "qlm-marker-button" + (active ? " is-active" : ""));
      control.setCssProps({ "--ql-marker": m.color });
      control.setAttr("aria-pressed", String(active));
      control.disabled = !nodes.length;
    }
  }
  mark(kind, id = this.selected) {
    const nodes = this.isSelected(id) ? this.selectedNodes() : [locate(this.doc, id)?.node].filter((n) => !!n);
    if (!nodes.length) return;
    this.finishEdit(true);
    const clear = nodes.every((n) => nodeMarker(n) === kind);
    this.markerFilter = "";
    this.change(() => {
      for (const n of nodes) {
        n.marker = clear ? void 0 : kind;
        n.now = false;
        n.minor = false;
      }
    });
  }
  setFilter(task, marker) {
    this.finishEdit(true);
    this.cancelDrag?.();
    this.rememberView();
    this.taskFilter = task;
    this.markerFilter = marker;
    this.render();
    void this.storeView();
  }
  remove() {
    const ids = new Set(this.selectedNodes().map((n) => n.id));
    if (!ids.size || !this.editable()) return;
    const remove = () => this.change(() => {
      const kept = deleteSelection(this.doc, ids);
      this.selection.clear();
      this.selected = this.doc.roots[0]?.id || "";
      if (kept) new import_obsidian4.Notice("\u4FDD\u7559\u4E00\u4E2A\u4E2D\u5FC3\u8282\u70B9\uFF0C\u5176\u4ED6\u9009\u4E2D\u5206\u652F\u5DF2\u5220\u9664\u3002");
    });
    const hidden = hiddenDeletions(this.doc, ids, this.visibleIds);
    if (!hidden) {
      remove();
      return;
    }
    const session = this.session, before = serialize(this.doc);
    const modal = new import_obsidian4.Modal(this.app);
    modal.titleEl.setText("\u5220\u9664\u5206\u652F\uFF1F");
    modal.contentEl.createEl("p", { text: "\u6B64\u64CD\u4F5C\u4E5F\u4F1A\u5220\u9664 " + hidden + " \u4E2A\u5F53\u524D\u88AB\u6298\u53E0\u6216\u7B5B\u9009\u9690\u85CF\u7684\u5B50\u8282\u70B9\u3002" });
    button(modal.contentEl, "\u53D6\u6D88", () => modal.close());
    button(modal.contentEl, "\u5220\u9664\u5206\u652F", () => {
      modal.close();
      const current = this.selectedNodes();
      if (this.unloading || session !== this.session || serialize(this.doc) !== before || current.length !== ids.size || current.some((n) => !ids.has(n.id))) {
        new import_obsidian4.Notice("\u5185\u5BB9\u6216\u9009\u62E9\u5DF2\u53D8\u5316\uFF0C\u8BF7\u91CD\u65B0\u9009\u62E9\u3002");
        return;
      }
      remove();
    }, "\u5220\u9664\u5206\u652F\u53CA\u5B50\u8282\u70B9", "mod-warning");
    modal.open();
  }
  toggleSpotlight() {
    this.finishEdit(true);
    this.cancelDrag?.();
    if (!this.spotlight) {
      if (!locate(this.doc, this.selected)) {
        const bounds = this.canvas.getBoundingClientRect();
        const center = { x: bounds.left + bounds.width / 2, y: bounds.top + bounds.height / 2 };
        const nodes = Array.from(this.world.querySelectorAll(".qlm-node"));
        nodes.sort((a, b) => {
          const distance = (el) => {
            const r = el.getBoundingClientRect();
            return Math.hypot(r.left + r.width / 2 - center.x, r.top + r.height / 2 - center.y);
          };
          return distance(a) - distance(b);
        });
        this.selected = nodes[0]?.dataset.nodeId || this.doc.roots[0]?.id || "";
      }
      this.spotlightView = { pan: { ...this.pan }, zoom: this.zoom };
      this.spotlight = true;
      this.render();
    } else {
      this.spotlight = false;
      const previous = this.spotlightView;
      this.spotlightView = void 0;
      if (previous) {
        this.pan = previous.pan;
        this.zoom = previous.zoom;
      }
      this.render();
    }
  }
  paintSpotlight() {
    const selected = locate(this.doc, this.selected)?.node;
    const bright = new Set(selected ? [...allNodes(selected).map((n) => n.id), ...pathTo(this.doc, selected.id).map((n) => n.id)] : []);
    this.world.querySelectorAll(".qlm-node").forEach((el) => el.toggleClass("is-unfocused", this.spotlight && !!selected && !bright.has(el.dataset.nodeId)));
    this.world.querySelectorAll(".qlm-edges path").forEach((el) => el.classList.toggle("is-unfocused", this.spotlight && !!selected && !bright.has(el.dataset.to)));
  }
  resetFilters() {
    this.rememberView();
    this.query = "";
    this.taskFilter = "all";
    this.markerFilter = "";
    this.render();
    void this.storeView();
  }
  focusNode(id) {
    if (!locate(this.doc, id)) {
      new import_obsidian4.Notice("\u8282\u70B9\u5DF2\u5220\u9664\u6216 ID \u5DF2\u53D8\u5316");
      return;
    }
    this.rememberView();
    this.query = "";
    this.taskFilter = "all";
    this.markerFilter = "";
    this.outline = false;
    for (const n of pathTo(this.doc, id)) this.collapsed.delete(n.id);
    this.render();
    this.select(id);
    const el = this.world.querySelector(`[data-node-id="${id}"]`);
    if (el) {
      this.pan = { x: this.canvas.clientWidth / 2 - (el.offsetLeft + el.offsetWidth / 2) * this.zoom, y: this.canvas.clientHeight / 2 - (el.offsetTop + el.offsetHeight / 2) * this.zoom };
      this.transform();
    }
    void this.storeView();
  }
  updateFolds(action) {
    this.finishEdit(true);
    this.cancelDrag?.();
    this.finishLayoutAnimation?.();
    if (this.outline) {
      action();
      this.renderMap();
      void this.storeView();
      return;
    }
    const zoom = this.zoom, pan = { ...this.pan };
    const roots = this.doc.roots.map((n) => n.id);
    const before = /* @__PURE__ */ new Map();
    roots.forEach((id) => {
      const el = this.world.querySelector(`[data-node-id="${id}"]`);
      if (el) before.set(id, parseFloat(el.style.top));
    });
    const count = this.world.querySelectorAll(".qlm-node").length;
    action();
    this.renderMap();
    for (const [id, y] of before) {
      const el = this.world.querySelector(`[data-node-id="${id}"]`);
      if (el) this.foldOffsets[id] = (this.foldOffsets[id] || 0) + y - parseFloat(el.style.top);
    }
    this.renderMap();
    if (this.world.querySelectorAll(".qlm-node").length > count) this.arrangeOverlaps();
    this.zoom = zoom;
    this.pan = pan;
    this.transform();
    void this.storeView();
  }
  toggleFold(id) {
    this.updateFolds(() => {
      this.collapsed.has(id) ? this.collapsed.delete(id) : this.collapsed.add(id);
    });
  }
  foldLevel(level) {
    this.updateFolds(() => {
      this.collapsed.clear();
      const walk = (n, depth) => {
        if (depth >= level && n.children.length) this.collapsed.add(n.id);
        n.children.forEach((c) => walk(c, depth + 1));
      };
      this.doc.roots.forEach((n) => walk(n, 1));
    });
  }
  transform() {
    if (!this.world || this.outline) return;
    this.scheduleViewSave();
    this.world.setCssStyles({ transform: `translate(${this.pan.x}px, ${this.pan.y}px) scale(${this.zoom})` });
    const label = this.canvas.querySelector(".qlm-zoom-label");
    if (label) label.textContent = Math.round(this.zoom * 100) + "%";
    this.renderQuickTools();
    this.paintRelationPreview();
  }
  visibleBounds() {
    return contentBounds(Array.from(this.world?.querySelectorAll(".qlm-node") || []).map((el) => ({ x: parseFloat(el.style.left), y: parseFloat(el.style.top), w: el.offsetWidth + 36, h: el.offsetHeight })));
  }
  fit() {
    if (!this.canvas || this.outline) return;
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight;
    if (w < 100 || h < 100) return;
    const bounds = this.visibleBounds();
    this.zoom = Math.max(0.15, Math.min(1.15, (w - 80) / bounds.w, (h - 80) / bounds.h));
    this.pan = { x: (w - bounds.w * this.zoom) / 2 - bounds.x * this.zoom, y: (h - bounds.h * this.zoom) / 2 - bounds.y * this.zoom };
    this.transform();
  }
  zoomAt(value, clientX, clientY) {
    if (this.outline) return;
    const rect = this.canvas.getBoundingClientRect(), x = clientX == null ? rect.width / 2 : clientX - rect.left, y = clientY == null ? rect.height / 2 : clientY - rect.top;
    const next = Math.max(0.15, Math.min(3, value)), ratio = next / this.zoom;
    this.pan = { x: x - (x - this.pan.x) * ratio, y: y - (y - this.pan.y) * ratio };
    this.zoom = next;
    this.transform();
  }
  pointerDown(e) {
    if (e.button !== 0 || e.target.closest("textarea,input")) return;
    if (!this.spaceHeld && e.target.closest("button,a")) return;
    this.cancelDrag?.();
    this.finishLayoutAnimation?.();
    const nodeEl = this.spaceHeld ? null : e.target.closest(".qlm-node");
    const source = nodeEl?.dataset.nodeId;
    if (this.relationSource) {
      e.preventDefault();
      e.stopPropagation();
      const from = this.relationSource;
      if (source && from !== source) {
        this.cancelRelation();
        this.newRelation(from, source);
        this.suppressClickUntil = Date.now() + 300;
      }
      return;
    }
    if (!source && !this.spaceHeld) {
      this.marquee(e);
      return;
    }
    if (source && e.shiftKey) {
      e.preventDefault();
      const ids = new Set(this.selectedNodes().map((n) => n.id));
      ids.has(source) ? ids.delete(source) : ids.add(source);
      this.selection = ids;
      this.selected = ids.values().next().value || "";
      this.paintSelection();
      this.renderToolbar();
      this.suppressClickUntil = Date.now() + 300;
      return;
    }
    if (source) this.select(source);
    if (source && !this.editable()) return;
    if (this.outline && !source) return;
    const start = { x: e.clientX, y: e.clientY }, pan = { ...this.pan };
    let dragging = false;
    const document = this.contentEl.ownerDocument;
    const win = document.defaultView;
    let ghost, indicator, hint;
    let intent = null, frame = 0;
    let pointer = { x: e.clientX, y: e.clientY, alt: e.altKey };
    const sourceNode = source ? locate(this.doc, source)?.node : void 0;
    const excluded = new Set(sourceNode ? allNodes(sourceNode).map((n) => n.id) : []);
    const sourceRect = nodeEl?.getBoundingClientRect();
    const zoom = this.outline ? 1 : this.zoom;
    const movingEdges = Array.from(this.world.querySelectorAll(".qlm-edges path")).filter((path) => source && (this.freeLayout || excluded.has(path.dataset.from) || excluded.has(path.dataset.to))).map((path) => ({ path, original: path.getAttribute("d"), points: path.dataset.points.split(",").map(Number) }));
    const parentIds = this.session.parents;
    const previewNodes = Array.from(this.world.querySelectorAll(".qlm-node")).map((el) => ({ el, transform: el.style.transform, id: el.dataset.nodeId, parent: parentIds.get(el.dataset.nodeId) || null, x: parseFloat(el.style.left), y: parseFloat(el.style.top), w: el.offsetWidth + 36, h: el.offsetHeight }));
    const movingChildren = previewNodes.filter(({ id }) => id !== source && excluded.has(id));
    const boxes = () => Array.from(this.world.querySelectorAll(".qlm-node")).map((el) => {
      const r = el.getBoundingClientRect();
      const id = el.dataset.nodeId;
      return { id, parent: parentIds.get(id) || null, left: r.left, top: r.top, width: r.width, height: r.height };
    });
    const paint = () => {
      frame = 0;
      if (!dragging || !source || !ghost || !sourceRect) return;
      const bounds = this.canvas.getBoundingClientRect();
      const drift = this.outline ? { x: 0, y: 0 } : edgePan(pointer.x - bounds.left, pointer.y - bounds.top, bounds.width, bounds.height);
      if (drift.x || drift.y) {
        this.pan.x += drift.x;
        this.pan.y += drift.y;
        this.transform();
        frame = win.requestAnimationFrame(paint);
      }
      ghost.setCssStyles({ transform: `translate(${pointer.x - bounds.left - (start.x - sourceRect.left)}px, ${pointer.y - bounds.top - (start.y - sourceRect.top)}px) scale(${zoom})` });
      const dx = (pointer.x - start.x - (this.pan.x - pan.x)) / zoom, dy = (pointer.y - start.y - (this.pan.y - pan.y)) / zoom;
      const stableBoxes = previewNodes.map((n) => ({ id: n.id, parent: n.parent, left: bounds.left + this.pan.x + n.x * zoom, top: bounds.top + this.pan.y + n.y * zoom, width: (n.w - 36) * zoom, height: n.h * zoom }));
      const freeDrop = this.freeLayout && !this.outline && !pointer.alt ? resolveFreeDrop(pointer.x, pointer.y, stableBoxes, excluded, 12, intent?.id) : null;
      const shifts = new Map([...excluded].map((id) => [id, { x: dx, y: dy }]));
      previewNodes.forEach(({ el, id, transform }) => {
        const shift = shifts.get(id);
        if (id !== source) el.setCssStyles({ transform: shift ? `translate(${shift.x}px, ${shift.y}px)` : transform });
      });
      for (const { path, points: [a, b, c, d] } of movingEdges) {
        const from = shifts.get(path.dataset.from), to = shifts.get(path.dataset.to);
        path.setAttribute("d", edgePath(a + (from?.x || 0), b + (from?.y || 0), c + (to?.x || 0), d + (to?.y || 0), path.classList.contains("qlm-edge-stem") ? "straight" : this.plugin.prefs.lineShape));
      }
      const inside = pointer.x >= bounds.left && pointer.x <= bounds.right && pointer.y >= bounds.top && pointer.y <= bounds.bottom;
      const items = !this.freeLayout || this.outline ? boxes() : [];
      const origin = items.find((b) => b.id === source);
      intent = freeDrop || ((!this.freeLayout || this.outline) && inside && origin ? resolveDrop(pointer.x, pointer.y, items, origin, excluded, pointer.alt) : null);
      this.renderRelations(/* @__PURE__ */ new Map([[source, { x: dx, y: dy }]]));
      this.world.querySelectorAll(".is-drop-target").forEach((el) => el.removeClass("is-drop-target"));
      indicator.hidden = !intent || intent.position === "child";
      ghost.toggleClass("is-invalid", !intent && !this.freeLayout);
      const target = intent ? this.world.querySelector(`[data-node-id="${intent.id}"]`) : null;
      if (target && intent) {
        const r = target.getBoundingClientRect();
        if (intent.position === "child") target.addClass("is-drop-target");
        else {
          indicator.setCssStyles({
            left: r.left - bounds.left - 5 + "px",
            top: (intent.position === "before" ? r.top - 8 : r.bottom + 8) - bounds.top + "px",
            width: r.width + 10 + "px"
          });
        }
        const title = locate(this.doc, intent.id)?.node.text || "\u7A7A\u8282\u70B9";
        hint.textContent = intent.position === "child" ? `\u79FB\u5165\u300C${title}\u300D` : `\u63D2\u5230\u300C${title}\u300D${intent.position === "before" ? "\u524D\u9762" : "\u540E\u9762"}`;
      } else hint.textContent = this.freeLayout ? "\u62D6\u5230\u76EE\u6807\u8282\u70B9\u4E0A\u79FB\u5165 \xB7 Option \u4EC5\u79FB\u52A8 \xB7 Esc \u53D6\u6D88" : "\u79FB\u5230\u540C\u7EA7\u7A7A\u9699\u6392\u5E8F \xB7 \u79FB\u5230\u8282\u70B9\u53F3\u4FA7\u53EF\u79FB\u5165 \xB7 Esc \u53D6\u6D88";
      setPosition(
        hint,
        Math.max(8, Math.min(bounds.width - hint.offsetWidth - 8, pointer.x - bounds.left + 16)),
        Math.max(8, Math.min(bounds.height - 36, pointer.y - bounds.top + 24))
      );
    };
    const begin = () => {
      dragging = true;
      this.canvas.addClass("is-drag-active");
      this.renderQuickTools();
      if (!source || !nodeEl || !sourceRect) return;
      e.preventDefault();
      ghost = nodeEl.cloneNode(true);
      ghost.classList.remove("is-selected", "is-dragging");
      ghost.classList.add("qlm-drag-ghost");
      ghost.removeAttribute("data-node-id");
      ghost.removeAttribute("role");
      ghost.setAttribute("aria-hidden", "true");
      ghost.querySelectorAll("button").forEach((el) => el.remove());
      const width = nodeEl.offsetWidth + "px";
      ghost.setCssStyles({ left: "", top: "", width, minWidth: width });
      this.canvas.appendChild(ghost);
      movingChildren.forEach(({ el }) => el.addClass("is-branch-moving"));
      indicator = this.canvas.createDiv({ cls: "qlm-drop-line", attr: { "aria-hidden": "true" } });
      hint = this.canvas.createDiv({ cls: "qlm-drag-hint", attr: { role: "status" } });
      this.world.querySelectorAll(".qlm-node").forEach((el) => {
        if (el.dataset.nodeId === source) el.addClass("is-dragging");
      });
    };
    const move = (event) => {
      if (Math.hypot(event.clientX - start.x, event.clientY - start.y) < 6 && !dragging) return;
      if (!dragging) begin();
      event.preventDefault();
      pointer = { x: event.clientX, y: event.clientY, alt: event.altKey };
      if (!source) {
        this.pan = { x: pan.x + event.clientX - start.x, y: pan.y + event.clientY - start.y };
        this.transform();
      } else if (!frame) frame = win.requestAnimationFrame(paint);
    };
    const up = (event) => {
      if (frame) win.cancelAnimationFrame(frame);
      pointer = { x: event.clientX, y: event.clientY, alt: event.altKey };
      paint();
      const drop = intent;
      const previous = /* @__PURE__ */ new Map();
      this.world.querySelectorAll(".qlm-node").forEach((el) => {
        const r = el.getBoundingClientRect();
        previous.set(el.dataset.nodeId, { x: r.x, y: r.y });
      });
      if (ghost && source) {
        const r = ghost.getBoundingClientRect();
        previous.set(source, { x: r.x, y: r.y });
      }
      const moved = dragging;
      cancel();
      if (moved) this.suppressClickUntil = Date.now() + 300;
      if (moved && source && drop) {
        this.dropAnimation = previous;
        this.change(() => {
          const branch = locate(this.doc, source)?.node;
          if (moveNode(this.doc, source, drop.id, drop.position)) {
            if (branch) allNodes(branch).forEach((n) => delete this.positions[n.id]);
            if (drop.position === "child") this.collapsed.delete(drop.id);
          }
        });
        this.dropAnimation = void 0;
      } else if (moved && source && this.freeLayout && !this.outline) {
        const before = this.positions[source] || { x: 0, y: 0 };
        this.positions[source] = { x: before.x + (pointer.x - start.x - (this.pan.x - pan.x)) / zoom, y: before.y + (pointer.y - start.y - (this.pan.y - pan.y)) / zoom };
        this.renderMap();
        this.arrangeOverlaps(false, source, previous);
        void this.storeView();
      }
    };
    const escape = (event) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopImmediatePropagation();
        cancel();
      }
    };
    const cancel = () => {
      dragging = false;
      if (frame) win.cancelAnimationFrame(frame);
      frame = 0;
      document.removeEventListener("pointermove", move);
      document.removeEventListener("pointerup", up);
      document.removeEventListener("pointercancel", cancel);
      document.removeEventListener("keydown", escape, true);
      win.removeEventListener("blur", cancel);
      movingChildren.forEach(({ el }) => el.removeClass("is-branch-moving"));
      previewNodes.forEach(({ el, transform }) => el.setCssStyles({ transform }));
      movingEdges.forEach(({ path, original }) => path.setAttribute("d", original));
      ghost?.remove();
      indicator?.remove();
      hint?.remove();
      this.canvas.removeClass("is-drag-active");
      this.world.querySelectorAll(".is-dragging,.is-drop-target").forEach((el) => el.removeClass("is-dragging", "is-drop-target"));
      this.cancelDrag = void 0;
      this.renderRelations();
      this.renderQuickTools();
    };
    this.cancelDrag = cancel;
    document.addEventListener("pointermove", move);
    document.addEventListener("pointerup", up);
    document.addEventListener("pointercancel", cancel);
    document.addEventListener("keydown", escape, true);
    win.addEventListener("blur", cancel);
  }
  keydown(e) {
    if (this.selectedRelation && !this.inlineEditor && !this.contentEl.ownerDocument.querySelector(".modal") && !(e.target instanceof this.contentEl.ownerDocument.defaultView.Element && e.target.closest("input,textarea,[contenteditable=true]"))) {
      if (e.key === "Delete" || e.key === "Backspace") {
        e.preventDefault();
        e.stopPropagation();
        this.cancelDrag?.();
        const id = this.selectedRelation;
        this.change(() => {
          this.doc.relations = (this.doc.relations || []).filter((r) => r.id !== id);
          this.selectedRelation = "";
        });
        return;
      }
      if (e.key === "Escape" && !this.cancelDrag) {
        e.preventDefault();
        this.selectedRelation = "";
        this.paintRelationSelection();
        this.setStatus("\u5DF2\u53D6\u6D88\u9009\u62E9\u5173\u7CFB\u7EBF");
        return;
      }
    }
    if (e.key === "Enter" && e.shiftKey && this.parentKey(e)) return;
    if (e.key === "Escape" && this.relationSource) {
      e.preventDefault();
      this.cancelRelation();
      this.setStatus("\u5DF2\u53D6\u6D88\u6DFB\u52A0\u5173\u7CFB");
      return;
    }
    const arrow = ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(e.key);
    if (arrow && (this.cancelDrag || this.cancelResize || this.spaceHeld)) return;
    if (e.altKey && e.key === "ArrowLeft" && this.viewHistory.length) {
      e.preventDefault();
      this.backView();
      return;
    }
    if (e.key === "Escape" && this.cancelDrag) {
      e.preventDefault();
      e.stopPropagation();
      this.cancelDrag();
      return;
    }
    if (this.inlineEditor || e.target instanceof this.contentEl.ownerDocument.defaultView.Element && e.target.closest("button,input,textarea,[contenteditable=true]")) return;
    if ((e.key === "Process" || e.keyCode === 229 || e.isComposing) && !e.metaKey && !e.ctrlKey) {
      this.edit(this.selected, "");
      return;
    }
    const mod = e.metaKey || e.ctrlKey, key = e.key.toLowerCase(), at = locate(this.doc, this.selected);
    let handled = true;
    if (mod && key === "z") this.undo(e.shiftKey);
    else if (mod && key === "s") this.queueSave();
    else if (mod && e.shiftKey && key === "f") this.toggleSpotlight();
    else if (mod && key === "f") this.toolbar.querySelector("input")?.focus();
    else if (mod && key === "c" && at) {
      void navigator.clipboard.writeText(this.branchMarkdown(at.node)).catch(reportError);
    } else if (mod && key === "v") {
      handled = false;
    } else if (mod && key === "d" && at) this.change(() => at.siblings.splice(at.index + 1, 0, copyBranches(this.doc, [at.node], this.doc.relations)[0]));
    else if (e.key === "Tab") {
      if (e.shiftKey && at?.parent) this.change(() => {
        moveNode(this.doc, at.node.id, at.parent.id, "after");
      });
      else this.add("child");
    } else if (e.key === "Enter") {
      if (mod && !e.shiftKey) this.edit();
      else if (e.shiftKey) this.addParent();
      else this.add("sibling");
    } else if ((e.code === "Space" || e.key === " ") && !mod) {
      this.spaceHeld = true;
      this.canvas.addClass("is-space-pan");
    } else if (e.key === "F2") this.edit();
    else if (!mod && !e.altKey && e.key.length === 1) this.edit(this.selected, e.key);
    else if (e.key === "Delete" || e.key === "Backspace") this.remove();
    else if (e.key === "Escape") {
      if (this.spotlight) this.toggleSpotlight();
      else if (this.plugin.isImmersive(this.leaf)) this.plugin.exitImmersive(this.leaf);
      else if (this.viewHistory.length) this.backView();
      else this.resetFilters();
    } else if (at && arrow) {
      const id = at.node.id;
      if (e.key === "ArrowLeft") {
        if (at.node.children.length && !this.collapsed.has(id)) this.toggleFold(id);
        else if (at.parent) this.select(at.parent.id);
      } else if (e.key === "ArrowRight") {
        if (this.collapsed.has(id)) this.toggleFold(id);
        else if (at.node.children.length) this.select(at.node.children[0].id);
      } else {
        const up = e.key === "ArrowUp";
        const other = at.siblings[at.index + (up ? -1 : 1)];
        if (other) {
          if (e.altKey || mod) this.change(() => {
            moveNode(this.doc, id, other.id, up ? "before" : "after");
          });
          else this.select(other.id);
        }
      }
      if (!e.altKey && !mod) this.revealKeyboardSelection();
    } else handled = false;
    if (handled) {
      e.preventDefault();
      e.stopPropagation();
    }
  }
  nodeMenu(n, event) {
    const menu = new import_obsidian4.Menu();
    const item = (title, action, icon, checked) => menu.addItem((i) => {
      i.setTitle(title).onClick(() => {
        Promise.resolve(action()).catch(reportError);
      });
      if (icon) i.setIcon(icon);
      if (checked !== void 0) i.setChecked(checked);
    });
    if (this.selectedNodes().length > 1) {
      item(`\u6279\u91CF\u5220\u9664 ${this.selectedNodes().length} \u4E2A\u8282\u70B9\u53CA\u5176\u5206\u652F`, () => this.remove(), "trash");
      menu.addSeparator();
    }
    this.addTaskMenuItems(menu);
    item("\u6DFB\u52A0\u8DE8\u5206\u652F\u5173\u7CFB\u2026", () => this.beginRelation(n.id), "arrow-up-right");
    item("\u7BA1\u7406\u6B64\u8282\u70B9\u7684\u5173\u7CFB\u2026", () => this.nodeRelations(n.id), "link");
    item("\u6062\u590D\u81EA\u52A8\u5BBD\u5EA6", () => {
      delete this.widths[n.id];
      this.renderMap();
      void this.storeView();
    });
    if (locate(this.doc, n.id)?.parent) item("\u62C6\u4E3A\u72EC\u7ACB\u5206\u652F\uFF08\u5305\u542B\u5B50\u8282\u70B9\uFF09", () => this.detachBranch(n.id), "git-branch");
    item("\u65B0\u5EFA\u9876\u5C42\u5206\u652F \xB7 Ctrl Shift Enter", () => this.addRootBranch(), "plus");
    item("\u7F16\u8F91\u8282\u70B9", () => this.edit(n.id), "pencil");
    item("\u6DFB\u52A0\u5B50\u8282\u70B9 \xB7 Tab", () => this.add("child"), "plus");
    item("\u6DFB\u52A0\u540C\u7EA7 \xB7 Enter", () => this.add("sibling"));
    item("\u53E6\u8D77\u7236\u7EA7\u5206\u652F \xB7 Shift Enter", () => this.addParent());
    menu.addSeparator();
    for (const [kind, m] of Object.entries(markers)) item(m.label + "\u6807\u8BB0", () => this.mark(kind, n.id), "circle", nodeMarker(n) === kind);
    item("\u5C55\u5F00 / \u6298\u53E0", () => this.toggleFold(n.id));
    item("\u4FDD\u5B58\u4E3A\u5FEB\u6377\u5165\u53E3", async () => {
      if (!this.file) return;
      const prefs = this.plugin.prefs.files[this.file.path] ||= {};
      const bookmarks = prefs.bookmarks ||= [];
      if (!bookmarks.some((b) => b.id === n.id)) bookmarks.push({ id: n.id, label: n.text });
      this.queueSave();
      await this.saveQueue;
      await this.plugin.persist();
      new import_obsidian4.Notice("\u5DF2\u4FDD\u5B58\u5230\u201C\u66F4\u591A \u2192 \u5FEB\u6377\u5165\u53E3\u201D");
    }, "bookmark");
    menu.addSeparator();
    item("\u7F16\u8F91\u5907\u6CE8 / Markdown", () => this.editNote(n), "sticky-note");
    item("\u63D2\u5165\u7B14\u8BB0\u53CC\u94FE", () => this.insertLink(n), "link");
    item("\u63D2\u5165\u5E93\u5185\u56FE\u7247", () => new FilePicker(this.app, (f) => /^(png|jpe?g|gif|webp|svg|avif)$/i.test(f.extension), this.nodeUpdate(n, (current, f) => current.detail.push("	![[" + f.path + "]]"))).open(), "image");
    item("\u4ECE\u7535\u8111\u63D2\u5165\u56FE\u7247", () => this.pickImage(n.id), "image-plus");
    item("\u8282\u70B9\u989C\u8272", () => this.colorMenu(n, event), "palette");
    menu.addSeparator();
    item("\u590D\u5236\u5206\u652F", () => {
      return navigator.clipboard.writeText(this.branchMarkdown(n));
    }, "copy");
    item("\u590D\u5236 AI \u5B9A\u4F4D\u4FE1\u606F", async () => {
      this.queueSave();
      await this.saveQueue;
      await navigator.clipboard.writeText(this.location(n));
      new import_obsidian4.Notice("\u5DF2\u590D\u5236\u8282\u70B9\u8DEF\u5F84\u548C\u7A33\u5B9A ID");
    }, "crosshair");
    item("\u590D\u5236\u8282\u70B9\u94FE\u63A5", async () => {
      this.queueSave();
      await this.saveQueue;
      const params = new URLSearchParams({ vault: this.app.vault.getName(), file: this.file?.path || "", node: n.id });
      await navigator.clipboard.writeText("obsidian://ql-mindmap?" + params.toString());
      new import_obsidian4.Notice("\u5DF2\u590D\u5236\u53EF\u6253\u5F00\u6B64\u8282\u70B9\u7684\u94FE\u63A5");
    }, "link-2");
    item("\u590D\u5236\u6B64\u5206\u652F\u4E3A\u540C\u7EA7", () => this.change(() => {
      const at = locate(this.doc, n.id);
      at.siblings.splice(at.index + 1, 0, copyBranches(this.doc, [n], this.doc.relations)[0]);
    }));
    item("\u5220\u9664\u5206\u652F \xB7 \u53EF\u64A4\u9500", () => this.remove(), "trash");
    menu.showAtMouseEvent(event);
  }
  colorMenu(n, event) {
    const menu = new import_obsidian4.Menu();
    for (const [name, color] of [["\u9ED8\u8BA4", ""], ["\u7EA2", "red"], ["\u84DD", "blue"], ["\u7EFF", "green"], ["\u6A59", "orange"], ["\u7D2B", "purple"]]) menu.addItem((i) => i.setTitle(name).setChecked(n.color === color).onClick(() => this.change(() => {
      n.color = color;
    })));
    menu.showAtMouseEvent(event);
  }
  location(n) {
    return `\u6587\u4EF6\uFF1A${this.file?.path}
\u8282\u70B9\u8DEF\u5F84\uFF1A${pathTo(this.doc, n.id).map((x) => x.text || "\u7A7A\u8282\u70B9").join(" > ")}
\u8282\u70B9 ID\uFF1A${n.id}
\u5B9A\u4F4D\uFF1A<!--ql:id=${n.id}\uFF08\u5143\u6570\u636E\u53EF\u80FD\u8FD8\u6709\u5176\u4ED6\u5B57\u6BB5\uFF09
\u8BF7\u4FDD\u7559 frontmatter\u3001\u7F29\u8FDB\u548C\u8282\u70B9 ID\uFF0C\u4EC5\u4FEE\u6539\u76EE\u6807\u5206\u652F\u3002`;
  }
  branchMarkdown(n) {
    return serialize({ roots: [n], relations: this.doc.relations, prefix: [], frontmatter: "", newline: "\n" });
  }
  nodeUpdate(n, action) {
    return (value) => {
      if (this.unloading || !this.session.isCurrent(n)) {
        new import_obsidian4.Notice("\u539F\u8282\u70B9\u6216\u6587\u4EF6\u5DF2\u53D8\u5316\uFF0C\u8BF7\u91CD\u65B0\u9009\u62E9\u8282\u70B9\u3002");
        return;
      }
      this.change(() => action(n, value));
    };
  }
  editNote(n) {
    const original = [...n.detail];
    const text = original.map((l) => l.replace(/^\t|^ {1,4}/, "")).join("\n");
    new EditModal(this.app, "\u7F16\u8F91\u5907\u6CE8", text, true, (value) => {
      if (this.unloading || !this.session.isCurrent(n, original)) {
        new import_obsidian4.Notice("\u8282\u70B9\u6216\u5907\u6CE8\u5DF2\u53D8\u5316\uFF0C\u672A\u4FDD\u5B58\u3002\u8BF7\u590D\u5236\u8349\u7A3F\u540E\u91CD\u65B0\u6253\u5F00\u5907\u6CE8\u3002");
        return false;
      }
      if (!this.editable()) return false;
      if (value !== text) this.change(() => {
        n.detail = value ? value.split("\n").map((l) => "	" + l) : [];
      });
      return true;
    }).open();
  }
  showNote(n) {
    const modal = new import_obsidian4.Modal(this.app);
    modal.titleEl.setText(n.text || "\u8282\u70B9\u5907\u6CE8");
    modal.contentEl.addClass("qlm-modal");
    const content = modal.contentEl.createDiv("qlm-note-content");
    import_obsidian4.MarkdownRenderer.render(this.app, n.detail.map((l) => l.replace(/^\t|^ {1,4}/, "")).join("\n"), content, this.file?.path || "", this.renderComponent).catch(reportError);
    button(modal.contentEl, "\u7F16\u8F91\u5907\u6CE8", () => {
      modal.close();
      this.editNote(n);
    });
    modal.open();
  }
  insertLink(n) {
    new FilePicker(this.app, (f) => f.extension === "md", this.nodeUpdate(n, (current, file) => {
      current.text += ` [[${file.path}|${file.basename}]]`;
    })).open();
  }
  pickImage(id) {
    const target = this.session.nodes.get(id);
    if (!target) return;
    const input = this.contentEl.createEl("input", { type: "file", attr: { accept: "image/*" }, cls: "qlm-file-input" });
    input.addEventListener("cancel", () => input.remove());
    input.addEventListener("change", () => {
      const files = Array.from(input.files || []);
      input.remove();
      if (this.unloading || !this.session.isCurrent(target)) {
        new import_obsidian4.Notice("\u539F\u8282\u70B9\u6216\u6587\u4EF6\u5DF2\u53D8\u5316\uFF0C\u8BF7\u91CD\u65B0\u9009\u62E9\u8282\u70B9\u3002");
        return;
      }
      for (const file of files) this.attachImage(file, id).catch(reportError);
    });
    input.click();
  }
  async attachImage(blob, id) {
    if (this.unloading || !this.file || !this.editable()) return;
    const n = this.session.nodes.get(id);
    if (!n) return;
    const ext = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif", "image/svg+xml": "svg", "image/avif": "avif" }[blob.type];
    if (!ext) {
      new import_obsidian4.Notice("\u6682\u4E0D\u652F\u6301\u8FD9\u79CD\u56FE\u7247\u683C\u5F0F");
      return;
    }
    if (blob.size > 25 * 1024 * 1024) {
      new import_obsidian4.Notice("\u8BF7\u9009\u62E9\u5C0F\u4E8E 25 MB \u7684\u56FE\u7247");
      return;
    }
    const current = () => !this.unloading && this.session.isCurrent(n) && !this.conflict;
    const data = await blob.arrayBuffer();
    if (!current()) {
      new import_obsidian4.Notice("\u539F\u8282\u70B9\u6216\u6587\u4EF6\u5DF2\u53D8\u5316\uFF0C\u8BF7\u91CD\u65B0\u63D2\u5165\u56FE\u7247\u3002");
      return;
    }
    const folder = "QL-MindMaps/\u9644\u4EF6";
    await this.plugin.ensureFolder(folder);
    if (!current()) {
      new import_obsidian4.Notice("\u539F\u8282\u70B9\u6216\u6587\u4EF6\u5DF2\u53D8\u5316\uFF0C\u8BF7\u91CD\u65B0\u63D2\u5165\u56FE\u7247\u3002");
      return;
    }
    const file = await this.app.vault.createBinary(this.plugin.uniquePath(folder, "\u56FE\u7247-" + Date.now() + "-" + Math.random().toString(36).slice(2, 6), ext), data);
    if (!current()) {
      new import_obsidian4.Notice("\u56FE\u7247\u5DF2\u4FDD\u5B58\u5230\u9644\u4EF6\u76EE\u5F55\uFF0C\u8BF7\u5728\u76EE\u6807\u5BFC\u56FE\u63D2\u5165\u3002");
      return;
    }
    this.change(() => n.detail.push("	![[" + file.path + "]]"));
  }
  paste(e) {
    if (e.target instanceof this.contentEl.ownerDocument.defaultView.Element && e.target.closest("input,textarea,[contenteditable=true]")) return;
    const image = Array.from(e.clipboardData?.items || []).find((i) => i.type.startsWith("image/"))?.getAsFile();
    if (image) {
      e.preventDefault();
      this.attachImage(image, this.selected).catch(reportError);
      return;
    }
    const text = e.clipboardData?.getData("text/plain");
    const at = locate(this.doc, this.selected);
    if (!text || !at) return;
    e.preventDefault();
    this.change(() => {
      const doc = parse(text);
      if (doc.roots.length && !doc.prefix.some((l) => l.trim())) {
        at.node.children.push(...copyBranches(this.doc, doc.roots, doc.relations));
      } else {
        for (const line of text.trim().split("\n")) if (line.trim()) at.node.children.push(node(line.trim()));
      }
      this.collapsed.delete(at.node.id);
    });
  }
  moreMenu(anchor) {
    const menu = new import_obsidian4.Menu();
    const item = (title, action) => menu.addItem((i) => i.setTitle(title).onClick(() => {
      Promise.resolve(action()).catch(reportError);
    }));
    item("\u6574\u7406\u91CD\u53E0\u5E76\u8212\u5C55\u5206\u652F", () => {
      this.finishEdit(true);
      this.cancelDrag?.();
      this.arrangeOverlaps(true);
      void this.storeView();
    });
    item("\u91CD\u7F6E\u81EA\u7531\u5E03\u5C40\u4F4D\u7F6E", () => {
      this.positions = {};
      this.foldOffsets = {};
      this.renderMap();
      this.arrangeOverlaps();
      this.fit();
      void this.storeView();
    });
    item("\u64A4\u9500 \xB7 \u2318Z", () => this.undo());
    item("\u91CD\u505A \xB7 \u2318\u21E7Z", () => this.undo(true));
    menu.addSeparator();
    item("\u91CD\u547D\u540D\u5BFC\u56FE", () => {
      if (!this.file) return;
      const f = this.file;
      new EditModal(this.app, "\u91CD\u547D\u540D\u5BFC\u56FE", f.basename, false, async (value) => {
        if (value.trim() && value.trim() !== f.basename) {
          await this.saveQueue;
          await this.app.fileManager.renameFile(f, this.plugin.uniquePath(f.parent?.path || "", value));
        }
      }).open();
    });
    item("\u6253\u5F00 Markdown \u6E90\u6587\u4EF6", async () => {
      if (!this.file) return;
      await this.saveQueue;
      const leaf = this.app.workspace.getLeaf("tab");
      this.plugin.sourceLeaves.add(leaf);
      await leaf.openFile(this.file);
    });
    item("\u65B0\u5EFA\u5BFC\u56FE", () => this.plugin.createMap());
    item("\u9009\u62E9\u7B14\u8BB0\u5BFC\u5165\u526F\u672C", () => new FilePicker(this.app, (f) => f.extension === "md", (f) => this.plugin.importFile(f)).open());
    menu.addSeparator();
    item("\u4FDD\u5B58\u5386\u53F2\u5FEB\u7167", async () => {
      if (this.file) {
        await this.saveQueue;
        await this.plugin.snapshot(this.file.path, serialize(this.doc), "\u624B\u52A8\u5FEB\u7167");
        new import_obsidian4.Notice("\u5FEB\u7167\u5DF2\u4FDD\u5B58");
      }
    });
    item("\u67E5\u770B / \u6062\u590D\u5386\u53F2", () => this.history());
    item("\u5FEB\u6377\u5165\u53E3", () => this.bookmarks());
    menu.addSeparator();
    for (const [name, theme] of [["\u8DDF\u968F Obsidian \u4E3B\u9898", "auto"], ["\u7EB8\u767D\u4E3B\u9898", "paper"], ["\u6696\u7EB8\u4E3B\u9898", "warm"], ["\u6DF1\u8272\u4E3B\u9898", "dark"]]) item(name, async () => {
      this.plugin.prefs.theme = theme;
      await this.plugin.persist();
      this.render();
    });
    menu.addSeparator();
    item("\u5BFC\u51FA Markdown \u526F\u672C", () => this.exportMarkdown());
    item("\u5BFC\u51FA SVG\uFF08\u5F53\u524D\u53EF\u89C1\u5BFC\u56FE\uFF09", () => this.exportSvg());
    item("\u64CD\u4F5C\u8BF4\u660E", () => this.help());
    const rect = anchor.getBoundingClientRect();
    menu.showAtPosition({ x: rect.right - 220, y: rect.bottom });
  }
  history() {
    if (!this.file) return;
    const file = this.file, session = this.saver;
    if (!session) return;
    const modal = new import_obsidian4.Modal(this.app);
    modal.titleEl.setText("\u5386\u53F2\u5FEB\u7167");
    modal.contentEl.addClass("qlm-modal");
    const items = this.plugin.prefs.history[this.file.path] || [];
    if (!items.length) modal.contentEl.createEl("p", { text: "\u9996\u6B21\u7F16\u8F91\u524D\u81EA\u52A8\u4FDD\u5B58\u4E00\u4EFD\u3002\u4E5F\u53EF\u5728\u201C\u66F4\u591A\u201D\u4E2D\u624B\u52A8\u4FDD\u5B58\uFF0C\u6700\u591A\u4FDD\u7559 30 \u4EFD\u3002" });
    for (const snapshot of [...items].reverse()) {
      const row = modal.contentEl.createDiv("qlm-history-row");
      row.createSpan({ text: new Date(snapshot.time).toLocaleString() + " \xB7 " + snapshot.label });
      button(row, "\u9884\u89C8", () => {
        const view = new import_obsidian4.Modal(this.app);
        view.titleEl.setText("\u5FEB\u7167\u9884\u89C8");
        view.contentEl.createEl("pre", { text: snapshot.text, cls: "qlm-snapshot-preview" });
        view.open();
      });
      button(row, "\u6062\u590D", async () => {
        const current = () => !this.unloading && this.file === file && this.saver === session && this.leaf.view === this && this.app.vault.getAbstractFileByPath(file.path) === file;
        if (!current() || !this.editable()) return;
        await session.settled;
        if (!current() || !this.editable()) return;
        const before = serialize(this.doc);
        await this.plugin.snapshot(file.path, before, "\u6062\u590D\u524D\u5907\u4EFD");
        if (!current() || before !== serialize(this.doc) || this.inlineEditor || this.conflict) {
          new import_obsidian4.Notice("\u6587\u4EF6\u6216\u5185\u5BB9\u5DF2\u53D8\u5316\uFF0C\u5DF2\u53D6\u6D88\u6062\u590D\u3002");
          return;
        }
        this.change(() => {
          this.session.replace(snapshot.text);
          this.selected = this.doc.roots[0]?.id || "";
        });
        modal.close();
        this.fit();
      });
    }
    modal.open();
  }
  bookmarks() {
    if (!this.file) return;
    const modal = new import_obsidian4.Modal(this.app);
    modal.titleEl.setText("\u5FEB\u6377\u5165\u53E3");
    const prefs = this.plugin.prefs.files[this.file.path] ||= {}, bookmarks = prefs.bookmarks ||= [];
    if (!bookmarks.length) modal.contentEl.createEl("p", { text: "\u53F3\u952E\u8282\u70B9 \u2192 \u4FDD\u5B58\u4E3A\u5FEB\u6377\u5165\u53E3\u3002" });
    for (const bookmark of bookmarks) {
      const row = modal.contentEl.createDiv("qlm-history-row");
      const exists = locate(this.doc, bookmark.id);
      button(row, exists?.node.text || bookmark.label + "\uFF08\u8282\u70B9\u5DF2\u5220\u9664\uFF09", () => {
        if (exists) {
          this.focusNode(bookmark.id);
          modal.close();
        }
      });
      button(row, "\u79FB\u9664", async () => {
        prefs.bookmarks = bookmarks.filter((b) => b.id !== bookmark.id);
        await this.plugin.persist();
        modal.close();
        this.bookmarks();
      });
    }
    modal.open();
  }
  async exportMarkdown() {
    if (!this.file) return;
    const path = this.plugin.uniquePath(this.file.parent?.path || "", this.file.basename + " - \u5BFC\u51FA");
    await this.app.vault.create(path, serialize(this.doc));
    new import_obsidian4.Notice("\u5DF2\u5BFC\u51FA\uFF1A" + path);
  }
  async exportSvg() {
    if (!this.file || this.outline) {
      new import_obsidian4.Notice("\u8BF7\u5148\u5207\u6362\u5230\u5BFC\u56FE\u89C6\u56FE\u3002");
      return;
    }
    const escape = (text) => text.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" })[c]);
    this.applyLineStyle();
    const style = this.contentEl.win.getComputedStyle(this.contentEl);
    this.finishLayoutAnimation?.();
    const bounds = this.visibleBounds();
    const edges = Array.from(this.world.querySelectorAll(".qlm-edges path")).map((path2) => {
      const copy = path2.cloneNode(true), paint = this.contentEl.win.getComputedStyle(path2);
      for (const key of ["stroke", "stroke-width", "stroke-dasharray", "opacity"]) copy.setAttribute(key, paint.getPropertyValue(key));
      return copy.outerHTML;
    }).join("");
    const boxes = Array.from(this.world.querySelectorAll(".qlm-node")).map((el) => {
      const n = this.session.nodes.get(el.dataset.nodeId), x = parseFloat(el.style.left), y = parseFloat(el.style.top);
      const lines = (n.text || "\u7A7A\u8282\u70B9").match(/.{1,20}/gu) || [""];
      return `<g><rect x="${x}" y="${y}" width="${el.offsetWidth}" height="${el.offsetHeight}" rx="10" fill="${escape(this.contentEl.win.getComputedStyle(el).backgroundColor)}" stroke="#d4d4d8"/><text x="${x + 12}" y="${y + 24}" font-size="14" font-family="system-ui, sans-serif" fill="${escape(this.contentEl.win.getComputedStyle(el).color)}">${lines.map((line, i) => `<tspan x="${x + 12}" dy="${i ? 19 : 0}">${escape(line)}</tspan>`).join("")}</text></g>`;
    }).join("");
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${bounds.w}" height="${bounds.h}" viewBox="${bounds.x} ${bounds.y} ${bounds.w} ${bounds.h}"><rect x="${bounds.x}" y="${bounds.y}" width="${bounds.w}" height="${bounds.h}" fill="${escape(style.backgroundColor)}"/><g fill="none" stroke="${escape(style.getPropertyValue("--ql-edge"))}" stroke-width="${escape(style.getPropertyValue("--ql-edge-width"))}" stroke-dasharray="${escape(style.getPropertyValue("--ql-edge-dash"))}" stroke-linecap="round" stroke-linejoin="round">${edges}</g>${boxes}</svg>`;
    const folder = "QL-MindMaps/\u5BFC\u51FA";
    await this.plugin.ensureFolder(folder);
    const path = this.plugin.uniquePath(folder, this.file.basename, "svg");
    await this.app.vault.create(path, svg);
    new import_obsidian4.Notice("\u5DF2\u5BFC\u51FA SVG\uFF1A" + path + "\uFF08\u6587\u5B57\u4E0E\u7ED3\u6784\uFF1B\u56FE\u7247\u8BF7\u4F7F\u7528 Markdown \u526F\u672C\uFF09");
  }
  help() {
    const modal = new import_obsidian4.Modal(this.app);
    modal.titleEl.setText("QL Mind Map \xB7 \u64CD\u4F5C\u8BF4\u660E");
    modal.contentEl.addClass("qlm-help");
    modal.contentEl.createEl("p", { text: "\u5148\u770B\u7B2C\u4E00\u8282\u5C31\u80FD\u5F00\u59CB\u4F7F\u7528\u3002\u5176\u4ED6\u529F\u80FD\u6309\u9700\u8981\u5C55\u5F00\uFF0C\u4E5F\u53EF\u4EE5\u641C\u7D22\u201C\u62D6\u52A8\u201D\u201C\u5F85\u529E\u201D\u201C\u5173\u7CFB\u7EBF\u201D\u7B49\u5173\u952E\u8BCD\u3002" });
    const search = modal.contentEl.createEl("input", { type: "search", attr: { placeholder: "\u641C\u7D22\u529F\u80FD\u6216\u64CD\u4F5C\u2026", "aria-label": "\u641C\u7D22\u64CD\u4F5C\u8BF4\u660E" } });
    const empty = modal.contentEl.createEl("p", { text: "\u6CA1\u6709\u627E\u5230\u76F8\u5173\u8BF4\u660E\uFF0C\u8BD5\u8BD5\u6362\u4E00\u4E2A\u5173\u952E\u8BCD\u3002" });
    empty.hidden = true;
    const panels = helpSections.map((section, index) => {
      const details = modal.contentEl.createEl("details");
      details.open = index === 0;
      details.createEl("summary", { text: section.title });
      const list = details.createEl("ul");
      section.items.forEach((text) => list.createEl("li", { text }));
      return { details, text: section.title + " " + section.items.join(" ") };
    });
    search.addEventListener("input", () => {
      const query = search.value.trim().toLocaleLowerCase();
      let count = 0;
      panels.forEach(({ details, text }, index) => {
        details.hidden = !!query && !text.toLocaleLowerCase().includes(query);
        details.open = !!query || index === 0;
        if (!details.hidden) count++;
      });
      empty.hidden = count > 0;
    });
    modal.contentEl.createEl("p", { cls: "setting-item-description", text: "QL Mind Map " + this.plugin.manifest.version });
    modal.open();
  }
};

// src/main.ts
var DEFAULTS = { theme: "auto", folder: "QL-MindMaps", autoOpen: true, files: {}, history: {} };
var MindMapPlugin = class extends import_obsidian5.Plugin {
  prefs = structuredClone(DEFAULTS);
  settingsQueue = Promise.resolve();
  opening = /* @__PURE__ */ new WeakMap();
  sourceLeaves = /* @__PURE__ */ new WeakSet();
  immersiveTimer;
  immersive;
  isImmersive(leaf) {
    return this.immersive?.owner === leaf;
  }
  toggleImmersive(leaf) {
    if (this.isImmersive(leaf)) {
      this.exitImmersive();
      return;
    }
    this.enterImmersive(leaf);
  }
  enterImmersive(leaf) {
    if (this.isImmersive(leaf) || this.app.workspace.getActiveViewOfType(MindMapView)?.leaf !== leaf) return;
    this.exitImmersive();
    const { leftSplit, rightSplit } = this.app.workspace;
    this.immersive = { owner: leaf, leftCollapsed: leftSplit.collapsed, rightCollapsed: rightSplit.collapsed };
    leftSplit.collapse();
    rightSplit.collapse();
    this.refreshImmersiveButtons();
  }
  exitImmersive(owner) {
    if (this.immersiveTimer !== void 0) {
      window.clearTimeout(this.immersiveTimer);
      this.immersiveTimer = void 0;
    }
    const state = this.immersive;
    if (!state || owner && owner !== state.owner) return;
    this.immersive = void 0;
    const { leftSplit, rightSplit } = this.app.workspace;
    state.leftCollapsed ? leftSplit.collapse() : leftSplit.expand();
    state.rightCollapsed ? rightSplit.collapse() : rightSplit.expand();
    this.refreshImmersiveButtons();
  }
  refreshImmersiveButtons() {
    this.app.workspace.getLeavesOfType(VIEW).forEach((leaf) => {
      if (!(leaf.view instanceof MindMapView)) return;
      const el = leaf.view.contentEl.querySelector(".qlm-immersive-toggle");
      const active = this.isImmersive(leaf);
      if (el) {
        el.setText(active ? "\u9000\u51FA\u5168\u5C4F" : "\u5168\u5C4F");
        el.toggleClass("is-active", active);
        el.setAttr("aria-pressed", String(active));
        el.setAttr("aria-label", active ? "\u9000\u51FA\u6C89\u6D78\u6A21\u5F0F\uFF0C\u6062\u590D\u8FB9\u680F" : "\u6C89\u6D78\u6A21\u5F0F\uFF0C\u9690\u85CF\u5DE6\u53F3\u8FB9\u680F");
      }
    });
  }
  async onload() {
    this.prefs = { ...structuredClone(DEFAULTS), ...await this.loadData() };
    this.registerView(VIEW, (leaf) => new MindMapView(leaf, this));
    this.registerObsidianProtocolHandler("ql-mindmap", async (params) => {
      if (params.vault && params.vault !== this.app.vault.getName()) return;
      const file = this.app.vault.getAbstractFileByPath(params.file || "");
      if (!(file instanceof import_obsidian5.TFile) || !isOwnMap(await this.app.vault.read(file))) return;
      const view = await this.openMap(file);
      if (params.node) view.focusNode(params.node);
    });
    this.addRibbonIcon("git-branch", "\u65B0\u5EFA\u5BFC\u56FE\uFF08QL Mind Map\uFF09", () => this.createMap().catch(reportError));
    this.addCommand({ id: "new-map", name: "\u65B0\u5EFA\u601D\u7EF4\u5BFC\u56FE", callback: () => this.createMap().catch(reportError) });
    this.addCommand({ id: "import-map", name: "\u4ECE\u5F53\u524D\u7B14\u8BB0 / 28 Notes \u5BFC\u5165\u526F\u672C", callback: () => {
      const file = this.app.workspace.getActiveFile();
      if (file?.extension === "md") this.importFile(file).catch(reportError);
      else new FilePicker(this.app, (f) => f.extension === "md", (f) => this.importFile(f)).open();
    } });
    this.addCommand({ id: "choose-import", name: "\u9009\u62E9 Markdown \u7B14\u8BB0\u5BFC\u5165\u526F\u672C", callback: () => new FilePicker(this.app, (f) => f.extension === "md", (f) => this.importFile(f)).open() });
    this.addCommand({ id: "open-map", name: "\u6253\u5F00\u5F53\u524D QL \u5BFC\u56FE", callback: async () => {
      const file = this.app.workspace.getActiveFile();
      if (!file) return;
      if (isOwnMap(await this.app.vault.read(file))) await this.openMap(file);
      else await this.importFile(file);
    } });
    this.addSettingTab(new MindMapSettings(this.app, this));
    this.registerEvent(this.app.workspace.on("file-menu", (menu, file) => {
      if (!(file instanceof import_obsidian5.TFile) || file.extension !== "md") return;
      menu.addItem((i) => i.setTitle("QL Mind Map\uFF1A\u5BFC\u5165\u526F\u672C").setIcon("git-branch").onClick(() => this.importFile(file).catch(reportError)));
    }));
    this.registerEvent(this.app.workspace.on("file-open", () => this.autoOpenMaps()));
    let lastActive = this.app.workspace.getActiveViewOfType(MindMapView)?.leaf ?? null;
    this.registerEvent(this.app.workspace.on("active-leaf-change", (leaf) => {
      if (this.immersive && leaf !== this.immersive.owner) this.exitImmersive();
      if (leaf && leaf !== lastActive) {
        if (this.immersiveTimer !== void 0) window.clearTimeout(this.immersiveTimer);
        this.immersiveTimer = window.setTimeout(() => {
          this.immersiveTimer = void 0;
          this.enterImmersive(leaf);
        }, 0);
      }
      lastActive = leaf;
      this.autoOpenMaps();
    }));
    this.app.workspace.onLayoutReady(() => {
      this.autoOpenMaps();
      const view = this.app.workspace.getActiveViewOfType(MindMapView);
      if (view) this.enterImmersive(view.leaf);
    });
    this.registerEvent(this.app.vault.on("rename", (file, oldPath) => {
      if (relocateMaps(this.prefs, oldPath, file.path, file instanceof import_obsidian5.TFolder)) {
        void this.persist().catch(reportError);
      }
    }));
    this.registerEvent(this.app.vault.on("delete", (file) => {
      if (archiveMap(this.prefs, file.path)) void this.persist().catch(reportError);
    }));
  }
  autoOpenMaps() {
    for (const leaf of [...this.app.workspace.getLeavesOfType("markdown"), ...this.app.workspace.getLeavesOfType(VIEW)]) {
      const file = leaf.view.file;
      if (!file || this.opening.get(leaf) === file) continue;
      this.opening.set(leaf, file);
      this.app.vault.cachedRead(file).then(async (text) => {
        if (this.opening.get(leaf) !== file || leaf.view.file !== file) return;
        const type = leaf.view.getViewType();
        if (type === VIEW && !isOwnMap(text)) {
          this.exitImmersive(leaf);
          await leaf.setViewState({ type: "markdown", state: { file: file.path } });
        } else if (type === "markdown" && this.prefs.autoOpen && !this.sourceLeaves.has(leaf) && isOwnMap(text)) {
          await leaf.setViewState({ type: VIEW, state: { file: file.path } });
        }
      }).catch(reportError).finally(() => {
        if (this.opening.get(leaf) === file) this.opening.delete(leaf);
      });
    }
  }
  onunload() {
    this.exitImmersive();
    this.app.workspace.getLeavesOfType(VIEW).forEach((leaf) => {
      const file = leaf.view.file;
      if (file) void leaf.setViewState({ type: "markdown", state: { file: file.path } });
    });
  }
  persistPending = false;
  persistFailed = false;
  whenPersisted() {
    return this.persistFailed ? this.persist() : this.settingsQueue;
  }
  persist() {
    if (this.persistPending) return this.settingsQueue;
    this.persistPending = true;
    this.settingsQueue = this.settingsQueue.catch(() => {
    }).then(async () => {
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
  async ensureFolder(folder) {
    if (!folder) return;
    const parts = (0, import_obsidian5.normalizePath)(folder).split("/");
    let path = "";
    for (const part of parts) {
      path = path ? path + "/" + part : part;
      if (!this.app.vault.getAbstractFileByPath(path)) await this.app.vault.createFolder(path);
    }
  }
  uniquePath(folder, basename, extension = "md") {
    const safe = basename.replace(/[\\/:*?"<>|#^\[\]]/g, "-").trim() || "\u672A\u547D\u540D\u5BFC\u56FE";
    let path = (0, import_obsidian5.normalizePath)(`${folder ? folder + "/" : ""}${safe}.${extension}`), i = 2;
    while (this.app.vault.getAbstractFileByPath(path)) path = (0, import_obsidian5.normalizePath)(`${folder ? folder + "/" : ""}${safe} ${i++}.${extension}`);
    return path;
  }
  async createMap() {
    await this.ensureFolder(this.prefs.folder);
    const file = await this.app.vault.create(this.uniquePath(this.prefs.folder, "\u672A\u547D\u540D\u5BFC\u56FE"), template(""));
    const view = await this.openMap(file);
    view.edit();
  }
  async importFile(file) {
    const original = await this.app.vault.read(file);
    const doc = importMarkdown(original, file.basename);
    const copy = await this.app.vault.create(this.uniquePath(file.parent?.path || "", file.basename + " - QL\u526F\u672C"), serialize(doc));
    await this.openMap(copy);
    new import_obsidian5.Notice("\u5DF2\u521B\u5EFA QL \u5BFC\u56FE\u526F\u672C\uFF1A" + copy.basename);
  }
  async openMap(file, leaf) {
    const target = leaf || this.app.workspace.getLeaf(false);
    this.sourceLeaves.delete(target);
    await target.setViewState({ type: VIEW, state: { file: file.path }, active: true });
    if ((0, import_obsidian5.requireApiVersion)("1.7.2")) {
      await this.app.workspace.revealLeaf(target);
    } else {
      this.app.workspace.setActiveLeaf(target, { focus: true });
    }
    if (!(target.view instanceof MindMapView)) throw new Error("\u5BFC\u56FE\u89C6\u56FE\u672A\u80FD\u52A0\u8F7D\u3002");
    this.enterImmersive(target);
    target.view.contentEl.focus({ preventScroll: true });
    return target.view;
  }
  refreshViews() {
    for (const leaf of this.app.workspace.getLeavesOfType(VIEW)) {
      if (leaf.view instanceof MindMapView) leaf.view.render();
    }
  }
  async snapshot(path, text, label) {
    if (addSnapshot(this.prefs, path, text, label)) await this.persist();
    else await this.whenPersisted();
  }
};
