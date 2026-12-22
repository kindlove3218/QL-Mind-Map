import { locate, MapDocument, MapNode, parse, serialize } from "./model";
import { taskProgress, syncChangedSummaries } from "./tasks";

export type TitleDraft = { id: string; text: string };

// A conflict can arrive after the next editor has opened. Retain that draft
// in both the exportable model and the recovery file, without touching disk here.
export function recoveryText(doc: MapDocument, latest: string, draft?: TitleDraft) {
  if (!draft) return latest;
  const node = locate(doc, draft.id)?.node;
  if (!node) return latest;
  node.text = draft.text;
  return serialize(doc);
}

// Document revisions live here. View-only changes (selection, geometry, theme)
// never enter undo history, and replacing a file invalidates both history stacks.
export class EditSession {
  private undoStack: string[] = [];
  private redoStack: string[] = [];
  private document: MapDocument;
  readonly nodes = new Map<string, MapNode>();
  readonly parents = new Map<string, string | null>();
  progress: ReturnType<typeof taskProgress>;

  constructor(text = '') {
    this.document = parse(text);
    this.progress = taskProgress(this.document);
    this.reindex();
  }
  get doc() { return this.document; }

  // IDs survive reloads and undo. Only the original object is a valid target
  // for a delayed action. A note editor must also preserve concurrent inserts.
  isCurrent(node: MapNode, detail?: readonly string[]) {
    return this.nodes.get(node.id) === node && (!detail ||
      (node.detail.length === detail.length && detail.every((line, i) => line === node.detail[i])));
  }

  private reindex() {
    this.nodes.clear();
    this.parents.clear();
    const index = (nodes: MapNode[], parent: string | null) => {
      for (const node of nodes) {
        this.nodes.set(node.id, node);
        this.parents.set(node.id, parent);
        index(node.children, node.id);
      }
    };
    index(this.doc.roots, null);
  }
  // Only call from change() when restoring a snapshot, or from undo/redo.
  replace(text: string) {
    this.document = parse(text);
    this.progress = taskProgress(this.document);
    this.reindex();
  }
  change(action: () => void): string | undefined {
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
  step(redo: boolean): string | undefined {
    const from = redo ? this.redoStack : this.undoStack;
    const to = redo ? this.undoStack : this.redoStack;
    const text = from.pop();
    if (text === undefined) return;
    to.push(serialize(this.doc));
    this.replace(text);
    return text;
  }
}
