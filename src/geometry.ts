import { GraphEdge, GraphNode } from './types';

export interface NodeSize {
  width: number;
  height: number;
}

export interface Point {
  x: number;
  y: number;
}

export interface ComputedEdge {
  edge: GraphEdge;
  path: string;
  start: Point;
  end: Point;
  control: Point;
  labelPos: Point;
  bendHandlePos: Point;
  bendHandleT: number;
  mid: Point;
  normal: Point;
  curvature: number;
  isCurved: boolean;
}

function measureTextWidth(text: string, fontSize: number): number {
  let units = 0;
  for (const ch of text) {
    const code = ch.codePointAt(0) ?? 0;
    if (
      (code >= 0x2e80 && code <= 0x9fff) ||
      (code >= 0xac00 && code <= 0xd7af) ||
      (code >= 0xff00 && code <= 0xffef)
    ) {
      units += 1.04;
    } else if (code >= 65 && code <= 90) {
      units += 0.68;
    } else if (ch === ' ') {
      units += 0.34;
    } else {
      units += 0.56;
    }
  }
  return units * fontSize;
}

export function getNodeSize(node: GraphNode): NodeSize {
  const nameW = measureTextWidth(node.name || '未命名', 14.5);
  const subW = node.subtitle ? measureTextWidth(node.subtitle, 11.5) : 0;
  const groupW = node.group ? measureTextWidth(node.group, 10.5) + 18 : 0;
  const topLineW = 14 + nameW + (groupW ? 8 + groupW : 0);
  const contentW = Math.max(topLineW, subW + 14);
  const width = Math.max(108, Math.min(260, Math.ceil(contentW + 32)));
  const height = node.subtitle ? 56 : 42;
  return { width, height };
}

/**
 * Intersect ray from rectangle center (cx, cy) toward (tx, ty) with
 * the rectangle boundary expanded by `pad` pixels.
 */
export function rectBoundaryPoint(
  cx: number,
  cy: number,
  width: number,
  height: number,
  tx: number,
  ty: number,
  pad = 4
): Point {
  const dx = tx - cx;
  const dy = ty - cy;
  if (Math.abs(dx) < 1e-4 && Math.abs(dy) < 1e-4) {
    return { x: cx, y: cy };
  }
  const hw = width / 2 + pad;
  const hh = height / 2 + pad;

  const sx = Math.abs(dx) > 1e-6 ? hw / Math.abs(dx) : Infinity;
  const sy = Math.abs(dy) > 1e-6 ? hh / Math.abs(dy) : Infinity;
  const t = Math.min(sx, sy);

  return {
    x: cx + dx * t,
    y: cy + dy * t,
  };
}

export function computeEdgesGeometry(
  edges: GraphEdge[],
  nodeMap: Map<string, GraphNode>,
  sizeMap?: Map<string, NodeSize>
): ComputedEdge[] {
  // Group edges between the same unordered node pair so multiple relationships fan out cleanly
  const pairGroups = new Map<string, GraphEdge[]>();
  for (const edge of edges) {
    const key =
      edge.source < edge.target
        ? `${edge.source}__${edge.target}`
        : `${edge.target}__${edge.source}`;
    const list = pairGroups.get(key);
    if (list) list.push(edge);
    else pairGroups.set(key, [edge]);
  }

  const results: ComputedEdge[] = [];

  for (const group of pairGroups.values()) {
    const count = group.length;
    group.forEach((edge, idx) => {
      const src = nodeMap.get(edge.source);
      const tgt = nodeMap.get(edge.target);
      if (!src || !tgt) return;

      const srcSize = sizeMap?.get(src.id) ?? getNodeSize(src);
      const tgtSize = sizeMap?.get(tgt.id) ?? getNodeSize(tgt);

      // Canonical direction for stable perpendicular normal
      const canonicalReversed = edge.source > edge.target;
      const a = canonicalReversed ? tgt : src;
      const b = canonicalReversed ? src : tgt;

      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy) || 1;
      const nx = -dy / dist;
      const ny = dx / dist;

      const offsetIndex = idx - (count - 1) / 2;
      const explicitCurve =
        typeof edge.curve === 'number' && Number.isFinite(edge.curve) ? edge.curve : 0;
      const curvature =
        Math.abs(explicitCurve) > 0.5
          ? explicitCurve
          : count === 1
            ? 0
            : offsetIndex * 54;
      const isCurved = Math.abs(curvature) > 0.5;

      const midX = (src.x + tgt.x) / 2;
      const midY = (src.y + tgt.y) / 2;
      const ctrlX = midX + nx * curvature;
      const ctrlY = midY + ny * curvature;

      const startPad = edge.direction === 'both' ? 7 : 3;
      const endPad = edge.direction === 'forward' || edge.direction === 'both' ? 7 : 3;

      const start = rectBoundaryPoint(
        src.x,
        src.y,
        srcSize.width,
        srcSize.height,
        isCurved ? ctrlX : tgt.x,
        isCurved ? ctrlY : tgt.y,
        startPad
      );

      const end = rectBoundaryPoint(
        tgt.x,
        tgt.y,
        tgtSize.width,
        tgtSize.height,
        isCurved ? ctrlX : src.x,
        isCurved ? ctrlY : src.y,
        endPad
      );

      const evalCurveAt = (t: number): Point => {
        if (!isCurved) {
          return {
            x: start.x + (end.x - start.x) * t,
            y: start.y + (end.y - start.y) * t,
          };
        }
        const omt = 1 - t;
        return {
          x: omt * omt * start.x + 2 * omt * t * ctrlX + t * t * end.x,
          y: omt * omt * start.y + 2 * omt * t * ctrlY + t * t * end.y,
        };
      };

      const path = !isCurved
        ? `M ${start.x.toFixed(2)} ${start.y.toFixed(2)} L ${end.x.toFixed(2)} ${end.y.toFixed(2)}`
        : `M ${start.x.toFixed(2)} ${start.y.toFixed(2)} Q ${ctrlX.toFixed(2)} ${ctrlY.toFixed(2)} ${end.x.toFixed(2)} ${end.y.toFixed(2)}`;

      const labelPos = evalCurveAt(0.5);
      // Place bend handle at t=0.28 when a label pill occupies t=0.5 so it is never hidden behind text
      const bendHandleT = edge.label.trim() ? 0.28 : 0.5;
      const bendHandlePos = evalCurveAt(bendHandleT);

      results.push({
        edge,
        path,
        start,
        end,
        control: { x: ctrlX, y: ctrlY },
        labelPos,
        bendHandlePos,
        bendHandleT,
        mid: { x: midX, y: midY },
        normal: { x: nx, y: ny },
        curvature,
        isCurved,
      });
    });
  }

  return results;
}

