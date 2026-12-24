export type ThemeMode = 'light' | 'dark';

export type NodeColorKey =
  | 'neutral'
  | 'sand'
  | 'ochre'
  | 'amber'
  | 'tangerine'
  | 'terracotta'
  | 'rose'
  | 'plum'
  | 'violet'
  | 'indigo'
  | 'slate'
  | 'sky'
  | 'teal'
  | 'jade'
  | 'sage'
  | 'olive';

export type EdgeDirection = 'none' | 'forward' | 'both';
export type EdgeLineStyle = 'solid' | 'dashed';

export interface GraphNode {
  id: string;
  name: string;
  subtitle: string;
  group: string;
  description: string;
  color: NodeColorKey;
  x: number;
  y: number;
}

export interface GraphEdge {
  id: string;
  source: string;
  target: string;
  label: string;
  notes: string;
  direction: EdgeDirection;
  style: EdgeLineStyle;
  curve?: number;
}

export interface FactionItem {
  id: string;
  name: string;
  color: NodeColorKey;
}

export interface Viewport {
  x: number;
  y: number;
  zoom: number;
}

export interface GraphDocument {
  version: number;
  app: 'NovelGraph';
  title: string;
  updatedAt: string;
  viewport?: Viewport;
  factions: FactionItem[];
  nodes: GraphNode[];
  edges: GraphEdge[];
}

export interface FilePayload {
  path: string;
  name: string;
  content: string;
}

export interface SaveResult {
  path: string;
  name: string;
}

export interface RecentFile {
  path: string;
  name: string;
  exists: boolean;
}

export interface PaletteTokens {
  label: string;
  dot: string;
  light: {
    bg: string;
    border: string;
    selectedBorder: string;
    badgeBg: string;
    badgeText: string;
  };
  dark: {
    bg: string;
    border: string;
    selectedBorder: string;
    badgeBg: string;
    badgeText: string;
  };
}

