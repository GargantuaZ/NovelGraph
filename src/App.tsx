import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  BoxSelect,
  Check,
  ChevronDown,
  Download,
  Eye,
  EyeOff,
  FilePlus2,
  FolderOpen,
  Hand,
  HelpCircle,
  Image,
  Map as MapIcon,
  Maximize2,
  Minus,
  Moon,
  Plus,
  Redo2,
  Save,
  Search,
  Sun,
  Tags,
  Undo2,
  X,
} from 'lucide-react';
import {
  clearAutosave,
  exportBinaryDialog,
  forceDestroyWindow,
  getRecentFiles,
  getStartupFile,
  loadAutosave,
  openFileDialog,
  readFileByPath,
  removeRecentFile,
  saveAutosave,
  saveFileDialog,
  saveFileToPath,
  setWindowTitle,
  subscribeCloseRequested,
  subscribeFileDrop,
} from './bridge';
import { ContextMenu, ContextMenuState } from './components/ContextMenu';
import { FactionManager } from './components/FactionManager';
import { AlignMode, Inspector } from './components/Inspector';
import { Minimap } from './components/Minimap';
import { buildExportSvg, renderSvgToPngBase64, utf8ToBase64 } from './exportImage';
import {
  AlignmentGuide,
  computeAlignmentSnap,
  ComputedEdge,
  computeEdgesGeometry,
  computeGraphBounds,
  getNodeSize,
  Point,
  rectBoundaryPoint,
} from './geometry';
import {
  createEmptyDocument,
  createId,
  EdgeDirection,
  FactionItem,
  GraphDocument,
  GraphEdge,
  GraphNode,
  NODE_PALETTE,
  NodeColorKey,
  normalizeDocument,
  RecentFile,
  ThemeMode,
  Viewport,
} from './types';

interface HistorySnapshot {
  factions: FactionItem[];
  nodes: GraphNode[];
  edges: GraphEdge[];
}

interface PendingConnect {
  sourceId: string;
  cursorWorld: Point;
  hoverTargetId: string | null;
}

interface RetargetEdgeState {
  edgeId: string;
  end: 'source' | 'target';
  anchorNodeId: string; // the fixed node on the other end
  cursorWorld: Point;
  hoverNodeId: string | null;
}

interface InlineEdgePrompt {
  edgeId: string;
  screenX: number;
  screenY: number;
  label: string;
  direction: EdgeDirection;
}

interface MarqueeRect {
  startX: number;
  startY: number;
  currX: number;
  currY: number;
}

type PendingAction =
  | { kind: 'new' }
  | { kind: 'open' }
  | { kind: 'openPath'; path: string }
  | { kind: 'close' };

const MIN_ZOOM = 0.18;
const MAX_ZOOM = 2.8;
const MAX_HISTORY = 60;

function cloneSnapshot(
  factions: FactionItem[],
  nodes: GraphNode[],
  edges: GraphEdge[]
): HistorySnapshot {
  return {
    factions: factions.map((f) => ({ ...f })),
    nodes: nodes.map((n) => ({ ...n })),
    edges: edges.map((e) => ({ ...e })),
  };
}

function stripExt(name: string): string {
  return name.replace(/\.(json|nrg)$/i, '');
}