export interface AlignmentGuide {
  orientation: 'horizontal' | 'vertical';
  coord: number; // world y for horizontal, world x for vertical
  from: number; // world x1 (horizontal) or y1 (vertical)
  to: number; // world x2 (horizontal) or y2 (vertical)
}

export interface SnapResult {
  dx: number;
  dy: number;
  guides: AlignmentGuide[];
}

/**
 * Compute smart horizontal/vertical alignment snapping when dragging node(s).
 * Snaps to exact X or Y center alignment with other nodes (prioritizing directly connected nodes
 * so arrows naturally straighten into crisp horizontal or vertical lines!).
 */
export function computeAlignmentSnap(
  candidateX: number,
  candidateY: number,
  dragIdSet: Set<string>,
  allNodes: GraphNode[],
  connectedNeighborIds: Set<string>,
  thresholdWorld: number
): SnapResult {
  let bestDx = 0;
  let bestDistX = thresholdWorld + 1;
  let bestScoreX = Infinity;
  let snapXCoord: number | null = null;

  let bestDy = 0;
  let bestDistY = thresholdWorld + 1;
  let bestScoreY = Infinity;
  let snapYCoord: number | null = null;

  for (const other of allNodes) {
    if (dragIdSet.has(other.id)) continue;
    const isNeighbor = connectedNeighborIds.has(other.id);
    // Slightly favor directly connected neighbors so arrows straighten effortlessly
    const priorityPenalty = isNeighbor ? 0 : 1.5;

    const distX = Math.abs(other.x - candidateX);
    if (distX <= thresholdWorld) {
      const scoreX = distX + priorityPenalty;
      if (scoreX < bestScoreX || (scoreX === bestScoreX && distX < bestDistX)) {
        bestScoreX = scoreX;
        bestDistX = distX;
        bestDx = other.x - candidateX;
        snapXCoord = other.x;
      }
    }

    const distY = Math.abs(other.y - candidateY);
    if (distY <= thresholdWorld) {
      const scoreY = distY + priorityPenalty;
      if (scoreY < bestScoreY || (scoreY === bestScoreY && distY < bestDistY)) {
        bestScoreY = scoreY;
        bestDistY = distY;
        bestDy = other.y - candidateY;
        snapYCoord = other.y;
      }
    }
  }

  const finalX = candidateX + bestDx;
  const finalY = candidateY + bestDy;
  const guides: AlignmentGuide[] = [];

  if (snapXCoord !== null) {
    let minY = finalY;
    let maxY = finalY;
    for (const other of allNodes) {
      if (!dragIdSet.has(other.id) && Math.abs(other.x - snapXCoord) < 0.5) {
        minY = Math.min(minY, other.y);
        maxY = Math.max(maxY, other.y);
      }
    }
    guides.push({
      orientation: 'vertical',
      coord: snapXCoord,
      from: minY - 48,
      to: maxY + 48,
    });
  }

  if (snapYCoord !== null) {
    let minX = finalX;
    let maxX = finalX;
    for (const other of allNodes) {
      if (!dragIdSet.has(other.id) && Math.abs(other.y - snapYCoord) < 0.5) {
        minX = Math.min(minX, other.x);
        maxX = Math.max(maxX, other.x);
      }
    }
    guides.push({
      orientation: 'horizontal',
      coord: snapYCoord,
      from: minX - 64,
      to: maxX + 64,
    });
  }

  return { dx: bestDx, dy: bestDy, guides };
}

export function computeGraphBounds(nodes: GraphNode[]) {
  if (nodes.length === 0) {
    return { minX: -200, maxX: 200, minY: -150, maxY: 150, width: 400, height: 300 };
  }
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const n of nodes) {
    const s = getNodeSize(n);
    minX = Math.min(minX, n.x - s.width / 2);
    maxX = Math.max(maxX, n.x + s.width / 2);
    minY = Math.min(minY, n.y - s.height / 2);
    maxY = Math.max(maxY, n.y + s.height / 2);
  }
  return {
    minX,
    maxX,
    minY,
    maxY,
    width: Math.max(1, maxX - minX),
    height: Math.max(1, maxY - minY),
  };
}
