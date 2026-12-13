import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Crosshair,
  GitBranch,
  LocateFixed,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type {
  GraphEdge,
  GraphEdgeRelationship,
  GraphNode,
  GraphNodeType,
  GraphResponse,
  SecurityFinding,
} from '../types/soteria';
import { EDGE_TYPE_COLORS, NODE_TYPE_STYLES } from '../utils/severityStyles';

interface SecurityGraphPaneProps {
  graph: GraphResponse | null;
  findings: SecurityFinding[];
  onJumpToLine: (line: number) => void;
}

interface PositionedNode {
  node: GraphNode;
  x: number;
  y: number;
}

const COLUMN_ORDER: GraphNodeType[] = [
  'IMPORT',
  'FILE',
  'ENDPOINT',
  'CLASS',
  'FUNCTION',
  'VARIABLE',
  'EXTERNAL_CALL',
];

function computeInitialPositions(nodes: GraphNode[]): Record<string, { x: number; y: number }> {
  const buckets = new Map<GraphNodeType, GraphNode[]>();
  for (const type of COLUMN_ORDER) {
    buckets.set(type, []);
  }
  for (const node of nodes) {
    const list = buckets.get(node.type) ?? [];
    list.push(node);
    buckets.set(node.type, list);
  }

  const activeColumns = COLUMN_ORDER.filter((type) => (buckets.get(type)?.length ?? 0) > 0);
  const colSpacing = 240;
  const rowSpacing = 84;
  const positions: Record<string, { x: number; y: number }> = {};

  activeColumns.forEach((type, colIdx) => {
    const colNodes = buckets.get(type) ?? [];
    const totalHeight = (colNodes.length - 1) * rowSpacing;
    const startY = 360 - totalHeight / 2;

    colNodes.forEach((node, rowIdx) => {
      positions[node.id] = {
        x: 130 + colIdx * colSpacing,
        y: Math.max(70, startY + rowIdx * rowSpacing),
      };
    });
  });

  return positions;
}

