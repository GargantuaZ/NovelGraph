import React, { useEffect, useRef, useState } from 'react';
import {
  AlignCenterHorizontal,
  AlignCenterVertical,
  ArrowLeftRight,
  ArrowRight,
  GitBranch,
  Settings2,
  StretchHorizontal,
  StretchVertical,
  Trash2,
  X,
} from 'lucide-react';
import {
  EdgeDirection,
  EdgeLineStyle,
  FactionItem,
  GraphEdge,
  GraphNode,
  NODE_COLOR_KEYS,
  NODE_PALETTE,
  NodeColorKey,
} from '../types';

export type AlignMode = 'alignH' | 'alignV' | 'distributeH' | 'distributeV';

interface InspectorProps {
  selectedNodes: GraphNode[];
  selectedEdge: GraphEdge | null;
  allNodes: GraphNode[];
  allEdges: GraphEdge[];
  factions: FactionItem[];
  autoFocusNameToken: number;
  onOpenFactionManager: () => void;
  onUpdateNode: (id: string, patch: Partial<GraphNode>, recordUndo?: boolean) => void;
  onBulkUpdateNodes: (ids: string[], patch: Partial<GraphNode>) => void;
  onAlignNodes: (ids: string[], mode: AlignMode) => void;
  onDeleteNodes: (ids: string[]) => void;
  onStartConnectFromNode: (nodeId: string) => void;
  onConnectToExistingNode: (sourceId: string, targetId: string) => void;
  onUpdateEdge: (id: string, patch: Partial<GraphEdge>, recordUndo?: boolean) => void;
  onSwapEdgeDirection: (id: string) => void;
  onDeleteEdge: (id: string) => void;
  onSelectNode: (id: string) => void;
  onSelectEdge: (id: string) => void;
  onClose: () => void;
}

