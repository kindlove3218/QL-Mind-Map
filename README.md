# QL Mind Map

[中文使用指南](README.zh-CN.md)

Turn an outline into a mind map, move branches around, and track tasks without leaving your vault. Maps are local Markdown notes. You can switch between the canvas, an outline, and the Markdown source.

QL Mind Map supports **Obsidian desktop 1.5.7 or later**. The interface and built-in help are in Simplified Chinese. The instructions below include the labels you will see in the app.

## Installation

In **Settings → Community plugins**, select **Browse**, search for **QL Mind Map**, then select **Install** and **Enable**. To update an existing installation, choose **Check for updates** in Community plugins and update QL Mind Map.

### Manual installation

1. Open [GitHub Releases](https://github.com/kindlove3218/QL-Mind-Map/releases) and select a release. Under **Assets**, get `main.js`, `manifest.json`, and `styles.css` from the same release.
2. In your vault, create the folder `.obsidian/plugins/ql-mindmap/`. If you use a custom configuration folder, substitute it for `.obsidian`.
3. Place all three files directly inside `ql-mindmap/`. When updating, replace just these files and keep your existing `data.json`.
4. Restart Obsidian. Go to **Settings → Community plugins**, allow community plugins if prompted, and enable **QL Mind Map**.

If the plugin is missing from the list, check that the path ends in `ql-mindmap/manifest.json` with no extra folder in between.

## Usage

### Create your first map

1. Open the command palette with **Cmd+P** on macOS or **Ctrl+P** on Windows and Linux. Search for **QL Mind Map** and choose **新建思维导图** (New mind map). You can also click the branch icon in the ribbon.
2. Type **Trip** in the first node and press **Enter** to save it.
3. Press **Tab** to add a child. Type **Flights** and press **Enter** to finish editing. Press **Enter** again to add a sibling, then type **Hotel** and press **Enter**.
4. Choose **••• → 重命名导图** to rename the file. The map saves automatically in `QL-MindMaps/` by default. Change the folder under **Settings → QL Mind Map → 默认保存文件夹**.

Opening a map hides the sidebars. Click **退出全屏** or switch to a regular note to restore them. For searchable help, choose **••• → 操作说明**.

### Edit and navigate

| Action | How |
| --- | --- |
| Edit a title | Double-click a node or press **F2**. **Shift+Enter** inserts a line break. **Enter** or **Tab** finishes editing. **Esc** cancels. |
| Add a branch | With a node selected and its editor closed, **Tab** adds a child and **Enter** adds a sibling. |
| Move or resize | Drag a node onto another node to make it a child. Click **自动布局** to switch to free movement. Drag a side edge to resize, or double-click it to reset the width. |
| Pan or zoom | Hold **Space** and drag to pan. Use **Cmd/Ctrl** and the scroll wheel to zoom. Double-click empty space to fit the map. |
| Track progress | Right-click a node and choose **转为待办** to make it a task. Use the toolbar to filter by status or color. |
| Connect branches | Select **关系线** on the node toolbar, then click a target node. Drag the midpoint to bend the line. |
| Find a branch | Search by title or note text. Use **专注** to dim other branches or **大纲** to switch to the outline. |
| Undo or redo | Press **Cmd/Ctrl+Z** to undo a content edit and **Cmd/Ctrl+Shift+Z** to redo. Manual positions and widths are stored separately. |

Filtering and folding remove hidden nodes from the current selection. If you delete a visible branch with hidden children, check the count in the confirmation dialog. Adding a child or sibling while filtering clears the filters so you can name the new node. Click **← 返回** to return to the filtered view.

Duplicating a branch copies relations with both endpoints in that branch. When you check off a child task, the corresponding summary task in Markdown follows its children.

### Import and export

- Run **选择 Markdown 笔记导入副本** to import a note. The plugin creates a copy beside the original. Nested lists become branches. If the note starts with prose, its body is kept in the root node's details.
- Notes with `ql-mindmap: true` in the frontmatter open as maps by default. Choose **••• → 打开 Markdown 源文件** to open the source in a separate tab. Preserve the HTML comments that store node IDs and relations when editing by hand.
- Choose **••• → 导出 Markdown 副本** for an editable copy. Include the referenced attachments when sharing. **导出 SVG（当前可见导图）** exports visible titles and tree edges only. Images, task controls, and cross-branch relations are omitted.

## Data and recovery

The plugin works locally and requires no account. Images imported from your computer go into `QL-MindMaps/附件/`. The **复制 AI 定位信息** command copies the file path and node information to your clipboard. You decide whether to share it.

The plugin keeps up to 30 snapshots per map in its `data.json`, along with settings and view state. Keep this file private because snapshots contain note text. A snapshot is taken before the first edit in each session. Use **••• → 保存历史快照** to save one manually and **查看 / 恢复历史** to review or restore it.

If another editor changes the file during a save, the plugin preserves the external version and tries to save your edits in a recovery copy. Use **打开恢复副本** to inspect it. If the copy cannot be created, export a Markdown copy before closing the map.

If the map reloads while you edit a note or relation label, the dialog keeps your draft open. Copy it before closing the dialog, then reopen the latest version and merge your changes. If an image finishes saving after its target has changed, you can insert the saved file from `QL-MindMaps/附件/`.

When the plugin sees a map being deleted, it keeps that map's view settings and existing snapshots separately. A new map at the same path starts with its own history. Open **Settings → QL Mind Map → 管理记录** to preview a snapshot, save it as a new map or permanently remove the archived record. These records stay in the private plugin data. Only saved snapshots are recoverable. Keep separate backups of your notes and attachments.

## Local checks

With the development dependencies available, run `npm run check`, `npm test` and `npm run build`. For desktop testing, use a disposable vault with sample notes. Check that an edit survives reopening the map and that editing the same map in two views preserves both versions on conflict.
