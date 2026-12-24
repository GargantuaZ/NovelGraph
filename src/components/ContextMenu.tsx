import React from 'react';
import {
  ArrowLeftRight,
  ArrowRight,
  Copy,
  Edit3,
  Maximize2,
  Plus,
  Trash2,
} from 'lucide-react';
import { EdgeDirection, EdgeLineStyle } from '../types';

export type ContextMenuState =
  | { kind: 'canvas'; x: number; y: number; worldX: number; worldY: number }
  | { kind: 'node'; x: number; y: number; nodeId: string }
  | {
      kind: 'edge';
      x: number;
      y: number;
      edgeId: string;
      direction: EdgeDirection;
      style: EdgeLineStyle;
      curve: number;
    };

interface ContextMenuProps {
  menu: ContextMenuState;
  onClose: () => void;
  onCreateNodeAt: (wx: number, wy: number) => void;
  onFitView: () => void;
  onSelectAll: () => void;
  onRenameNode: (nodeId: string) => void;
  onStartConnectFromNode: (nodeId: string) => void;
  onDuplicateNode: (nodeId: string) => void;
  onDeleteNode: (nodeId: string) => void;
  onEditEdgeInline: (edgeId: string, screenX: number, screenY: number) => void;
  onSwapEdgeDirection: (edgeId: string) => void;
  onChangeEdgeDirection: (edgeId: string, dir: EdgeDirection) => void;
  onToggleEdgeStyle: (edgeId: string) => void;
  onToggleEdgeCurve: (edgeId: string) => void;
  onDeleteEdge: (edgeId: string) => void;
}

export const ContextMenu: React.FC<ContextMenuProps> = ({
  menu,
  onClose,
  onCreateNodeAt,
  onFitView,
  onSelectAll,
  onRenameNode,
  onStartConnectFromNode,
  onDuplicateNode,
  onDeleteNode,
  onEditEdgeInline,
  onSwapEdgeDirection,
  onChangeEdgeDirection,
  onToggleEdgeStyle,
  onToggleEdgeCurve,
  onDeleteEdge,
}) => {
  const menuW = 196;
  const menuH = 260;
  const left = Math.min(menu.x, window.innerWidth - menuW - 12);
  const top = Math.min(menu.y, window.innerHeight - menuH - 12);

  return (
    <div
      className="context-menu"
      style={{ left: Math.max(12, left), top: Math.max(12, top) }}
      onPointerDown={(e) => e.stopPropagation()}
      onContextMenu={(e) => e.preventDefault()}
    >
      {menu.kind === 'canvas' && (
        <>
          <button
            className="menu-item"
            onClick={() => {
              onClose();
              onCreateNodeAt(menu.worldX, menu.worldY);
            }}
          >
            <span className="menu-item-left">
              <Plus size={14} />
              <span>在此处新建节点</span>
            </span>
          </button>
          <button
            className="menu-item"
            onClick={() => {
              onClose();
              onSelectAll();
            }}
          >
            <span className="menu-item-left">
              <Copy size={14} />
              <span>全选节点</span>
            </span>
            <span className="menu-kbd">Ctrl+A</span>
          </button>
          <button
            className="menu-item"
            onClick={() => {
              onClose();
              onFitView();
            }}
          >
            <span className="menu-item-left">
              <Maximize2 size={14} />
              <span>适配全图</span>
            </span>
            <span className="menu-kbd">Ctrl+0</span>
          </button>
        </>
      )}

      {menu.kind === 'node' && (
        <>
          <button
            className="menu-item"
            onClick={() => {
              onClose();
              onRenameNode(menu.nodeId);
            }}
          >
            <span className="menu-item-left">
              <Edit3 size={14} />
              <span>编辑名称与详情</span>
            </span>
            <span className="menu-kbd">F2</span>
          </button>
          <button
            className="menu-item"
            onClick={() => {
              onClose();
              onStartConnectFromNode(menu.nodeId);
            }}
          >
            <span className="menu-item-left">
              <ArrowRight size={14} />
              <span>从此处拉出连线</span>
            </span>
          </button>
          <button
            className="menu-item"
            onClick={() => {
              onClose();
              onDuplicateNode(menu.nodeId);
            }}
          >
            <span className="menu-item-left">
              <Copy size={14} />
              <span>复制节点</span>
            </span>
            <span className="menu-kbd">Ctrl+D</span>
          </button>
          <div className="menu-sep" />
          <button
            className="menu-item danger"
            onClick={() => {
              onClose();
              onDeleteNode(menu.nodeId);
            }}
          >
            <span className="menu-item-left">
              <Trash2 size={14} />
              <span>删除节点</span>
            </span>
            <span className="menu-kbd">Del</span>
          </button>
        </>
      )}

      {menu.kind === 'edge' && (
        <>
          <button
            className="menu-item"
            onClick={() => {
              onClose();
              onEditEdgeInline(menu.edgeId, menu.x, menu.y);
            }}
          >
            <span className="menu-item-left">
              <Edit3 size={14} />
              <span>编辑关系标签</span>
            </span>
          </button>
          <button
            className="menu-item"
            onClick={() => {
              onClose();
              onSwapEdgeDirection(menu.edgeId);
            }}
          >
            <span className="menu-item-left">
              <ArrowLeftRight size={14} />
              <span>调换箭头方向</span>
            </span>
          </button>
          <div className="menu-sep" />
          <button
            className="menu-item"
            onClick={() => {
              onClose();
              const next: EdgeDirection =
                menu.direction === 'forward'
                  ? 'none'
                  : menu.direction === 'none'
                    ? 'both'
                    : 'forward';
              onChangeEdgeDirection(menu.edgeId, next);
            }}
          >
            <span className="menu-item-left">
              <ArrowRight size={14} />
              <span>
                切换箭头（当前：
                {menu.direction === 'none' ? '无向' : menu.direction === 'both' ? '双向' : '单向'}）
              </span>
            </span>
          </button>
          <button
            className="menu-item"
            onClick={() => {
              onClose();
              onToggleEdgeCurve(menu.edgeId);
            }}
          >
            <span className="menu-item-left">
              <Edit3 size={14} />
              <span>{Math.abs(menu.curve) > 1 ? '拉直为直线' : '切换为曲线'}</span>
            </span>
          </button>
          <button
            className="menu-item"
            onClick={() => {
              onClose();
              onToggleEdgeStyle(menu.edgeId);
            }}
          >
            <span className="menu-item-left">
              <Edit3 size={14} />
              <span>切换为{menu.style === 'solid' ? '虚线' : '实线'}</span>
            </span>
          </button>
          <div className="menu-sep" />
          <button
            className="menu-item danger"
            onClick={() => {
              onClose();
              onDeleteEdge(menu.edgeId);
            }}
          >
            <span className="menu-item-left">
              <Trash2 size={14} />
              <span>删除连线</span>
            </span>
            <span className="menu-kbd">Del</span>
          </button>
        </>
      )}
    </div>
  );
};
