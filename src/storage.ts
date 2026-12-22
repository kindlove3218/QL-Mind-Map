import type { Marker, TaskFilter } from './filters';

export type Snapshot = { time: number; label: string; text: string };
export type ViewState = {
  zoom: number;
  pan: { x: number; y: number };
  collapsed: string[];
  query: string;
  outline: boolean;
  taskFilter: TaskFilter;
  markerFilter: Marker | '';
  foldOffsets: Record<string, number>;
};
export type FilePrefs = {
  viewport?: ViewState;
  foldOffsets?: Record<string, number>;
  widths?: Record<string, number>;
  freeLayout?: boolean;
  positions?: Record<string, { x: number; y: number }>;
  collapsed?: string[];
  focus?: string;
  bookmarks?: { id: string; label: string }[];
};
export interface Preferences {
  archived?: ArchivedMap[];
  nodeTools?: string;
  taskProgressBar?: boolean;
  smoothMotion?: boolean;
  palette?: string;
  lineMode?: string;
  lineColor?: string;
  lineWidth?: number;
  lineShape?: string;
  linePattern?: string;
  background?: string;
  surface?: string;
  ink?: string;
  fontSize?: number;
  theme: string;
  folder: string;
  autoOpen: boolean;
  files: Record<string, FilePrefs>;
  history: Record<string, Snapshot[]>;
}
export type ArchivedMap = {
  path: string;
  removedAt: number;
  prefs?: FilePrefs;
  snapshots: Snapshot[];
};

export function archiveMap(prefs: Preferences, path: string) {
  const settings = prefs.files[path], snapshots = prefs.history[path];
  if (!settings && !snapshots) return false;
  (prefs.archived ||= []).push({ path, removedAt: Date.now(), prefs: settings, snapshots: snapshots || [] });
  delete prefs.files[path];
  delete prefs.history[path];
  return true;
}

export function relocateMaps(prefs: Preferences, oldPath: string, next: string, folder: boolean) {
  if (oldPath === next) return false;
  const paths = folder
    ? [...new Set([...Object.keys(prefs.files), ...Object.keys(prefs.history)])].filter(p => p.startsWith(oldPath + '/'))
    : [oldPath];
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

export function addSnapshot(prefs: Preferences, path: string, text: string, label: string) {
  const list = prefs.history[path] ||= [];
  if (list.at(-1)?.text === text) return false;
  list.push({ time: Date.now(), text, label });
  if (list.length > 30) list.splice(0, list.length - 30);
  return true;
}