export const NODE_PALETTE: Record<NodeColorKey, PaletteTokens> = {
  neutral: {
    label: '素白',
    dot: '#8C8981',
    light: {
      bg: '#FFFFFF',
      border: '#DCD7CC',
      selectedBorder: '#2C2E33',
      badgeBg: '#F1EFE9',
      badgeText: '#5F6368',
    },
    dark: {
      bg: '#1E2126',
      border: '#343942',
      selectedBorder: '#E6E2D8',
      badgeBg: '#2A2E36',
      badgeText: '#A8AFB8',
    },
  },
  amber: {
    label: '暖杏',
    dot: '#C88A3B',
    light: {
      bg: '#FDF9F2',
      border: '#E5CFA8',
      selectedBorder: '#B07428',
      badgeBg: '#F7EAD2',
      badgeText: '#8A5B1F',
    },
    dark: {
      bg: '#242019',
      border: '#59472D',
      selectedBorder: '#D99E4E',
      badgeBg: '#362C1D',
      badgeText: '#E2B676',
    },
  },
  terracotta: {
    label: '朱砂',
    dot: '#C46854',
    light: {
      bg: '#FDF6F4',
      border: '#E8C4BC',
      selectedBorder: '#AD4E3B',
      badgeBg: '#F8E3DE',
      badgeText: '#8E3E2E',
    },
    dark: {
      bg: '#261D1C',
      border: '#5C3832',
      selectedBorder: '#DA7E6A',
      badgeBg: '#3A2623',
      badgeText: '#E79F90',
    },
  },
  sage: {
    label: '青竹',
    dot: '#5C8D6B',
    light: {
      bg: '#F4FAF6',
      border: '#C2DCCB',
      selectedBorder: '#437352',
      badgeBg: '#E1F0E6',
      badgeText: '#356042',
    },
    dark: {
      bg: '#1A231E',
      border: '#324E3D',
      selectedBorder: '#75A885',
      badgeBg: '#23352A',
      badgeText: '#96C3A4',
    },
  },
  teal: {
    label: '黛青',
    dot: '#4A8994',
    light: {
      bg: '#F3F9FA',
      border: '#BEDBE0',
      selectedBorder: '#35707B',
      badgeBg: '#DFF0F2',
      badgeText: '#2A5C66',
    },
    dark: {
      bg: '#192326',
      border: '#2E4C54',
      selectedBorder: '#66A6B2',
      badgeBg: '#21353B',
      badgeText: '#8CC3CD',
    },
  },
  slate: {
    label: '石青',
    dot: '#5D789C',
    light: {
      bg: '#F4F7FB',
      border: '#C6D4E6',
      selectedBorder: '#425E84',
      badgeBg: '#E3ECF7',
      badgeText: '#364F72',
    },
    dark: {
      bg: '#1B2028',
      border: '#34445B',
      selectedBorder: '#7A97BD',
      badgeBg: '#243041',
      badgeText: '#9CB4D4',
    },
  },
  indigo: {
    label: '靛蓝',
    dot: '#6F6BA8',
    light: {
      bg: '#F6F5FB',
      border: '#CFCDE8',
      selectedBorder: '#555091',
      badgeBg: '#E8E6F7',
      badgeText: '#47437E',
    },
    dark: {
      bg: '#1E1D28',
      border: '#3E3B5E',
      selectedBorder: '#8D89C7',
      badgeBg: '#2B2942',
      badgeText: '#B0ACDF',
    },
  },
  plum: {
    label: '梅紫',
    dot: '#9E6284',
    light: {
      bg: '#FBF5F8',
      border: '#E3C6D6',
      selectedBorder: '#83496B',
      badgeBg: '#F4E2EC',
      badgeText: '#703D5B',
    },
    dark: {
      bg: '#251D22',
      border: '#563649',
      selectedBorder: '#BB7D9F',
      badgeBg: '#382430',
      badgeText: '#D5A2BE',
    },
  },
  sand: {
    label: '檀棕',
    dot: '#9C7D5E',
    light: {
      bg: '#FAF7F3',
      border: '#DFD2C3',
      selectedBorder: '#7D6044',
      badgeBg: '#EFE6DC',
      badgeText: '#684F37',
    },
    dark: {
      bg: '#231F1B',
      border: '#524436',
      selectedBorder: '#B99878',
      badgeBg: '#332B23',
      badgeText: '#CFB396',
    },
  },
  ochre: {
    label: '姜黄',
    dot: '#B89635',
    light: {
      bg: '#FCFBF2',
      border: '#E5DCAB',
      selectedBorder: '#947620',
      badgeBg: '#F4EECA',
      badgeText: '#785F19',
    },
    dark: {
      bg: '#242218',
      border: '#574E2B',
      selectedBorder: '#D2B152',
      badgeBg: '#342F1C',
      badgeText: '#E0C678',
    },
  },
  tangerine: {
    label: '橘丹',
    dot: '#CF7443',
    light: {
      bg: '#FDF7F3',
      border: '#EBC8B4',
      selectedBorder: '#B2592B',
      badgeBg: '#F8E5D9',
      badgeText: '#914722',
    },
    dark: {
      bg: '#261E19',
      border: '#5E3E2C',
      selectedBorder: '#E38D5E',
      badgeBg: '#39271E',
      badgeText: '#ECAA84',
    },
  },
  rose: {
    label: '胭脂',
    dot: '#C26478',
    light: {
      bg: '#FDF5F7',
      border: '#E9C4CC',
      selectedBorder: '#A3485C',
      badgeBg: '#F7E1E6',
      badgeText: '#873B4C',
    },
    dark: {
      bg: '#261C1F',
      border: '#5B353F',
      selectedBorder: '#DC7F93',
      badgeBg: '#392329',
      badgeText: '#E8A1B0',
    },
  },
  violet: {
    label: '藕荷',
    dot: '#846CA6',
    light: {
      bg: '#F8F6FB',
      border: '#D7CCE6',
      selectedBorder: '#69518C',
      badgeBg: '#ECE6F5',
      badgeText: '#584277',
    },
    dark: {
      bg: '#211D27',
      border: '#483C5C',
      selectedBorder: '#A38BC4',
      badgeBg: '#30293E',
      badgeText: '#C1B0DC',
    },
  },
  sky: {
    label: '晴蓝',
    dot: '#4B86B4',
    light: {
      bg: '#F3F8FC',
      border: '#BDD7EA',
      selectedBorder: '#356C97',
      badgeBg: '#DFEEF8',
      badgeText: '#2A597D',
    },
    dark: {
      bg: '#192128',
      border: '#2E495F',
      selectedBorder: '#6AA4D1',
      badgeBg: '#223342',
      badgeText: '#92BFE3',
    },
  },
  jade: {
    label: '碧玉',
    dot: '#48917D',
    light: {
      bg: '#F2FAF7',
      border: '#BCE0D5',
      selectedBorder: '#337563',
      badgeBg: '#DEF2EC',
      badgeText: '#286051',
    },
    dark: {
      bg: '#182421',
      border: '#2C5147',
      selectedBorder: '#64B09B',
      badgeBg: '#213832',
      badgeText: '#8CCBB9',
    },
  },
  olive: {
    label: '苔绿',
    dot: '#7E8F4E',
    light: {
      bg: '#F7FAF2',
      border: '#D2DDBB',
      selectedBorder: '#637338',
      badgeBg: '#EAF0DD',
      badgeText: '#515E2D',
    },
    dark: {
      bg: '#1E231A',
      border: '#434E2E',
      selectedBorder: '#9CB06A',
      badgeBg: '#2C3420',
      badgeText: '#BACB8E',
    },
  },
};

export const NODE_COLOR_KEYS: NodeColorKey[] = [
  'neutral',
  'sand',
  'ochre',
  'amber',
  'tangerine',
  'terracotta',
  'rose',
  'plum',
  'violet',
  'indigo',
  'slate',
  'sky',
  'teal',
  'jade',
  'sage',
  'olive',
];

