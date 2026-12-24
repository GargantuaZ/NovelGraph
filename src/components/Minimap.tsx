import React, { useMemo, useRef } from 'react';
import { computeGraphBounds } from '../geometry';
import { GraphEdge, GraphNode, NODE_PALETTE, Viewport } from '../types';

interface MinimapProps {
  nodes: GraphNode[];
  edges: GraphEdge[];
  viewport: Viewport;
  selectedNodeIds: string[];
  onMoveViewport: (vp: Viewport) => void;
}

const MAP_W = 172;
const MAP_H = 112;
const MAP_PAD = 12;

export const Minimap: React.FC<MinimapProps> = ({
  nodes,
  edges,
  viewport,
  selectedNodeIds,
  onMoveViewport,
}) => {
  const svgRef = useRef<SVGSVGElement>(null);

  const layout = useMemo(() => {
    const viewMinX = -viewport.x / viewport.zoom;
    const viewMinY = -viewport.y / viewport.zoom;
    const viewW = window.innerWidth / viewport.zoom;
    const viewH = window.innerHeight / viewport.zoom;

    const gb = computeGraphBounds(nodes);
    const minX = Math.min(gb.minX - 120, viewMinX - 80);
    const maxX = Math.max(gb.maxX + 120, viewMinX + viewW + 80);
    const minY = Math.min(gb.minY - 120, viewMinY - 80);
    const maxY = Math.max(gb.maxY + 120, viewMinY + viewH + 80);

    const worldW = Math.max(1, maxX - minX);
    const worldH = Math.max(1, maxY - minY);
    const scale = Math.min(
      (MAP_W - MAP_PAD * 2) / worldW,
      (MAP_H - MAP_PAD * 2) / worldH
    );
    const offsetX = MAP_PAD + (MAP_W - MAP_PAD * 2 - worldW * scale) / 2;
    const offsetY = MAP_PAD + (MAP_H - MAP_PAD * 2 - worldH * scale) / 2;

    const toMap = (wx: number, wy: number) => ({
      x: offsetX + (wx - minX) * scale,
      y: offsetY + (wy - minY) * scale,
    });

    const toWorld = (mx: number, my: number) => ({
      x: minX + (mx - offsetX) / scale,
      y: minY + (my - offsetY) / scale,
    });

    const vpTopLeft = toMap(viewMinX, viewMinY);
    return {
      toMap,
      toWorld,
      vpRect: {
        x: vpTopLeft.x,
        y: vpTopLeft.y,
        w: Math.max(10, viewW * scale),
        h: Math.max(8, viewH * scale),
      },
    };
  }, [nodes, viewport]);

  const nodeMap = useMemo(() => new Map(nodes.map((n) => [n.id, n])), [nodes]);
  const selectedSet = useMemo(() => new Set(selectedNodeIds), [selectedNodeIds]);

  const centerOnClientPoint = (clientX: number, clientY: number) => {
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect) return;
    const mx = clientX - rect.left;
    const my = clientY - rect.top;
    const worldPt = layout.toWorld(mx, my);
    onMoveViewport({
      x: window.innerWidth / 2 - worldPt.x * viewport.zoom,
      y: window.innerHeight / 2 - worldPt.y * viewport.zoom,
      zoom: viewport.zoom,
    });
  };

  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    e.stopPropagation();
    if (e.button !== 0) return;
    centerOnClientPoint(e.clientX, e.clientY);

    const onMove = (ev: PointerEvent) => {
      centerOnClientPoint(ev.clientX, ev.clientY);
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  return (
    <div className="minimap-card" onPointerDown={(e) => e.stopPropagation()}>
      <svg
        ref={svgRef}
        width={MAP_W}
        height={MAP_H}
        className="minimap-svg"
        onPointerDown={handlePointerDown}
      >
        {edges.map((edge) => {
          const s = nodeMap.get(edge.source);
          const t = nodeMap.get(edge.target);
          if (!s || !t) return null;
          const p1 = layout.toMap(s.x, s.y);
          const p2 = layout.toMap(t.x, t.y);
          return (
            <line
              key={edge.id}
              x1={p1.x}
              y1={p1.y}
              x2={p2.x}
              y2={p2.y}
              stroke="var(--edge-stroke)"
              strokeWidth={1}
              opacity={0.45}
            />
          );
        })}

        {nodes.map((node) => {
          const p = layout.toMap(node.x, node.y);
          const isSel = selectedSet.has(node.id);
          return (
            <circle
              key={node.id}
              cx={p.x}
              cy={p.y}
              r={isSel ? 3.2 : 2.3}
              fill={NODE_PALETTE[node.color]?.dot ?? '#8C8981'}
              stroke={isSel ? 'var(--text-primary)' : 'none'}
              strokeWidth={isSel ? 1 : 0}
            />
          );
        })}

        <rect
          x={layout.vpRect.x}
          y={layout.vpRect.y}
          width={layout.vpRect.w}
          height={layout.vpRect.h}
          rx={3}
          fill="var(--marquee-bg)"
          stroke="var(--marquee-border)"
          strokeWidth={1}
        />
      </svg>
    </div>
  );
};
