import { computeEdgesGeometry, computeGraphBounds, getNodeSize } from './geometry';
import { GraphEdge, GraphNode, NODE_PALETTE, ThemeMode } from './types';

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function estimateLabelWidth(text: string): number {
  let units = 0;
  for (const ch of text) {
    const code = ch.codePointAt(0) ?? 0;
    units += code >= 0x2e80 ? 1.05 : 0.6;
  }
  return Math.max(28, units * 12 + 16);
}

export function buildExportSvg(
  title: string,
  nodes: GraphNode[],
  edges: GraphEdge[],
  theme: ThemeMode
): { svg: string; width: number; height: number } {
  const pad = 72;
  const bounds = computeGraphBounds(nodes);
  const width = Math.max(480, Math.ceil(bounds.width + pad * 2));
  const height = Math.max(320, Math.ceil(bounds.height + pad * 2 + 28));
  const offsetX = -bounds.minX + pad;
  const offsetY = -bounds.minY + pad + 20;

  const isDark = theme === 'dark';
  const bg = isDark ? '#141619' : '#F7F5F0';
  const dotColor = isDark ? '#272B32' : '#DDD8CE';
  const edgeStroke = isDark ? '#68717E' : '#969084';
  const labelBg = isDark ? '#1D2026' : '#FFFFFF';
  const labelBorder = isDark ? '#323842' : '#E2DDD2';
  const labelText = isDark ? '#D7D5CE' : '#43474D';
  const titleColor = isDark ? '#8F96A0' : '#7A766E';
  const nodeNameColor = isDark ? '#ECEAE4' : '#1E2126';
  const nodeSubColor = isDark ? '#98A0AB' : '#70757D';

  const nodeMap = new Map(nodes.map((n) => [n.id, n]));
  const computedEdges = computeEdgesGeometry(edges, nodeMap);

  const fontFamily =
    '&quot;PingFang SC&quot;, &quot;Microsoft YaHei UI&quot;, &quot;Segoe UI&quot;, sans-serif';

  const edgesSvg = computedEdges
    .map((ce) => {
      const dash = ce.edge.style === 'dashed' ? ' stroke-dasharray="6 5"' : '';
      const markerEnd =
        ce.edge.direction === 'forward' || ce.edge.direction === 'both'
          ? ' marker-end="url(#ng-arrow-end)"'
          : '';
      const markerStart =
        ce.edge.direction === 'both' ? ' marker-start="url(#ng-arrow-start)"' : '';

      let labelSvg = '';
      if (ce.edge.label.trim()) {
        const lw = estimateLabelWidth(ce.edge.label.trim());
        const lh = 22;
        const lx = ce.labelPos.x - lw / 2;
        const ly = ce.labelPos.y - lh / 2;
        labelSvg = `
          <g>
            <rect x="${lx.toFixed(2)}" y="${ly.toFixed(2)}" width="${lw.toFixed(2)}" height="${lh}" rx="11" fill="${labelBg}" stroke="${labelBorder}" stroke-width="1"/>
            <text x="${ce.labelPos.x.toFixed(2)}" y="${(ce.labelPos.y + 4).toFixed(2)}" text-anchor="middle" font-size="11.5" font-weight="500" fill="${labelText}" font-family="${fontFamily}">${escapeXml(ce.edge.label.trim())}</text>
          </g>`;
      }

      return `<g>
        <path d="${ce.path}" fill="none" stroke="${edgeStroke}" stroke-width="1.6" stroke-linecap="round"${dash}${markerStart}${markerEnd}/>
        ${labelSvg}
      </g>`;
    })
    .join('\n');

  const nodesSvg = nodes
    .map((node) => {
      const size = getNodeSize(node);
      const pal = NODE_PALETTE[node.color] ?? NODE_PALETTE.neutral;
      const tok = isDark ? pal.dark : pal.light;
      const x = node.x - size.width / 2;
      const y = node.y - size.height / 2;
      const hasSub = Boolean(node.subtitle.trim());
      const nameY = hasSub ? y + 23 : y + size.height / 2 + 5;
      const dotY = hasSub ? y + 18 : y + size.height / 2;

      const subSvg = hasSub
        ? `<text x="${(x + 28).toFixed(2)}" y="${(y + 42).toFixed(2)}" font-size="11.5" fill="${nodeSubColor}" font-family="${fontFamily}">${escapeXml(node.subtitle.trim())}</text>`
        : '';

      let groupBadgeSvg = '';
      if (node.group.trim()) {
        const gText = node.group.trim();
        const gw = Math.max(26, estimateLabelWidth(gText) - 4);
        const gh = 18;
        const gx = x + size.width - gw - 10;
        const gy = dotY - gh / 2;
        groupBadgeSvg = `
          <rect x="${gx.toFixed(2)}" y="${gy.toFixed(2)}" width="${gw.toFixed(2)}" height="${gh}" rx="9" fill="${tok.badgeBg}"/>
          <text x="${(gx + gw / 2).toFixed(2)}" y="${(gy + 12.5).toFixed(2)}" text-anchor="middle" font-size="10.5" font-weight="500" fill="${tok.badgeText}" font-family="${fontFamily}">${escapeXml(gText)}</text>`;
      }

      return `<g filter="url(#ng-shadow)">
        <rect x="${x.toFixed(2)}" y="${y.toFixed(2)}" width="${size.width}" height="${size.height}" rx="12" fill="${tok.bg}" stroke="${tok.border}" stroke-width="1.4"/>
        <circle cx="${(x + 17).toFixed(2)}" cy="${dotY.toFixed(2)}" r="4.2" fill="${pal.dot}"/>
        <text x="${(x + 28).toFixed(2)}" y="${nameY.toFixed(2)}" font-size="14" font-weight="600" fill="${nodeNameColor}" font-family="${fontFamily}">${escapeXml(node.name || '未命名')}</text>
        ${groupBadgeSvg}
        ${subSvg}
      </g>`;
    })
    .join('\n');

  const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
  <defs>
    <pattern id="ng-dots" width="24" height="24" patternUnits="userSpaceOnUse">
      <circle cx="2" cy="2" r="1.1" fill="${dotColor}"/>
    </pattern>
    <marker id="ng-arrow-end" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto">
      <path d="M 1 1.5 L 9 5 L 1 8.5 z" fill="${edgeStroke}"/>
    </marker>
    <marker id="ng-arrow-start" viewBox="0 0 10 10" refX="1.5" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto">
      <path d="M 9 1.5 L 1 5 L 9 8.5 z" fill="${edgeStroke}"/>
    </marker>
    <filter id="ng-shadow" x="-15%" y="-15%" width="130%" height="140%">
      <feDropShadow dx="0" dy="2" stdDeviation="3" flood-color="#000000" flood-opacity="${isDark ? '0.28' : '0.06'}"/>
    </filter>
  </defs>
  <rect width="${width}" height="${height}" fill="${bg}"/>
  <rect width="${width}" height="${height}" fill="url(#ng-dots)"/>
  <text x="24" y="30" font-size="13" font-weight="600" fill="${titleColor}" font-family="${fontFamily}">${escapeXml(title || 'NovelGraph')}</text>
  <g transform="translate(${offsetX.toFixed(2)}, ${offsetY.toFixed(2)})">
    ${edgesSvg}
    ${nodesSvg}
  </g>
</svg>`;

  return { svg, width, height };
}

export function utf8ToBase64(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

export async function renderSvgToPngBase64(
  svg: string,
  width: number,
  height: number,
  scale = 2
): Promise<string> {
  const maxDim = 4800;
  const safeScale = Math.min(scale, maxDim / Math.max(width, height, 1));
  const outW = Math.max(1, Math.round(width * safeScale));
  const outH = Math.max(1, Math.round(height * safeScale));

  const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('渲染 PNG 图片失败'));
      el.src = url;
    });

    const canvas = document.createElement('canvas');
    canvas.width = outW;
    canvas.height = outH;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('无法创建画布上下文');
    ctx.scale(safeScale, safeScale);
    ctx.drawImage(img, 0, 0, width, height);

    const dataUrl = canvas.toDataURL('image/png');
    return dataUrl.split(',')[1] ?? '';
  } finally {
    URL.revokeObjectURL(url);
  }
}