export function SecurityGraphPane({
  graph,
  findings,
  onJumpToLine,
}: SecurityGraphPaneProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [positions, setPositions] = useState<Record<string, { x: number; y: number }>>({});
  const [zoom, setZoom] = useState(0.85);
  const [pan, setPan] = useState({ x: 20, y: 20 });
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [hiddenTypes, setHiddenTypes] = useState<Set<GraphNodeType>>(new Set());
  const [dragState, setDragState] = useState<
    | { kind: 'node'; nodeId: string; startX: number; startY: number; origX: number; origY: number }
    | { kind: 'pan'; startX: number; startY: number; origPanX: number; origPanY: number }
    | null
  >(null);

  useEffect(() => {
    if (!graph) {
      setPositions({});
      setSelectedNodeId(null);
      return;
    }
    setPositions(computeInitialPositions(graph.nodes));
    setSelectedNodeId(null);
    setPan({ x: 24, y: 24 });
    setZoom(0.84);
  }, [graph]);

  const flaggedLines = useMemo(() => {
    const map = new Map<number, SecurityFinding[]>();
    for (const f of findings) {
      if (f.line) {
        const list = map.get(f.line) ?? [];
        list.push(f);
        map.set(f.line, list);
      }
    }
    return map;
  }, [findings]);

  const flaggedFunctions = useMemo(() => {
    const set = new Set<string>();
    for (const f of findings) {
      if (f.function && f.function !== '<module>') {
        set.add(f.function);
      }
    }
    return set;
  }, [findings]);

  const visibleNodes = useMemo(() => {
    if (!graph) return [];
    return graph.nodes.filter((n) => !hiddenTypes.has(n.type));
  }, [graph, hiddenTypes]);

  const visibleNodeSet = useMemo(
    () => new Set(visibleNodes.map((n) => n.id)),
    [visibleNodes]
  );

  const visibleEdges = useMemo(() => {
    if (!graph) return [];
    return graph.edges.filter(
      (e) => visibleNodeSet.has(e.source) && visibleNodeSet.has(e.target)
    );
  }, [graph, visibleNodeSet]);

  // Group parallel edges between the same source/target pair so they curve cleanly
  const edgeBundleCounts = useMemo(() => {
    const totals = new Map<string, number>();
    for (const edge of visibleEdges) {
      const pairKey = `${edge.source}-->${edge.target}`;
      totals.set(pairKey, (totals.get(pairKey) ?? 0) + 1);
    }
    return totals;
  }, [visibleEdges]);

  const edgeBundleIndices = useMemo(() => {
    const seen = new Map<string, number>();
    const out = new Map<string, number>();
    for (const edge of visibleEdges) {
      const uniqueId = `${edge.source}::${edge.target}::${edge.key}`;
      const pairKey = `${edge.source}-->${edge.target}`;
      const idx = seen.get(pairKey) ?? 0;
      seen.set(pairKey, idx + 1);
      out.set(uniqueId, idx);
    }
    return out;
  }, [visibleEdges]);

  const selectedNode = useMemo(
    () => graph?.nodes.find((n) => n.id === selectedNodeId) ?? null,
    [graph, selectedNodeId]
  );

  const selectedNodeEdges = useMemo(() => {
    if (!graph || !selectedNode) return { incoming: [] as GraphEdge[], outgoing: [] as GraphEdge[] };
    return {
      incoming: graph.edges.filter((e) => e.target === selectedNode.id),
      outgoing: graph.edges.filter((e) => e.source === selectedNode.id),
    };
  }, [graph, selectedNode]);

  const toggleNodeType = (type: GraphNodeType) => {
    setHiddenTypes((prev) => {
      const next = new Set(prev);
      if (next.has(type)) {
        next.delete(type);
      } else {
        next.add(type);
      }
      return next;
    });
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!dragState) return;
    const dx = e.clientX - dragState.startX;
    const dy = e.clientY - dragState.startY;
    if (dragState.kind === 'pan') {
      setPan({ x: dragState.origPanX + dx, y: dragState.origPanY + dy });
    } else {
      const nodeId = dragState.nodeId;
      setPositions((prev) => ({
        ...prev,
        [nodeId]: {
          x: dragState.origX + dx / zoom,
          y: dragState.origY + dy / zoom,
        },
      }));
    }
  };

  const handlePointerUp = () => {
    setDragState(null);
  };

  if (!graph) {
    return (
      <div
        style={{
          flex: 1,
          display: 'grid',
          placeItems: 'center',
          color: 'var(--text-muted)',
          padding: 32,
          textAlign: 'center',
        }}
      >
        <div>
          <GitBranch size={32} style={{ marginBottom: 10, opacity: 0.6 }} />
          <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 4 }}>
            No Application Security Graph Yet
          </div>
          <div style={{ fontSize: 12 }}>
            Run <strong>Analyze &amp; Map</strong> to visualize imports, endpoints, functions, variables, and external calls.
          </div>
        </div>
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0, position: 'relative' }}>
      {/* Graph Toolbar + Type Filters */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '8px 12px',
          borderBottom: '1px solid var(--border-subtle)',
          background: '#0b1120',
          gap: 10,
          flexWrap: 'wrap',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
          {(Object.keys(NODE_TYPE_STYLES) as GraphNodeType[]).map((type) => {
            const count = graph.summary.node_types[type] ?? 0;
            if (count === 0) return null;
            const style = NODE_TYPE_STYLES[type];
            const hidden = hiddenTypes.has(type);
            return (
              <button
                key={type}
                type="button"
                onClick={() => toggleNodeType(type)}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 5,
                  padding: '3px 8px',
                  borderRadius: 999,
                  fontSize: 11,
                  cursor: 'pointer',
                  border: `1px solid ${hidden ? 'var(--border-subtle)' : style.border}`,
                  background: hidden ? 'transparent' : style.bg,
                  color: hidden ? 'var(--text-muted)' : style.color,
                  opacity: hidden ? 0.55 : 1,
                }}
              >
                <span style={{ width: 7, height: 7, borderRadius: 99, background: style.color }} />
                <span>{style.label}</span>
                <span className="mono" style={{ opacity: 0.8 }}>
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <span className="mono" style={{ fontSize: 11, color: 'var(--text-muted)', marginRight: 4 }}>
            {visibleNodes.length}N / {visibleEdges.length}E
          </span>
          <button
            type="button"
            className="btn"
            style={{ padding: '4px 7px' }}
            onClick={() => setZoom((z) => Math.max(0.35, Number((z - 0.12).toFixed(2))))}
            title="Zoom Out"
          >
            <ZoomOut size={13} />
          </button>
          <button
            type="button"
            className="btn"
            style={{ padding: '4px 7px' }}
            onClick={() => setZoom((z) => Math.min(2, Number((z + 0.12).toFixed(2))))}
            title="Zoom In"
          >
            <ZoomIn size={13} />
          </button>
          <button
            type="button"
            className="btn"
            style={{ padding: '4px 8px', fontSize: 11 }}
            onClick={() => {
              setPositions(computeInitialPositions(graph.nodes));
              setPan({ x: 24, y: 24 });
              setZoom(0.84);
            }}
            title="Reset Graph Layout & Camera"
          >
            <LocateFixed size={13} />
            Reset
          </button>
        </div>
      </div>

      {/* SVG Canvas */}
      <div style={{ flex: 1, minHeight: 0, position: 'relative', background: '#070b14', overflow: 'hidden' }}>
        <svg
          ref={svgRef}
          width="100%"
          height="100%"
          style={{
            display: 'block',
            cursor: dragState?.kind === 'pan' ? 'grabbing' : 'grab',
            userSelect: 'none',
          }}
          onPointerDown={(e) => {
            if (e.target === svgRef.current) {
              setSelectedNodeId(null);
              setDragState({
                kind: 'pan',
                startX: e.clientX,
                startY: e.clientY,
                origPanX: pan.x,
                origPanY: pan.y,
              });
            }
          }}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerLeave={handlePointerUp}
          onWheel={(e) => {
            e.preventDefault();
            const delta = e.deltaY > 0 ? -0.07 : 0.07;
            setZoom((z) => Math.max(0.35, Math.min(2.2, Number((z + delta).toFixed(2)))));
          }}
        >
          <defs>
            <pattern id="soteria-grid" width="28" height="28" patternUnits="userSpaceOnUse">
              <path
                d="M 28 0 L 0 0 0 28"
                fill="none"
                stroke="rgba(30, 41, 59, 0.45)"
                strokeWidth="1"
              />
            </pattern>
            {(Object.keys(EDGE_TYPE_COLORS) as GraphEdgeRelationship[]).map((rel) => (
              <marker
                key={rel}
                id={`arrow-${rel}`}
                viewBox="0 0 10 10"
                refX="9"
                refY="5"
                markerWidth="6"
                markerHeight="6"
                orient="auto-start-reverse"
              >
                <path d="M 0 1.5 L 10 5 L 0 8.5 z" fill={EDGE_TYPE_COLORS[rel]} />
              </marker>
            ))}
          </defs>

          <rect width="100%" height="100%" fill="url(#soteria-grid)" />

          <g transform={`translate(${pan.x}, ${pan.y}) scale(${zoom})`}>
            {/* Edges */}
            {visibleEdges.map((edge) => {
              const sourcePos = positions[edge.source];
              const targetPos = positions[edge.target];
              if (!sourcePos || !targetPos) return null;

              const uniqueId = `${edge.source}::${edge.target}::${edge.key}`;
              const pairKey = `${edge.source}-->${edge.target}`;
              const totalInBundle = edgeBundleCounts.get(pairKey) ?? 1;
              const bundleIndex = edgeBundleIndices.get(uniqueId) ?? 0;

              const sx = sourcePos.x + 80;
              const sy = sourcePos.y;
              const tx = targetPos.x - 84;
              const ty = targetPos.y;

              const midX = (sx + tx) / 2;
              const offset =
                totalInBundle > 1 ? (bundleIndex - (totalInBundle - 1) / 2) * 34 : 0;
              const midY = (sy + ty) / 2 + offset;

              const isRelatedToSelected =
                selectedNodeId &&
                (edge.source === selectedNodeId || edge.target === selectedNodeId);
              const color = EDGE_TYPE_COLORS[edge.relationship] ?? '#64748b';
              const opacity = selectedNodeId ? (isRelatedToSelected ? 0.95 : 0.16) : 0.6;

              return (
                <g key={uniqueId} style={{ pointerEvents: 'none' }}>
                  <path
                    d={`M ${sx} ${sy} Q ${midX} ${midY} ${tx} ${ty}`}
                    fill="none"
                    stroke={color}
                    strokeWidth={isRelatedToSelected ? 2 : 1.35}
                    strokeOpacity={opacity}
                    markerEnd={`url(#arrow-${edge.relationship})`}
                  />
                  {(isRelatedToSelected || totalInBundle === 1) && (
                    <text
                      x={midX}
                      y={midY - 5}
                      textAnchor="middle"
                      fill={color}
                      fontSize="9"
                      fontFamily="var(--font-mono)"
                      opacity={isRelatedToSelected ? 1 : 0.6}
                    >
                      {edge.relationship}
                    </text>
                  )}
                </g>
              );
            })}

            {/* Nodes */}
            {visibleNodes.map((node) => {
              const pos = positions[node.id];
              if (!pos) return null;
              const style = NODE_TYPE_STYLES[node.type] ?? NODE_TYPE_STYLES.FILE;
              const isSelected = selectedNodeId === node.id;
              const hasFinding =
                (node.line !== undefined && flaggedLines.has(node.line)) ||
                (node.type === 'FUNCTION' && flaggedFunctions.has(node.label));

              const positioned: PositionedNode = { node, x: pos.x, y: pos.y };
              const truncatedLabel =
                positioned.node.label.length > 21
                  ? `${positioned.node.label.slice(0, 19)}..`
                  : positioned.node.label;

              return (
                <g
                  key={node.id}
                  transform={`translate(${pos.x - 80}, ${pos.y - 24})`}
                  style={{ cursor: 'pointer' }}
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    setSelectedNodeId(node.id);
                    setDragState({
                      kind: 'node',
                      nodeId: node.id,
                      startX: e.clientX,
                      startY: e.clientY,
                      origX: pos.x,
                      origY: pos.y,
                    });
                  }}
                >
                  <rect
                    width="160"
                    height="48"
                    rx="8"
                    fill={style.bg}
                    stroke={isSelected ? '#ffffff' : hasFinding ? '#f97316' : style.border}
                    strokeWidth={isSelected ? 2.2 : hasFinding ? 1.8 : 1.2}
                  />
                  {hasFinding && (
                    <circle cx="148" cy="11" r="4.5" fill="#f97316" />
                  )}
                  <text
                    x="10"
                    y="17"
                    fill={style.color}
                    fontSize="9"
                    fontWeight="700"
                    fontFamily="var(--font-sans)"
                  >
                    {node.type}
                    {node.line ? ` :L${node.line}` : ''}
                  </text>
                  <text
                    x="10"
                    y="35"
                    fill="#f8fafc"
                    fontSize="11.5"
                    fontWeight="600"
                    fontFamily="var(--font-mono)"
                  >
                    {truncatedLabel}
                  </text>
                </g>
              );
            })}
          </g>
        </svg>

        {/* Edge Relationship Legend */}
        <div
          style={{
            position: 'absolute',
            left: 12,
            bottom: 12,
            display: 'flex',
            gap: 10,
            padding: '6px 10px',
            borderRadius: 8,
            background: 'rgba(13, 19, 34, 0.88)',
            border: '1px solid var(--border-subtle)',
            fontSize: 10,
            pointerEvents: 'none',
          }}
        >
          {(Object.keys(EDGE_TYPE_COLORS) as GraphEdgeRelationship[]).map((rel) => (
            <span key={rel} style={{ display: 'inline-flex', alignItems: 'center', gap: 4, color: 'var(--text-secondary)' }}>
              <span style={{ width: 10, height: 2, background: EDGE_TYPE_COLORS[rel] }} />
              {rel}
            </span>
          ))}
        </div>

        {/* Selected Node Inspector */}
        {selectedNode && (
          <div
            style={{
              position: 'absolute',
              right: 12,
              bottom: 12,
              width: 310,
              maxHeight: '62%',
              overflowY: 'auto',
              background: 'rgba(13, 19, 34, 0.96)',
              border: '1px solid var(--border-strong)',
              borderRadius: 10,
              padding: 12,
              boxShadow: '0 16px 36px rgba(0, 0, 0, 0.5)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
              <span
                style={{
                  fontSize: 10,
                  fontWeight: 700,
                  padding: '2px 7px',
                  borderRadius: 999,
                  background: NODE_TYPE_STYLES[selectedNode.type]?.bg,
                  color: NODE_TYPE_STYLES[selectedNode.type]?.color,
                  border: `1px solid ${NODE_TYPE_STYLES[selectedNode.type]?.border}`,
                }}
              >
                {selectedNode.type}
              </span>
              {selectedNode.line && (
                <button
                  type="button"
                  className="btn"
                  style={{ padding: '3px 8px', fontSize: 11 }}
                  onClick={() => onJumpToLine(selectedNode.line!)}
                >
                  <Crosshair size={12} />
                  Line {selectedNode.line}
                </button>
              )}
            </div>

            <div className="mono" style={{ fontSize: 13, fontWeight: 700, marginBottom: 8, wordBreak: 'break-all' }}>
              {selectedNode.label}
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 5, fontSize: 11, color: 'var(--text-secondary)' }}>
              {selectedNode.methods && (
                <div>
                  <span style={{ color: 'var(--text-muted)' }}>Methods: </span>
                  <span className="mono">
                    {Array.isArray(selectedNode.methods)
                      ? selectedNode.methods.join(', ')
                      : selectedNode.methods}
                  </span>
                </div>
              )}
              {selectedNode.parameters && selectedNode.parameters.length > 0 && (
                <div>
                  <span style={{ color: 'var(--text-muted)' }}>Params: </span>
                  <span className="mono">({selectedNode.parameters.join(', ')})</span>
                </div>
              )}
              {selectedNode.decorators && selectedNode.decorators.length > 0 && (
                <div>
                  <span style={{ color: 'var(--text-muted)' }}>Decorators: </span>
                  <span className="mono">{selectedNode.decorators.join(', ')}</span>
                </div>
              )}
              {selectedNode.value !== undefined && (
                <div>
                  <span style={{ color: 'var(--text-muted)' }}>Value: </span>
                  <span className="mono" style={{ wordBreak: 'break-all' }}>
                    {String(selectedNode.value)}
                  </span>
                </div>
              )}
              {selectedNode.module && (
                <div>
                  <span style={{ color: 'var(--text-muted)' }}>Module: </span>
                  <span className="mono">{selectedNode.module}</span>
                </div>
              )}
              <div>
                <span style={{ color: 'var(--text-muted)' }}>Connections: </span>
                <span className="mono">
                  {selectedNodeEdges.incoming.length} in / {selectedNodeEdges.outgoing.length} out
                </span>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