export const Inspector: React.FC<InspectorProps> = ({
  selectedNodes,
  selectedEdge,
  allNodes,
  allEdges,
  factions,
  autoFocusNameToken,
  onOpenFactionManager,
  onUpdateNode,
  onBulkUpdateNodes,
  onAlignNodes,
  onDeleteNodes,
  onStartConnectFromNode,
  onConnectToExistingNode,
  onUpdateEdge,
  onSwapEdgeDirection,
  onDeleteEdge,
  onSelectNode,
  onSelectEdge,
  onClose,
}) => {
  const nameInputRef = useRef<HTMLInputElement>(null);
  const edgeLabelInputRef = useRef<HTMLInputElement>(null);
  const [targetPickerOpen, setTargetPickerOpen] = useState(false);
  const [targetFilter, setTargetFilter] = useState('');

  const singleNodeId = selectedNodes.length === 1 ? selectedNodes[0].id : null;
  useEffect(() => {
    setTargetPickerOpen(false);
    setTargetFilter('');
  }, [singleNodeId]);

  useEffect(() => {
    if (autoFocusNameToken > 0 && selectedNodes.length === 1) {
      requestAnimationFrame(() => {
        nameInputRef.current?.focus();
        nameInputRef.current?.select();
      });
    }
  }, [autoFocusNameToken, selectedNodes.length]);

  useEffect(() => {
    if (selectedEdge && !selectedEdge.label.trim()) {
      requestAnimationFrame(() => {
        edgeLabelInputRef.current?.focus();
      });
    }
  }, [selectedEdge?.id]);

  const nodeMap = React.useMemo(
    () => new Map(allNodes.map((n) => [n.id, n])),
    [allNodes]
  );

  // Multi-node selection panel
  if (selectedNodes.length > 1) {
    const ids = selectedNodes.map((n) => n.id);
    return (
      <aside className="inspector-card" onPointerDown={(e) => e.stopPropagation()}>
        <div className="inspector-header">
          <span className="inspector-header-title">已选中 {selectedNodes.length} 个节点</span>
          <button className="icon-btn" onClick={onClose} title="关闭面板">
            <X size={15} />
          </button>
        </div>
        <div className="inspector-body">
          <div className="field-group">
            <label className="field-label">对齐与分布（手动排版，不会自动乱动）</label>
            <div className="align-btn-grid">
              <button
                className="pill-btn"
                style={{ justifyContent: 'center', fontSize: 12, padding: '6px 8px' }}
                onClick={() => onAlignNodes(ids, 'alignH')}
                title="将所选节点水平居中拉齐到同一条横线"
              >
                <AlignCenterHorizontal size={13} />
                水平对齐
              </button>
              <button
                className="pill-btn"
                style={{ justifyContent: 'center', fontSize: 12, padding: '6px 8px' }}
                onClick={() => onAlignNodes(ids, 'alignV')}
                title="将所选节点垂直居中拉齐到同一条竖线"
              >
                <AlignCenterVertical size={13} />
                垂直对齐
              </button>
              {selectedNodes.length >= 3 && (
                <>
                  <button
                    className="pill-btn"
                    style={{ justifyContent: 'center', fontSize: 12, padding: '6px 8px' }}
                    onClick={() => onAlignNodes(ids, 'distributeH')}
                    title="水平方向等距排列"
                  >
                    <StretchHorizontal size={13} />
                    水平等距
                  </button>
                  <button
                    className="pill-btn"
                    style={{ justifyContent: 'center', fontSize: 12, padding: '6px 8px' }}
                    onClick={() => onAlignNodes(ids, 'distributeV')}
                    title="垂直方向等距排列"
                  >
                    <StretchVertical size={13} />
                    垂直等距
                  </button>
                </>
              )}
            </div>
          </div>

          <div className="field-group">
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <label className="field-label">批量分配分组 / 阵营</label>
              <button
                className="icon-btn"
                style={{ height: 22, fontSize: 11, padding: '0 6px' }}
                onClick={onOpenFactionManager}
              >
                <Settings2 size={11} />
                管理分组
              </button>
            </div>
            {factions.length === 0 ? (
              <button
                className="pill-btn"
                style={{ width: '100%', justifyContent: 'center', fontSize: 12 }}
                onClick={onOpenFactionManager}
              >
                + 先创建分组 / 阵营
              </button>
            ) : (
              <div className="faction-chips-wrap">
                {factions.map((f) => (
                  <button
                    key={f.id}
                    className="faction-pick-chip"
                    onClick={() =>
                      onBulkUpdateNodes(ids, { group: f.name, color: f.color })
                    }
                  >
                    <span
                      className="node-dot"
                      style={{ background: NODE_PALETTE[f.color].dot }}
                    />
                    <span>{f.name}</span>
                  </button>
                ))}
                <button
                  className="faction-pick-chip muted"
                  onClick={() => onBulkUpdateNodes(ids, { group: '' })}
                >
                  清除分组
                </button>
              </div>
            )}
          </div>

          <div className="field-group">
            <label className="field-label">批量设置色标</label>
            <div className="color-swatch-row">
              {NODE_COLOR_KEYS.map((key) => (
                <button
                  key={key}
                  className="color-swatch"
                  style={{ background: NODE_PALETTE[key].dot }}
                  title={NODE_PALETTE[key].label}
                  onClick={() => onBulkUpdateNodes(ids, { color: key })}
                />
              ))}
            </div>
          </div>

          <div className="field-group">
            <label className="field-label">选中的节点</label>
            <div className="relations-list">
              {selectedNodes.map((n) => (
                <button
                  key={n.id}
                  className="relation-chip"
                  onClick={() => onSelectNode(n.id)}
                >
                  <span>{n.name || '未命名'}</span>
                  {n.group && <span className="relation-chip-label">{n.group}</span>}
                </button>
              ))}
            </div>
          </div>
        </div>
        <div className="inspector-footer">
          <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>方向键可微调坐标</span>
          <button className="danger-btn" onClick={() => onDeleteNodes(ids)}>
            <Trash2 size={14} />
            删除所选
          </button>
        </div>
      </aside>
    );
  }

  // Single node panel
  if (selectedNodes.length === 1) {
    const node = selectedNodes[0];
    const connectedEdges = allEdges.filter(
      (e) => e.source === node.id || e.target === node.id
    );

    return (
      <aside className="inspector-card" onPointerDown={(e) => e.stopPropagation()}>
        <div className="inspector-header">
          <span className="inspector-header-title">节点详情</span>
          <button className="icon-btn" onClick={onClose} title="收起 (Esc)">
            <X size={15} />
          </button>
        </div>

        <div className="inspector-body">
          <div className="field-group">
            <label className="field-label">名称</label>
            <input
              ref={nameInputRef}
              className="field-input"
              value={node.name}
              placeholder="输入节点名称"
              onChange={(e) => onUpdateNode(node.id, { name: e.target.value })}
            />
          </div>

          <div className="field-group">
            <label className="field-label">副标题 / 标签（画布展示，可选）</label>
            <input
              className="field-input"
              value={node.subtitle}
              placeholder="简短身份、属性或关键词"
              onChange={(e) => onUpdateNode(node.id, { subtitle: e.target.value })}
            />
          </div>

          <div className="field-group">
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <label className="field-label">分组 / 阵营</label>
              <button
                className="icon-btn"
                style={{ height: 22, fontSize: 11, padding: '0 6px' }}
                onClick={onOpenFactionManager}
              >
                <Settings2 size={11} />
                管理分组
              </button>
            </div>
            {factions.length === 0 ? (
              <button
                className="pill-btn"
                style={{ width: '100%', justifyContent: 'center', fontSize: 12 }}
                onClick={onOpenFactionManager}
              >
                + 创建并管理分组 / 阵营
              </button>
            ) : (
              <div className="faction-chips-wrap">
                {factions.map((f) => {
                  const active = node.group.trim() === f.name;
                  return (
                    <button
                      key={f.id}
                      className={`faction-pick-chip ${active ? 'active' : ''}`}
                      onClick={() =>
                        onUpdateNode(
                          node.id,
                          active
                            ? { group: '' }
                            : { group: f.name, color: f.color },
                          true
                        )
                      }
                      title={active ? '再次点击取消分组' : `归入「${f.name}」并套用配色`}
                    >
                      <span
                        className="node-dot"
                        style={{ background: NODE_PALETTE[f.color].dot }}
                      />
                      <span>{f.name}</span>
                    </button>
                  );
                })}
                {node.group.trim() && (
                  <button
                    className="faction-pick-chip muted"
                    onClick={() => onUpdateNode(node.id, { group: '' }, true)}
                  >
                    无
                  </button>
                )}
              </div>
            )}
          </div>

          <div className="field-group">
            <label className="field-label">色标</label>
            <div className="color-swatch-row">
              {NODE_COLOR_KEYS.map((key: NodeColorKey) => (
                <button
                  key={key}
                  className={`color-swatch ${node.color === key ? 'selected' : ''}`}
                  style={{ background: NODE_PALETTE[key].dot }}
                  title={NODE_PALETTE[key].label}
                  onClick={() => onUpdateNode(node.id, { color: key }, true)}
                />
              ))}
            </div>
          </div>

          <div className="field-group">
            <label className="field-label">描述 / 备注</label>
            <textarea
              className="field-textarea"
              value={node.description}
              placeholder="记录详细说明、背景信息或笔记…"
              onChange={(e) => onUpdateNode(node.id, { description: e.target.value })}
            />
          </div>

          <div className="field-group">
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 4,
              }}
            >
              <label className="field-label">关联关系 ({connectedEdges.length})</label>
              <div style={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                <button
                  className="icon-btn"
                  style={{ height: 24, fontSize: 11, padding: '0 6px' }}
                  onClick={() => onStartConnectFromNode(node.id)}
                  title="在画布上点击另一个已有节点，画出单向箭头"
                >
                  <GitBranch size={12} />
                  画布连线
                </button>
                <button
                  className={`icon-btn ${targetPickerOpen ? 'active' : ''}`}
                  style={{ height: 24, fontSize: 11, padding: '0 6px' }}
                  onClick={() => {
                    setTargetPickerOpen((v) => !v);
                    setTargetFilter('');
                  }}
                  title="直接从列表选一个已有节点，画出指向它的单向箭头"
                >
                  <ArrowRight size={12} />
                  指向已有
                </button>
              </div>
            </div>

            {targetPickerOpen && (
              <div className="target-picker-box">
                <input
                  className="field-input"
                  style={{ padding: '6px 8px', fontSize: 12 }}
                  value={targetFilter}
                  autoFocus
                  placeholder="搜索要指向的已有节点…"
                  onChange={(e) => setTargetFilter(e.target.value)}
                />
                <div className="target-picker-list">
                  {allNodes
                    .filter(
                      (other) =>
                        other.id !== node.id &&
                        (!targetFilter.trim() ||
                          other.name.toLowerCase().includes(targetFilter.trim().toLowerCase()) ||
                          other.group.toLowerCase().includes(targetFilter.trim().toLowerCase()))
                    )
                    .map((other) => (
                      <button
                        key={other.id}
                        className="relation-chip"
                        style={{ padding: '5px 8px', fontSize: 12 }}
                        onClick={() => {
                          setTargetPickerOpen(false);
                          setTargetFilter('');
                          onConnectToExistingNode(node.id, other.id);
                        }}
                      >
                        <span style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
                          <span
                            className="node-dot"
                            style={{ background: NODE_PALETTE[other.color].dot }}
                          />
                          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            → {other.name || '未命名'}
                          </span>
                        </span>
                        {other.group && <span className="relation-chip-label">{other.group}</span>}
                      </button>
                    ))}
                  {allNodes.filter((o) => o.id !== node.id).length === 0 && (
                    <div style={{ fontSize: 11.5, color: 'var(--text-muted)', padding: '6px 4px' }}>
                      画布中还没有其他节点
                    </div>
                  )}
                </div>
              </div>
            )}

            {connectedEdges.length === 0 ? (
              <div style={{ fontSize: 12, color: 'var(--text-muted)', padding: '4px 0' }}>
                拖节点四周 + 圆点、按 C 进入连线模式，或点上方按钮连向已有节点
              </div>
            ) : (
              <div className="relations-list">
                {connectedEdges.map((edge) => {
                  const isSource = edge.source === node.id;
                  const other = nodeMap.get(isSource ? edge.target : edge.source);
                  const arrow =
                    edge.direction === 'none'
                      ? '—'
                      : edge.direction === 'both'
                        ? '↔'
                        : isSource
                          ? '→'
                          : '←';
                  return (
                    <button
                      key={edge.id}
                      className="relation-chip"
                      onClick={() => onSelectEdge(edge.id)}
                    >
                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {arrow} {other?.name || '未知'}
                      </span>
                      <span className="relation-chip-label">
                        {edge.label || '未标注'}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        <div className="inspector-footer">
          <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
            坐标 ({Math.round(node.x)}, {Math.round(node.y)})
          </span>
          <button className="danger-btn" onClick={() => onDeleteNodes([node.id])}>
            <Trash2 size={14} />
            删除节点
          </button>
        </div>
      </aside>
    );
  }

  // Single edge panel
  if (selectedEdge) {
    const src = nodeMap.get(selectedEdge.source);
    const tgt = nodeMap.get(selectedEdge.target);
    const arrowText =
      selectedEdge.direction === 'none'
        ? '—'
        : selectedEdge.direction === 'both'
          ? '↔'
          : '→';

    return (
      <aside className="inspector-card" onPointerDown={(e) => e.stopPropagation()}>
        <div className="inspector-header">
          <span className="inspector-header-title">关系详情</span>
          <button className="icon-btn" onClick={onClose} title="收起 (Esc)">
            <X size={15} />
          </button>
        </div>

        <div className="inspector-body">
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 6,
              padding: '9px 11px',
              borderRadius: 'var(--radius-sm)',
              background: 'var(--surface-hover)',
              fontSize: 13,
              fontWeight: 600,
            }}
          >
            <button
              style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
              onClick={() => src && onSelectNode(src.id)}
              title="查看该节点"
            >
              {src?.name || '起点'}
            </button>
            <span style={{ color: 'var(--text-muted)', flexShrink: 0 }}>{arrowText}</span>
            <button
              style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
              onClick={() => tgt && onSelectNode(tgt.id)}
              title="查看该节点"
            >
              {tgt?.name || '终点'}
            </button>
          </div>

          <div className="field-group">
            <label className="field-label">关系标签（画布显示）</label>
            <input
              ref={edgeLabelInputRef}
              className="field-input"
              value={selectedEdge.label}
              placeholder="输入关系描述…"
              onChange={(e) => onUpdateEdge(selectedEdge.id, { label: e.target.value })}
            />
          </div>

          <div className="field-group">
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
              }}
            >
              <label className="field-label">方向</label>
              <button
                className="icon-btn"
                style={{ height: 24, fontSize: 11.5, padding: '0 7px' }}
                onClick={() => onSwapEdgeDirection(selectedEdge.id)}
                title="互换起点与终点"
              >
                <ArrowLeftRight size={12} />
                反向
              </button>
            </div>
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
                  className={`segment-btn ${selectedEdge.direction === dir ? 'active' : ''}`}
                  onClick={() => onUpdateEdge(selectedEdge.id, { direction: dir }, true)}
                >
                  {text}
                </button>
              ))}
            </div>
          </div>

          <div className="field-group">
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
              }}
            >
              <label className="field-label">线条形态（直线 / 曲线）</label>
              {Math.abs(selectedEdge.curve ?? 0) > 0 && (
                <button
                  className="icon-btn"
                  style={{ height: 22, fontSize: 11, padding: '0 6px' }}
                  onClick={() => onUpdateEdge(selectedEdge.id, { curve: 0 }, true)}
                >
                  一键拉直
                </button>
              )}
            </div>
            <div className="segment-row">
              <button
                className={`segment-btn ${Math.abs(selectedEdge.curve ?? 0) <= 1 ? 'active' : ''}`}
                onClick={() => onUpdateEdge(selectedEdge.id, { curve: 0 }, true)}
              >
                直线 —
              </button>
              <button
                className={`segment-btn ${(selectedEdge.curve ?? 0) < -1 ? 'active' : ''}`}
                onClick={() =>
                  onUpdateEdge(
                    selectedEdge.id,
                    { curve: (selectedEdge.curve ?? 0) < -1 ? selectedEdge.curve : -95 },
                    true
                  )
                }
              >
                左弯 ↶
              </button>
              <button
                className={`segment-btn ${(selectedEdge.curve ?? 0) > 1 ? 'active' : ''}`}
                onClick={() =>
                  onUpdateEdge(
                    selectedEdge.id,
                    { curve: (selectedEdge.curve ?? 0) > 1 ? selectedEdge.curve : 95 },
                    true
                  )
                }
              >
                右弯 ↷
              </button>
            </div>
            <div className="curve-slider-row">
              <span className="curve-slider-hint">弧度</span>
              <input
                type="range"
                className="curve-slider"
                min={-320}
                max={320}
                step={5}
                value={selectedEdge.curve ?? 0}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  onUpdateEdge(selectedEdge.id, { curve: Math.abs(val) < 10 ? 0 : val });
                }}
              />
              <span className="curve-slider-val">
                {Math.abs(selectedEdge.curve ?? 0) <= 1 ? '0' : selectedEdge.curve}
              </span>
            </div>
          </div>

          <div className="field-group">
            <label className="field-label">线型</label>
            <div className="segment-row">
              {(
                [
                  ['solid', '实线（主关系）'],
                  ['dashed', '虚线（次/间接关系）'],
                ] as [EdgeLineStyle, string][]
              ).map(([st, text]) => (
                <button
                  key={st}
                  className={`segment-btn ${selectedEdge.style === st ? 'active' : ''}`}
                  onClick={() => onUpdateEdge(selectedEdge.id, { style: st }, true)}
                >
                  {text}
                </button>
              ))}
            </div>
          </div>

          <div className="field-group">
            <label className="field-label">关系备注</label>
            <textarea
              className="field-textarea"
              value={selectedEdge.notes}
              placeholder="补充这段关系的背景、条件或详细说明…"
              onChange={(e) => onUpdateEdge(selectedEdge.id, { notes: e.target.value })}
            />
          </div>
        </div>

        <div className="inspector-footer">
          <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>拖动线上圆点可弯曲或改接</span>
          <button className="danger-btn" onClick={() => onDeleteEdge(selectedEdge.id)}>
            <Trash2 size={14} />
            删除连线
          </button>
        </div>
      </aside>
    );
  }

  return null;
};
