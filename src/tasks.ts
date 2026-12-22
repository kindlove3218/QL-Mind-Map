import { MapDocument, MapNode } from './model';
export type TaskProgress = { done: number; total: number };
// A task with task descendants summarizes them instead of being counted twice.
export function taskProgress(doc: MapDocument) {
  const result = new Map<string, TaskProgress>();
  const walk = (n: MapNode): TaskProgress => {
    const child = n.children.map(walk).reduce((a, b) => ({done:a.done+b.done,total:a.total+b.total}), {done:0,total:0});
    const progress = child.total ? child : {done:n.task === true ? 1 : 0,total:n.task === undefined ? 0 : 1};
    result.set(n.id, progress); return progress;
  };
  doc.roots.forEach(walk); return result;
}

export type TaskAction = 'convert' | 'remove' | 'done' | 'open';
// Completion of a summary task applies to its existing task descendants.
// Conversion/removal only affects the selected nodes, never their children.
export function applyTaskAction(doc: MapDocument, ids: Set<string>, action: TaskAction) {
  const converted: MapNode[] = [];
  const visit = (n: MapNode, inherited = false) => {
    const selected = ids.has(n.id);
    const completion = action === 'done' || action === 'open';
    const apply = selected || (completion && inherited);
    if (apply) {
      if (action === 'convert' && n.task === undefined) {
        n.task = false;
        if (n.children.length) converted.push(n);
      }
      else if (action === 'remove') delete n.task;
      else if (completion && n.task !== undefined) n.task = action === 'done';
    }
    n.children.forEach(c => visit(c, completion && (inherited || (selected && n.task !== undefined))));
  };
  doc.roots.forEach(n => visit(n));
  // A new summary can have the same counts as the ordinary branch it replaces.
  // Evaluate after the batch so newly converted children count too.
  if (converted.length) {
    const progress = taskProgress(doc);
    for (const n of converted) {
      const p = progress.get(n.id)!;
      n.task = p.done === p.total;
    }
  }
}

// Only update summaries affected by this edit. A title-only edit should not
// silently migrate unrelated legacy Markdown checkboxes.
export function syncChangedSummaries(doc: MapDocument, before: ReadonlyMap<string, TaskProgress>) {
  const after = taskProgress(doc);
  const visit = (n: MapNode) => {
    if (n.task !== undefined && n.children.some(c => after.get(c.id)?.total)) {
      const p = after.get(n.id)!, prev = before.get(n.id);
      if (!prev || p.done !== prev.done || p.total !== prev.total) n.task = p.done === p.total;
    }
    n.children.forEach(visit);
  };
  doc.roots.forEach(visit);
  return after;
}