export default function App() {
  const [theme, setTheme] = useState<ThemeMode>(() => {
    const saved = localStorage.getItem('novelgraph_theme');
    return saved === 'dark' ? 'dark' : 'light';
  });

  // Document state
  const [title, setTitle] = useState('未命名图谱');
  const [filePath, setFilePath] = useState<string | null>(null);
  const [factions, setFactions] = useState<FactionItem[]>([]);
  const [nodes, setNodes] = useState<GraphNode[]>([]);
  const [edges, setEdges] = useState<GraphEdge[]>([]);
  const [isDirty, setIsDirty] = useState(false);

  // Viewport: world (0,0) starts centered on screen
  const [viewport, setViewport] = useState<Viewport>(() => ({
    x: window.innerWidth / 2,
    y: window.innerHeight / 2,
    zoom: 1,
  }));

  // Interaction state
  const [toolMode, setToolMode] = useState<'pan' | 'select' | 'connect'>('pan');
  const [spacePressed, setSpacePressed] = useState(false);
  const [isPanning, setIsPanning] = useState(false);
  const [selectedNodeIds, setSelectedNodeIds] = useState<string[]>([]);
  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null);
  const [focusHighlight, setFocusHighlight] = useState(true);
  const [focusedFactionName, setFocusedFactionName] = useState<string | null>(null);
  const [draggingNodeIds, setDraggingNodeIds] = useState<Set<string>>(new Set());
  const [alignmentGuides, setAlignmentGuides] = useState<AlignmentGuide[]>([]);
  const [pendingConnect, setPendingConnect] = useState<PendingConnect | null>(null);
  const [retargetEdge, setRetargetEdge] = useState<RetargetEdgeState | null>(null);
  const [inlineEdgePrompt, setInlineEdgePrompt] = useState<InlineEdgePrompt | null>(null);
  const [marquee, setMarquee] = useState<MarqueeRect | null>(null);
  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);
  const [showMinimap, setShowMinimap] = useState<boolean>(() => {
    return localStorage.getItem('novelgraph_minimap') === '1';
  });
  const [autoFocusNameToken, setAutoFocusNameToken] = useState(0);

  // Menus & overlays
  const [fileMenuOpen, setFileMenuOpen] = useState(false);
  const [factionManagerOpen, setFactionManagerOpen] = useState(false);
  const [recentFiles, setRecentFiles] = useState<RecentFile[]>([]);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchIndex, setSearchIndex] = useState(0);
  const [helpOpen, setHelpOpen] = useState(false);
  const [pendingAction, setPendingAction] = useState<PendingAction | null>(null);
  const [recoveryDoc, setRecoveryDoc] = useState<GraphDocument | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // History
  const [undoStack, setUndoStack] = useState<HistorySnapshot[]>([]);
  const [redoStack, setRedoStack] = useState<HistorySnapshot[]>([]);

  // Refs for latest state inside event listeners
  const stageRef = useRef<HTMLDivElement>(null);
  const factionsRef = useRef(factions);
  const nodesRef = useRef(nodes);
  const edgesRef = useRef(edges);
  const viewportRef = useRef(viewport);
  const titleRef = useRef(title);
  const filePathRef = useRef(filePath);
  const isDirtyRef = useRef(isDirty);
  const selectedNodeIdsRef = useRef(selectedNodeIds);
  const selectedEdgeIdRef = useRef(selectedEdgeId);
  const pendingConnectRef = useRef(pendingConnect);
  const toastTimerRef = useRef<number | null>(null);
  const lastCoalescedUndoRef = useRef<{ key: string; ts: number }>({ key: '', ts: 0 });
  const searchInputRef = useRef<HTMLInputElement>(null);
  const inlineEdgeInputRef = useRef<HTMLInputElement>(null);

  factionsRef.current = factions;
  nodesRef.current = nodes;
  edgesRef.current = edges;
  viewportRef.current = viewport;
  titleRef.current = title;
  filePathRef.current = filePath;
  isDirtyRef.current = isDirty;
  selectedNodeIdsRef.current = selectedNodeIds;
  selectedEdgeIdRef.current = selectedEdgeId;
  pendingConnectRef.current = pendingConnect;

  // Apply theme & minimap preference
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('novelgraph_theme', theme);
  }, [theme]);

  useEffect(() => {
    localStorage.setItem('novelgraph_minimap', showMinimap ? '1' : '0');
  }, [showMinimap]);

  // Sync window title
  useEffect(() => {
    const label = title.trim() || '未命名图谱';
    const mark = isDirty ? ' *' : '';
    void setWindowTitle(`${label}${mark} — NovelGraph`);
  }, [title, isDirty]);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2200);
  }, []);

  const pushUndo = useCallback(() => {
    const snap = cloneSnapshot(factionsRef.current, nodesRef.current, edgesRef.current);
    setUndoStack((prev) => [...prev.slice(-(MAX_HISTORY - 1)), snap]);
    setRedoStack([]);
  }, []);

  const pushCoalescedUndo = useCallback(
    (key: string, windowMs = 1100) => {
      const now = Date.now();
      if (
        lastCoalescedUndoRef.current.key !== key ||
        now - lastCoalescedUndoRef.current.ts > windowMs
      ) {
        pushUndo();
      }
      lastCoalescedUndoRef.current = { key, ts: now };
    },
    [pushUndo]
  );

  const handleUndo = useCallback(() => {
    setUndoStack((prev) => {
      if (prev.length === 0) return prev;
      const last = prev[prev.length - 1];
      const current = cloneSnapshot(factionsRef.current, nodesRef.current, edgesRef.current);
      setRedoStack((r) => [...r.slice(-(MAX_HISTORY - 1)), current]);
      setFactions(last.factions);
      setNodes(last.nodes);
      setEdges(last.edges);
      setIsDirty(true);
      setSelectedNodeIds([]);
      setSelectedEdgeId(null);
      return prev.slice(0, -1);
    });
  }, []);

  const handleRedo = useCallback(() => {
    setRedoStack((prev) => {
      if (prev.length === 0) return prev;
      const next = prev[prev.length - 1];
      const current = cloneSnapshot(factionsRef.current, nodesRef.current, edgesRef.current);
      setUndoStack((u) => [...u.slice(-(MAX_HISTORY - 1)), current]);
      setFactions(next.factions);
      setNodes(next.nodes);
      setEdges(next.edges);
      setIsDirty(true);
      setSelectedNodeIds([]);
      setSelectedEdgeId(null);
      return prev.slice(0, -1);
    });
  }, []);

  const screenToWorld = useCallback((clientX: number, clientY: number): Point => {
    const vp = viewportRef.current;
    return {
      x: (clientX - vp.x) / vp.zoom,
      y: (clientY - vp.y) / vp.zoom,
    };
  }, []);

  const worldToScreen = useCallback((wx: number, wy: number): Point => {
    const vp = viewportRef.current;
    return {
      x: wx * vp.zoom + vp.x,
      y: wy * vp.zoom + vp.y,
    };
  }, []);

  const fitView = useCallback((targetNodes?: GraphNode[]) => {
    const list = targetNodes ?? nodesRef.current;
    const w = window.innerWidth;
    const h = window.innerHeight;
    if (list.length === 0) {
      setViewport({ x: w / 2, y: h / 2, zoom: 1 });
      return;
    }
    const b = computeGraphBounds(list);
    const pad = 110;
    const scaleX = (w - pad * 2) / Math.max(b.width, 1);
    const scaleY = (h - pad * 2) / Math.max(b.height, 1);
    const zoom = Math.max(MIN_ZOOM, Math.min(1.2, Math.min(scaleX, scaleY)));
    const cx = (b.minX + b.maxX) / 2;
    const cy = (b.minY + b.maxY) / 2;
    setViewport({
      x: w / 2 - cx * zoom,
      y: h / 2 - cy * zoom,
      zoom,
    });
  }, []);

  const serializeCurrentDoc = useCallback((overrideTitle?: string): string => {
    const doc: GraphDocument = {
      version: 1,
      app: 'NovelGraph',
      title: (overrideTitle ?? titleRef.current).trim() || '未命名图谱',
      updatedAt: new Date().toISOString(),
      viewport: viewportRef.current,
      factions: factionsRef.current,
      nodes: nodesRef.current,
      edges: edgesRef.current,
    };
    return JSON.stringify(doc, null, 2);
  }, []);

  const applyLoadedDoc = useCallback(
    (doc: GraphDocument, path: string | null, markDirty = false) => {
      setTitle(doc.title);
      setFilePath(path);
      setFactions(doc.factions ?? []);
      setNodes(doc.nodes);
      setEdges(doc.edges);
      setIsDirty(markDirty);
      setSelectedNodeIds([]);
      setSelectedEdgeId(null);
      setFocusedFactionName(null);
      setInlineEdgePrompt(null);
      setContextMenu(null);
      setPendingConnect(null);
      setUndoStack([]);
      setRedoStack([]);
      if (doc.viewport) {
        setViewport(doc.viewport);
      } else {
        fitView(doc.nodes);
      }
    },
    [fitView]
  );

  const refreshRecent = useCallback(async () => {
    const list = await getRecentFiles();
    setRecentFiles(list);
  }, []);

  // File operations
  const doSave = useCallback(async (): Promise<boolean> => {
    try {
      if (filePathRef.current) {
        const content = serializeCurrentDoc();
        await saveFileToPath(filePathRef.current, content);
        setIsDirty(false);
        void clearAutosave();
        void refreshRecent();
        showToast('已保存');
        return true;
      } else {
        const content = serializeCurrentDoc();
        const res = await saveFileDialog(titleRef.current || '未命名图谱', content);
        if (!res) return false;
        const resolvedTitle =
          !titleRef.current.trim() || titleRef.current === '未命名图谱'
            ? stripExt(res.name)
            : titleRef.current;
        setFilePath(res.path || null);
        if (resolvedTitle !== titleRef.current) {
          setTitle(resolvedTitle);
          if (res.path) {
            await saveFileToPath(res.path, serializeCurrentDoc(resolvedTitle));
          }
        }
        setIsDirty(false);
        void clearAutosave();
        void refreshRecent();
        showToast(`已保存：${res.name}`);
        return true;
      }
    } catch (err) {
      showToast(String(err));
      return false;
    }
  }, [refreshRecent, serializeCurrentDoc, showToast]);

  const doSaveAs = useCallback(async (): Promise<boolean> => {
    try {
      const content = serializeCurrentDoc();
      const res = await saveFileDialog(titleRef.current || '未命名图谱', content);
      if (!res) return false;
      const nextTitle = stripExt(res.name);
      setFilePath(res.path || null);
      setTitle(nextTitle);
      if (res.path && nextTitle !== titleRef.current) {
        await saveFileToPath(res.path, serializeCurrentDoc(nextTitle));
      }
      setIsDirty(false);
      void clearAutosave();
      void refreshRecent();
      showToast(`已另存为：${res.name}`);
      return true;
    } catch (err) {
      showToast(String(err));
      return false;
    }
  }, [refreshRecent, serializeCurrentDoc, showToast]);

  const openPathDirect = useCallback(
    async (path: string) => {
      try {
        const payload = await readFileByPath(path);
        const parsed = JSON.parse(payload.content);
        const fileTitle = stripExt(payload.name);
        const doc = normalizeDocument(parsed, fileTitle);
        // Always echo the opened filename in the title bar
        applyLoadedDoc({ ...doc, title: fileTitle || doc.title }, payload.path, false);
        void clearAutosave();
        void refreshRecent();
        showToast(`已打开：${payload.name}`);
      } catch (err) {
        showToast(`打开失败：${err instanceof Error ? err.message : String(err)}`);
      }
    },
    [applyLoadedDoc, refreshRecent, showToast]
  );

  const openViaDialog = useCallback(async () => {
    try {
      const payload = await openFileDialog();
      if (!payload) return;
      const parsed = JSON.parse(payload.content);
      const fileTitle = stripExt(payload.name);
      const doc = normalizeDocument(parsed, fileTitle);
      // Always echo the opened filename in the title bar
      applyLoadedDoc({ ...doc, title: fileTitle || doc.title }, payload.path || null, false);
      void clearAutosave();
      void refreshRecent();
      showToast(`已打开：${payload.name}`);
    } catch (err) {
      showToast(`导入失败：${err instanceof Error ? err.message : String(err)}`);
    }
  }, [applyLoadedDoc, refreshRecent, showToast]);

  const executeAction = useCallback(
    async (action: PendingAction) => {
      if (action.kind === 'new') {
        applyLoadedDoc(createEmptyDocument('未命名图谱'), null, false);
        void clearAutosave();
        showToast('已新建空白图谱');
      } else if (action.kind === 'open') {
        await openViaDialog();
      } else if (action.kind === 'openPath') {
        await openPathDirect(action.path);
      } else if (action.kind === 'close') {
        await forceDestroyWindow();
      }
    },
    [applyLoadedDoc, openPathDirect, openViaDialog, showToast]
  );

  const requestActionWithDirtyGuard = useCallback(
    (action: PendingAction) => {
      setFileMenuOpen(false);
      if (isDirtyRef.current && (nodesRef.current.length > 0 || edgesRef.current.length > 0)) {
        setPendingAction(action);
      } else {
        void executeAction(action);
      }
    },
    [executeAction]
  );

  // Export PNG / SVG
  const handleExportSvg = useCallback(async () => {
    setFileMenuOpen(false);
    if (nodesRef.current.length === 0) {
      showToast('画布为空，暂无法导出');
      return;
    }
    try {
      const { svg } = buildExportSvg(titleRef.current, nodesRef.current, edgesRef.current, theme);
      const b64 = utf8ToBase64(svg);
      const saved = await exportBinaryDialog(
        `${titleRef.current || '关系图谱'}.svg`,
        'SVG 矢量图',
        'svg',
        b64
      );
      if (saved) showToast('已导出 SVG 矢量图');
    } catch (err) {
      showToast(`导出失败：${String(err)}`);
    }
  }, [showToast, theme]);

  const handleExportPng = useCallback(async () => {
    setFileMenuOpen(false);
    if (nodesRef.current.length === 0) {
      showToast('画布为空，暂无法导出');
      return;
    }
    try {
      const { svg, width, height } = buildExportSvg(
        titleRef.current,
        nodesRef.current,
        edgesRef.current,
        theme
      );
      const b64 = await renderSvgToPngBase64(svg, width, height, 2);
      const saved = await exportBinaryDialog(
        `${titleRef.current || '关系图谱'}.png`,
        'PNG 高清图片',
        'png',
        b64
      );
      if (saved) showToast('已导出高清 PNG 图片');
    } catch (err) {
      showToast(`导出失败：${String(err)}`);
    }
  }, [showToast, theme]);

  // Startup bootstrap: CLI file > Autosave recovery check > Empty canvas
  useEffect(() => {
    let active = true;
    (async () => {
      await refreshRecent();
      const startup = await getStartupFile();
      if (!active) return;
      if (startup) {
        await openPathDirect(startup);
        return;
      }
      const draftRaw = await loadAutosave();
      if (!active || !draftRaw) return;
      try {
        const doc = normalizeDocument(JSON.parse(draftRaw), '未保存草稿');
        if (doc.nodes.length > 0) {
          setRecoveryDoc(doc);
        }
      } catch {
        // ignore invalid draft
      }
    })();
    return () => {
      active = false;
    };
  }, [openPathDirect, refreshRecent]);

  // Drag & drop local file into window
  useEffect(() => {
    let unlisten = () => {};
    void subscribeFileDrop((droppedPath) => {
      if (/\.(json|nrg)$/i.test(droppedPath)) {
        requestActionWithDirtyGuard({ kind: 'openPath', path: droppedPath });
      } else {
        showToast('请拖入 .json 或 .nrg 图谱文件');
      }
    }).then((fn) => {
      unlisten = fn;
    });
    return () => unlisten();
  }, [requestActionWithDirtyGuard, showToast]);

  // Window close guard
  useEffect(() => {
    let unlisten = () => {};
    void subscribeCloseRequested(async () => {
      if (isDirtyRef.current && (nodesRef.current.length > 0 || edgesRef.current.length > 0)) {
        setPendingAction({ kind: 'close' });
        return false;
      }
      return true;
    }).then((fn) => {
      unlisten = fn;
    });
    return () => unlisten();
  }, []);

  // Debounced autosave while dirty
  useEffect(() => {
    if (!isDirty) return;
    const timer = window.setTimeout(() => {
      void saveAutosave(serializeCurrentDoc());
    }, 1500);
    return () => window.clearTimeout(timer);
  }, [isDirty, factions, nodes, edges, title, serializeCurrentDoc]);

  // Faction CRUD (cascades to member nodes)
  const handleAddFaction = useCallback(
    (name: string, color: NodeColorKey): boolean => {
      const trimmed = name.trim();
      if (!trimmed) return false;
      if (factionsRef.current.some((f) => f.name === trimmed)) {
        showToast(`分组「${trimmed}」已存在`);
        return false;
      }
      pushUndo();
      setFactions((prev) => [...prev, { id: createId('fac'), name: trimmed, color }]);
      setIsDirty(true);
      showToast(`已添加分组：${trimmed}`);
      return true;
    },
    [pushUndo, showToast]
  );

  const handleRenameFaction = useCallback(
    (id: string, nextName: string) => {
      const trimmed = nextName.trim();
      if (!trimmed) return;
      const target = factionsRef.current.find((f) => f.id === id);
      if (!target || target.name === trimmed) return;
      if (factionsRef.current.some((f) => f.id !== id && f.name === trimmed)) {
        showToast(`分组「${trimmed}」已存在`);
        return;
      }
      pushUndo();
      const oldName = target.name;
      setFactions((prev) => prev.map((f) => (f.id === id ? { ...f, name: trimmed } : f)));
      setNodes((prev) =>
        prev.map((n) => (n.group.trim() === oldName ? { ...n, group: trimmed } : n))
      );
      setFocusedFactionName((cur) => (cur === oldName ? trimmed : cur));
      setIsDirty(true);
    },
    [pushUndo, showToast]
  );

  const handleChangeFactionColor = useCallback(
    (id: string, color: NodeColorKey) => {
      const target = factionsRef.current.find((f) => f.id === id);
      if (!target || target.color === color) return;
      pushUndo();
      setFactions((prev) => prev.map((f) => (f.id === id ? { ...f, color } : f)));
      setNodes((prev) =>
        prev.map((n) => (n.group.trim() === target.name ? { ...n, color } : n))
      );
      setIsDirty(true);
    },
    [pushUndo]
  );

  const handleDeleteFaction = useCallback(
    (id: string) => {
      const target = factionsRef.current.find((f) => f.id === id);
      if (!target) return;
      pushUndo();
      setFactions((prev) => prev.filter((f) => f.id !== id));
      setNodes((prev) =>
        prev.map((n) => (n.group.trim() === target.name ? { ...n, group: '' } : n))
      );
      setFocusedFactionName((cur) => (cur === target.name ? null : cur));
      setIsDirty(true);
      showToast(`已移除分组「${target.name}」（节点已保留）`);
    },
    [pushUndo, showToast]
  );

  // CRUD for Nodes & Edges
  const createNodeAt = useCallback(
    (wx: number, wy: number) => {
      pushUndo();
      const newNode: GraphNode = {
        id: createId('node'),
        name: '新节点',
        subtitle: '',
        group: '',
        description: '',
        color: 'neutral',
        x: Math.round(wx),
        y: Math.round(wy),
      };
      setNodes((prev) => [...prev, newNode]);
      setSelectedNodeIds([newNode.id]);
      setSelectedEdgeId(null);
      setIsDirty(true);
      setAutoFocusNameToken((t) => t + 1);
    },
    [pushUndo]
  );

  const duplicateNodes = useCallback(
    (ids: string[]) => {
      if (ids.length === 0) return;
      const idSet = new Set(ids);
      const srcNodes = nodesRef.current.filter((n) => idSet.has(n.id));
      if (srcNodes.length === 0) return;
      pushUndo();
      const clones: GraphNode[] = srcNodes.map((n) => ({
        ...n,
        id: createId('node'),
        x: n.x + 36,
        y: n.y + 36,
      }));
      setNodes((prev) => [...prev, ...clones]);
      setSelectedNodeIds(clones.map((c) => c.id));
      setSelectedEdgeId(null);
      setIsDirty(true);
      showToast(clones.length === 1 ? '已复制节点' : `已复制 ${clones.length} 个节点`);
    },
    [pushUndo, showToast]
  );

  const handleUpdateNode = useCallback(
    (id: string, patch: Partial<GraphNode>, recordUndo = false) => {
      if (recordUndo) {
        pushUndo();
      } else {
        pushCoalescedUndo(`node_${id}_${Object.keys(patch).join(',')}`);
      }
      setNodes((prev) => prev.map((n) => (n.id === id ? { ...n, ...patch } : n)));
      setIsDirty(true);
    },
    [pushCoalescedUndo, pushUndo]
  );

  const handleBulkUpdateNodes = useCallback(
    (ids: string[], patch: Partial<GraphNode>) => {
      pushUndo();
      const set = new Set(ids);
      setNodes((prev) => prev.map((n) => (set.has(n.id) ? { ...n, ...patch } : n)));
      setIsDirty(true);
    },
    [pushUndo]
  );

  const handleAlignNodes = useCallback(
    (ids: string[], mode: AlignMode) => {
      if (ids.length < 2) return;
      const set = new Set(ids);
      const targets = nodesRef.current.filter((n) => set.has(n.id));
      if (targets.length < 2) return;

      pushUndo();
      const nextPos = new Map<string, Point>();

      if (mode === 'alignH') {
        const avgY = Math.round(targets.reduce((acc, n) => acc + n.y, 0) / targets.length);
        targets.forEach((n) => nextPos.set(n.id, { x: n.x, y: avgY }));
      } else if (mode === 'alignV') {
        const avgX = Math.round(targets.reduce((acc, n) => acc + n.x, 0) / targets.length);
        targets.forEach((n) => nextPos.set(n.id, { x: avgX, y: n.y }));
      } else if (mode === 'distributeH' && targets.length >= 3) {
        const sorted = [...targets].sort((a, b) => a.x - b.x);
        const minX = sorted[0].x;
        const maxX = sorted[sorted.length - 1].x;
        const step = (maxX - minX) / (sorted.length - 1);
        sorted.forEach((n, idx) =>
          nextPos.set(n.id, { x: Math.round(minX + step * idx), y: n.y })
        );
      } else if (mode === 'distributeV' && targets.length >= 3) {
        const sorted = [...targets].sort((a, b) => a.y - b.y);
        const minY = sorted[0].y;
        const maxY = sorted[sorted.length - 1].y;
        const step = (maxY - minY) / (sorted.length - 1);
        sorted.forEach((n, idx) =>
          nextPos.set(n.id, { x: n.x, y: Math.round(minY + step * idx) })
        );
      }

      setNodes((prev) =>
        prev.map((n) => {
          const p = nextPos.get(n.id);
          return p ? { ...n, x: p.x, y: p.y } : n;
        })
      );
      setIsDirty(true);
    },
    [pushUndo]
  );

  const handleDeleteNodes = useCallback(
    (ids: string[]) => {
      if (ids.length === 0) return;
      pushUndo();
      const idSet = new Set(ids);
      setNodes((prev) => prev.filter((n) => !idSet.has(n.id)));
      setEdges((prev) => prev.filter((e) => !idSet.has(e.source) && !idSet.has(e.target)));
      setSelectedNodeIds([]);
      setSelectedEdgeId(null);
      setIsDirty(true);
    },
    [pushUndo]
  );

  const handleUpdateEdge = useCallback(
    (id: string, patch: Partial<GraphEdge>, recordUndo = false) => {
      if (recordUndo) {
        pushUndo();
      } else {
        pushCoalescedUndo(`edge_${id}_${Object.keys(patch).join(',')}`);
      }
      setEdges((prev) => prev.map((e) => (e.id === id ? { ...e, ...patch } : e)));
      setIsDirty(true);
    },
    [pushCoalescedUndo, pushUndo]
  );

  const handleSwapEdgeDirection = useCallback(
    (id: string) => {
      pushUndo();
      setEdges((prev) =>
        prev.map((e) => (e.id === id ? { ...e, source: e.target, target: e.source } : e))
      );
      setIsDirty(true);
    },
    [pushUndo]
  );

  const handleDeleteEdge = useCallback(
    (id: string) => {
      pushUndo();
      setEdges((prev) => prev.filter((e) => e.id !== id));
      setSelectedEdgeId(null);
      setInlineEdgePrompt((p) => (p?.edgeId === id ? null : p));
      setIsDirty(true);
    },
    [pushUndo]
  );

  const openInlineEdgeEdit = useCallback((edgeId: string, screenX: number, screenY: number) => {
    const edge = edgesRef.current.find((e) => e.id === edgeId);
    if (!edge) return;
    setSelectedNodeIds([]);
    setSelectedEdgeId(edge.id);
    const clampedX = Math.max(150, Math.min(window.innerWidth - 340, screenX));
    const clampedY = Math.max(110, Math.min(window.innerHeight - 110, screenY));
    setInlineEdgePrompt({
      edgeId: edge.id,
      screenX: clampedX,
      screenY: clampedY,
      label: edge.label,
      direction: edge.direction,
    });
    requestAnimationFrame(() => {
      inlineEdgeInputRef.current?.focus();
      inlineEdgeInputRef.current?.select();
    });
  }, []);

  const createEdgeAndPrompt = useCallback(
    (sourceId: string, targetId: string) => {
      if (sourceId === targetId) return;
      const src = nodesRef.current.find((n) => n.id === sourceId);
      const tgt = nodesRef.current.find((n) => n.id === targetId);
      if (!src || !tgt) return;

      pushUndo();
      const newEdge: GraphEdge = {
        id: createId('edge'),
        source: sourceId,
        target: targetId,
        label: '',
        notes: '',
        direction: 'forward',
        style: 'solid',
      };
      setEdges((prev) => [...prev, newEdge]);
      setSelectedNodeIds([]);
      setSelectedEdgeId(newEdge.id);
      setIsDirty(true);

      const midScreen = worldToScreen((src.x + tgt.x) / 2, (src.y + tgt.y) / 2);
      const clampedX = Math.max(150, Math.min(window.innerWidth - 340, midScreen.x));
      const clampedY = Math.max(110, Math.min(window.innerHeight - 110, midScreen.y));
      setInlineEdgePrompt({
        edgeId: newEdge.id,
        screenX: clampedX,
        screenY: clampedY,
        label: '',
        direction: 'forward',
      });
      requestAnimationFrame(() => inlineEdgeInputRef.current?.focus());
    },
    [pushUndo, worldToScreen]
  );

  // Global keyboard shortcuts
  useEffect(() => {
    const isTypingTarget = (el: EventTarget | null) => {
      if (!(el instanceof HTMLElement)) return false;
      const tag = el.tagName;
      return tag === 'INPUT' || tag === 'TEXTAREA' || el.isContentEditable;
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey;

      if (e.code === 'Space' && !isTypingTarget(e.target)) {
        e.preventDefault();
        setSpacePressed(true);
        return;
      }

      if (mod && e.key.toLowerCase() === 's') {
        e.preventDefault();
        if (e.shiftKey) void doSaveAs();
        else void doSave();
        return;
      }
      if (mod && e.key.toLowerCase() === 'o') {
        e.preventDefault();
        requestActionWithDirtyGuard({ kind: 'open' });
        return;
      }
      if (mod && e.key.toLowerCase() === 'n') {
        e.preventDefault();
        requestActionWithDirtyGuard({ kind: 'new' });
        return;
      }
      if (mod && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        setSearchOpen(true);
        setSearchQuery('');
        setSearchIndex(0);
        requestAnimationFrame(() => searchInputRef.current?.focus());
        return;
      }
      if (mod && e.key.toLowerCase() === 'a' && !isTypingTarget(e.target)) {
        e.preventDefault();
        setSelectedNodeIds(nodesRef.current.map((n) => n.id));
        setSelectedEdgeId(null);
        return;
      }
      if (mod && e.key.toLowerCase() === 'd' && !isTypingTarget(e.target)) {
        e.preventDefault();
        duplicateNodes(selectedNodeIdsRef.current);
        return;
      }
      if (mod && e.key.toLowerCase() === 'z' && !isTypingTarget(e.target)) {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
        return;
      }
      if (mod && e.key.toLowerCase() === 'y' && !isTypingTarget(e.target)) {
        e.preventDefault();
        handleRedo();
        return;
      }
      if (mod && e.key === '0') {
        e.preventDefault();
        fitView();
        return;
      }

      if (e.key === 'Escape') {
        setFileMenuOpen(false);
        setContextMenu(null);
        setSearchOpen(false);
        setHelpOpen(false);
        setPendingConnect(null);
        setRetargetEdge(null);
        setInlineEdgePrompt(null);
        setFocusedFactionName(null);
        setSelectedNodeIds([]);
        setSelectedEdgeId(null);
        setToolMode((m) => (m === 'connect' ? 'pan' : m));
        return;
      }

      if (isTypingTarget(e.target)) return;

      // Arrow-key precision nudging for selected nodes
      if (
        selectedNodeIdsRef.current.length > 0 &&
        (e.key === 'ArrowUp' ||
          e.key === 'ArrowDown' ||
          e.key === 'ArrowLeft' ||
          e.key === 'ArrowRight')
      ) {
        e.preventDefault();
        const step = e.shiftKey ? 10 : 1;
        const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0;
        const dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0;
        const selSet = new Set(selectedNodeIdsRef.current);
        pushCoalescedUndo(`nudge_${selectedNodeIdsRef.current.join(',')}`, 700);
        setNodes((prev) =>
          prev.map((n) => (selSet.has(n.id) ? { ...n, x: n.x + dx, y: n.y + dy } : n))
        );
        setIsDirty(true);
        return;
      }

      if (e.key === 'F2') {
        if (selectedNodeIdsRef.current.length === 1) {
          e.preventDefault();
          setAutoFocusNameToken((t) => t + 1);
        } else if (selectedEdgeIdRef.current) {
          e.preventDefault();
          const edge = edgesRef.current.find((ed) => ed.id === selectedEdgeIdRef.current);
          if (edge) {
            const s = nodesRef.current.find((n) => n.id === edge.source);
            const t = nodesRef.current.find((n) => n.id === edge.target);
            if (s && t) {
              const mid = worldToScreen((s.x + t.x) / 2, (s.y + t.y) / 2);
              openInlineEdgeEdit(edge.id, mid.x, mid.y);
            }
          }
        }
        return;
      }

      if (e.key === 'Delete' || e.key === 'Backspace') {
        if (selectedNodeIdsRef.current.length > 0) {
          e.preventDefault();
          handleDeleteNodes(selectedNodeIdsRef.current);
        } else if (selectedEdgeIdRef.current) {
          e.preventDefault();
          handleDeleteEdge(selectedEdgeIdRef.current);
        }
      } else if (!mod && !e.altKey) {
        const lower = e.key.toLowerCase();
        if (lower === 'z') {
          e.preventDefault();
          setPendingConnect(null);
          setToolMode('pan');
        } else if (lower === 'x') {
          e.preventDefault();
          setPendingConnect(null);
          setToolMode('select');
        } else if (lower === 'c' || lower === 'l') {
          e.preventDefault();
          setPendingConnect(null);
          setToolMode((m) => (m === 'connect' ? 'pan' : 'connect'));
        } else if (lower === 'v') {
          e.preventDefault();
          const center = screenToWorld(window.innerWidth / 2, window.innerHeight / 2);
          const jitterX = (Math.random() - 0.5) * 80;
          const jitterY = (Math.random() - 0.5) * 60;
          createNodeAt(center.x + jitterX, center.y + jitterY);
        } else if (lower === 'h') {
          setFocusHighlight((v) => !v);
        } else if (lower === 'm') {
          setShowMinimap((v) => !v);
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') setSpacePressed(false);
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [
    createNodeAt,
    doSave,
    doSaveAs,
    duplicateNodes,
    fitView,
    handleDeleteEdge,
    handleDeleteNodes,
    handleRedo,
    handleUndo,
    openInlineEdgeEdit,
    pushCoalescedUndo,
    requestActionWithDirtyGuard,
    screenToWorld,
    worldToScreen,
  ]);

  // Wheel zoom around pointer
  const handleWheel = useCallback((e: React.WheelEvent<HTMLDivElement>) => {
    e.preventDefault();
    setContextMenu(null);
    const factor = e.deltaY < 0 ? 1.09 : 1 / 1.09;
    setViewport((prev) => {
      const nextZoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, prev.zoom * factor));
      const ratio = nextZoom / prev.zoom;
      return {
        x: e.clientX - (e.clientX - prev.x) * ratio,
        y: e.clientY - (e.clientY - prev.y) * ratio,
        zoom: nextZoom,
      };
    });
  }, []);

  // Magnetic target finder shared by connect mode, handle drag, and edge endpoint retargeting
  const findConnectTarget = useCallback(
    (wx: number, wy: number, excludeId: string): string | null => {
      const snapPad = 24;
      let bestId: string | null = null;
      let bestDist = Infinity;
      for (let i = nodesRef.current.length - 1; i >= 0; i--) {
        const n = nodesRef.current[i];
        if (n.id === excludeId) continue;
        const s = getNodeSize(n);
        if (
          wx >= n.x - s.width / 2 - snapPad &&
          wx <= n.x + s.width / 2 + snapPad &&
          wy >= n.y - s.height / 2 - snapPad &&
          wy <= n.y + s.height / 2 + snapPad
        ) {
          const d = Math.hypot(wx - n.x, wy - n.y);
          if (d < bestDist) {
            bestDist = d;
            bestId = n.id;
          }
        }
      }
      return bestId;
    },
    []
  );

  // Canvas background pointer interactions (Pan / Marquee select)
  const handleStagePointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      setFileMenuOpen(false);
      setContextMenu(null);
      setInlineEdgePrompt(null);

      // Cancel active click-to-connect on blank click
      if (pendingConnectRef.current) {
        setPendingConnect(null);
        return;
      }

      const isMiddle = e.button === 1;
      if (e.button !== 0 && !isMiddle) return;

      const shouldMarquee =
        !isMiddle && !spacePressed && (e.shiftKey || toolMode === 'select');

      if (shouldMarquee) {
        const startX = e.clientX;
        const startY = e.clientY;
        setMarquee({ startX, startY, currX: startX, currY: startY });

        const onMove = (ev: PointerEvent) => {
          setMarquee({ startX, startY, currX: ev.clientX, currY: ev.clientY });
        };
        const onUp = (ev: PointerEvent) => {
          window.removeEventListener('pointermove', onMove);
          window.removeEventListener('pointerup', onUp);
          setMarquee(null);

          const x1 = Math.min(startX, ev.clientX);
          const y1 = Math.min(startY, ev.clientY);
          const x2 = Math.max(startX, ev.clientX);
          const y2 = Math.max(startY, ev.clientY);
          if (x2 - x1 < 6 && y2 - y1 < 6) {
            setSelectedNodeIds([]);
            setSelectedEdgeId(null);
            return;
          }
          const w1 = screenToWorld(x1, y1);
          const w2 = screenToWorld(x2, y2);
          const hit = nodesRef.current
            .filter((n) => n.x >= w1.x && n.x <= w2.x && n.y >= w1.y && n.y <= w2.y)
            .map((n) => n.id);
          setSelectedNodeIds(hit);
          setSelectedEdgeId(null);
        };
        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
        return;
      }

      // Pan canvas
      const startX = e.clientX;
      const startY = e.clientY;
      const startVp = { ...viewportRef.current };
      let moved = false;
      setIsPanning(true);

      const onMove = (ev: PointerEvent) => {
        const dx = ev.clientX - startX;
        const dy = ev.clientY - startY;
        if (Math.hypot(dx, dy) > 3) moved = true;
        setViewport({
          x: startVp.x + dx,
          y: startVp.y + dy,
          zoom: startVp.zoom,
        });
      };

      const onUp = () => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        setIsPanning(false);
        if (!moved) {
          setSelectedNodeIds([]);
          setSelectedEdgeId(null);
        }
      };

      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
    },
    [screenToWorld, spacePressed, toolMode]
  );

  const handleStageDoubleClick = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      if (e.target !== stageRef.current) return;
      const pt = screenToWorld(e.clientX, e.clientY);
      createNodeAt(pt.x, pt.y);
    },
    [createNodeAt, screenToWorld]
  );

  // Node drag with SMART HORIZONTAL/VERTICAL AUTO-SNAP & GUIDE LINES (Alt bypasses snap)
  const handleNodePointerDown = useCallback(
    (e: React.PointerEvent, node: GraphNode) => {
      e.stopPropagation();
      setFileMenuOpen(false);
      setContextMenu(null);
      setInlineEdgePrompt(null);

      // Finish click-based connection if active
      if (pendingConnectRef.current) {
        const srcId = pendingConnectRef.current.sourceId;
        setPendingConnect(null);
        if (srcId !== node.id) {
          createEdgeAndPrompt(srcId, node.id);
        }
        return;
      }

      if (e.button !== 0) return;

      // Dedicated Connect tool mode: click A -> click B, or drag A -> B
      if (toolMode === 'connect' && !spacePressed) {
        const startClientX = e.clientX;
        const startClientY = e.clientY;
        const initWorld = screenToWorld(e.clientX, e.clientY);
        let didDrag = false;

        setPendingConnect({
          sourceId: node.id,
          cursorWorld: initWorld,
          hoverTargetId: null,
        });

        const onMove = (ev: PointerEvent) => {
          if (!didDrag && Math.hypot(ev.clientX - startClientX, ev.clientY - startClientY) > 6) {
            didDrag = true;
          }
          const wpt = screenToWorld(ev.clientX, ev.clientY);
          const hit = findConnectTarget(wpt.x, wpt.y, node.id);
          setPendingConnect({
            sourceId: node.id,
            cursorWorld: wpt,
            hoverTargetId: hit,
          });
        };

        const onUp = (ev: PointerEvent) => {
          window.removeEventListener('pointermove', onMove);
          window.removeEventListener('pointerup', onUp);
          const wpt = screenToWorld(ev.clientX, ev.clientY);
          const hit = findConnectTarget(wpt.x, wpt.y, node.id);
          if (didDrag) {
            setPendingConnect(null);
            if (hit) {
              createEdgeAndPrompt(node.id, hit);
            }
          }
        };

        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
        return;
      }

      const isMultiToggle = e.ctrlKey || e.metaKey || e.shiftKey;
      let activeSelection = selectedNodeIdsRef.current;

      if (isMultiToggle) {
        if (activeSelection.includes(node.id)) {
          activeSelection = activeSelection.filter((id) => id !== node.id);
        } else {
          activeSelection = [...activeSelection, node.id];
        }
        setSelectedNodeIds(activeSelection);
        setSelectedEdgeId(null);
      } else if (!activeSelection.includes(node.id)) {
        activeSelection = [node.id];
        setSelectedNodeIds(activeSelection);
        setSelectedEdgeId(null);
      }

      const dragIds = activeSelection.includes(node.id) ? activeSelection : [node.id];
      const dragIdSet = new Set(dragIds);
      const startPositions = new Map<string, Point>();
      for (const n of nodesRef.current) {
        if (dragIdSet.has(n.id)) {
          startPositions.set(n.id, { x: n.x, y: n.y });
        }
      }
      const primaryOrigin = startPositions.get(node.id) ?? { x: node.x, y: node.y };

      // Collect directly connected neighbors so snapping prioritizes straightening arrows!
      const connectedNeighbors = new Set<string>();
      for (const edge of edgesRef.current) {
        if (dragIdSet.has(edge.source) && !dragIdSet.has(edge.target)) {
          connectedNeighbors.add(edge.target);
        } else if (dragIdSet.has(edge.target) && !dragIdSet.has(edge.source)) {
          connectedNeighbors.add(edge.source);
        }
      }

      const startClientX = e.clientX;
      const startClientY = e.clientY;
      let hasMoved = false;

      const onMove = (ev: PointerEvent) => {
        const zoom = viewportRef.current.zoom;
        const rawDx = (ev.clientX - startClientX) / zoom;
        const rawDy = (ev.clientY - startClientY) / zoom;
        if (!hasMoved && Math.hypot(rawDx, rawDy) > 2.5) {
          hasMoved = true;
          pushUndo();
          setDraggingNodeIds(dragIdSet);
        }
        if (!hasMoved) return;

        let finalDx = rawDx;
        let finalDy = rawDy;

        if (!ev.altKey) {
          const thresholdWorld = Math.max(6, Math.min(14, 9 / zoom));
          const snap = computeAlignmentSnap(
            primaryOrigin.x + rawDx,
            primaryOrigin.y + rawDy,
            dragIdSet,
            nodesRef.current,
            connectedNeighbors,
            thresholdWorld
          );
          finalDx += snap.dx;
          finalDy += snap.dy;
          setAlignmentGuides(snap.guides);
        } else {
          setAlignmentGuides([]);
        }

        setNodes((prev) =>
          prev.map((n) => {
            const origin = startPositions.get(n.id);
            if (!origin) return n;
            return {
              ...n,
              x: Math.round(origin.x + finalDx),
              y: Math.round(origin.y + finalDy),
            };
          })
        );
        setIsDirty(true);
      };

      const onUp = () => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        setDraggingNodeIds(new Set());
        setAlignmentGuides([]);
      };

      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
    },
    [createEdgeAndPrompt, findConnectTarget, pushUndo, screenToWorld, spacePressed, toolMode]
  );

  // Quick-spawn a new connected node in exact horizontal/vertical alignment
  const spawnConnectedNode = useCallback(
    (sourceNode: GraphNode, pos: 'top' | 'right' | 'bottom' | 'left') => {
      const srcSize = getNodeSize(sourceNode);
      const horizGap = Math.round(srcSize.width / 2) + 152;
      const vertGap = Math.round(srcSize.height / 2) + 112;
      const base =
        pos === 'right'
          ? { x: sourceNode.x + horizGap, y: sourceNode.y, perpX: 0, perpY: 78 }
          : pos === 'left'
            ? { x: sourceNode.x - horizGap, y: sourceNode.y, perpX: 0, perpY: 78 }
            : pos === 'bottom'
              ? { x: sourceNode.x, y: sourceNode.y + vertGap, perpX: 156, perpY: 0 }
              : { x: sourceNode.x, y: sourceNode.y - vertGap, perpX: 156, perpY: 0 };

      let nx = Math.round(base.x);
      let ny = Math.round(base.y);

      const offsets = [0, 1, -1, 2, -2, 3, -3, 4, -4, 5, -5];
      for (const step of offsets) {
        const cx = Math.round(base.x + base.perpX * step);
        const cy = Math.round(base.y + base.perpY * step);
        const collides = nodesRef.current.some(
          (n) => Math.abs(n.x - cx) < 92 && Math.abs(n.y - cy) < 54
        );
        if (!collides) {
          nx = cx;
          ny = cy;
          break;
        }
      }

      pushUndo();
      const newNode: GraphNode = {
        id: createId('node'),
        name: '新节点',
        subtitle: '',
        group: '',
        description: '',
        color: 'neutral',
        x: nx,
        y: ny,
      };
      const newEdge: GraphEdge = {
        id: createId('edge'),
        source: sourceNode.id,
        target: newNode.id,
        label: '',
        notes: '',
        direction: 'forward',
        style: 'solid',
      };

      setNodes((prev) => [...prev, newNode]);
      setEdges((prev) => [...prev, newEdge]);
      setSelectedNodeIds([newNode.id]);
      setSelectedEdgeId(null);
      setIsDirty(true);
      setAutoFocusNameToken((t) => t + 1);

      // Keep newly spawned node comfortably visible
      const screenPt = worldToScreen(nx, ny);
      const marginLeft = 80;
      const marginRight = 380;
      const marginTop = 80;
      const marginBottom = 80;
      let shiftX = 0;
      let shiftY = 0;
      if (screenPt.x < marginLeft) shiftX = marginLeft - screenPt.x + 40;
      else if (screenPt.x > window.innerWidth - marginRight)
        shiftX = window.innerWidth - marginRight - screenPt.x - 40;
      if (screenPt.y < marginTop) shiftY = marginTop - screenPt.y + 40;
      else if (screenPt.y > window.innerHeight - marginBottom)
        shiftY = window.innerHeight - marginBottom - screenPt.y - 40;

      if (shiftX !== 0 || shiftY !== 0) {
        setViewport((vp) => ({ ...vp, x: vp.x + shiftX, y: vp.y + shiftY }));
      }
    },
    [pushUndo, worldToScreen]
  );

  // Click + handle -> spawn new connected node; Drag + handle -> connect to any existing node
  const startHandleConnect = useCallback(
    (
      e: React.PointerEvent,
      sourceNode: GraphNode,
      pos: 'top' | 'right' | 'bottom' | 'left'
    ) => {
      e.stopPropagation();
      e.preventDefault();
      if (e.button !== 0) return;
      setFileMenuOpen(false);
      setContextMenu(null);
      setInlineEdgePrompt(null);

      const startClientX = e.clientX;
      const startClientY = e.clientY;
      let didDrag = false;

      const onMove = (ev: PointerEvent) => {
        if (!didDrag && Math.hypot(ev.clientX - startClientX, ev.clientY - startClientY) > 6) {
          didDrag = true;
        }
        if (!didDrag) return;
        const wpt = screenToWorld(ev.clientX, ev.clientY);
        const hit = findConnectTarget(wpt.x, wpt.y, sourceNode.id);
        setPendingConnect({
          sourceId: sourceNode.id,
          cursorWorld: wpt,
          hoverTargetId: hit,
        });
      };

      const onUp = (ev: PointerEvent) => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        setPendingConnect(null);

        if (!didDrag) {
          spawnConnectedNode(sourceNode, pos);
          return;
        }

        const wpt = screenToWorld(ev.clientX, ev.clientY);
        const hit = findConnectTarget(wpt.x, wpt.y, sourceNode.id);
        if (hit) {
          createEdgeAndPrompt(sourceNode.id, hit);
        }
      };

      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
    },
    [createEdgeAndPrompt, findConnectTarget, screenToWorld, spawnConnectedNode]
  );

  // Drag the curve bend handle (or a selected edge itself) to bend into a smooth Bezier curve!
  const startEdgeBend = useCallback(
    (e: React.PointerEvent, ce: ComputedEdge, requireDragThreshold = false) => {
      e.stopPropagation();
      if (e.button !== 0) return;

      const startClientX = e.clientX;
      const startClientY = e.clientY;
      const t = ce.bendHandleT;
      const denom = Math.max(0.2, 2 * t * (1 - t));
      let hasMoved = false;

      const onMove = (ev: PointerEvent) => {
        if (
          !hasMoved &&
          requireDragThreshold &&
          Math.hypot(ev.clientX - startClientX, ev.clientY - startClientY) < 5
        ) {
          return;
        }
        if (!hasMoved) {
          hasMoved = true;
          pushUndo();
        }
        const wpt = screenToWorld(ev.clientX, ev.clientY);
        const proj =
          (wpt.x - ce.mid.x) * ce.normal.x + (wpt.y - ce.mid.y) * ce.normal.y;
        let nextCurve = Math.round(proj / denom);
        // Magnetic snap back to straight line near 0 (hold Alt to bypass)
        if (!ev.altKey && Math.abs(nextCurve) < 16) {
          nextCurve = 0;
        }
        nextCurve = Math.max(-480, Math.min(480, nextCurve));
        setEdges((prev) =>
          prev.map((ed) => (ed.id === ce.edge.id ? { ...ed, curve: nextCurve } : ed))
        );
        setIsDirty(true);
      };

      const onUp = () => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
      };

      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
    },
    [pushUndo, screenToWorld]
  );

  // Drag either endpoint of a selected edge to re-attach it to another existing node!
  const startEdgeRetarget = useCallback(
    (e: React.PointerEvent, edge: GraphEdge, end: 'source' | 'target') => {
      e.stopPropagation();
      e.preventDefault();
      if (e.button !== 0) return;

      const anchorNodeId = end === 'target' ? edge.source : edge.target;
      const initWorld = screenToWorld(e.clientX, e.clientY);

      setRetargetEdge({
        edgeId: edge.id,
        end,
        anchorNodeId,
        cursorWorld: initWorld,
        hoverNodeId: null,
      });

      const onMove = (ev: PointerEvent) => {
        const wpt = screenToWorld(ev.clientX, ev.clientY);
        const hit = findConnectTarget(wpt.x, wpt.y, anchorNodeId);
        setRetargetEdge({
          edgeId: edge.id,
          end,
          anchorNodeId,
          cursorWorld: wpt,
          hoverNodeId: hit,
        });
      };

      const onUp = (ev: PointerEvent) => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        const wpt = screenToWorld(ev.clientX, ev.clientY);
        const hit = findConnectTarget(wpt.x, wpt.y, anchorNodeId);
        setRetargetEdge(null);
        if (hit) {
          const currentEndId = end === 'target' ? edge.target : edge.source;
          if (hit !== currentEndId) {
            pushUndo();
            setEdges((prev) =>
              prev.map((ed) =>
                ed.id === edge.id
                  ? end === 'target'
                    ? { ...ed, target: hit }
                    : { ...ed, source: hit }
                  : ed
              )
            );
            setIsDirty(true);
            showToast('已更新连线端点');
          }
        }
      };

      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
    },
    [findConnectTarget, pushUndo, screenToWorld, showToast]
  );

  // Click-to-connect initiated from Inspector or Context Menu
  const startInspectorConnect = useCallback((sourceId: string) => {
    const src = nodesRef.current.find((n) => n.id === sourceId);
    if (!src) return;
    setPendingConnect({
      sourceId,
      cursorWorld: { x: src.x, y: src.y },
      hoverTargetId: null,
    });
  }, []);

  // Follow mouse with magnetic highlight while click-to-connect is active
  useEffect(() => {
    if (!pendingConnect) return;
    const onMove = (ev: PointerEvent) => {
      if (ev.buttons !== 0) return;
      const wpt = screenToWorld(ev.clientX, ev.clientY);
      setPendingConnect((prev) => {
        if (!prev) return null;
        const hit = findConnectTarget(wpt.x, wpt.y, prev.sourceId);
        return { ...prev, cursorWorld: wpt, hoverTargetId: hit };
      });
    };
    window.addEventListener('pointermove', onMove);
    return () => window.removeEventListener('pointermove', onMove);
  }, [findConnectTarget, pendingConnect, screenToWorld]);

  // Derived data
  const nodeMap = useMemo(() => new Map(nodes.map((n) => [n.id, n])), [nodes]);
  const computedEdges = useMemo(
    () => computeEdgesGeometry(edges, nodeMap),
    [edges, nodeMap]
  );

  const selectedNodes = useMemo(
    () => nodes.filter((n) => selectedNodeIds.includes(n.id)),
    [nodes, selectedNodeIds]
  );
  const selectedEdge = useMemo(
    () => (selectedEdgeId ? edges.find((e) => e.id === selectedEdgeId) ?? null : null),
    [edges, selectedEdgeId]
  );

  // Focus highlight sets — NEVER dim potential target nodes while actively connecting or retargeting!
  const focusSets = useMemo(() => {
    if (pendingConnect || retargetEdge) return null;
    if (focusedFactionName) {
      const activeNodes = new Set<string>();
      for (const n of nodes) {
        if (n.group.trim() === focusedFactionName) {
          activeNodes.add(n.id);
        }
      }
      const activeEdges = new Set<string>();
      for (const e of edges) {
        if (activeNodes.has(e.source) && activeNodes.has(e.target)) {
          activeEdges.add(e.id);
        }
      }
      return { activeNodes, activeEdges };
    }
    if (!focusHighlight) return null;
    if (selectedNodeIds.length === 1) {
      const id = selectedNodeIds[0];
      const activeNodes = new Set<string>([id]);
      const activeEdges = new Set<string>();
      for (const e of edges) {
        if (e.source === id || e.target === id) {
          activeEdges.add(e.id);
          activeNodes.add(e.source);
          activeNodes.add(e.target);
        }
      }
      return { activeNodes, activeEdges };
    }
    if (selectedEdgeId) {
      const edge = edges.find((e) => e.id === selectedEdgeId);
      if (edge) {
        return {
          activeNodes: new Set<string>([edge.source, edge.target]),
          activeEdges: new Set<string>([edge.id]),
        };
      }
    }
    return null;
  }, [
    pendingConnect,
    retargetEdge,
    focusedFactionName,
    focusHighlight,
    selectedNodeIds,
    selectedEdgeId,
    nodes,
    edges,
  ]);

  // Search results
  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return nodes.slice(0, 12);
    return nodes.filter(
      (n) =>
        n.name.toLowerCase().includes(q) ||
        n.subtitle.toLowerCase().includes(q) ||
        n.group.toLowerCase().includes(q) ||
        n.description.toLowerCase().includes(q)
    );
  }, [nodes, searchQuery]);

  const jumpToNode = useCallback((node: GraphNode) => {
    const zoom = Math.max(viewportRef.current.zoom, 1);
    setViewport({
      x: window.innerWidth / 2 - node.x * zoom,
      y: window.innerHeight / 2 - node.y * zoom,
      zoom,
    });
    setSelectedNodeIds([node.id]);
    setSelectedEdgeId(null);
    setSearchOpen(false);
  }, []);

  // Dot grid background synced to viewport
  const dotStep = Math.max(12, 24 * viewport.zoom);
  const stageBgStyle: React.CSSProperties = {
    backgroundImage: 'radial-gradient(circle, var(--canvas-dot) 1.15px, transparent 1.15px)',
    backgroundSize: `${dotStep}px ${dotStep}px`,
    backgroundPosition: `${viewport.x % dotStep}px ${viewport.y % dotStep}px`,
  };

  // Live preview line (for new connection OR retargeting an existing edge)
  const pendingSourceNode = pendingConnect ? nodeMap.get(pendingConnect.sourceId) : null;
  const pendingTargetNode = pendingConnect?.hoverTargetId
    ? nodeMap.get(pendingConnect.hoverTargetId) ?? null
    : null;

  const activePreviewLine = useMemo(() => {
    if (pendingConnect && pendingSourceNode) {
      const srcSize = getNodeSize(pendingSourceNode);
      if (pendingTargetNode) {
        const tgtSize = getNodeSize(pendingTargetNode);
        return {
          start: rectBoundaryPoint(
            pendingSourceNode.x,
            pendingSourceNode.y,
            srcSize.width,
            srcSize.height,
            pendingTargetNode.x,
            pendingTargetNode.y,
            3
          ),
          end: rectBoundaryPoint(
            pendingTargetNode.x,
            pendingTargetNode.y,
            tgtSize.width,
            tgtSize.height,
            pendingSourceNode.x,
            pendingSourceNode.y,
            8
          ),
          snapped: true,
        };
      }
      return {
        start: rectBoundaryPoint(
          pendingSourceNode.x,
          pendingSourceNode.y,
          srcSize.width,
          srcSize.height,
          pendingConnect.cursorWorld.x,
          pendingConnect.cursorWorld.y,
          3
        ),
        end: pendingConnect.cursorWorld,
        snapped: false,
      };
    }

    if (retargetEdge) {
      const anchor = nodeMap.get(retargetEdge.anchorNodeId);
      if (!anchor) return null;
      const anchorSize = getNodeSize(anchor);
      const hoverNode = retargetEdge.hoverNodeId
        ? nodeMap.get(retargetEdge.hoverNodeId) ?? null
        : null;
      const movingPt = hoverNode ? { x: hoverNode.x, y: hoverNode.y } : retargetEdge.cursorWorld;
      const anchorBoundary = rectBoundaryPoint(
        anchor.x,
        anchor.y,
        anchorSize.width,
        anchorSize.height,
        movingPt.x,
        movingPt.y,
        4
      );
      const movingBoundary = hoverNode
        ? (() => {
            const hs = getNodeSize(hoverNode);
            return rectBoundaryPoint(hoverNode.x, hoverNode.y, hs.width, hs.height, anchor.x, anchor.y, 8);
          })()
        : retargetEdge.cursorWorld;

      return retargetEdge.end === 'target'
        ? { start: anchorBoundary, end: movingBoundary, snapped: Boolean(hoverNode) }
        : { start: movingBoundary, end: anchorBoundary, snapped: Boolean(hoverNode) };
    }

    return null;
  }, [nodeMap, pendingConnect, pendingSourceNode, pendingTargetNode, retargetEdge]);

  const effectivePanMode = toolMode === 'pan' || spacePressed;
  const highlightedTargetId = pendingConnect?.hoverTargetId ?? retargetEdge?.hoverNodeId ?? null;

  // Hover description tooltip node (only when idle, not dragging/connecting, and node isn't already open in inspector)
  const hoverTooltipNode =
    hoveredNodeId &&
    draggingNodeIds.size === 0 &&
    !pendingConnect &&
    !retargetEdge &&
    !contextMenu &&
    !(selectedNodeIds.length === 1 && selectedNodeIds[0] === hoveredNodeId)
      ? (() => {
          const n = nodeMap.get(hoveredNodeId);
          return n && n.description.trim() ? n : null;
        })()
      : null;

  return (
    <div className="app-root">
      {/* Infinite Canvas Stage */}
      <div
        ref={stageRef}
        className={`canvas-stage ${effectivePanMode ? 'mode-pan' : 'mode-select'} ${
          isPanning ? 'is-panning' : ''
        } ${pendingConnect || retargetEdge || (toolMode === 'connect' && !spacePressed) ? 'is-connecting' : ''}`}
        style={stageBgStyle}
        onWheel={handleWheel}
        onPointerDown={handleStagePointerDown}
        onDoubleClick={handleStageDoubleClick}
        onContextMenu={(e) => {
          e.preventDefault();
          const wpt = screenToWorld(e.clientX, e.clientY);
          setContextMenu({
            kind: 'canvas',
            x: e.clientX,
            y: e.clientY,
            worldX: wpt.x,
            worldY: wpt.y,
          });
        }}
      >
        <div
          className="canvas-world"
          style={{
            transform: `translate3d(${viewport.x}px, ${viewport.y}px, 0) scale(${viewport.zoom})`,
          }}
        >
          {/* SVG Edges & Smart Alignment Guides Layer */}
          <svg className="edges-svg">
            <defs>
              <marker
                id="arrow-end-default"
                viewBox="0 0 10 10"
                refX="8.5"
                refY="5"
                markerWidth="6.5"
                markerHeight="6.5"
                orient="auto"
              >
                <path d="M 1 1.5 L 9 5 L 1 8.5 z" fill="var(--edge-stroke)" />
              </marker>
              <marker
                id="arrow-start-default"
                viewBox="0 0 10 10"
                refX="1.5"
                refY="5"
                markerWidth="6.5"
                markerHeight="6.5"
                orient="auto"
              >
                <path d="M 9 1.5 L 1 5 L 9 8.5 z" fill="var(--edge-stroke)" />
              </marker>
              <marker
                id="arrow-end-selected"
                viewBox="0 0 10 10"
                refX="8.5"
                refY="5"
                markerWidth="7"
                markerHeight="7"
                orient="auto"
              >
                <path d="M 1 1.5 L 9 5 L 1 8.5 z" fill="var(--edge-stroke-selected)" />
              </marker>
              <marker
                id="arrow-start-selected"
                viewBox="0 0 10 10"
                refX="1.5"
                refY="5"
                markerWidth="7"
                markerHeight="7"
                orient="auto"
              >
                <path d="M 9 1.5 L 1 5 L 9 8.5 z" fill="var(--edge-stroke-selected)" />
              </marker>
            </defs>

            {/* Horizontal / Vertical Smart Alignment Guide Lines */}
            {alignmentGuides.map((g, idx) =>
              g.orientation === 'vertical' ? (
                <line
                  key={`gv_${idx}`}
                  x1={g.coord}
                  y1={g.from}
                  x2={g.coord}
                  y2={g.to}
                  stroke="var(--guide-stroke)"
                  strokeWidth={1 / viewport.zoom}
                  strokeDasharray={`${4 / viewport.zoom} ${3 / viewport.zoom}`}
                />
              ) : (
                <line
                  key={`gh_${idx}`}
                  x1={g.from}
                  y1={g.coord}
                  x2={g.to}
                  y2={g.coord}
                  stroke="var(--guide-stroke)"
                  strokeWidth={1 / viewport.zoom}
                  strokeDasharray={`${4 / viewport.zoom} ${3 / viewport.zoom}`}
                />
              )
            )}

            {computedEdges.map((ce) => {
              const isRetargetingThis = retargetEdge?.edgeId === ce.edge.id;
              const isSelected = selectedEdgeId === ce.edge.id;
              const isDimmed = focusSets ? !focusSets.activeEdges.has(ce.edge.id) : false;
              const stroke = isSelected ? 'var(--edge-stroke-selected)' : 'var(--edge-stroke)';
              const markerSuffix = isSelected ? 'selected' : 'default';
              const markerEnd =
                ce.edge.direction === 'forward' || ce.edge.direction === 'both'
                  ? `url(#arrow-end-${markerSuffix})`
                  : undefined;
              const markerStart =
                ce.edge.direction === 'both' ? `url(#arrow-start-${markerSuffix})` : undefined;

              return (
                <g
                  key={ce.edge.id}
                  className="edge-group"
                  style={{ opacity: isRetargetingThis ? 0.25 : 1 }}
                >
                  <path
                    className="edge-hit-path"
                    d={ce.path}
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      setFileMenuOpen(false);
                      setContextMenu(null);
                      setInlineEdgePrompt(null);
                      setSelectedNodeIds([]);
                      setSelectedEdgeId(ce.edge.id);
                      if (e.button === 0) {
                        startEdgeBend(e, ce, true);
                      }
                    }}
                    onDoubleClick={(e) => {
                      e.stopPropagation();
                      openInlineEdgeEdit(ce.edge.id, e.clientX, e.clientY);
                    }}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      setSelectedNodeIds([]);
                      setSelectedEdgeId(ce.edge.id);
                      setContextMenu({
                        kind: 'edge',
                        x: e.clientX,
                        y: e.clientY,
                        edgeId: ce.edge.id,
                        direction: ce.edge.direction,
                        style: ce.edge.style,
                        curve: ce.edge.curve ?? 0,
                      });
                    }}
                  />
                  <path
                    className="edge-visible-path"
                    d={ce.path}
                    stroke={stroke}
                    strokeWidth={isSelected ? 2.2 : 1.6}
                    strokeDasharray={ce.edge.style === 'dashed' ? '6 5' : undefined}
                    opacity={isDimmed ? 0.16 : 1}
                    markerStart={markerStart}
                    markerEnd={markerEnd}
                  />

                  {/* Draggable Handles on Selected Edge: 2 Endpoints (Re-target) + 1 Curve Bend Handle */}
                  {isSelected && !isRetargetingThis && (
                    <>
                      <circle
                        cx={ce.start.x}
                        cy={ce.start.y}
                        r={5.5}
                        className="edge-endpoint-handle"
                        onPointerDown={(e) => startEdgeRetarget(e, ce.edge, 'source')}
                      >
                        <title>拖动起点改接到其他节点</title>
                      </circle>
                      <circle
                        cx={ce.end.x}
                        cy={ce.end.y}
                        r={5.5}
                        className="edge-endpoint-handle"
                        onPointerDown={(e) => startEdgeRetarget(e, ce.edge, 'target')}
                      >
                        <title>拖动终点改接到其他节点</title>
                      </circle>
                      <circle
                        cx={ce.bendHandlePos.x}
                        cy={ce.bendHandlePos.y}
                        r={5.5}
                        className="edge-bend-handle"
                        onPointerDown={(e) => startEdgeBend(e, ce, false)}
                        onDoubleClick={(e) => {
                          e.stopPropagation();
                          handleUpdateEdge(ce.edge.id, { curve: 0 }, true);
                        }}
                      >
                        <title>拖动自由弯曲弧度（双击拉直）</title>
                      </circle>
                    </>
                  )}
                </g>
              );
            })}

            {/* Live Connection / Retarget Preview */}
            {activePreviewLine && (
              <line
                x1={activePreviewLine.start.x}
                y1={activePreviewLine.start.y}
                x2={activePreviewLine.end.x}
                y2={activePreviewLine.end.y}
                stroke="var(--edge-stroke-selected)"
                strokeWidth={activePreviewLine.snapped ? 2.3 : 1.8}
                strokeDasharray={activePreviewLine.snapped ? undefined : '5 5'}
                markerEnd="url(#arrow-end-selected)"
              />
            )}
          </svg>

          {/* Edge Label Pills */}
          {computedEdges.map((ce) => {
            const isSelected = selectedEdgeId === ce.edge.id;
            const isDimmed = focusSets ? !focusSets.activeEdges.has(ce.edge.id) : false;
            const hasLabel = Boolean(ce.edge.label.trim());
            const touchesSingleSelectedNode =
              selectedNodeIds.length === 1 &&
              (ce.edge.source === selectedNodeIds[0] || ce.edge.target === selectedNodeIds[0]);
            if (!hasLabel && !isSelected && !touchesSingleSelectedNode) return null;
            return (
              <div
                key={`lbl_${ce.edge.id}`}
                className={`edge-label-pill ${isSelected ? 'selected' : ''} ${
                  !hasLabel ? 'placeholder' : ''
                } ${isDimmed ? 'dimmed' : ''}`}
                style={{ left: ce.labelPos.x, top: ce.labelPos.y }}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  setFileMenuOpen(false);
                  setContextMenu(null);
                  setInlineEdgePrompt(null);
                  setSelectedNodeIds([]);
                  setSelectedEdgeId(ce.edge.id);
                }}
                onDoubleClick={(e) => {
                  e.stopPropagation();
                  openInlineEdgeEdit(ce.edge.id, e.clientX, e.clientY);
                }}
                onContextMenu={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setSelectedNodeIds([]);
                  setSelectedEdgeId(ce.edge.id);
                  setContextMenu({
                    kind: 'edge',
                    x: e.clientX,
                    y: e.clientY,
                    edgeId: ce.edge.id,
                    direction: ce.edge.direction,
                    style: ce.edge.style,
                    curve: ce.edge.curve ?? 0,
                  });
                }}
              >
                {hasLabel ? ce.edge.label.trim() : '+ 关系'}
              </div>
            );
          })}

          {/* Nodes */}
          {nodes.map((node) => {
            const size = getNodeSize(node);
            const pal = NODE_PALETTE[node.color] ?? NODE_PALETTE.neutral;
            const tok = theme === 'dark' ? pal.dark : pal.light;
            const isSelected = selectedNodeIds.includes(node.id);
            const isDimmed = focusSets ? !focusSets.activeNodes.has(node.id) : false;
            const isConnectTarget = highlightedTargetId === node.id;

            return (
              <div
                key={node.id}
                className={`graph-node ${isSelected ? 'selected' : ''} ${
                  draggingNodeIds.has(node.id) ? 'dragging' : ''
                } ${isDimmed ? 'dimmed' : ''} ${isConnectTarget ? 'connect-target' : ''}`}
                style={{
                  left: node.x,
                  top: node.y,
                  width: size.width,
                  height: size.height,
                  backgroundColor: tok.bg,
                  borderColor: isSelected || isConnectTarget ? tok.selectedBorder : tok.border,
                }}
                onPointerEnter={() => setHoveredNodeId(node.id)}
                onPointerLeave={() =>
                  setHoveredNodeId((cur) => (cur === node.id ? null : cur))
                }
                onPointerDown={(e) => handleNodePointerDown(e, node)}
                onDoubleClick={(e) => {
                  e.stopPropagation();
                  setSelectedNodeIds([node.id]);
                  setSelectedEdgeId(null);
                  setAutoFocusNameToken((t) => t + 1);
                }}
                onContextMenu={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  if (!selectedNodeIdsRef.current.includes(node.id)) {
                    setSelectedNodeIds([node.id]);
                    setSelectedEdgeId(null);
                  }
                  setContextMenu({
                    kind: 'node',
                    x: e.clientX,
                    y: e.clientY,
                    nodeId: node.id,
                  });
                }}
              >
                {node.description.trim() && <span className="node-has-desc-dot" />}

                <div className="node-top-row">
                  <span className="node-dot" style={{ background: pal.dot }} />
                  <span className="node-name">{node.name || '未命名'}</span>
                  {node.group.trim() && (
                    <span
                      className="node-group-badge"
                      style={{ background: tok.badgeBg, color: tok.badgeText }}
                    >
                      {node.group.trim()}
                    </span>
                  )}
                </div>

                {node.subtitle.trim() && (
                  <div className="node-subtitle">{node.subtitle.trim()}</div>
                )}

                {/* Four circular handles: click to quick-spawn, drag to connect to existing */}
                {(['top', 'right', 'bottom', 'left'] as const).map((pos) => (
                  <div
                    key={pos}
                    className={`connect-handle ${pos}`}
                    title="点击快速延伸新节点 / 拖拽连接到已有节点"
                    onPointerDown={(e) => startHandleConnect(e, node, pos)}
                  >
                    +
                  </div>
                ))}
              </div>
            );
          })}

          {/* Subtle non-blocking Hover Note Preview */}
          {hoverTooltipNode && (
            <div
              className="node-hover-tooltip"
              style={{
                left: hoverTooltipNode.x,
                top: hoverTooltipNode.y + getNodeSize(hoverTooltipNode).height / 2 + 12,
              }}
            >
              {hoverTooltipNode.description.trim()}
            </div>
          )}
        </div>
      </div>

      {/* Marquee Selection Box */}
      {marquee && (
        <div
          className="marquee-box"
          style={{
            left: Math.min(marquee.startX, marquee.currX),
            top: Math.min(marquee.startY, marquee.currY),
            width: Math.abs(marquee.currX - marquee.startX),
            height: Math.abs(marquee.currY - marquee.startY),
          }}
        />
      )}

      {/* Empty Canvas Welcome Hint (universal, non-domain-specific) */}
      {nodes.length === 0 && !recoveryDoc && (
        <div className="empty-hint" onPointerDown={(e) => e.stopPropagation()}>
          <h2>新建空白图谱</h2>
          <p>
            双击空白处创建节点，点击节点四周 + 圆点快速延伸，拖拽圆点或按 C 进入连线模式可连接已有节点。
            <br />
            节点坐标绝对锁定，保存后下次打开原样还原。
          </p>
          <div className="empty-hint-actions">
            <button className="pill-btn primary" onClick={() => createNodeAt(0, 0)}>
              <Plus size={14} />
              新建第一个节点
            </button>
            <button
              className="pill-btn"
              onClick={() => requestActionWithDirtyGuard({ kind: 'open' })}
            >
              <FolderOpen size={14} />
              打开已有文件
            </button>
          </div>
        </div>
      )}

      {/* Top-Left Bar: File Menu, Title, Save, Groups */}
      <div className="floating-bar bar-top-left" onPointerDown={(e) => e.stopPropagation()}>
        <button
          className={`icon-btn ${fileMenuOpen ? 'active' : ''}`}
          onClick={() => {
            setContextMenu(null);
            setFileMenuOpen((v) => !v);
            void refreshRecent();
          }}
          title="文件菜单"
        >
          <BookOpen size={15} />
          <span>文件</span>
          <ChevronDown size={13} />
        </button>

        <div className="bar-divider" />

        <input
          className="title-input"
          value={title}
          onChange={(e) => {
            setTitle(e.target.value);
            setIsDirty(true);
          }}
          placeholder="输入图谱名称"
          title={filePath || '尚未保存到本地文件'}
        />
        {isDirty && <span className="dirty-dot" title="有未保存的更改" />}

        <button className="icon-btn" onClick={() => void doSave()} title="保存 (Ctrl+S)">
          <Save size={15} />
        </button>

        <div className="bar-divider" />

        <button
          className={`icon-btn ${factionManagerOpen ? 'active' : ''}`}
          onClick={() => {
            setFileMenuOpen(false);
            setFactionManagerOpen((v) => !v);
          }}
          title="管理分组 / 阵营与对应色标"
        >
          <Tags size={14} />
          <span>分组{factions.length > 0 ? ` (${factions.length})` : ''}</span>
        </button>
      </div>

      {/* Active Connect Mode / Retarget Guide Banner */}
      {(pendingConnect || retargetEdge || toolMode === 'connect') && !focusedFactionName && (
        <div className="faction-focus-banner" onPointerDown={(e) => e.stopPropagation()}>
          <ArrowRight size={14} />
          <span>
            {retargetEdge
              ? retargetEdge.hoverNodeId
                ? `松手改接到「${nodeMap.get(retargetEdge.hoverNodeId)?.name || '未命名'}」`
                : '拖动端点到目标节点即可改接连线'
              : pendingSourceNode
                ? pendingTargetNode
                  ? `指向「${pendingTargetNode.name || '未命名'}」（松手或点击完成连线）`
                  : `从「${pendingSourceNode.name || '未命名'}」连出 — 请点击目标节点`
                : '连线模式：点击或拖拽起点节点指向任意已有节点'}
          </span>
          <button
            className="icon-btn"
            style={{ height: 22, minWidth: 22, padding: '0 4px' }}
            onClick={() => {
              setPendingConnect(null);
              setRetargetEdge(null);
              setToolMode('pan');
            }}
            title="退出连线模式 (Esc)"
          >
            <X size={13} />
          </button>
        </div>
      )}

      {/* Focused Group Banner */}
      {focusedFactionName && (
        <div className="faction-focus-banner" onPointerDown={(e) => e.stopPropagation()}>
          <span
            className="node-dot"
            style={{
              background:
                NODE_PALETTE[
                  factions.find((f) => f.name === focusedFactionName)?.color ?? 'neutral'
                ].dot,
            }}
          />
          <span>正在高亮分组：{focusedFactionName}</span>
          <button
            className="icon-btn"
            style={{ height: 22, minWidth: 22, padding: '0 4px' }}
            onClick={() => setFocusedFactionName(null)}
            title="退出分组高亮"
          >
            <X size={13} />
          </button>
        </div>
      )}

      {/* Left Floating Group / Faction Manager */}
      {factionManagerOpen && (
        <FactionManager
          factions={factions}
          nodes={nodes}
          focusedFactionName={focusedFactionName}
          onAddFaction={handleAddFaction}
          onRenameFaction={handleRenameFaction}
          onChangeFactionColor={handleChangeFactionColor}
          onDeleteFaction={handleDeleteFaction}
          onToggleFocusFaction={(name) =>
            setFocusedFactionName((cur) => (cur === name ? null : name))
          }
          onClose={() => setFactionManagerOpen(false)}
        />
      )}

      {/* File Dropdown Menu */}
      {fileMenuOpen && (
        <div className="dropdown-menu" onPointerDown={(e) => e.stopPropagation()}>
          <button
            className="menu-item"
            onClick={() => requestActionWithDirtyGuard({ kind: 'new' })}
          >
            <span className="menu-item-left">
              <FilePlus2 size={14} />
              <span>新建空白图谱</span>
            </span>
            <span className="menu-kbd">Ctrl+N</span>
          </button>

          <button
            className="menu-item"
            onClick={() => requestActionWithDirtyGuard({ kind: 'open' })}
          >
            <span className="menu-item-left">
              <FolderOpen size={14} />
              <span>打开 / 导入文件…</span>
            </span>
            <span className="menu-kbd">Ctrl+O</span>
          </button>

          <button
            className="menu-item"
            onClick={() => {
              setFileMenuOpen(false);
              void doSave();
            }}
          >
            <span className="menu-item-left">
              <Save size={14} />
              <span>保存</span>
            </span>
            <span className="menu-kbd">Ctrl+S</span>
          </button>

          <button
            className="menu-item"
            onClick={() => {
              setFileMenuOpen(false);
              void doSaveAs();
            }}
          >
            <span className="menu-item-left">
              <Download size={14} />
              <span>另存为 / 导出文件…</span>
            </span>
            <span className="menu-kbd">Ctrl+Shift+S</span>
          </button>

          <div className="menu-sep" />

          <button className="menu-item" onClick={() => void handleExportPng()}>
            <span className="menu-item-left">
              <Image size={14} />
              <span>导出高清 PNG 图片…</span>
            </span>
          </button>

          <button className="menu-item" onClick={() => void handleExportSvg()}>
            <span className="menu-item-left">
              <Image size={14} />
              <span>导出 SVG 矢量图…</span>
            </span>
          </button>

          {recentFiles.length > 0 && (
            <>
              <div className="menu-sep" />
              <div className="menu-section-title">最近打开</div>
              {recentFiles.slice(0, 6).map((rf) => (
                <div key={rf.path} className="recent-item-row">
                  <button
                    className="menu-item"
                    style={{ opacity: rf.exists ? 1 : 0.45 }}
                    title={rf.path}
                    onClick={() =>
                      requestActionWithDirtyGuard({ kind: 'openPath', path: rf.path })
                    }
                  >
                    <span className="menu-item-left">
                      <BookOpen size={13} />
                      <span>{rf.name}</span>
                    </span>
                  </button>
                  <button
                    className="recent-remove-btn"
                    title="从列表移除"
                    onClick={async () => {
                      const next = await removeRecentFile(rf.path);
                      setRecentFiles(next);
                    }}
                  >
                    <X size={12} />
                  </button>
                </div>
              ))}
            </>
          )}
        </div>
      )}

      {/* Top-Right Bar: Search, Undo/Redo, Focus Highlight, Theme, Help */}
      <div className="floating-bar bar-top-right" onPointerDown={(e) => e.stopPropagation()}>
        <button
          className={`icon-btn ${searchOpen ? 'active' : ''}`}
          onClick={() => {
            setSearchOpen((v) => !v);
            setSearchQuery('');
            setSearchIndex(0);
            requestAnimationFrame(() => searchInputRef.current?.focus());
          }}
          title="搜索定位节点 (Ctrl+F)"
        >
          <Search size={15} />
        </button>

        <div className="bar-divider" />

        <button
          className="icon-btn"
          disabled={undoStack.length === 0}
          onClick={handleUndo}
          title="撤销 (Ctrl+Z)"
        >
          <Undo2 size={15} />
        </button>
        <button
          className="icon-btn"
          disabled={redoStack.length === 0}
          onClick={handleRedo}
          title="重做 (Ctrl+Y)"
        >
          <Redo2 size={15} />
        </button>

        <div className="bar-divider" />

        <button
          className={`icon-btn ${focusHighlight ? 'active' : ''}`}
          onClick={() => {
            setFocusHighlight((v) => {
              showToast(!v ? '已开启：点击节点高亮关联关系' : '已关闭：点击聚焦高亮');
              return !v;
            });
          }}
          title="点击节点时高亮关联关系，淡化其余节点 (H)"
        >
          {focusHighlight ? <Eye size={15} /> : <EyeOff size={15} />}
        </button>

        <button
          className="icon-btn"
          onClick={() => setTheme((t) => (t === 'light' ? 'dark' : 'light'))}
          title={theme === 'light' ? '切换深色模式' : '切换浅色纸感模式'}
        >
          {theme === 'light' ? <Moon size={15} /> : <Sun size={15} />}
        </button>

        <button
          className="icon-btn"
          onClick={() => setHelpOpen(true)}
          title="操作说明与快捷键"
        >
          <HelpCircle size={15} />
        </button>
      </div>

      {/* Bottom-Left Bar: Pan (Z) / Box-Select (X) / Connect (C) & Quick Add Node (V) */}
      <div className="floating-bar bar-bottom-left" onPointerDown={(e) => e.stopPropagation()}>
        <button
          className={`icon-btn ${toolMode === 'pan' ? 'active' : ''}`}
          onClick={() => {
            setPendingConnect(null);
            setToolMode('pan');
          }}
          title="平移画布模式 (Z)（按住 Shift 拖拽也可临时框选）"
        >
          <Hand size={14} />
          <span>平移</span>
        </button>
        <button
          className={`icon-btn ${toolMode === 'select' ? 'active' : ''}`}
          onClick={() => {
            setPendingConnect(null);
            setToolMode('select');
          }}
          title="框选多个节点一起移动与对齐 (X)（按住空格拖拽可临时平移）"
        >
          <BoxSelect size={14} />
          <span>框选</span>
        </button>
        <button
          className={`icon-btn ${toolMode === 'connect' ? 'active' : ''}`}
          onClick={() => {
            setPendingConnect(null);
            setToolMode((m) => (m === 'connect' ? 'pan' : 'connect'));
          }}
          title="连线模式 (C)：点击或拖拽一个节点，指向另一个已有节点画出单向箭头"
        >
          <ArrowRight size={14} />
          <span>连线</span>
        </button>
        <div className="bar-divider" />
        <button
          className="icon-btn primary"
          onClick={() => {
            const center = screenToWorld(window.innerWidth / 2, window.innerHeight / 2);
            const jitterX = (Math.random() - 0.5) * 80;
            const jitterY = (Math.random() - 0.5) * 60;
            createNodeAt(center.x + jitterX, center.y + jitterY);
          }}
          title="在视野中央新建节点 (V)（也可双击空白处或右键新建）"
        >
          <Plus size={14} />
          <span>新建节点</span>
        </button>
      </div>

      {/* Toggleable Minimap above Bottom-Right Bar */}
      {showMinimap && nodes.length > 0 && (
        <Minimap
          nodes={nodes}
          edges={edges}
          viewport={viewport}
          selectedNodeIds={selectedNodeIds}
          onMoveViewport={setViewport}
        />
      )}

      {/* Bottom-Right Bar: Counts, Minimap Toggle & Zoom */}
      <div className="floating-bar bar-bottom-right" onPointerDown={(e) => e.stopPropagation()}>
        <span className="stat-text">
          {nodes.length} 节点 · {edges.length} 关系
        </span>
        <div className="bar-divider" />
        <button
          className={`icon-btn ${showMinimap ? 'active' : ''}`}
          onClick={() => setShowMinimap((v) => !v)}
          title="显示 / 隐藏缩略导航图 (M)"
        >
          <MapIcon size={14} />
        </button>
        <button
          className="icon-btn"
          onClick={() =>
            setViewport((v) => {
              const nextZoom = Math.max(MIN_ZOOM, v.zoom / 1.18);
              const cx = window.innerWidth / 2;
              const cy = window.innerHeight / 2;
              const r = nextZoom / v.zoom;
              return { x: cx - (cx - v.x) * r, y: cy - (cy - v.y) * r, zoom: nextZoom };
            })
          }
          title="缩小"
        >
          <Minus size={14} />
        </button>
        <button
          className="icon-btn"
          style={{ minWidth: 46, fontSize: 12 }}
          onClick={() =>
            setViewport((v) => {
              const cx = window.innerWidth / 2;
              const cy = window.innerHeight / 2;
              const r = 1 / v.zoom;
              return { x: cx - (cx - v.x) * r, y: cy - (cy - v.y) * r, zoom: 1 };
            })
          }
          title="重置为 100%"
        >
          {Math.round(viewport.zoom * 100)}%
        </button>
        <button
          className="icon-btn"
          onClick={() =>
            setViewport((v) => {
              const nextZoom = Math.min(MAX_ZOOM, v.zoom * 1.18);
              const cx = window.innerWidth / 2;
              const cy = window.innerHeight / 2;
              const r = nextZoom / v.zoom;
              return { x: cx - (cx - v.x) * r, y: cy - (cy - v.y) * r, zoom: nextZoom };
            })
          }
          title="放大"
        >
          <Plus size={14} />
        </button>
        <button className="icon-btn" onClick={() => fitView()} title="适配全图 (Ctrl+0)">
          <Maximize2 size={14} />
        </button>
      </div>

      {/* Right Floating Inspector */}
      <Inspector
        selectedNodes={selectedNodes}
        selectedEdge={selectedEdge}
        allNodes={nodes}
        allEdges={edges}
        factions={factions}
        autoFocusNameToken={autoFocusNameToken}
        onOpenFactionManager={() => {
          setFileMenuOpen(false);
          setFactionManagerOpen(true);
        }}
        onUpdateNode={handleUpdateNode}
        onBulkUpdateNodes={handleBulkUpdateNodes}
        onAlignNodes={handleAlignNodes}
        onDeleteNodes={handleDeleteNodes}
        onStartConnectFromNode={startInspectorConnect}
        onConnectToExistingNode={createEdgeAndPrompt}
        onUpdateEdge={handleUpdateEdge}
        onSwapEdgeDirection={handleSwapEdgeDirection}
        onDeleteEdge={handleDeleteEdge}
        onSelectNode={(id) => {
          setSelectedNodeIds([id]);
          setSelectedEdgeId(null);
        }}
        onSelectEdge={(id) => {
          setSelectedNodeIds([]);
          setSelectedEdgeId(id);
        }}
        onClose={() => {
          setSelectedNodeIds([]);
          setSelectedEdgeId(null);
        }}
      />

      {/* Right-Click Context Menu */}
      {contextMenu && (
        <ContextMenu
          menu={contextMenu}
          onClose={() => setContextMenu(null)}
          onCreateNodeAt={createNodeAt}
          onFitView={() => fitView()}
          onSelectAll={() => {
            setSelectedNodeIds(nodesRef.current.map((n) => n.id));
            setSelectedEdgeId(null);
          }}
          onRenameNode={(nodeId) => {
            setSelectedNodeIds([nodeId]);
            setSelectedEdgeId(null);
            setAutoFocusNameToken((t) => t + 1);
          }}
          onStartConnectFromNode={startInspectorConnect}
          onDuplicateNode={(nodeId) => duplicateNodes([nodeId])}
          onDeleteNode={(nodeId) => handleDeleteNodes([nodeId])}
          onEditEdgeInline={openInlineEdgeEdit}
          onSwapEdgeDirection={handleSwapEdgeDirection}
          onChangeEdgeDirection={(edgeId, dir) =>
            handleUpdateEdge(edgeId, { direction: dir }, true)
          }
          onToggleEdgeStyle={(edgeId) => {
            const ed = edgesRef.current.find((x) => x.id === edgeId);
            if (ed) {
              handleUpdateEdge(
                edgeId,
                { style: ed.style === 'solid' ? 'dashed' : 'solid' },
                true
              );
            }
          }}
          onToggleEdgeCurve={(edgeId) => {
            const ed = edgesRef.current.find((x) => x.id === edgeId);
            if (ed) {
              const cur = ed.curve ?? 0;
              handleUpdateEdge(edgeId, { curve: Math.abs(cur) > 1 ? 0 : 95 }, true);
            }
          }}
          onDeleteEdge={handleDeleteEdge}
        />
      )}

      {/* Quick Inline Edge Creator / Editor Popover */}
      {inlineEdgePrompt && (
        <div
          className="inline-edge-popover"
          style={{ left: inlineEdgePrompt.screenX, top: inlineEdgePrompt.screenY }}
          onPointerDown={(e) => e.stopPropagation()}
        >
          <div style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--text-secondary)' }}>
            标注关系
          </div>
          <input
            ref={inlineEdgeInputRef}
            className="field-input"
            value={inlineEdgePrompt.label}
            placeholder="输入关系描述…"
            onChange={(e) => {
              const val = e.target.value;
              setInlineEdgePrompt((p) => (p ? { ...p, label: val } : null));
              handleUpdateEdge(inlineEdgePrompt.edgeId, { label: val });
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === 'Escape') {
                setInlineEdgePrompt(null);
              }
            }}
          />
          <div className="segment-row">
            {(
              [
                ['none', '无向 —'],
                ['forward', '单向 →'],
                ['both', '双向 ↔'],
              ] as [EdgeDirection, string][]
            ).map(([dir, text]) => (
              <button
                key={dir}
                className={`segment-btn ${inlineEdgePrompt.direction === dir ? 'active' : ''}`}
                onClick={() => {
                  setInlineEdgePrompt((p) => (p ? { ...p, direction: dir } : null));
                  handleUpdateEdge(inlineEdgePrompt.edgeId, { direction: dir }, true);
                }}
              >
                {text}
              </button>
            ))}
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 6 }}>
            <button
              className="pill-btn primary"
              style={{ padding: '5px 11px', fontSize: 12 }}
              onClick={() => setInlineEdgePrompt(null)}
            >
              <Check size={13} />
              确定
            </button>
          </div>
        </div>
      )}

      {/* Search Overlay (Ctrl+F) */}
      {searchOpen && (
        <div className="search-overlay" onPointerDown={(e) => e.stopPropagation()}>
          <div className="search-input-row">
            <Search size={15} style={{ color: 'var(--text-muted)' }} />
            <input
              ref={searchInputRef}
              value={searchQuery}
              placeholder="搜索节点名称、分组、副标题或描述…"
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setSearchIndex(0);
              }}
              onKeyDown={(e) => {
                if (e.key === 'ArrowDown') {
                  e.preventDefault();
                  setSearchIndex((i) => Math.min(searchResults.length - 1, i + 1));
                } else if (e.key === 'ArrowUp') {
                  e.preventDefault();
                  setSearchIndex((i) => Math.max(0, i - 1));
                } else if (e.key === 'Enter' && searchResults[searchIndex]) {
                  e.preventDefault();
                  jumpToNode(searchResults[searchIndex]);
                } else if (e.key === 'Escape') {
                  setSearchOpen(false);
                }
              }}
            />
            <button className="icon-btn" onClick={() => setSearchOpen(false)}>
              <X size={14} />
            </button>
          </div>
          <div className="search-results">
            {searchResults.length === 0 ? (
              <div
                style={{
                  padding: 14,
                  textAlign: 'center',
                  fontSize: 12.5,
                  color: 'var(--text-muted)',
                }}
              >
                没有找到匹配的节点
              </div>
            ) : (
              searchResults.map((n, idx) => (
                <button
                  key={n.id}
                  className={`search-result-item ${idx === searchIndex ? 'active' : ''}`}
                  onClick={() => jumpToNode(n)}
                >
                  <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span
                      className="node-dot"
                      style={{ background: NODE_PALETTE[n.color].dot }}
                    />
                    <span style={{ fontSize: 13, fontWeight: 500 }}>{n.name || '未命名'}</span>
                    {n.subtitle && (
                      <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                        {n.subtitle}
                      </span>
                    )}
                  </span>
                  {n.group && <span className="relation-chip-label">{n.group}</span>}
                </button>
              ))
            )}
          </div>
        </div>
      )}

      {/* Unsaved Changes Confirm Modal */}
      {pendingAction && (
        <div className="modal-backdrop" onPointerDown={(e) => e.stopPropagation()}>
          <div className="modal-card">
            <h3>有尚未保存的更改</h3>
            <p>
              当前图谱「{title || '未命名图谱'}」有未保存的编辑内容。是否先保存到本地文件？
            </p>
            <div className="modal-actions">
              <button className="pill-btn" onClick={() => setPendingAction(null)}>
                取消
              </button>
              <button
                className="pill-btn"
                style={{ color: 'var(--danger)' }}
                onClick={async () => {
                  const act = pendingAction;
                  setPendingAction(null);
                  setIsDirty(false);
                  void clearAutosave();
                  await executeAction(act);
                }}
              >
                不保存
              </button>
              <button
                className="pill-btn primary"
                onClick={async () => {
                  const act = pendingAction;
                  const ok = await doSave();
                  if (ok) {
                    setPendingAction(null);
                    await executeAction(act);
                  }
                }}
              >
                保存并继续
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Autosave Recovery Modal */}
      {recoveryDoc && (
        <div className="modal-backdrop" onPointerDown={(e) => e.stopPropagation()}>
          <div className="modal-card">
            <h3>发现上次未保存的草稿</h3>
            <p>
              检测到上次编辑的「{recoveryDoc.title}」（共 {recoveryDoc.nodes.length} 个节点，
              {recoveryDoc.edges.length} 条关系）尚未正式保存。是否恢复继续编辑？
            </p>
            <div className="modal-actions">
              <button
                className="pill-btn"
                onClick={() => {
                  setRecoveryDoc(null);
                  void clearAutosave();
                }}
              >
                丢弃草稿
              </button>
              <button
                className="pill-btn primary"
                onClick={() => {
                  applyLoadedDoc(recoveryDoc, null, true);
                  setRecoveryDoc(null);
                  showToast('已恢复未保存的草稿');
                }}
              >
                恢复草稿
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Shortcuts & Usage Help Modal */}
      {helpOpen && (
        <div className="modal-backdrop" onPointerDown={() => setHelpOpen(false)}>
          <div className="modal-card" onPointerDown={(e) => e.stopPropagation()}>
            <h3>操作指南与快捷键</h3>
            <div className="shortcut-grid">
              <div className="shortcut-row">
                <span>平移 / 框选 / 连线 / 新建节点</span>
                <kbd>Z / X / C / V</kbd>
              </div>
              <div className="shortcut-row">
                <span>快速延伸新节点 / 拖拽连向已有节点</span>
                <kbd>点击或拖拽四周 + 圆点</kbd>
              </div>
              <div className="shortcut-row">
                <span>弯曲连线 / 改接起点或终点</span>
                <kbd>拖动连线或线上圆点（双击拉直）</kbd>
              </div>
              <div className="shortcut-row">
                <span>水平 / 垂直自动回正吸附（按住 Alt 自由移动）</span>
                <kbd>拖动节点自动触发</kbd>
              </div>
              <div className="shortcut-row">
                <span>平移 / 缩放无边界画布</span>
                <kbd>拖拽空白 / 滚轮</kbd>
              </div>
              <div className="shortcut-row">
                <span>框选多节点（支持批量对齐与等距分布）</span>
                <kbd>Shift + 拖拽 / X</kbd>
              </div>
              <div className="shortcut-row">
                <span>方向键微调位置（Shift 每次 10px）</span>
                <kbd>↑ ↓ ← →</kbd>
              </div>
              <div className="shortcut-row">
                <span>复制 / 全选 / 重命名 / 搜索</span>
                <kbd>Ctrl+D / A / F2 / Ctrl+F</kbd>
              </div>
              <div className="shortcut-row">
                <span>聚焦高亮 / 缩略导航图</span>
                <kbd>H / M</kbd>
              </div>
              <div className="shortcut-row">
                <span>保存 / 撤销 / 重做 / 删除</span>
                <kbd>Ctrl+S / Z / Y / Del</kbd>
              </div>
            </div>
            <div className="modal-actions">
              <button className="pill-btn primary" onClick={() => setHelpOpen(false)}>
                知道了
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Toast Feedback */}
      {toast && <div className="toast-pill">{toast}</div>}
    </div>
  );
}
