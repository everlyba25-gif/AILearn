'use client';

import React, { useEffect, useRef, useState } from 'react';
import mermaid from 'mermaid';

interface MermaidRendererProps {
  chart: string;
  onNodeClick?: (nodeId: string) => void;
}

export default function MermaidRenderer({ chart, onNodeClick }: MermaidRendererProps) {
  const [svg, setSvg] = useState<string>('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    mermaid.initialize({
      startOnLoad: false,
      theme: 'default',
      securityLevel: 'loose',
      fontFamily: 'Inter, sans-serif',
      themeVariables: {
        primaryColor: '#7c4dff',
        primaryTextColor: '#1a1a2e',
        primaryBorderColor: '#7c4dff',
        lineColor: '#7c4dff',
        secondaryColor: '#7c4dff',
        tertiaryColor: '#f5f0eb'
      }
    });
  }, []);

  const sanitizeMermaid = (rawChart: string): string => {
    if (!rawChart) return '';
    let clean = rawChart.replace(/```mermaid/g, '').replace(/```/g, '').trim();

    const nodeDefRegex = /\b([a-zA-Z0-9_-]+)\s*(\[|\[\[|\(|\(\[)\s*([^\]\)]+?)\s*(\]\]|\]|\)|\)\])/g;

    clean = clean.replace(nodeDefRegex, (match, nodeId, openBracket, label, closeBracket) => {
      const trimmedLabel = label.trim();
      if (trimmedLabel.startsWith('"') && trimmedLabel.endsWith('"')) {
        return match;
      }
      
      const hasSpecialChars = /[(),∈∀∃<>={}]/.test(trimmedLabel);
      if (hasSpecialChars) {
        const escapedLabel = trimmedLabel.replace(/"/g, '\\"');
        return `${nodeId}${openBracket}"${escapedLabel}"${closeBracket}`;
      }
      return match;
    });

    return clean;
  };

  useEffect(() => {
    const renderChart = async () => {
      if (!chart) return;
      
      try {
        const sanitized = sanitizeMermaid(chart);
        const id = `mermaid-${Math.random().toString(36).substr(2, 9)}`;
        const { svg: renderedSvg } = await mermaid.render(id, sanitized);
        setSvg(renderedSvg);
        setError(null);
      } catch (err) {
        console.error('[Mermaid Error]', err);
        setError('Không thể vẽ biểu đồ này. Vui lòng kiểm tra lại mã Mermaid.');
      }
    };

    renderChart();
  }, [chart]);

  const handleContainerClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!onNodeClick) return;

    // Find the closest SVG node group
    const nodeEl = (e.target as HTMLElement).closest('.node');
    if (nodeEl) {
      const idAttr = nodeEl.getAttribute('id');
      if (idAttr) {
        // e.g., "flowchart-dijkstra-48" -> "dijkstra"
        const parts = idAttr.split('-');
        if (parts.length >= 2) {
          onNodeClick(parts[1]);
          return;
        }
      }

      // Fallback: look at label text
      const labelEl = nodeEl.querySelector('.nodeLabel') || nodeEl;
      if (labelEl && labelEl.textContent) {
        onNodeClick(labelEl.textContent.trim());
      }
    }
  };

  if (error) {
    return (
      <div style={{ 
        padding: '12px', 
        background: 'rgba(255,82,82,0.1)', 
        color: '#ff5252', 
        borderRadius: '8px',
        fontSize: '13px',
        border: '1px solid rgba(255,82,82,0.2)'
      }}>
        {error}
      </div>
    );
  }

  return (
    <div 
      className="mermaid-container"
      onClick={handleContainerClick}
      style={{ 
        background: 'rgba(0,0,0,0.03)', 
        padding: '20px', 
        borderRadius: '16px',
        overflowX: 'auto',
        display: 'flex',
        justifyContent: 'center',
        margin: '16px 0',
        cursor: onNodeClick ? 'pointer' : 'default'
      }}
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  );
}
