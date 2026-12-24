# NovelGraph

[中文](#中文) · [English](#english)

---

## 中文

**NovelGraph** 是一个极简的无边界（无限画布）关系图工具，适合用来梳理小说人物关系，也可以用于其他需要展示实体之间关系的场景。它基于 Tauri 2 构建，是一款轻量的桌面应用。

### 界面截图

以小说《秦腔》的人物关系图为例：

![《秦腔》人物关系图全览（含缩略导航图）](docs/screenshots/overview.png)

*全图概览：无边界画布与缩略导航图*

![选中人物节点并打开属性面板](docs/screenshots/inspector.png)

*选中节点“夏天义”：高亮关联关系，右侧属性面板可编辑名称、副标题、分组、色标和描述*

![分组 / 阵营管理面板](docs/screenshots/factions.png)

*分组 / 阵营管理面板*

### 功能特点

- **无边界画布**：自由平移、缩放画布，支持适配全图。
- **节点**：新建人物或实体节点，编辑名称、副标题、描述和颜色（内置 16 种配色）；节点四周的 “+” 圆点可以快速延伸出新节点，或拖拽连接到已有节点。
- **连线（关系）**：支持无向、单向、双向箭头，实线或虚线，可添加关系标签和备注；可以拖动连线调整弯曲弧度（双击拉直），也可以拖动起点或终点改接到其他节点。
- **分组 / 阵营管理**：创建分组并设定配色，把节点归属到分组；修改分组名称或配色会同步更新该分组下的所有节点；可以在画布上高亮某个分组。
- **属性面板（Inspector）**：查看和编辑选中的节点或连线，支持多选后批量编辑、对齐与等距分布。
- **缩略导航图（Minimap）**：显示或隐藏缩略图，快速了解全图并定位。
- **右键菜单**：在空白处新建节点、全选、适配全图；对节点进行编辑、拉出连线、复制、删除；对连线编辑标签、切换箭头方向、切换曲线或直线、切换实线或虚线、删除。
- **辅助功能**：聚焦高亮关联关系、搜索定位节点、拖动节点时水平 / 垂直自动吸附对齐（按住 Alt 自由移动）、撤销 / 重做、浅色 / 深色主题。
- **图片导出**：导出高清 PNG 图片或 SVG 矢量图。
- **文件管理**：新建、打开 / 导入、保存、另存为图谱文件（`.json` / `.nrg`），支持最近打开列表、把文件拖入窗口打开，以及自动暂存草稿（启动时可以恢复上次未保存的内容）。

### 技术栈

- [Tauri 2](https://tauri.app/)（Rust 后端，负责文件读写、对话框、最近文件与自动暂存）
- [React 19](https://react.dev/) + [TypeScript](https://www.typescriptlang.org/)
- [Vite 6](https://vitejs.dev/)
- [lucide-react](https://lucide.dev/) 图标

### 环境要求

- [Node.js](https://nodejs.org/)（建议 18 或更高版本）与 npm
- [Rust](https://www.rust-lang.org/tools/install) 工具链
- Tauri 2 所需的系统依赖，参见 [Tauri 官方前置要求](https://tauri.app/start/prerequisites/)
- Tauri 命令行工具（项目未内置）：`cargo install tauri-cli --version "^2"`

### 本地开发

```bash
# 安装前端依赖
npm install

# 启动桌面应用（开发模式）
cargo tauri dev

# 仅启动前端（浏览器中预览，端口 1420）
npm run dev
```

### 构建

```bash
# 构建前端产物到 dist/
npm run build

# 构建桌面应用
cargo tauri build
```

> 注意：`src-tauri/tauri.conf.json` 中 `bundle.active` 为 `false`，因此 `cargo tauri build` 只会生成可执行文件，不会生成安装包。如需安装包，请将其改为 `true`。

### 项目结构

```
NovelGraph-src/
├── index.html
├── package.json
├── vite.config.ts
├── src/                  # 前端（React + TypeScript）
│   ├── App.tsx           # 主画布与交互逻辑
│   ├── bridge.ts         # 与 Tauri 后端的桥接（浏览器中回退到本地方式）
│   ├── exportImage.ts    # PNG / SVG 导出
│   ├── geometry.ts       # 几何计算
│   ├── types.ts          # 数据类型定义
│   ├── styles.css
│   └── components/       # 右键菜单、分组管理、属性面板、缩略图
└── src-tauri/            # 桌面端（Rust + Tauri）
    ├── Cargo.toml
    ├── tauri.conf.json
    └── src/main.rs
```

### 许可证

本项目基于 [MIT License](./LICENSE) 开源。

---

## English

**NovelGraph** is a minimalist, boundary-free (infinite canvas) relationship graph tool. It is designed for mapping character relationships in novels, and works for other use cases where relationships between entities need to be visualized. It is a lightweight desktop application built with Tauri 2.

### Screenshots

Using the character relationship graph of the novel *Qinqiang* (秦腔) as an example:

![Overview of the Qinqiang character relationship graph with the minimap](docs/screenshots/overview.png)

*Overview: the infinite canvas with the minimap*

![A character node selected with the inspector panel open](docs/screenshots/inspector.png)

*Node "夏天义" selected: related relationships are highlighted, and the inspector on the right edits the name, subtitle, group, color and description*

![Faction / group management panel](docs/screenshots/factions.png)

*The faction / group management panel*

### Features

- **Infinite canvas**: freely pan and zoom the canvas, and fit the whole graph into view.
- **Nodes**: create character or entity nodes and edit their name, subtitle, description and color (16 built-in colors). The “+” handles around a node let you quickly extend a new node or drag a connection to an existing one.
- **Edges (relationships)**: undirected, one-way or two-way arrows; solid or dashed lines; relationship labels and notes. Drag an edge to adjust its curvature (double-click to straighten), or drag its start or end to reconnect it to another node.
- **Faction / group management**: create groups with colors and assign nodes to them. Renaming a group or changing its color updates all of its member nodes, and a group can be highlighted on the canvas.
- **Inspector**: view and edit the selected node(s) or edge, including batch editing, alignment and even distribution for multi-selections.
- **Minimap**: show or hide a thumbnail overview for navigating the graph.
- **Right-click context menu**: create a node, select all or fit the graph from empty space; edit, start a connection from, duplicate or delete a node; edit an edge's label, switch its arrow direction, curve/straight line or solid/dashed style, or delete it.
- **Helpers**: highlight related nodes and edges, search and locate nodes, horizontal/vertical snapping while dragging nodes (hold Alt to move freely), undo/redo, and light/dark themes.
- **Image export**: export a high-resolution PNG image or an SVG vector graphic.
- **File management**: create, open/import, save and save-as graph files (`.json` / `.nrg`), with a recent files list, drag-and-drop file opening, and autosaved drafts (unsaved work from the last session can be restored on startup).

### Tech Stack

- [Tauri 2](https://tauri.app/) (Rust backend handling file I/O, dialogs, recent files and autosave)
- [React 19](https://react.dev/) + [TypeScript](https://www.typescriptlang.org/)
- [Vite 6](https://vitejs.dev/)
- [lucide-react](https://lucide.dev/) icons

### Prerequisites

- [Node.js](https://nodejs.org/) (18 or later recommended) and npm
- [Rust](https://www.rust-lang.org/tools/install) toolchain
- The system dependencies required by Tauri 2, see [Tauri prerequisites](https://tauri.app/start/prerequisites/)
- The Tauri CLI (not bundled with the project): `cargo install tauri-cli --version "^2"`

### Development

```bash
# Install frontend dependencies
npm install

# Run the desktop app in development mode
cargo tauri dev

# Run the frontend only (preview in a browser on port 1420)
npm run dev
```

### Build

```bash
# Build the frontend into dist/
npm run build

# Build the desktop app
cargo tauri build
```

> Note: `bundle.active` is set to `false` in `src-tauri/tauri.conf.json`, so `cargo tauri build` produces only the executable and no installer. Set it to `true` if you need installers.

### Project Structure

```
NovelGraph-src/
├── index.html
├── package.json
├── vite.config.ts
├── src/                  # Frontend (React + TypeScript)
│   ├── App.tsx           # Main canvas and interactions
│   ├── bridge.ts         # Bridge to the Tauri backend (falls back locally in a browser)
│   ├── exportImage.ts    # PNG / SVG export
│   ├── geometry.ts       # Geometry helpers
│   ├── types.ts          # Data type definitions
│   ├── styles.css
│   └── components/       # Context menu, faction manager, inspector, minimap
└── src-tauri/            # Desktop shell (Rust + Tauri)
    ├── Cargo.toml
    ├── tauri.conf.json
    └── src/main.rs
```

### License

This project is licensed under the [MIT License](./LICENSE).