export function createId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export function createEmptyDocument(title = '未命名图谱'): GraphDocument {
  return {
    version: 1,
    app: 'NovelGraph',
    title,
    updatedAt: new Date().toISOString(),
    factions: [],
    nodes: [],
    edges: [],
  };
}

export function normalizeDocument(raw: unknown, fallbackTitle = '未命名图谱'): GraphDocument {
  if (!raw || typeof raw !== 'object') {
    throw new Error('文件内容不是有效的 JSON 对象');
  }
  const obj = raw as Record<string, unknown>;
  if (!Array.isArray(obj.nodes) || !Array.isArray(obj.edges)) {
    throw new Error('缺少 nodes 或 edges 字段，不是有效的 NovelGraph 文件');
  }

  const validColors = new Set<string>(NODE_COLOR_KEYS);
  const nodes: GraphNode[] = obj.nodes
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((item) => ({
      id: typeof item.id === 'string' && item.id ? item.id : createId('node'),
      name: typeof item.name === 'string' ? item.name : '未命名节点',
      subtitle: typeof item.subtitle === 'string' ? item.subtitle : '',
      group: typeof item.group === 'string' ? item.group : '',
      description: typeof item.description === 'string' ? item.description : '',
      color:
        typeof item.color === 'string' && validColors.has(item.color)
          ? (item.color as NodeColorKey)
          : 'neutral',
      x: typeof item.x === 'number' && Number.isFinite(item.x) ? item.x : 0,
      y: typeof item.y === 'number' && Number.isFinite(item.y) ? item.y : 0,
    }));

  const nodeIds = new Set(nodes.map((n) => n.id));
  const edges: GraphEdge[] = obj.edges
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .filter(
      (item) =>
        typeof item.source === 'string' &&
        typeof item.target === 'string' &&
        nodeIds.has(item.source) &&
        nodeIds.has(item.target) &&
        item.source !== item.target
    )
    .map((item) => ({
      id: typeof item.id === 'string' && item.id ? item.id : createId('edge'),
      source: item.source as string,
      target: item.target as string,
      label: typeof item.label === 'string' ? item.label : '',
      notes: typeof item.notes === 'string' ? item.notes : '',
      direction:
        item.direction === 'none' || item.direction === 'forward' || item.direction === 'both'
          ? item.direction
          : 'forward',
      style: item.style === 'dashed' ? 'dashed' : 'solid',
      curve:
        typeof item.curve === 'number' && Number.isFinite(item.curve)
          ? Math.max(-480, Math.min(480, Math.round(item.curve)))
          : 0,
    }));

  let viewport: Viewport | undefined;
  if (obj.viewport && typeof obj.viewport === 'object') {
    const vp = obj.viewport as Record<string, unknown>;
    if (
      typeof vp.x === 'number' &&
      typeof vp.y === 'number' &&
      typeof vp.zoom === 'number' &&
      Number.isFinite(vp.x) &&
      Number.isFinite(vp.y) &&
      Number.isFinite(vp.zoom) &&
      vp.zoom > 0.05 &&
      vp.zoom < 10
    ) {
      viewport = { x: vp.x, y: vp.y, zoom: vp.zoom };
    }
  }

  // Load explicit factions, and also back-fill any legacy node.group values missing from factions
  const factions: FactionItem[] = [];
  const seenFactionNames = new Set<string>();
  if (Array.isArray(obj.factions)) {
    for (const item of obj.factions) {
      if (!item || typeof item !== 'object') continue;
      const rec = item as Record<string, unknown>;
      const fname = typeof rec.name === 'string' ? rec.name.trim() : '';
      if (!fname || seenFactionNames.has(fname)) continue;
      seenFactionNames.add(fname);
      factions.push({
        id: typeof rec.id === 'string' && rec.id ? rec.id : createId('fac'),
        name: fname,
        color:
          typeof rec.color === 'string' && validColors.has(rec.color)
            ? (rec.color as NodeColorKey)
            : 'neutral',
      });
    }
  }
  for (const n of nodes) {
    const g = n.group.trim();
    if (g && !seenFactionNames.has(g)) {
      seenFactionNames.add(g);
      factions.push({
        id: createId('fac'),
        name: g,
        color: n.color,
      });
    }
  }

  const rawTitle = typeof obj.title === 'string' ? obj.title.trim() : '';
  const resolvedTitle =
    rawTitle && rawTitle !== '未命名图谱' ? rawTitle : fallbackTitle || '未命名图谱';

  return {
    version: 1,
    app: 'NovelGraph',
    title: resolvedTitle,
    updatedAt: typeof obj.updatedAt === 'string' ? obj.updatedAt : new Date().toISOString(),
    viewport,
    factions,
    nodes,
    edges,
  };
}
