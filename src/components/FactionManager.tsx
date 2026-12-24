import React, { useMemo, useState } from 'react';
import { Eye, Plus, Trash2, X } from 'lucide-react';
import {
  FactionItem,
  GraphNode,
  NODE_COLOR_KEYS,
  NODE_PALETTE,
  NodeColorKey,
} from '../types';

interface FactionManagerProps {
  factions: FactionItem[];
  nodes: GraphNode[];
  focusedFactionName: string | null;
  onAddFaction: (name: string, color: NodeColorKey) => boolean;
  onRenameFaction: (id: string, nextName: string) => void;
  onChangeFactionColor: (id: string, color: NodeColorKey) => void;
  onDeleteFaction: (id: string) => void;
  onToggleFocusFaction: (name: string) => void;
  onClose: () => void;
}

export const FactionManager: React.FC<FactionManagerProps> = ({
  factions,
  nodes,
  focusedFactionName,
  onAddFaction,
  onRenameFaction,
  onChangeFactionColor,
  onDeleteFaction,
  onToggleFocusFaction,
  onClose,
}) => {
  const preferredOrder: NodeColorKey[] = [
    'amber',
    'sage',
    'sky',
    'terracotta',
    'violet',
    'teal',
    'rose',
    'ochre',
    'indigo',
    'jade',
    'tangerine',
    'plum',
    'slate',
    'olive',
    'sand',
    'neutral',
  ];

  const suggestNextColor = (extraUsed?: NodeColorKey): NodeColorKey => {
    const used = new Set(factions.map((f) => f.color));
    if (extraUsed) used.add(extraUsed);
    return preferredOrder.find((c) => !used.has(c)) ?? 'amber';
  };

  const [newName, setNewName] = useState('');
  const [newColor, setNewColor] = useState<NodeColorKey>(() => suggestNextColor());
  const [editingColorId, setEditingColorId] = useState<string | null>(null);
  const [draftNames, setDraftNames] = useState<Record<string, string>>({});

  const memberCountMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const n of nodes) {
      const g = n.group.trim();
      if (g) map.set(g, (map.get(g) ?? 0) + 1);
    }
    return map;
  }, [nodes]);

  const handleSubmit = () => {
    const trimmed = newName.trim();
    if (!trimmed) return;
    const ok = onAddFaction(trimmed, newColor);
    if (ok) {
      setNewName('');
      setNewColor(suggestNextColor(newColor));
    }
  };

  return (
    <aside
      className="faction-drawer"
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div className="inspector-header">
        <span className="inspector-header-title">分组 / 阵营管理 ({factions.length})</span>
        <button className="icon-btn" onClick={onClose} title="关闭">
          <X size={15} />
        </button>
      </div>

      <div className="faction-create-box">
        <div style={{ display: 'flex', gap: 6 }}>
          <input
            className="field-input"
            value={newName}
            placeholder="新建分组名称…"
            onChange={(e) => setNewName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') handleSubmit();
            }}
          />
          <button
            className="pill-btn primary"
            style={{ flexShrink: 0, padding: '0 12px' }}
            onClick={handleSubmit}
            disabled={!newName.trim()}
          >
            <Plus size={14} />
            添加
          </button>
        </div>
        <div className="color-swatch-row" style={{ marginTop: 8 }}>
          {NODE_COLOR_KEYS.map((key) => (
            <button
              key={key}
              className={`color-swatch ${newColor === key ? 'selected' : ''}`}
              style={{ width: 19, height: 19, background: NODE_PALETTE[key].dot }}
              title={NODE_PALETTE[key].label}
              onClick={() => setNewColor(key)}
            />
          ))}
        </div>
      </div>

      <div className="faction-list">
        {factions.length === 0 ? (
          <div className="faction-empty">
            暂无分组。在上方添加分组并设定配色后，选中节点即可一键归属并同步色标。
          </div>
        ) : (
          factions.map((f) => {
            const count = memberCountMap.get(f.name) ?? 0;
            const isFocused = focusedFactionName === f.name;
            const isPickingColor = editingColorId === f.id;
            const inputVal = draftNames[f.id] ?? f.name;

            return (
              <div key={f.id} className={`faction-row ${isFocused ? 'focused' : ''}`}>
                <div className="faction-row-main">
                  <button
                    className="faction-color-btn"
                    style={{ background: NODE_PALETTE[f.color].dot }}
                    title="点击修改分组配色（同步更新全部成员节点）"
                    onClick={() =>
                      setEditingColorId((cur) => (cur === f.id ? null : f.id))
                    }
                  />

                  <input
                    className="faction-name-input"
                    value={inputVal}
                    onChange={(e) =>
                      setDraftNames((prev) => ({ ...prev, [f.id]: e.target.value }))
                    }
                    onBlur={() => {
                      const trimmed = (draftNames[f.id] ?? f.name).trim();
                      if (trimmed && trimmed !== f.name) {
                        onRenameFaction(f.id, trimmed);
                      }
                      setDraftNames((prev) => {
                        const copy = { ...prev };
                        delete copy[f.id];
                        return copy;
                      });
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        (e.target as HTMLInputElement).blur();
                      } else if (e.key === 'Escape') {
                        setDraftNames((prev) => {
                          const copy = { ...prev };
                          delete copy[f.id];
                          return copy;
                        });
                        (e.target as HTMLInputElement).blur();
                      }
                    }}
                    title="点击可重命名分组（同步更新全部成员节点）"
                  />

                  <span className="faction-count">{count}</span>

                  <button
                    className={`icon-btn ${isFocused ? 'active' : ''}`}
                    style={{ height: 26, minWidth: 26, padding: 0 }}
                    title={isFocused ? '取消高亮该分组' : '在画布上高亮该分组节点'}
                    onClick={() => onToggleFocusFaction(f.name)}
                  >
                    <Eye size={13} />
                  </button>

                  <button
                    className="icon-btn"
                    style={{ height: 26, minWidth: 26, padding: 0, color: 'var(--text-muted)' }}
                    title="删除该分组（保留节点，仅清除分组标签）"
                    onClick={() => onDeleteFaction(f.id)}
                  >
                    <Trash2 size={13} />
                  </button>
                </div>

                {isPickingColor && (
                  <div className="faction-color-picker">
                    {NODE_COLOR_KEYS.map((key) => (
                      <button
                        key={key}
                        className={`color-swatch ${f.color === key ? 'selected' : ''}`}
                        style={{ width: 18, height: 18, background: NODE_PALETTE[key].dot }}
                        title={NODE_PALETTE[key].label}
                        onClick={() => {
                          onChangeFactionColor(f.id, key);
                          setEditingColorId(null);
                        }}
                      />
                    ))}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      <div className="faction-footer-tip">
        修改分组名称或色标时，会自动同步更新该分组下的所有节点。
      </div>
    </aside>
  );
};
