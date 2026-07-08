"use client";

import React, { useState, useEffect, useRef, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { HelpCircle, RefreshCw, ZoomIn, ZoomOut, Maximize2, FileText, Check } from 'lucide-react';

interface GraphNode {
  id: number;
  label: string;
  type: string;
  description: string;
  properties: Record<string, any>;
  color: string;
  size: number;
  // Simulation properties
  x?: number;
  y?: number;
  vx?: number;
  vy?: number;
}

interface GraphEdge {
  id: number;
  from: number;
  to: number;
  label: string;
  arrows?: string;
  description: string;
}

interface KnowledgeGraphViewProps {
  projectId: string;
  onAskTutor: (conceptName: string) => void;
}

export default function KnowledgeGraphView({ projectId, onAskTutor }: KnowledgeGraphViewProps) {
  const [nodes, setNodes] = useState<GraphNode[]>([]);
  const [edges, setEdges] = useState<GraphEdge[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedNode, setSelectedNode] = useState<GraphNode | null>(null);
  const [hiddenTypes, setHiddenTypes] = useState<string[]>([]);
  const [hoveredNodeId, setHoveredNodeId] = useState<number | null>(null);

  // Calculate connections (degree) for each node to selectively render labels
  const nodeDegrees = useMemo(() => {
    const degrees: Record<number, number> = {};
    edges.forEach(e => {
      degrees[e.from] = (degrees[e.from] || 0) + 1;
      degrees[e.to] = (degrees[e.to] || 0) + 1;
    });
    return degrees;
  }, [edges]);
  
  // Viewport transformation
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const isDraggingViewport = useRef(false);
  const lastMousePos = useRef({ x: 0, y: 0 });

  const containerRef = useRef<SVGSVGElement>(null);
  const dragNodeRef = useRef<number | null>(null);
  const animationFrameRef = useRef<number | null>(null);

  // Fetch graph data
  const loadGraph = async () => {
    setIsLoading(true);
    setError(null);
    setSelectedNode(null);
    try {
      const res = await fetch(`/api/projects/${projectId}/graph`);
      if (!res.ok) throw new Error('Không thể tải bản đồ tri thức');
      const data = await res.json();
      
      const rawNodes: GraphNode[] = data.nodes || [];
      const rawEdges: GraphEdge[] = data.edges || [];

      // Initialize node coordinates randomly in a center circle
      const width = 600;
      const height = 500;
      const nextNodes = rawNodes.map((n, i) => {
        const angle = (i / rawNodes.length) * Math.PI * 2;
        const radius = 50 + Math.random() * 100;
        return {
          ...n,
          x: width / 2 + Math.cos(angle) * radius,
          y: height / 2 + Math.sin(angle) * radius,
          vx: 0,
          vy: 0,
        };
      });

      const nodeMap = new Map(nextNodes.map(n => [n.id, n]));
      
      const kRepulsion = 1200; // Coulomb repulsion constant
      const kSpring = 0.08;    // Hooke spring constant
      const restLength = 120;  // Normal spring length
      const kGravity = 0.03;   // Gravity to pull nodes to center
      const damping = 0.85;    // Velocity damping

      // Run 200 ticks of simulation synchronously to stabilize node positions instantly
      for (let tick = 0; tick < 200; tick++) {
        // 1. Repulsion forces
        for (let i = 0; i < nextNodes.length; i++) {
          const n1 = nextNodes[i];
          for (let j = i + 1; j < nextNodes.length; j++) {
            const n2 = nextNodes[j];
            const dx = n2.x! - n1.x!;
            const dy = n2.y! - n1.y!;
            const distSq = dx * dx + dy * dy + 0.1;
            const dist = Math.sqrt(distSq);
            if (dist < 400) {
              const force = kRepulsion / distSq;
              const fx = (dx / dist) * force;
              const fy = (dy / dist) * force;
              n1.vx = (n1.vx || 0) - fx;
              n1.vy = (n1.vy || 0) - fy;
              n2.vx = (n2.vx || 0) + fx;
              n2.vy = (n2.vy || 0) + fy;
            }
          }
        }

        // 2. Spring forces
        rawEdges.forEach(edge => {
          const source = nodeMap.get(edge.from);
          const target = nodeMap.get(edge.to);
          if (source && target) {
            const dx = target.x! - source.x!;
            const dy = target.y! - source.y!;
            const dist = Math.sqrt(dx * dx + dy * dy) || 0.1;
            const force = kSpring * (dist - restLength);
            const fx = (dx / dist) * force;
            const fy = (dy / dist) * force;
            source.vx = (source.vx || 0) + fx;
            source.vy = (source.vy || 0) + fy;
            target.vx = (target.vx || 0) - fx;
            target.vy = (target.vy || 0) - fy;
          }
        });

        // 3. Gravity and center-pull forces + Update positions
        nextNodes.forEach(node => {
          const dx = width / 2 - node.x!;
          const dy = height / 2 - node.y!;
          node.vx = (node.vx || 0) + dx * kGravity;
          node.vy = (node.vy || 0) + dy * kGravity;
          node.vx *= damping;
          node.vy *= damping;
          node.x! += node.vx;
          node.y! += node.vy;

          const margin = 30;
          if (node.x! < margin) { node.x = margin; node.vx = 0; }
          if (node.x! > width - margin) { node.x = width - margin; node.vx = 0; }
          if (node.y! < margin) { node.y = margin; node.vy = 0; }
          if (node.y! > height - margin) { node.y = height - margin; node.vy = 0; }
        });
      }

      setNodes(nextNodes);
      setEdges(rawEdges);
    } catch (err: any) {
      console.error(err);
      setError(err.message || 'Lỗi kết nối server.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (projectId) {
      loadGraph();
    }
  }, [projectId]);

  // Viewport drag handler
  const handleViewportMouseDown = (e: React.MouseEvent) => {
    if (dragNodeRef.current !== null) return; // Node drag has priority
    isDraggingViewport.current = true;
    lastMousePos.current = { x: e.clientX, y: e.clientY };
  };

  const handleViewportMouseMove = (e: React.MouseEvent) => {
    if (isDraggingViewport.current) {
      const dx = e.clientX - lastMousePos.current.x;
      const dy = e.clientY - lastMousePos.current.y;
      setPan(prev => ({ x: prev.x + dx, y: prev.y + dy }));
      lastMousePos.current = { x: e.clientX, y: e.clientY };
    } else if (dragNodeRef.current !== null && containerRef.current) {
      // Handle node drag positioning relative to SVG coordinate space
      const svg = containerRef.current;
      const rect = svg.getBoundingClientRect();
      
      // Map mouse coordinates back into zoomed and panned space
      const clientX = e.clientX - rect.left;
      const clientY = e.clientY - rect.top;

      const x = (clientX - pan.x) / zoom;
      const y = (clientY - pan.y) / zoom;

      setNodes(prev => prev.map(n => n.id === dragNodeRef.current ? { ...n, x, y } : n));
    }
  };

  const handleViewportMouseUp = () => {
    isDraggingViewport.current = false;
    dragNodeRef.current = null;
  };

  // Node Drag Start
  const handleNodeDragStart = (nodeId: number, e: React.MouseEvent) => {
    e.stopPropagation();
    dragNodeRef.current = nodeId;
  };

  // Node Click Selection
  const handleNodeClick = (node: GraphNode, e: React.MouseEvent) => {
    e.stopPropagation();
    setSelectedNode(node);
  };

  // Legend categories mapping
  const legend = [
    { label: "Khái niệm", color: "#818CF8" },
    { label: "Công thức", color: "#34D399" },
    { label: "Định lý / Đề mục", color: "#FBBF24" },
    { label: "Định nghĩa", color: "#F472B6" },
    { label: "Ứng dụng", color: "#60A5FA" },
    { label: "Nhân vật / Nhóm", color: "#FF6B6B" },
    { label: "Địa điểm / Vùng", color: "#45B7D1" },
    { label: "Sự kiện", color: "#FFA07A" },
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', position: 'relative', background: '#ffffff', overflow: 'hidden' }}>
      {/* Zoom / Pan & Action Bar */}
      <div style={{
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        padding: '12px 16px', background: '#ffffff',
        borderBottom: '1px solid rgba(0, 0, 0, 0.08)', zIndex: 10
      }}>
        <div style={{ fontSize: 13, color: '#374151', fontWeight: 500 }}>
          {isLoading ? 'Đang vẽ sơ đồ...' : `${nodes.length} thực thể tri thức`}
        </div>
        <div style={{ display: 'flex', gap: 6 }}>
          <button 
            onClick={() => setZoom(z => Math.max(0.4, z - 0.15))}
            style={{ padding: 6, background: '#ffffff', border: '1px solid rgba(0,0,0,0.08)', borderRadius: 6, color: '#4b5563', cursor: 'pointer' }}
            title="Thu nhỏ"
          >
            <ZoomOut size={14} />
          </button>
          <button 
            onClick={() => setZoom(z => Math.min(2.5, z + 0.15))}
            style={{ padding: 6, background: '#ffffff', border: '1px solid rgba(0,0,0,0.08)', borderRadius: 6, color: '#4b5563', cursor: 'pointer' }}
            title="Phóng to"
          >
            <ZoomIn size={14} />
          </button>
          <button 
            onClick={() => { setZoom(1); setPan({ x: 0, y: 0 }); }}
            style={{ padding: 6, background: '#ffffff', border: '1px solid rgba(0,0,0,0.08)', borderRadius: 6, color: '#4b5563', cursor: 'pointer' }}
            title="Đặt lại góc nhìn"
          >
            <Maximize2 size={14} />
          </button>
          <button 
            onClick={loadGraph}
            style={{ padding: 6, background: '#ffffff', border: '1px solid rgba(0,0,0,0.08)', borderRadius: 6, color: '#4b5563', cursor: 'pointer' }}
            title="Làm mới sơ đồ"
          >
            <RefreshCw size={14} />
          </button>
        </div>
      </div>

      {/* SVG Canvas Area */}
      <div 
        style={{ flex: 1, position: 'relative', cursor: isDraggingViewport.current ? 'grabbing' : 'grab' }}
        onMouseDown={handleViewportMouseDown}
        onMouseMove={handleViewportMouseMove}
        onMouseUp={handleViewportMouseUp}
        onMouseLeave={handleViewportMouseUp}
      >
        {isLoading ? (
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '100%', gap: 12 }}>
            <div style={{ width: 36, height: 36, border: '3px solid transparent', borderTopColor: '#818cf8', borderRadius: '50%', animation: 'spin 0.8s linear infinite' }} />
            <span style={{ fontSize: 13, color: '#4b5563' }}>Đang phân tích GraphRAG và dựng sơ đồ...</span>
          </div>
        ) : error ? (
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '100%', gap: 12, padding: 24, textAlign: 'center' }}>
            <span style={{ color: '#ef4444', fontSize: 14 }}>{error}</span>
            <button onClick={loadGraph} style={{ padding: '6px 12px', background: '#7c4dff', color: '#fff', border: 'none', borderRadius: 6, cursor: 'pointer' }}>Thử lại</button>
          </div>
        ) : nodes.length === 0 ? (
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '100%', color: '#6b7280', padding: 24, textAlign: 'center' }}>
            <HelpCircle size={48} style={{ marginBottom: 12 }} />
            <p style={{ fontSize: 14, fontWeight: 500 }}>Chưa có bản đồ tri thức</p>
            <p style={{ fontSize: 12, marginTop: 4 }}>Hãy upload và xử lý tài liệu để AI tự động xây dựng sơ đồ mối quan hệ</p>
          </div>
        ) : (
          <svg 
            ref={containerRef}
            width="100%" 
            height="100%" 
            style={{ display: 'block', background: '#ffffff' }}
          >
            {/* Grid background pattern */}
            <defs>
              <pattern id="graph-grid" width="40" height="40" patternUnits="userSpaceOnUse">
                <path d="M 40 0 L 0 0 0 40" fill="none" stroke="rgba(0, 0, 0, 0.03)" strokeWidth="1" />
              </pattern>
            </defs>
            <rect width="100%" height="100%" fill="url(#graph-grid)" />

            {/* Transform Group */}
            <g transform={`translate(${pan.x}, ${pan.y}) scale(${zoom})`}>
              
              {/* Relationship Edges */}
              {edges.map(edge => {
                const sourceNode = nodes.find(n => n.id === edge.from);
                const targetNode = nodes.find(n => n.id === edge.to);

                if (!sourceNode || !targetNode) return null;
                if (hiddenTypes.includes(sourceNode.type) || hiddenTypes.includes(targetNode.type)) return null;

                const sx = sourceNode.x!;
                const sy = sourceNode.y!;
                const tx = targetNode.x!;
                const ty = targetNode.y!;

                // Calculate edge label coordinates (mid-point)
                const mx = (sx + tx) / 2;
                const my = (sy + ty) / 2;

                return (
                  <g key={edge.id}>
                    {/* Edge line */}
                    <line 
                      x1={sx} y1={sy} 
                      x2={tx} y2={ty} 
                      stroke="rgba(0, 0, 0, 0.15)" 
                      strokeWidth="1.5"
                    />
                    
                    {/* Tiny text label for relationship */}
                    {edge.label && (
                      <g transform={`translate(${mx}, ${my})`}>
                        <rect 
                          x={-24} y={-8} width={48} height={14} rx={3} 
                          fill="#ffffff" stroke="rgba(0, 0, 0, 0.08)" strokeWidth="0.5"
                        />
                        <text 
                          fontSize="7" fill="#4b5563" textAnchor="middle" dominantBaseline="middle" y="0"
                          style={{ pointerEvents: 'none', userSelect: 'none' }}
                        >
                          {edge.label}
                        </text>
                      </g>
                    )}
                  </g>
                );
              })}

              {/* Entity Nodes */}
              {nodes.map(node => {
                if (hiddenTypes.includes(node.type)) return null;
                const isSelected = selectedNode?.id === node.id;
                const degree = nodeDegrees[node.id] || 0;
                
                return (
                  <g 
                    key={node.id} 
                    transform={`translate(${node.x!}, ${node.y!})`}
                    style={{ cursor: 'pointer' }}
                    onClick={(e) => handleNodeClick(node, e)}
                    onMouseDown={(e) => handleNodeDragStart(node.id, e)}
                    onMouseEnter={() => setHoveredNodeId(node.id)}
                    onMouseLeave={() => setHoveredNodeId(null)}
                  >
                    {/* Selection halo */}
                    {isSelected && (
                      <circle 
                        r={node.size + 8} 
                        fill="none" 
                        stroke={node.color} 
                        strokeWidth="2" 
                        strokeDasharray="4,4"
                        style={{ opacity: 0.8 }}
                      />
                    )}

                    {/* Outer gradient glow */}
                    <circle 
                      r={node.size + 4} 
                      fill={node.color} 
                      style={{ opacity: 0.15 }}
                    />

                    {/* Main Node circle */}
                    <circle 
                      r={node.size} 
                      fill={node.color} 
                      stroke="#ffffff" 
                      strokeWidth={isSelected ? 2 : 1}
                      style={{ filter: 'drop-shadow(0 2px 4px rgba(0,0,0,0.5))' }}
                    />

                    {/* Entity label (only show when selected, hovered, highly connected, or zoomed in) */}
                    {(isSelected || hoveredNodeId === node.id || degree > 3 || zoom > 1.3) && (
                      <text 
                        y={node.size + 14} 
                        textAnchor="middle" 
                        fill={isSelected ? '#000000' : '#1f2937'} 
                        fontSize="9"
                        fontWeight={isSelected ? 'bold' : 'normal'}
                        style={{ 
                          paintOrder: 'stroke', 
                          stroke: '#ffffff', 
                          strokeWidth: 2, 
                          strokeLinejoin: 'round',
                          pointerEvents: 'none',
                          userSelect: 'none'
                        }}
                      >
                        {node.label}
                      </text>
                    )}
                  </g>
                );
              })}
            </g>
          </svg>
        )}

        {/* Legend sidebar */}
        {nodes.length > 0 && !isLoading && (
          <div style={{
            position: 'absolute', bottom: 12, left: 12,
            background: 'rgba(255, 255, 255, 0.9)', backdropFilter: 'blur(4px)',
            border: '1px solid rgba(0, 0, 0, 0.08)', borderRadius: 8,
            padding: 8, display: 'flex', flexDirection: 'column', gap: 6,
            fontSize: 10, zIndex: 10
          }}>
            <div style={{ fontWeight: 600, color: '#4b5563', marginBottom: 2, fontSize: 9 }}>
              BỘ LỌC THỰC THỂ (Click để ẩn/hiện)
            </div>
            {legend.map((item, idx) => {
              const isHidden = hiddenTypes.includes(item.label);
              return (
                <div 
                  key={idx} 
                  onClick={() => {
                    setHiddenTypes(prev => 
                      prev.includes(item.label) 
                        ? prev.filter(t => t !== item.label) 
                        : [...prev, item.label]
                    );
                  }}
                  style={{ 
                    display: 'flex', 
                    alignItems: 'center', 
                    gap: 6, 
                    cursor: 'pointer',
                    opacity: isHidden ? 0.4 : 1,
                    transition: 'opacity 0.2s',
                    userSelect: 'none'
                  }}
                  title={isHidden ? "Hiện loại thực thể này" : "Ẩn loại thực thể này"}
                >
                  <span style={{ width: 8, height: 8, borderRadius: '50%', backgroundColor: item.color }} />
                  <span style={{ 
                    color: '#4b5563',
                    textDecoration: isHidden ? 'line-through' : 'none'
                  }}>
                    {item.label}
                  </span>
                </div>
              );
            })}
          </div>
        )}

        {/* Floating Node Details Card */}
        <AnimatePresence>
          {selectedNode && (
            <motion.div
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 20 }}
              style={{
                position: 'absolute', top: 12, right: 12, bottom: 12,
                width: 280, background: 'rgba(255, 255, 255, 0.95)', backdropFilter: 'blur(8px)',
                border: '1px solid rgba(0, 0, 0, 0.1)', borderRadius: 12,
                padding: 16, display: 'flex', flexDirection: 'column', gap: 12,
                boxShadow: '0 10px 15px -3px rgba(0,0,0,0.1)', zIndex: 20,
                color: '#1f2937'
              }}
            >
              {/* Header */}
              <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between' }}>
                <div>
                  <span style={{
                    fontSize: 10, fontWeight: 700, textTransform: 'uppercase',
                    color: selectedNode.color, background: `${selectedNode.color}15`,
                    padding: '2px 6px', borderRadius: 4
                  }}>
                    {selectedNode.type}
                  </span>
                  <h4 style={{ fontSize: 15, fontWeight: 600, marginTop: 6, color: '#111827' }}>
                    {selectedNode.label}
                  </h4>
                </div>
                <button 
                  onClick={() => setSelectedNode(null)}
                  style={{ background: 'none', border: 'none', color: '#4b5563', cursor: 'pointer', fontSize: 16 }}
                >
                  ✕
                </button>
              </div>

              {/* Description */}
              <div style={{ flex: 1, overflow: 'auto', fontSize: 12, color: '#374151', lineHeight: 1.5 }}>
                {selectedNode.description ? (
                  <p>{selectedNode.description}</p>
                ) : (
                  <p style={{ fontStyle: 'italic', color: '#6b7280' }}>Không có mô tả chi tiết cho thực thể này.</p>
                )}

                {/* Additional properties */}
                {selectedNode.properties && Object.keys(selectedNode.properties).length > 0 && (
                  <div style={{ marginTop: 12, borderTop: '1px solid rgba(0,0,0,0.06)', paddingTop: 8 }}>
                    <span style={{ fontSize: 11, fontWeight: 600, color: '#6b7280' }}>Thông số bổ sung:</span>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 4, marginTop: 4 }}>
                      {Object.entries(selectedNode.properties).map(([k, v]) => (
                        <div key={k} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11 }}>
                          <span style={{ color: '#6b7280' }}>{k}:</span>
                          <span style={{ color: '#111827', textAlign: 'right' }}>{String(v)}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Ask Tutor Action */}
              <button
                onClick={() => onAskTutor(selectedNode.label)}
                style={{
                  background: '#7c4dff', color: '#ffffff',
                  border: 'none', borderRadius: 8,
                  padding: '8px 12px', fontSize: 13, fontWeight: 500,
                  cursor: 'pointer', transition: 'background 0.2s',
                  display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6
                }}
                onMouseEnter={e => e.currentTarget.style.background = '#6c3ee8'}
                onMouseLeave={e => e.currentTarget.style.background = '#7c4dff'}
              >
                <HelpCircle size={15} />
                Hỏi AI Tutor khái niệm này
              </button>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
