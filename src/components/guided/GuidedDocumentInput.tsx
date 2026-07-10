'use client';

import React, { useCallback, useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import { FileText, Folder, Check, Loader2, ArrowLeft, ChevronRight, ChevronDown } from 'lucide-react';
import { SAMPLE_MARKDOWN } from './MarkdownEditor';

// Milkdown has SSR issues in Next 16 — load it client-only.
const MarkdownEditor = dynamic(() => import('./MarkdownEditor'), {
  ssr: false,
  loading: () => (
    <div style={{
      padding: '40px', textAlign: 'center', color: 'var(--text-dim)', fontSize: '14px'
    }}>
      Đang tải trình soạn thảo...
    </div>
  )
});

interface TopicNode {
  id: string;
  name: string;
  type: 'project' | 'topic' | 'folder';
  children?: TopicNode[];
  projectId?: string;
  _dbId?: number;
}

interface DocItem {
  id: number;
  name: string;
  project_id: number;
  topic_id: number | null;
  file_type: string;
}

interface GuidedDocumentInputProps {
  value: string;
  onChange: (text: string) => void;
}

export default function GuidedDocumentInput({ value, onChange }: GuidedDocumentInputProps) {
  const [tab, setTab] = useState<'markdown' | 'repo'>('markdown');

  // Unified File Explorer Tree state
  const [topics, setTopics] = useState<TopicNode[]>([]);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [loadedDocs, setLoadedDocs] = useState<Record<string, DocItem[]>>({});
  const [selectedDocs, setSelectedDocs] = useState<number[]>([]);
  
  const [loadingTopics, setLoadingTopics] = useState(false);
  const [loadingProjects, setLoadingProjects] = useState<Record<string, boolean>>({});
  const [loadingText, setLoadingText] = useState(false);

  const fetchTopics = useCallback(async () => {
    setLoadingTopics(true);
    try {
      const res = await fetch('/api/topics');
      if (res.ok) {
        const data = await res.json();
        setTopics(data);
      }
    } catch {
      // ignore
    } finally {
      setLoadingTopics(false);
    }
  }, []);

  useEffect(() => {
    if (tab === 'repo' && topics.length === 0) {
      fetchTopics();
    }
  }, [tab, topics.length, fetchTopics]);

  // Recursively find all projectIds within a TopicNode
  const getAllProjectIds = (node: TopicNode): string[] => {
    let ids: string[] = [];
    if (node.projectId) {
      ids.push(node.projectId);
    }
    if (node.children) {
      for (const child of node.children) {
        ids = [...ids, ...getAllProjectIds(child)];
      }
    }
    return ids;
  };

  // Toggle expand folder and dynamically fetch documents if it's a project
  const handleToggleExpand = async (node: TopicNode, e: React.MouseEvent) => {
    e.stopPropagation();
    const nodeId = node.id;
    const isExpanded = !!expanded[nodeId];
    setExpanded(prev => ({ ...prev, [nodeId]: !isExpanded }));

    if (!isExpanded && node.projectId && !loadedDocs[node.projectId]) {
      setLoadingProjects(prev => ({ ...prev, [node.projectId!]: true }));
      try {
        const res = await fetch(`/api/documents?projectId=${node.projectId}`);
        if (res.ok) {
          const data = await res.json();
          setLoadedDocs(prev => ({ ...prev, [node.projectId!]: data }));
        }
      } catch {
        // ignore
      } finally {
        setLoadingProjects(prev => ({ ...prev, [node.projectId!]: false }));
      }
    }
  };

  // Check if a document is selected
  const isDocSelected = (id: number) => selectedDocs.includes(id);

  // Toggle single document selection
  const handleToggleDoc = (id: number) => {
    setSelectedDocs(prev =>
      prev.includes(id) ? prev.filter(d => d !== id) : [...prev, id]
    );
  };

  // Check the selection state of a folder/topic node
  const getFolderSelectState = (node: TopicNode): 'checked' | 'unchecked' | 'partial' => {
    const projectIds = getAllProjectIds(node);
    if (projectIds.length === 0) return 'unchecked';

    let totalDocs = 0;
    let selectedCount = 0;

    for (const pid of projectIds) {
      const pdocs = loadedDocs[pid] || [];
      totalDocs += pdocs.length;
      for (const d of pdocs) {
        if (selectedDocs.includes(d.id)) {
          selectedCount++;
        }
      }
    }

    if (totalDocs === 0) return 'unchecked';
    if (selectedCount === totalDocs) return 'checked';
    if (selectedCount > 0) return 'partial';
    return 'unchecked';
  };

  // Toggle checking a folder/topic (select/deselect all documents under it)
  const handleToggleFolder = async (node: TopicNode) => {
    const currentState = getFolderSelectState(node);
    const shouldCheck = currentState === 'unchecked' || currentState === 'partial';
    const projectIds = getAllProjectIds(node);

    if (projectIds.length === 0) return;

    setLoadingText(true);
    try {
      const newDocsMap = { ...loadedDocs };
      // Fetch missing project documents
      await Promise.all(
        projectIds.map(async (pid) => {
          if (!newDocsMap[pid]) {
            try {
              const res = await fetch(`/api/documents?projectId=${pid}`);
              if (res.ok) {
                const data = await res.json();
                newDocsMap[pid] = data;
              }
            } catch {
              // ignore
            }
          }
        })
      );
      setLoadedDocs(newDocsMap);

      // Collect all document IDs in this branch
      const docIds = projectIds.flatMap(pid => (newDocsMap[pid] || []).map(d => d.id));

      if (shouldCheck) {
        setSelectedDocs(prev => Array.from(new Set([...prev, ...docIds])));
      } else {
        setSelectedDocs(prev => prev.filter(id => !docIds.includes(id)));
      }
    } finally {
      setLoadingText(false);
    }
  };

  const handleConfirmRepo = async () => {
    if (selectedDocs.length === 0) return;
    setLoadingText(true);
    try {
      const texts = await Promise.all(
        selectedDocs.map(async (id) => {
          try {
            // Find file type in loaded docs
            let docItem: DocItem | undefined;
            for (const pid in loadedDocs) {
              const found = loadedDocs[pid].find(d => d.id === id);
              if (found) {
                docItem = found;
                break;
              }
            }

            const ext = docItem?.file_type?.toLowerCase() || '';
            const isConvertible = ['pdf', 'docx', 'xlsx', 'pptx'].includes(ext);

            const res = await fetch(`/api/documents/${id}/view${isConvertible ? '?convert=true' : ''}`);
            if (!res.ok) return '';

            if (isConvertible) {
              const data = await res.json();
              return data.markdown || '';
            } else if (['txt', 'md', 'html', 'htm'].includes(ext)) {
              return await res.text();
            } else {
              // Binary files (images, video) that cannot be parsed as text
              const name = docItem?.name || `tài liệu ${id}`;
              return `[[Tài liệu đính kèm: ${name}]]`;
            }
          } catch (err) {
            console.error('Error fetching/converting document content:', err);
            return '';
          }
        })
      );
      const combined = texts.filter(Boolean).join('\n\n---\n\n');
      if (combined.trim()) {
        onChange(combined);
        setTab('markdown'); // Switch back to editor
      }
    } finally {
      setLoadingText(false);
    }
  };

  const tabBtn = (key: 'markdown' | 'repo', label: string) => (
    <button
      onClick={() => setTab(key)}
      style={{
        flex: 1,
        padding: '6px 12px',
        fontSize: '12px',
        fontWeight: tab === key ? 600 : 500,
        border: 'none',
        cursor: 'pointer',
        background: tab === key ? 'white' : 'transparent',
        color: tab === key ? 'var(--accent)' : 'var(--text-dim)',
        borderRadius: '30px',
        boxShadow: tab === key ? '0 2px 8px rgba(124, 77, 255, 0.08), 0 1px 3px rgba(0, 0, 0, 0.04)' : 'none',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: '6px',
        transition: 'all 0.2s ease'
      }}
    >
      {label}
    </button>
  );

  // Render a custom checkbox
  const renderCheckbox = (state: 'checked' | 'unchecked' | 'partial', onClick: (e: React.MouseEvent) => void) => {
    return (
      <div
        onClick={onClick}
        style={{
          width: '14px',
          height: '14px',
          borderRadius: '3px',
          border: state === 'unchecked' ? '1px solid rgba(0, 0, 0, 0.2)' : '1px solid var(--accent)',
          background: state === 'checked' ? 'var(--accent)' : state === 'partial' ? 'var(--accent-glow)' : 'transparent',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          cursor: 'pointer',
          flexShrink: 0,
          marginRight: '8px',
          transition: 'all 0.15s ease'
        }}
      >
        {state === 'checked' && <Check size={10} color="white" strokeWidth={3} />}
        {state === 'partial' && (
          <div style={{ width: '6px', height: '1.5px', background: 'var(--accent)', borderRadius: '1px' }} />
        )}
      </div>
    );
  };

  // Render File Explorer tree recursively
  const renderTree = (nodes: TopicNode[], depth = 0): React.ReactNode => {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
        {nodes.map(node => {
          const isExpanded = !!expanded[node.id];
          const hasChildren = (node.children && node.children.length > 0) || node.projectId;
          const selectState = getFolderSelectState(node);
          const isProjLoading = node.projectId ? !!loadingProjects[node.projectId] : false;

          return (
            <div key={node.id}>
              {/* Folder Row */}
              <div
                onClick={(e) => handleToggleExpand(node, e)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  padding: '6px 8px',
                  paddingLeft: depth * 16 + 8,
                  cursor: 'pointer',
                  borderRadius: 'var(--radius-sm)',
                  transition: 'background 0.15s',
                  userSelect: 'none'
                }}
                className="hover-bg-glass"
              >
                {/* Expand / Collapse Icon */}
                <div style={{ width: '16px', height: '16px', display: 'flex', alignItems: 'center', justifyContent: 'center', marginRight: '4px', color: 'var(--text-dim)' }}>
                  {hasChildren ? (
                    isExpanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />
                  ) : null}
                </div>

                {/* Checkbox for Folder */}
                {renderCheckbox(selectState, (e) => {
                  e.stopPropagation();
                  handleToggleFolder(node);
                })}

                {/* Folder Icon */}
                <Folder size={15} color="var(--secondary)" style={{ marginRight: '6px', flexShrink: 0 }} />

                {/* Folder Name */}
                <span style={{
                  flex: 1,
                  fontSize: '13px',
                  fontWeight: 500,
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                  color: 'var(--text-main)'
                }}>
                  {node.name}
                </span>

                {isProjLoading && (
                  <Loader2 size={12} className="spin" style={{ animation: 'spin 1s linear infinite', color: 'var(--text-dim)', marginLeft: '6px' }} />
                )}
              </div>

              {/* Sub-tree Rendering */}
              {isExpanded && (
                <div>
                  {/* Render Subfolders */}
                  {node.children && node.children.length > 0 && renderTree(node.children, depth + 1)}

                  {/* Render Loaded Documents (Files) */}
                  {node.projectId && loadedDocs[node.projectId] && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                      {loadedDocs[node.projectId].map(doc => {
                        const isSelected = isDocSelected(doc.id);
                        return (
                          <div
                            key={doc.id}
                            onClick={() => handleToggleDoc(doc.id)}
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              padding: '5px 8px',
                              paddingLeft: depth * 16 + 60, // Clearly indent files relative to parent folder
                              cursor: 'pointer',
                              borderRadius: 'var(--radius-sm)',
                              transition: 'background 0.15s',
                              userSelect: 'none'
                            }}
                            className="hover-bg-glass"
                          >
                            {/* Checkbox for File */}
                            {renderCheckbox(isSelected ? 'checked' : 'unchecked', (e) => {
                              e.stopPropagation();
                              handleToggleDoc(doc.id);
                            })}

                            {/* File Icon */}
                            <FileText size={14} color="var(--text-dim)" style={{ marginRight: '6px', flexShrink: 0 }} />

                            {/* File Name */}
                            <span style={{
                              flex: 1,
                              fontSize: '13px',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              whiteSpace: 'nowrap',
                              color: 'var(--text-main)'
                            }}>
                              {doc.name}
                            </span>
                          </div>
                        );
                      })}
                      {loadedDocs[node.projectId].length === 0 && !isProjLoading && (
                        <div style={{
                          padding: '6px 8px',
                          paddingLeft: (depth + 1) * 16 + 20,
                          fontSize: '12px',
                          color: 'var(--text-dim)',
                          fontStyle: 'italic'
                        }}>
                          Thư mục này chưa có tệp.
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    );
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
        <span style={{
          fontSize: '14px',
          fontWeight: 600,
          color: 'var(--text-main)',
          letterSpacing: '-0.01em',
          paddingLeft: '2px'
        }}>
          Nội dung cần học
        </span>
        <div style={{
          display: 'flex',
          gap: '2px',
          padding: '3px',
          background: 'rgba(0, 0, 0, 0.03)',
          borderRadius: '30px',
          border: '1px solid rgba(0, 0, 0, 0.05)'
        }}>
          {tabBtn('markdown', '✍️ Soạn thảo Markdown')}
          {tabBtn('repo', '📁 Chọn từ kho tài liệu')}
        </div>
      </div>

      {tab === 'markdown' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <MarkdownEditor value={value || SAMPLE_MARKDOWN} onChange={onChange} />
          <p style={{ fontSize: '12px', color: 'var(--text-dim)', margin: 0 }}>
            Soạn thảo hoặc dán nội dung tài liệu. Nhấn &quot;Phân tích&quot; để chia nhỏ thành thẻ kiến thức.
          </p>
        </div>
      )}

      {tab === 'repo' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          {loadingTopics ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--text-dim)', fontSize: '13px', padding: '20px' }}>
              <Loader2 size={16} className="spin" style={{ animation: 'spin 1s linear infinite' }} /> Đang tải kho tài liệu...
            </div>
          ) : (
            <div style={{
              maxHeight: '360px',
              overflowY: 'auto',
              padding: '12px',
              background: 'var(--bg-glass)',
              borderRadius: 'var(--radius-md)',
              border: '1px solid var(--border-glass)'
            }}>
              {renderTree(topics)}
            </div>
          )}

          <button
            onClick={handleConfirmRepo}
            disabled={selectedDocs.length === 0 || loadingText}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '8px',
              background: 'var(--accent)',
              color: 'white',
              border: 'none',
              borderRadius: 'var(--radius-md)',
              padding: '10px 16px',
              fontSize: '14px',
              fontWeight: 600,
              boxShadow: 'var(--shadow-glow)',
              opacity: (selectedDocs.length === 0 || loadingText) ? 0.6 : 1,
              alignSelf: 'flex-start',
              transition: 'opacity 0.2s'
            }}
          >
            {loadingText ? <Loader2 size={16} className="spin" style={{ animation: 'spin 1s linear infinite' }} /> : <ArrowLeft size={16} />}
            {loadingText ? 'Đang nạp nội dung...' : 'Nạp vào tài liệu'}
          </button>
        </div>
      )}
    </div>
  );
}
