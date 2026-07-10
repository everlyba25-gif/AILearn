"use client";

import React, { useState, useEffect, useCallback, useRef } from 'react';
import { motion } from 'framer-motion';
import {
  ChevronRight,
  ChevronDown,
  ChevronLeft,
  Plus,
  Upload,
  FileText,
  Image,
  File,
  FilePlus,
  CheckCircle2,
  Clock,
  AlertTriangle,
  Search,
  Maximize2,
  Download,
  RefreshCw,
  Trash2,
  Folder,
  Eye,
  Send,
  Square,
  Menu,
  Copy,
  RotateCcw
} from 'lucide-react';
import { poledocService } from '@/services/poledoc.service';
import MarkdownRenderer from '@/components/chat/MarkdownRenderer';
import KnowledgeGraphView from '@/components/workspace/KnowledgeGraphView';

const s = {
  // Colors
  gray900: '#ffffff',
  gray800: '#f5f0eb',
  gray700: '#e8e3de',
  gray600: '#d1cdc8',
  gray500: '#8b8f9a',
  gray400: '#6b6f7a',
  gray300: '#3a3d45',
  white: '#1a1a2e',
  blue600: '#2563eb',
  blue400: '#60a5fa',
  green400: '#34d399',
  red400: '#f87171',
  yellow400: '#fbbf24',

  flexRow: (gap = 0) => ({ display: 'flex', alignItems: 'center', gap, flexDirection: 'row' as const }),
  flexCol: (gap = 0) => ({ display: 'flex', flexDirection: 'column' as const, gap }),
  textXs: { fontSize: 12 },
  textSm: { fontSize: 14 },
  textBase: { fontSize: 16 },
  textLg: { fontSize: 18 },
  fontMedium: { fontWeight: 500 },
  fontSemibold: { fontWeight: 600 },
  fontBold: { fontWeight: 700 },
  truncate: { overflow: 'hidden', textOverflow: 'ellipsis' as const, whiteSpace: 'nowrap' as const },
  p2: { padding: 8 },
  p3: { padding: 12 },
  p4: { padding: 16 },
  p6: { padding: 24 },
  px3: { paddingLeft: 12, paddingRight: 12 },
  py2: { paddingTop: 8, paddingBottom: 8 },
  py8: { paddingTop: 32, paddingBottom: 32 },
  py12: { paddingTop: 48, paddingBottom: 48 },
  rounded: { borderRadius: 8 },
  roundedLg: { borderRadius: 12 },
  roundedFull: { borderRadius: 9999 },
};

function Btn({ children, onClick, disabled, style, size, variant }: any) {
  const base: React.CSSProperties = {
    display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
    borderRadius: 8, fontWeight: 500, border: 'none', cursor: disabled ? 'not-allowed' : 'pointer',
    opacity: disabled ? 0.5 : 1,
    padding: size === 'sm' ? '4px 10px' : '8px 16px',
    fontSize: size === 'sm' ? 12 : 14,
    ...(variant === 'ghost' ? { background: 'transparent', color: s.gray400 } : {}),
    ...(variant === 'outline' ? { background: 'transparent', color: s.gray400, border: `1px solid ${s.gray600}` } : {}),
    ...(!variant || variant === 'default' ? { background: s.blue600, color: s.white } : {}),
    ...(style || {}),
  };
  return <button onClick={onClick} disabled={disabled} style={base}>{children}</button>;
}

function Input_(props: React.InputHTMLAttributes<HTMLInputElement>) {
  const { style, value, ...rest } = props;
  return (
    <input
      style={{
        display: 'flex', height: 40, width: '100%', borderRadius: 8,
        border: `1px solid ${s.gray600}`, background: s.gray700, padding: '0 12px',
        fontSize: 14, color: s.white, outline: 'none',
        ...(style || {}),
      }}
      value={value ?? ''}
      {...rest}
    />
  );
}

function Badge_({ children, style }: any) {
  return (
    <span style={{
      display: 'inline-flex', alignItems: 'center', borderRadius: 9999,
      padding: '2px 10px', fontSize: 12, fontWeight: 500,
      border: `1px solid ${s.gray600}`, color: s.gray400,
      ...(style || {}),
    }}>
      {children}
    </span>
  );
}

interface TopicNode {
  id: string;
  name: string;
  type: 'project' | 'topic' | 'folder';
  icon: React.ReactNode;
  color: string;
  path: string;
  projectId?: string;
  children?: TopicNode[];
  expanded?: boolean;
  _dbId?: number;
}

interface DocumentFile {
  id: number;
  name: string;
  fileType: 'pdf' | 'png' | 'jpg' | 'md' | 'docx' | 'xlsx';
  status: 'pending' | 'processing' | 'processed' | 'failed';
  errorMessage?: string;
  size: number;
  thumbnailUrl?: string;
  createdAt: string;
  projectId: string;
}

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  sourceDocumentIds?: number[];
  timestamp: string;
  source?: 'local' | 'cloud';
  thinkingSteps?: string[];
}

interface DocumentHubProps {
  initialProjects?: TopicNode[];
  defaultProjectId?: string;
}

const statusColor = (status: string): string => {
  switch (status) {
    case 'pending': return s.yellow400;
    case 'processing':
    case 'extracting': return s.blue400;
    case 'processed':
    case 'completed': return s.green400;
    case 'failed': return s.red400;
    default: return s.gray400;
  }
};

function restoreNodeIcons(node: any): TopicNode {
  const iconByType: Record<string, React.ReactNode> = {
    project: <FilePlus size={16} />,
    topic: <Folder size={16} />,
    folder: <Folder size={16} />,
  };
  return {
    id: node.id,
    name: node.name,
    type: node.type,
    icon: iconByType[node.type] || <File size={16} />,
    color: node.color || '#3b82f6',
    path: node.path,
    projectId: node.projectId,
    expanded: node.expanded ?? true,
    children: (node.children || []).map(restoreNodeIcons),
    _dbId: node._dbId,
  };
}

export default function DocumentHub({ initialProjects, defaultProjectId }: DocumentHubProps) {
  const [topics, setTopics] = useState<TopicNode[]>(initialProjects || []);
  const [selectedNode, setSelectedNode] = useState<TopicNode | null>(null);
  const [selectedFolderNode, setSelectedFolderNode] = useState<TopicNode | null>(null);
  const [expandedFolderIds, setExpandedFolderIds] = useState<Record<string, boolean>>({});
  const [documents, setDocuments] = useState<DocumentFile[]>([]);
  const [qaHistory, setQaHistory] = useState<ChatMessage[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [isChatLoading, setIsChatLoading] = useState(false);
  const chatEndRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [thinkingSteps, setThinkingSteps] = useState<string[]>([]);
  const [abortController, setAbortController] = useState<AbortController | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [searchQuery, setSearchQuery] = useState('');
  const [isLoadingDocuments, setIsLoadingDocuments] = useState(false);
  const [editingNodeId, setEditingNodeId] = useState<string | null>(null);
  const [editValue, setEditValue] = useState('');
  const [previewDoc, setPreviewDoc] = useState<DocumentFile | null>(null);
  const [previewContent, setPreviewContent] = useState<string | null>(null);
  const [isPreviewLoading, setIsPreviewLoading] = useState(false);
  const [activeTab, setActiveTab] = useState<'chat' | 'graph'>('chat');
  const [sessions, setSessions] = useState<any[]>([]);
  const [currentSessionId, setCurrentSessionId] = useState<number | null>(null);
  const [showSessionsSidebar, setShowSessionsSidebar] = useState(false);
  const [hoveredFileId, setHoveredFileId] = useState<number | null>(null);
  const [hoveredTopicId, setHoveredTopicId] = useState<string | null>(null);
  const [leftWidth, setLeftWidth] = useState(220);
  const [midWidth, setMidWidth] = useState(260);
  const dragging = useRef<{ index: number; startX: number; startW: number } | null>(null);

  const fetchTopics = useCallback(async () => {
    try {
      const res = await fetch('/api/topics');
      if (!res.ok) return;
      const data = await res.json();
      setTopics(data.map(restoreNodeIcons));
    } catch {}
  }, []);

  useEffect(() => {
    fetchTopics();
  }, [fetchTopics]);

  useEffect(() => {
    if (chatEndRef.current) {
      chatEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [qaHistory, isChatLoading]);

  const loadDocumentsForProject = useCallback(async (projectId: string) => {
    const numericId = parseInt(projectId);
    if (isNaN(numericId)) return;
    setIsLoadingDocuments(true);
    try {
      const docs = await poledocService.listDocuments(numericId);
      setDocuments(docs.map(doc => ({
        id: doc.id,
        name: doc.name,
        fileType: doc.file_type as DocumentFile['fileType'],
        status: doc.status as DocumentFile['status'],
        errorMessage: doc.error_message,
        size: 0,
        createdAt: doc.created_at || new Date().toISOString(),
        projectId,
        topicId: (doc as any).topic_id || null,
      })));
    } catch {
    } finally {
      setIsLoadingDocuments(false);
    }
  }, []);

  const ignoreNextTopicChange = useRef(false);

  useEffect(() => {
    if (selectedNode?.projectId) {
      loadDocumentsForProject(selectedNode.projectId);
      if (ignoreNextTopicChange.current) {
        ignoreNextTopicChange.current = false;
      } else {
        setQaHistory([]);
        setCurrentSessionId(null);
      }
    }
  }, [selectedNode?.projectId, loadDocumentsForProject]);

  const [uploadError, setUploadError] = useState('');

  const handleUpload = async (file: File) => {
    if (!selectedNode?.projectId) return;
    setUploadError('');
    setIsUploading(true);
    setUploadProgress(0);
    const interval = setInterval(() => setUploadProgress(p => Math.min(p + 10, 90)), 300);
    try {
      const targetTopicId = selectedFolderNode ? selectedFolderNode._dbId : null;
      const result = await poledocService.uploadDocument(parseInt(selectedNode.projectId), file, false, targetTopicId || undefined);
      setDocuments(prev => [...prev, {
        id: result.id,
        name: result.name,
        fileType: result.file_type as DocumentFile['fileType'],
        status: result.status as DocumentFile['status'],
        errorMessage: result.error_message,
        size: 0,
        createdAt: result.created_at || new Date().toISOString(),
        projectId: selectedNode.projectId!,
        topicId: targetTopicId,
      }]);
    } catch {
      setUploadError('Không thể kết nối server. Vui lòng kiểm tra backend poledoc.');
    } finally {
      clearInterval(interval);
      setUploadProgress(100);
      setTimeout(() => {
        setUploadProgress(0);
        setIsUploading(false);
      }, 1000);
    }
  };

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = event.target.files;
    if (files) Array.from(files).forEach(handleUpload);
    event.target.value = '';
  };
  const handlePreviewFile = async (doc: DocumentFile) => {
    setPreviewDoc(doc);
    setPreviewContent(null);
    setIsPreviewLoading(true);
    try {
      const ext = doc.name.split('.').pop()?.toLowerCase() || '';
      if (['docx', 'xlsx', 'pptx'].includes(ext)) {
        // Office doc: query view API with convert=true
        const res = await fetch(`/api/documents/${doc.id}/view?convert=true`);
        if (!res.ok) throw new Error('Không thể chuyển đổi file');
        const data = await res.json();
        setPreviewContent(data.markdown || 'Không có nội dung.');
      } else if (['txt', 'md', 'html', 'htm'].includes(ext)) {
        // Text/Markdown/HTML: read content
        const res = await fetch(`/api/documents/${doc.id}/view`);
        if (!res.ok) throw new Error('Không thể đọc file');
        const text = await res.text();
        setPreviewContent(text);
      } else {
        // Binary files (PDF, Video, Images): will be rendered directly via the API URL inside iframe/video/img tag
        setPreviewContent(null);
      }
    } catch (err: any) {
      console.error('Lỗi khi tải file xem trước:', err);
      setPreviewContent(`Lỗi khi tải tài liệu: ${err.message}`);
    } finally {
      setIsPreviewLoading(false);
    }
  };

  const handleReprocess = async (e: React.MouseEvent, doc: DocumentFile) => {
    e.stopPropagation();
    if (!selectedNode?.projectId) return;
    try {
      await poledocService.processDocument(parseInt(selectedNode.projectId), doc.id);
      setDocuments(prev => prev.map(d => d.id === doc.id ? { ...d, status: 'pending' as const } : d));
    } catch (err) {
      console.error('Reprocess failed:', err);
    }
  };

  const handleDelete = async (e: React.MouseEvent, doc: DocumentFile) => {
    e.stopPropagation();
    if (!selectedNode?.projectId) return;
    try {
      await poledocService.deleteDocument(parseInt(selectedNode.projectId), doc.id);
      setDocuments(prev => prev.filter(d => d.id !== doc.id));
    } catch (err) {
      console.error('Delete failed:', err);
    }
  };

  const handleNodeClick = async (node: TopicNode) => {
    if (node.type === 'project') {
      setSelectedNode(node);
      setSelectedFolderNode(null);

      // Fallback if projectId is missing (e.g. legacy data)
      if (!node.projectId && node._dbId) {
        try {
          const project = await poledocService.getOrCreateProject(node.name);
          const pId = String(project.id);
          node.projectId = pId;

          // Update in DB
          await fetch(`/api/topics/${node.id}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ project_id: project.id }),
          });

          // Update in state
          setTopics(prev => {
            const updateTree = (nodes: TopicNode[]): TopicNode[] =>
              nodes.map(n => {
                if (n.id === node.id) return { ...n, projectId: pId };
                if (n.children) return { ...n, children: updateTree(n.children) };
                return n;
              });
            return updateTree(prev);
          });
          setSelectedNode({ ...node, projectId: pId });
        } catch (err) {
          console.error('Failed to link project on click:', err);
        }
      }
    } else {
      setSelectedFolderNode(node);
    }
  };

  const toggleFolderExpand = (folderId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setExpandedFolderIds(prev => ({
      ...prev,
      [folderId]: !prev[folderId]
    }));
  };

  const getFileIcon = (fileType: string) => {
    switch (fileType) {
      case 'pdf': return <FileText size={16} />;
      case 'png':
      case 'jpg': return <Image size={16} />;
      case 'md': return <File size={16} />;
      default: return <File size={16} />;
    }
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'pending': return <Clock size={12} />;
      case 'processing': return <Clock size={12} />;
      case 'processed': return <CheckCircle2 size={12} />;
      case 'failed': return <AlertTriangle size={12} />;
      default: return <Clock size={12} />;
    }
  };

  const handleCreateProject = async () => {
    try {
      // Create project in PostgreSQL first to get auto-increment ID
      const res = await fetch('/api/projects', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'Dự án mới', description: '' }),
      });
      const project = await res.json();
      const projectId = String(project.id);
      const uid = `proj-${projectId}`;

      const newProject: TopicNode = {
        id: uid,
        name: 'Dự án mới',
        type: 'project',
        icon: <FilePlus size={16} />,
        color: '#3b82f6',
        path: `/${uid}`,
        projectId,
        expanded: true,
        children: []
      };

      const topicRes = await fetch('/api/topics', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          uid,
          name: 'Dự án mới',
          type: 'project',
          color: '#3b82f6',
          path: `/${uid}`,
          expanded: true,
          project_id: parseInt(projectId),
        }),
      });
      const topicData = await topicRes.json();
      newProject._dbId = topicData.id;

      setTopics(prev => [...prev, newProject]);
      setSelectedNode(newProject);
      try { await poledocService.getOrCreateProject(newProject.name); } catch {}
    } catch (error) {
      console.error('Failed to create project:', error);
    }
  };

  const handleCreateTopic = async () => {
    let parent = selectedFolderNode || selectedNode;
    if (!parent) {
      const firstProject = topics.find(t => t.type === 'project');
      if (!firstProject) {
        await handleCreateProject();
        parent = selectedNode;
      } else {
        parent = firstProject;
      }
    }
    if (!parent) return;

    // Limit folder depth to 2 levels (Project is depth 0, so parent depth can be at most 1)
    const parentDepth = parent.path.split('/').length - 2;
    if (parentDepth >= 2) {
      alert('Không thể tạo thư mục sâu hơn 2 cấp!');
      return;
    }

    const topicUid = `topic-${Date.now()}`;
    const newTopic: TopicNode = {
      id: topicUid,
      name: 'Thư mục mới',
      type: 'topic',
      icon: <Folder size={16} />,
      color: '#10b981',
      path: `${parent.path}/${topicUid}`,
      projectId: parent.projectId || parent.id,
      children: []
    };

    try {
      const topicRes = await fetch('/api/topics', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          uid: topicUid,
          name: 'Thư mục mới',
          type: 'topic',
          parent_id: parent._dbId,
          color: '#10b981',
          path: newTopic.path,
          project_id: parent.projectId ? parseInt(parent.projectId) : null,
        }),
      });
      const topicData = await topicRes.json();
      newTopic._dbId = topicData.id;
    } catch (err) {
      console.error('Failed to create subfolder:', err);
    }

    setTopics(prev => {
      const updateTree = (nodes: TopicNode[]): TopicNode[] =>
        nodes.map(node => {
          if (node.id === parent!.id) {
            const updatedChildren = [...(node.children || []), newTopic];
            // Update the selected parent node state so it reflects the new child immediately
            setSelectedNode(prevSel => prevSel && prevSel.id === parent!.id ? { ...prevSel, children: updatedChildren } : prevSel);
            setSelectedFolderNode(prevSel => prevSel && prevSel.id === parent!.id ? { ...prevSel, children: updatedChildren } : prevSel);
            return { ...node, children: updatedChildren };
          }
          if (node.children) return { ...node, children: updateTree(node.children) };
          return node;
        });
      return updateTree(prev);
    });

    setEditingNodeId(topicUid);
    setEditValue('Thư mục mới');
  };

  const renameNode = (id: string, name: string) => {
    setTopics(prev => {
      const updateTree = (nodes: TopicNode[]): TopicNode[] =>
        nodes.map(node => {
          if (node.id === id) {
            setSelectedNode(prevSel => prevSel && prevSel.id === id ? { ...prevSel, name } : prevSel);
            setSelectedFolderNode(prevSel => prevSel && prevSel.id === id ? { ...prevSel, name } : prevSel);
            return { ...node, name };
          }
          if (node.children) {
            const updatedChildren = updateTree(node.children);
            setSelectedNode(prevSel => prevSel && prevSel.id === node.id ? { ...prevSel, children: updatedChildren } : prevSel);
            setSelectedFolderNode(prevSel => prevSel && prevSel.id === node.id ? { ...prevSel, children: updatedChildren } : prevSel);
            return { ...node, children: updatedChildren };
          }
          return node;
        });
      return updateTree(prev);
    });
    setEditingNodeId(null);
    fetch(`/api/topics/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name }),
    }).catch(() => {});
  };

  const deleteTopic = (id: string) => {
    setTopics(prev => {
      const removeFromTree = (nodes: TopicNode[]): TopicNode[] =>
        nodes
          .filter(node => node.id !== id)
          .map(node => {
            const updatedChildren = node.children ? removeFromTree(node.children) : undefined;
            setSelectedNode(prevSel => prevSel && prevSel.id === node.id ? { ...prevSel, children: updatedChildren } : prevSel);
            setSelectedFolderNode(prevSel => prevSel && prevSel.id === node.id ? { ...prevSel, children: updatedChildren } : prevSel);
            return {
              ...node,
              children: updatedChildren,
            };
          });
      return removeFromTree(prev);
    });
    if (selectedNode?.id === id) setSelectedNode(null);
    if (selectedFolderNode?.id === id) setSelectedFolderNode(null);
    fetch(`/api/topics/${id}`, { method: 'DELETE' }).catch(() => {});
  };

  const renderTopicNode = (node: TopicNode, depth: number = 0) => {
    const isSelected = selectedNode?.id === node.id;
    const isEditing = editingNodeId === node.id;
    return (
      <div key={node.id} style={{ userSelect: 'none' }}>
        <motion.div
          whileHover={{ backgroundColor: 'rgba(124, 77, 255, 0.08)' }}
          whileTap={{ scale: 0.98 }}
          onClick={() => { if (!isEditing) handleNodeClick(node); }}
          onDoubleClick={() => {
            setEditingNodeId(node.id);
            setEditValue(node.name);
          }}
          style={{
            display: 'flex', alignItems: 'center', gap: 8,
            padding: '8px 12px', borderRadius: 8, cursor: 'pointer',
            transition: 'all 0.2s',
            paddingLeft: depth * 16 + 8,
            background: isSelected ? 'rgba(124, 77, 255, 0.25)' : 'transparent',
            border: isSelected ? '1px solid #7c4dff' : '1px solid transparent',
            color: isSelected ? s.white : s.gray300,
            fontWeight: isSelected ? 600 : 500,
          }}
        >
          <span style={{ color: isSelected ? '#7c4dff' : undefined }}>{node.icon}</span>
          {isEditing ? (
            <input
              autoFocus
              value={editValue}
              onChange={(e) => setEditValue(e.target.value)}
              onBlur={() => renameNode(node.id, editValue)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') renameNode(node.id, editValue);
                if (e.key === 'Escape') setEditingNodeId(null);
                e.stopPropagation();
              }}
              onClick={(e) => e.stopPropagation()}
              style={{
                flex: 1, fontSize: 14, fontWeight: 500,
                background: s.gray800, border: `1px solid ${s.gray600}`,
                borderRadius: 4, padding: '2px 6px', color: s.white,
                outline: 'none', minWidth: 0,
              }}
            />
          ) : (
            <span style={{ fontSize: 14, fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {node.name}
            </span>
          )}
        </motion.div>
      </div>
    );
  };

  const getDescendantTopicIds = (node: TopicNode): number[] => {
    const ids: number[] = [];
    if (node._dbId) ids.push(node._dbId);
    if (node.children) {
      for (const child of node.children) {
        ids.push(...getDescendantTopicIds(child));
      }
    }
    return ids;
  };

  const getBreadcrumbs = (id: string): TopicNode[] => {
    const trail: TopicNode[] = [];
    const findTrail = (nodes: TopicNode[], targetId: string, currentTrail: TopicNode[]): boolean => {
      for (const node of nodes) {
        if (node.id === targetId) {
          trail.push(...currentTrail, node);
          return true;
        }
        if (node.children) {
          if (findTrail(node.children, targetId, [...currentTrail, node])) {
            return true;
          }
        }
      }
      return false;
    };
    findTrail(topics, id, []);
    return trail;
  };

  const renderFileList = () => {
    const filteredFiles = documents.filter(doc => {
      const docTopicId = (doc as any).topicId || (doc as any).topic_id;
      const targetTopicDbId = selectedFolderNode ? selectedFolderNode._dbId : null;
      const isDocInSelectedScope = targetTopicDbId 
        ? Number(docTopicId) === Number(targetTopicDbId)
        : !docTopicId || Number(docTopicId) === Number(selectedNode?._dbId);

      const matchesSearch = searchQuery === '' || doc.name.toLowerCase().includes(searchQuery.toLowerCase());
      return isDocInSelectedScope && matchesSearch;
    });
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {isLoadingDocuments ? (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '32px 0' }}>
            <div style={{
              width: 32, height: 32, border: '2px solid transparent',
              borderTopColor: s.white, borderRadius: '50%',
              animation: 'spin 0.6s linear infinite'
            }} />
          </div>
        ) : filteredFiles.length > 0 ? (
          filteredFiles.map(doc => (
            <motion.div
              key={doc.id}
              whileHover={{ scale: 1.02, backgroundColor: 'rgba(0, 0, 0, 0.05)' }}
              onMouseEnter={() => setHoveredFileId(doc.id)}
              onMouseLeave={() => setHoveredFileId(null)}
              style={{
                display: 'flex', alignItems: 'center', gap: 12, padding: '8px 12px',
                borderRadius: 8, cursor: 'pointer', transition: 'all 0.2s',
                background: 'rgba(255,255,255,0.5)', border: '1px solid rgba(0,0,0,0.08)',
                position: 'relative',
              }}
            >
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  handlePreviewFile(doc);
                }}
                style={{
                  background: 'none', border: 'none', color: '#7c4dff', cursor: 'pointer',
                  padding: 4, display: 'flex', alignItems: 'center', opacity: 0.6,
                  transition: 'opacity 0.2s',
                }}
                onMouseEnter={(e) => (e.currentTarget.style.opacity = '1')}
                onMouseLeave={(e) => (e.currentTarget.style.opacity = '0.6')}
                title="Xem trước"
              >
                <Eye size={16} />
              </button>
              <div style={{ color: s.gray400 }}>{getFileIcon(doc.fileType)}</div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 14, fontWeight: 500, color: s.white, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {doc.name}
                </div>
                <div style={{ fontSize: 12, color: s.gray500 }}>
                  {new Date(doc.createdAt).toLocaleString('vi-VN')}
                </div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <div style={{
                  width: 10, height: 10, borderRadius: '50%',
                  background: statusColor(doc.status),
                  boxShadow: `0 0 4px ${statusColor(doc.status)}`,
                }} />
                <button
                  onClick={(e) => handleReprocess(e, doc)}
                  style={{
                    background: 'none', border: 'none', cursor: 'pointer',
                    color: s.gray400, padding: 4, borderRadius: 6,
                    display: 'flex', alignItems: 'center',
                    opacity: 0.5, transition: 'opacity 0.2s',
                  }}
                  onMouseEnter={(e) => (e.currentTarget.style.opacity = '1')}
                  onMouseLeave={(e) => (e.currentTarget.style.opacity = '0.5')}
                  title="Xử lý lại"
                >
                  <RefreshCw size={15} />
                </button>
                <button
                  onClick={(e) => handleDelete(e, doc)}
                  style={{
                    background: 'none', border: 'none', cursor: 'pointer',
                    color: s.red400, padding: 4, borderRadius: 6,
                    display: 'flex', alignItems: 'center',
                    opacity: 0.6, transition: 'all 0.2s',
                    visibility: hoveredFileId === doc.id ? 'visible' : 'hidden',
                  }}
                  onMouseEnter={(e) => (e.currentTarget.style.opacity = '1')}
                  onMouseLeave={(e) => (e.currentTarget.style.opacity = '0.6')}
                  title="Xoá"
                >
                  <Trash2 size={15} />
                </button>
              </div>
              {doc.status === 'processing' && (
                <div style={{
                  position: 'absolute', bottom: 0, left: 0, height: 4,
                  background: s.blue600, borderRadius: '0 0 8px 8px',
                  transition: 'width 0.3s', width: `${uploadProgress}%`,
                }} />
              )}
            </motion.div>
          ))
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '48px 0', color: s.gray500 }}>
            <File size={48} style={{ marginBottom: 16 }} />
            <p style={{ fontSize: 14 }}>Không có tài liệu nào</p>
            <p style={{ fontSize: 12, marginTop: 4 }}>Tải lên tài liệu đầu tiên</p>
          </div>
        )}
      </div>
    );
  };

  const handleStopChat = () => {
    if (abortController) {
      abortController.abort();
      setIsChatLoading(false);
      setAbortController(null);
    }
  };

  // Load sessions from API on mount
  const fetchSessions = useCallback(async () => {
    try {
      const res = await fetch('/api/sessions?mode=document');
      if (res.ok) {
        const data = await res.json();
        setSessions(data);
      }
    } catch (err) {
      console.error('Failed to load sessions:', err);
    }
  }, []);

  useEffect(() => {
    fetchSessions();
  }, [fetchSessions]);

  // Load session message history
  const loadSessionHistory = async (sessionId: number) => {
    try {
      const res = await fetch(`/api/sessions/${sessionId}/messages`);
      if (res.ok) {
        const data = await res.json();
        setQaHistory(data.map((m: any) => ({
          id: String(m.id),
          role: m.role,
          content: m.content,
          timestamp: m.created_at || new Date().toISOString(),
          source: m.source || 'cloud',
          thinkingSteps: m.thinking ? (m.thinking.startsWith('[') ? JSON.parse(m.thinking) : m.thinking.split('\n')) : []
        })));
      }
    } catch (err) {
      console.error('Failed to load session history:', err);
    }
  };

  // Find a node by projectId in the topic tree
  const findNodeByProjectId = (nodesList: TopicNode[], projectIdStr: string): TopicNode | null => {
    for (const node of nodesList) {
      if (node.projectId === projectIdStr) {
        return node;
      }
      if (node.children) {
        const found = findNodeByProjectId(node.children, projectIdStr);
        if (found) return found;
      }
    }
    return null;
  };

  // Select a session
  const handleSelectSession = async (session: any) => {
    ignoreNextTopicChange.current = true;
    setCurrentSessionId(session.id);
    await loadSessionHistory(session.id);

    if (session.project_id) {
      const matchedNode = findNodeByProjectId(topics, String(session.project_id));
      if (matchedNode) {
        setSelectedNode(matchedNode);
      }
    }
  };

  // Auto-load latest session on first load
  const hasAutoLoaded = useRef(false);
  useEffect(() => {
    if (sessions.length > 0 && topics.length > 0 && !currentSessionId && !hasAutoLoaded.current) {
      hasAutoLoaded.current = true;
      handleSelectSession(sessions[0]);
    }
  }, [sessions, topics, currentSessionId]);

  // Create a new session
  const handleCreateNewSession = async () => {
    try {
      const res = await fetch('/api/sessions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: 'Cuộc trò chuyện mới',
          mode: 'document',
          projectId: selectedNode?.projectId ? parseInt(selectedNode.projectId, 10) : null
        })
      });
      if (res.ok) {
        const newSess = await res.json();
        setSessions(prev => [newSess, ...prev]);
        setCurrentSessionId(newSess.id);
        setQaHistory([]);
      }
    } catch (err) {
      console.error('Failed to create new session:', err);
    }
  };

  // Delete a session
  const handleDeleteSession = async (sessionId: number, e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      const res = await fetch(`/api/sessions/${sessionId}`, { method: 'DELETE' });
      if (res.ok) {
        setSessions(prev => prev.filter(s => s.id !== sessionId));
        if (currentSessionId === sessionId) {
          setCurrentSessionId(null);
          setQaHistory([]);
        }
      }
    } catch (err) {
      console.error('Failed to delete session:', err);
    }
  };

  // Copy text to clipboard
  const handleCopyText = (text: string) => {
    navigator.clipboard.writeText(text);
  };

  // Regenerate assistant response
  const handleRegenerate = async (userMsg: ChatMessage, assistantMsg: ChatMessage) => {
    if (isChatLoading) return;
    if (currentSessionId && assistantMsg.id && !assistantMsg.id.startsWith('assistant-')) {
      try {
        await fetch(`/api/sessions/${currentSessionId}/messages?assistantMessageId=${assistantMsg.id}`, { method: 'DELETE' });
      } catch (err) {
        console.error('Failed to delete old assistant message:', err);
      }
    }
    setQaHistory(prev => prev.filter(m => m.id !== assistantMsg.id));
    handleSendChat(userMsg.content);
  };

  // Delete Q&A Pair
  const handleDeleteQaPair = async (userMsg: ChatMessage, assistantMsg?: ChatMessage) => {
    if (isChatLoading) return;
    if (currentSessionId) {
      const userMsgId = userMsg.id && !userMsg.id.startsWith('user-') ? userMsg.id : undefined;
      const assistantMsgId = assistantMsg?.id && !assistantMsg.id.startsWith('assistant-') ? assistantMsg.id : undefined;
      if (userMsgId || assistantMsgId) {
        try {
          await fetch(
            `/api/sessions/${currentSessionId}/messages?${userMsgId ? `userMessageId=${userMsgId}` : ''}${userMsgId && assistantMsgId ? '&' : ''}${assistantMsgId ? `assistantMessageId=${assistantMsgId}` : ''}`,
            { method: 'DELETE' }
          );
        } catch (err) {
          console.error('Failed to delete QA messages:', err);
        }
      }
    }
    setQaHistory(prev => prev.filter(m => m.id !== userMsg.id && (!assistantMsg || m.id !== assistantMsg.id)));
  };

  const handleSendChat = async (overrideText?: string) => {
    const textToSend = overrideText || chatInput;
    if (!textToSend.trim() || isChatLoading) return;
    const question = textToSend.trim();
    if (!overrideText) setChatInput('');
    if (!selectedNode?.projectId) {
      setQaHistory(prev => [...prev, {
        id: `error-${Date.now()}`,
        role: 'assistant',
        content: 'Vui lòng chọn một thư mục hoặc chủ đề để bắt đầu trò chuyện.',
        timestamp: new Date().toISOString(),
      }]);
      return;
    }

    let activeSessionId = currentSessionId;
    if (!activeSessionId) {
      try {
        const title = question.substring(0, 30) || 'Thảo luận tài liệu';
        const res = await fetch('/api/sessions', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title,
            mode: 'document',
            projectId: selectedNode?.projectId ? parseInt(selectedNode.projectId, 10) : null
          })
        });
        if (res.ok) {
          const session = await res.json();
          activeSessionId = session.id;
          setCurrentSessionId(session.id);
          fetchSessions();
        }
      } catch (err) {
        console.error('Failed to create session:', err);
      }
    }

    let dbUserMsgId = `user-${Date.now()}`;
    if (activeSessionId) {
      try {
        const res = await fetch(`/api/sessions/${activeSessionId}/messages`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ role: 'user', content: question })
        });
        if (res.ok) {
          const dbMsg = await res.json();
          dbUserMsgId = String(dbMsg.id);
        }
      } catch (err) {
        console.error('Failed to save user message to DB:', err);
      }
    }

    const userMessage: ChatMessage = {
      id: dbUserMsgId,
      role: 'user',
      content: question,
      timestamp: new Date().toISOString(),
    };
    setQaHistory(prev => [...prev, userMessage]);

    const assistantMsgId = `assistant-${Date.now()}`;
    setThinkingSteps([]);
    setIsChatLoading(true);

    const controller = new AbortController();
    setAbortController(controller);

    try {
      const reader = await poledocService.queryStream(
        parseInt(selectedNode.projectId),
        question,
        undefined,
        controller.signal
      );

      const decoder = new TextDecoder();
      let buffer = '';
      let isAnswerAdded = false;
      let fullAnswer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';

        for (const line of lines) {
          if (line.trim().startsWith('data: ')) {
            try {
              const parsed = JSON.parse(line.trim().slice(6));
              if (parsed.done) {
                continue;
              }

              if (parsed.token) {
                const innerEvent = JSON.parse(parsed.token.trim());
                if (innerEvent.type === 'status') {
                  setThinkingSteps(prev => {
                    const updated = [...prev, innerEvent.message];
                    setQaHistory(prevHistory => prevHistory.map(msg => {
                      if (msg.id === assistantMsgId) {
                        return { ...msg, thinkingSteps: updated };
                      }
                      return msg;
                    }));
                    return updated;
                  });
                } else if (innerEvent.type === 'chunk') {
                  fullAnswer += innerEvent.text;
                  if (!isAnswerAdded) {
                    isAnswerAdded = true;
                    setQaHistory(prev => [...prev, {
                      id: assistantMsgId,
                      role: 'assistant',
                      content: innerEvent.text,
                      timestamp: new Date().toISOString(),
                      source: 'cloud',
                      thinkingSteps: [...thinkingSteps],
                    }]);
                  } else {
                    setQaHistory(prev => prev.map(msg => {
                      if (msg.id === assistantMsgId) {
                        return { ...msg, content: msg.content + innerEvent.text };
                      }
                      return msg;
                    }));
                  }
                }
              }
            } catch (err) {
              console.error('Error parsing SSE event:', err);
            }
          }
        }
      }

      // Save assistant message to DB
      if (activeSessionId && fullAnswer) {
        try {
          const res = await fetch(`/api/sessions/${activeSessionId}/messages`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              role: 'assistant',
              content: fullAnswer,
              thinking: JSON.stringify(thinkingSteps)
            })
          });
          if (res.ok) {
            const dbMsg = await res.json();
            setQaHistory(prev => prev.map(m => m.id === assistantMsgId ? { ...m, id: String(dbMsg.id) } : m));
          }
        } catch (err) {
          console.error('Failed to save assistant message to DB:', err);
        }
      }

    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') {
        console.log('Query aborted');
      } else {
        console.error('Query failed:', error);
        setQaHistory(prev => [...prev, {
          id: `error-${Date.now()}`,
          role: 'assistant',
          content: `Lỗi: ${error instanceof Error ? error.message : 'Có lỗi xảy ra.'}`,
          timestamp: new Date().toISOString(),
        }]);
      }
    } finally {
      setIsChatLoading(false);
      setAbortController(null);
    }
  };

  const handleAskTutor = (conceptName: string) => {
    setActiveTab('chat');
    const promptText = `Hãy giải thích sâu cho em về khái niệm: ${conceptName}`;
    setChatInput(promptText);
    setTimeout(() => {
      handleSendChat(promptText);
    }, 150);
  };

  const renderChatPanel = () => {
    const renderMessage = (msg: ChatMessage) => (
      <div
        key={msg.id}
        style={{ display: 'flex', justifyContent: msg.role === 'user' ? 'flex-end' : 'flex-start' }}
      >
        <div style={{
          maxWidth: msg.role === 'user' ? '70%' : '96%', borderRadius: 8, padding: 12,
          background: msg.role === 'user' ? s.blue600 : '#ffffff',
          color: msg.role === 'user' ? '#ffffff' : s.white,
          border: msg.role === 'user' ? 'none' : `1px solid ${s.gray700}`,
          boxShadow: msg.role === 'user' ? 'none' : '0 2px 8px rgba(0,0,0,0.04)',
        }}>
          <div style={{ fontSize: 12, color: msg.role === 'user' ? 'rgba(255,255,255,0.7)' : s.gray400, marginBottom: 4 }}>
            {msg.role === 'user' ? 'Bạn' : msg.source === 'local' ? 'Gemma (Local)' : 'Cloud AI'} • {new Date(msg.timestamp).toLocaleTimeString()}
          </div>
          {msg.role === 'assistant' && (
            (msg.thinkingSteps && msg.thinkingSteps.length > 0) ||
            (isChatLoading && msg.id === qaHistory[qaHistory.length - 1]?.id)
          ) && (
            <div style={{
              borderRadius: 6,
              padding: '10px 12px',
              background: s.gray800,
              borderLeft: `3px solid ${s.blue600}`,
              marginBottom: 12,
              fontSize: 13,
              color: s.gray300,
            }}>
              <div style={{ fontWeight: 600, fontSize: 11, textTransform: 'uppercase', marginBottom: 6, color: s.gray400 }}>
                Tiến trình suy nghĩ
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {msg.thinkingSteps?.map((step, idx) => (
                  <div key={idx} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <CheckCircle2 size={12} color="#34d399" />
                    <span>{step}</span>
                  </div>
                ))}
                
                {isChatLoading && msg.id === qaHistory[qaHistory.length - 1]?.id && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 4 }}>
                    <div style={{ display: 'flex', gap: 4 }}>
                      <motion.div
                        animate={{ scale: [1, 1.3, 1], backgroundColor: ['#4285F4', '#9B51E0', '#EA4335', '#4285F4'] }}
                        transition={{ repeat: Infinity, duration: 1.5, ease: "easeInOut" }}
                        style={{ width: 6, height: 6, borderRadius: '50%' }}
                      />
                      <motion.div
                        animate={{ scale: [1, 1.3, 1], backgroundColor: ['#EA4335', '#4285F4', '#9B51E0', '#EA4335'] }}
                        transition={{ repeat: Infinity, duration: 1.5, ease: "easeInOut", delay: 0.2 }}
                        style={{ width: 6, height: 6, borderRadius: '50%' }}
                      />
                      <motion.div
                        animate={{ scale: [1, 1.3, 1], backgroundColor: ['#9B51E0', '#EA4335', '#4285F4', '#9B51E0'] }}
                        transition={{ repeat: Infinity, duration: 1.5, ease: "easeInOut", delay: 0.4 }}
                        style={{ width: 6, height: 6, borderRadius: '50%' }}
                      />
                    </div>
                    <span style={{ fontSize: 12, color: s.gray400, fontStyle: 'italic' }}>
                      Đang suy nghĩ...
                    </span>
                  </div>
                )}
              </div>
            </div>
          )}
          {msg.role === 'user' ? (
            <div style={{ fontSize: 14, whiteSpace: 'pre-wrap' }}>{msg.content}</div>
          ) : (
            <>
              <MarkdownRenderer content={msg.content} />
              
              {/* QA Actions Bar */}
              <div style={{ display: 'flex', gap: '8px', marginTop: '12px', borderTop: '1px solid rgba(0,0,0,0.06)', paddingTop: '8px', alignItems: 'center' }}>
                <button
                  onClick={() => handleCopyText(msg.content)}
                  style={{ background: 'none', border: 'none', cursor: 'pointer', padding: '4px', color: '#6b7280', display: 'flex', alignItems: 'center', transition: 'color 0.2s' }}
                  onMouseEnter={e => e.currentTarget.style.color = '#3b82f6'}
                  onMouseLeave={e => e.currentTarget.style.color = '#6b7280'}
                  title="Sao chép câu trả lời"
                >
                  <Copy size={13} />
                </button>
                {(() => {
                  const msgIndex = qaHistory.findIndex(m => m.id === msg.id);
                  const userMsg = msgIndex > 0 ? qaHistory[msgIndex - 1] : null;
                  if (!userMsg) return null;
                  return (
                    <>
                      <button
                        onClick={() => handleRegenerate(userMsg, msg)}
                        style={{ background: 'none', border: 'none', cursor: 'pointer', padding: '4px', color: '#6b7280', display: 'flex', alignItems: 'center', transition: 'color 0.2s' }}
                        onMouseEnter={e => e.currentTarget.style.color = '#3b82f6'}
                        onMouseLeave={e => e.currentTarget.style.color = '#6b7280'}
                        title="Làm lại câu hỏi"
                      >
                        <RotateCcw size={13} />
                      </button>
                      <button
                        onClick={() => handleDeleteQaPair(userMsg, msg)}
                        style={{ background: 'none', border: 'none', cursor: 'pointer', padding: '4px', color: '#ef4444', display: 'flex', alignItems: 'center', transition: 'color 0.2s' }}
                        onMouseEnter={e => e.currentTarget.style.color = '#dc2626'}
                        onMouseLeave={e => e.currentTarget.style.color = '#ef4444'}
                        title="Xóa cặp hỏi-đáp này"
                      >
                        <Trash2 size={13} />
                      </button>
                    </>
                  );
                })()}
              </div>
            </>
          )}
          {msg.sourceDocumentIds && msg.sourceDocumentIds.length > 0 && (
            <div style={{ fontSize: 12, color: s.gray500, marginTop: 8 }}>
              Nguồn: Chunks {msg.sourceDocumentIds.join(', ')}
            </div>
          )}
        </div>
      </div>
    );

    const renderThinkingBox = () => (
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        style={{ display: 'flex', justifyContent: 'flex-start', width: '100%' }}
      >
        <div style={{
          maxWidth: '96%', borderRadius: 8, padding: 12,
          background: s.gray700,
          color: s.gray300,
          display: 'flex',
          flexDirection: 'column',
          gap: 8
        }}>
          <div style={{ fontSize: 12, color: s.gray400 }}>
            Cloud AI • Đang suy nghĩ
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6, padding: '4px 0' }}>
            {thinkingSteps.map((step, idx) => (
              <div key={idx} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <CheckCircle2 size={14} color={idx === thinkingSteps.length - 1 ? '#4285F4' : '#34d399'} />
                <span style={{ fontSize: 13, color: idx === thinkingSteps.length - 1 ? s.white : s.gray400, fontWeight: idx === thinkingSteps.length - 1 ? 600 : 400 }}>
                  {step}
                </span>
              </div>
            ))}
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 4 }}>
              <div style={{ display: 'flex', gap: 4 }}>
                <motion.div
                  animate={{ scale: [1, 1.3, 1], backgroundColor: ['#4285F4', '#9B51E0', '#EA4335', '#4285F4'] }}
                  transition={{ repeat: Infinity, duration: 1.5, ease: "easeInOut" }}
                  style={{ width: 6, height: 6, borderRadius: '50%' }}
                />
                <motion.div
                  animate={{ scale: [1, 1.3, 1], backgroundColor: ['#EA4335', '#4285F4', '#9B51E0', '#EA4335'] }}
                  transition={{ repeat: Infinity, duration: 1.5, ease: "easeInOut", delay: 0.2 }}
                  style={{ width: 6, height: 6, borderRadius: '50%' }}
                />
                <motion.div
                  animate={{ scale: [1, 1.3, 1], backgroundColor: ['#9B51E0', '#EA4335', '#4285F4', '#9B51E0'] }}
                  transition={{ repeat: Infinity, duration: 1.5, ease: "easeInOut", delay: 0.4 }}
                  style={{ width: 6, height: 6, borderRadius: '50%' }}
                />
              </div>
              <span style={{ fontSize: 12, color: s.gray400, fontStyle: 'italic' }}>
                Đang xử lý bước tiếp theo...
              </span>
            </div>
          </div>
        </div>
      </motion.div>
    );

    return (
      <div style={{ display: 'flex', flexDirection: 'column', height: '100%', overflow: 'hidden' }}>
        {/* Tab Switcher Header */}
        <div style={{
          display: 'flex', alignItems: 'center',
          borderBottom: `1px solid ${s.gray700}`,
          background: 'rgba(0, 0, 0, 0.02)',
          padding: '0 12px',
        }}>
          {activeTab === 'chat' && (
            <button
              onClick={() => setShowSessionsSidebar(prev => !prev)}
              style={{
                background: 'none', border: 'none', cursor: 'pointer',
                color: showSessionsSidebar ? '#7c4dff' : s.gray500,
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                padding: '12px 8px', borderRadius: '6px',
                transition: 'all 0.2s',
              }}
              title="Lịch sử trò chuyện"
            >
              <Menu size={18} />
            </button>
          )}

          <div style={{ display: 'flex', flex: 1 }}>
            <button
              onClick={() => setActiveTab('chat')}
              style={{
                flex: 1, padding: '14px 16px', fontSize: 13, fontWeight: 600,
                background: 'none', border: 'none', cursor: 'pointer',
                borderBottom: activeTab === 'chat' ? '2px solid #7c4dff' : '2px solid transparent',
                color: activeTab === 'chat' ? '#7c4dff' : s.gray500,
                transition: 'all 0.2s',
                textAlign: 'center'
              }}
            >
              Trò chuyện
            </button>
            <button
              onClick={() => {
                if (selectedNode?.projectId) {
                  setActiveTab('graph');
                }
              }}
              disabled={!selectedNode?.projectId}
              style={{
                flex: 1, padding: '14px 16px', fontSize: 13, fontWeight: 600,
                background: 'none', border: 'none', cursor: 'pointer',
                borderBottom: activeTab === 'graph' ? '2px solid #7c4dff' : '2px solid transparent',
                color: activeTab === 'graph' ? '#7c4dff' : s.gray500,
                opacity: selectedNode?.projectId ? 1 : 0.4,
                transition: 'all 0.2s',
                textAlign: 'center'
              }}
            >
              Bản đồ Tri thức
            </button>
          </div>

          {activeTab === 'chat' && (
            <button
              onClick={handleCreateNewSession}
              style={{
                background: 'none', border: 'none', cursor: 'pointer',
                color: '#7c4dff',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                padding: '12px 8px', borderRadius: '6px',
                transition: 'all 0.2s',
              }}
              title="Tạo hội thoại mới"
            >
              <Plus size={18} />
            </button>
          )}
        </div>

        {/* Tab Body */}
        {activeTab === 'graph' && selectedNode?.projectId ? (
          <div style={{ flex: 1, overflow: 'hidden' }}>
            <KnowledgeGraphView 
              projectId={selectedNode.projectId} 
              onAskTutor={handleAskTutor}
            />
          </div>
        ) : (
          <div style={{ flex: 1, display: 'flex', height: '100%', overflow: 'hidden' }}>
            {/* Chat Sessions list sidebar */}
            {showSessionsSidebar && (
              <div style={{
                width: '180px',
                borderRight: `1px solid ${s.gray700}`,
                background: 'rgba(0,0,0,0.01)',
                display: 'flex',
                flexDirection: 'column',
                overflowY: 'auto',
                flexShrink: 0
              }}>
                <div style={{ padding: '12px 12px 8px 12px', fontSize: '10px', fontWeight: 600, color: s.gray400, borderBottom: `1px solid ${s.gray800}`, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span>HỘI THOẠI</span>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', padding: '6px' }}>
                  {sessions.map(session => {
                    const isActive = currentSessionId === session.id;
                    return (
                      <div
                        key={session.id}
                        onClick={() => handleSelectSession(session)}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          padding: '6px 8px',
                          borderRadius: '6px',
                          cursor: 'pointer',
                          background: isActive ? 'rgba(124, 77, 255, 0.08)' : 'transparent',
                          color: isActive ? '#7c4dff' : '#4b5563',
                          fontSize: '12px',
                          fontWeight: isActive ? 600 : 400,
                          transition: 'all 0.2s',
                        }}
                      >
                        <span style={{
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                          flex: 1,
                          marginRight: '6px'
                        }}>
                          {session.title}
                        </span>
                        <button
                          onClick={(e) => handleDeleteSession(session.id, e)}
                          style={{
                            background: 'none',
                            border: 'none',
                            cursor: 'pointer',
                            color: '#9ca3af',
                            fontSize: '11px',
                            fontWeight: 'bold',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            padding: '2px',
                            transition: 'color 0.2s',
                          }}
                          onMouseEnter={(e) => { e.currentTarget.style.color = '#ef4444'; }}
                          onMouseLeave={(e) => { e.currentTarget.style.color = '#9ca3af'; }}
                          title="Xóa hội thoại"
                        >
                          ✕
                        </button>
                      </div>
                    );
                  })}
                  {sessions.length === 0 && (
                    <div style={{ padding: '16px 4px', textAlign: 'center', fontSize: '11px', color: s.gray500 }}>
                      Chưa có hội thoại
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Chat Panel */}
            <div style={{ flex: 1, display: 'flex', flexDirection: 'column', height: '100%', overflow: 'hidden' }}>
              <div style={{ flex: 1, overflow: 'auto', padding: 16, display: 'flex', flexDirection: 'column', gap: 16 }}>
                {(() => {
                  const lastMsg = qaHistory[qaHistory.length - 1];
                  const lastMsgIsAssistant = lastMsg && lastMsg.role === 'assistant';

                  return (
                    <>
                      {qaHistory.map(renderMessage)}
                      {isChatLoading && !lastMsgIsAssistant && renderThinkingBox()}
                    </>
                  );
                })()}

                {qaHistory.length === 0 && !isChatLoading && (
                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '48px 0', color: s.gray500 }}>
                    <Maximize2 size={64} style={{ marginBottom: 16 }} />
                    <p style={{ fontSize: 18 }}>Hãy bắt đầu đặt câu hỏi</p>
                    <p style={{ fontSize: 14, marginTop: 8 }}>Ví dụ: &quot;Tóm tắt nội dung các tài liệu&quot;</p>
                  </div>
                )}

                <div ref={chatEndRef} />
              </div>
              <div style={{ padding: 16, borderTop: `1px solid ${s.gray700}` }}>
                <div style={{ display: 'flex', gap: 8 }}>
                  <Input_
                    placeholder={isChatLoading ? "AI đang suy nghĩ..." : "Nhập câu hỏi..."}
                    value={chatInput}
                    onChange={(e) => setChatInput(e.target.value)}
                    disabled={isChatLoading}
                    onKeyDown={async (e: React.KeyboardEvent<HTMLInputElement>) => {
                      if (e.nativeEvent.isComposing || e.keyCode === 229) return;
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleSendChat();
                      }
                    }}
                  />
                  <Btn
                    onClick={isChatLoading ? handleStopChat : () => handleSendChat()}
                    disabled={!isChatLoading && !chatInput.trim()}
                    style={{
                      width: 40,
                      height: 40,
                      padding: 0,
                      flexShrink: 0,
                      background: isChatLoading ? '#ef4444' : s.blue600,
                      color: '#ffffff',
                    }}
                  >
                    {isChatLoading ? <Square size={16} fill="white" /> : <Send size={16} />}
                  </Btn>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  };

  const handleMouseDown = (index: number, e: React.MouseEvent) => {
    e.preventDefault();
    dragging.current = {
      index,
      startX: e.clientX,
      startW: index === 0 ? leftWidth : midWidth,
    };
    const onMove = (ev: globalThis.MouseEvent) => {
      if (!dragging.current) return;
      const dx = ev.clientX - dragging.current.startX;
      if (dragging.current.index === 0) {
        let w = dragging.current.startW + dx;
        if (w < 120) {
          setLeftWidth(50);
        } else {
          setLeftWidth(Math.max(180, w));
        }
      } else {
        let w = Math.max(180, dragging.current.startW + dx);
        setMidWidth(w);
      }
    };
    const onUp = () => {
      dragging.current = null;
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const ResizeHandle = ({ index }: { index: number }) => (
    <div
      onMouseDown={(e) => handleMouseDown(index, e)}
      style={{
        width: 6, cursor: 'col-resize', flexShrink: 0,
        background: 'transparent',
        position: 'relative', zIndex: 1,
      }}
    >
      <div style={{
        position: 'absolute', inset: '0 2px', borderRadius: 3,
        transition: 'background 0.15s',
      }} className="resize-handle-inner" />
      <style>{`.resize-handle-inner:hover { background: ${s.gray600} !important; }`}</style>
    </div>
  );

  return (
    <div style={{ height: '100%', background: s.gray900, color: s.white, overflow: 'hidden' }}>
      <div style={{ display: 'flex', height: '100%' }}>
        {/* Topics Tree Sidebar */}
        {leftWidth > 60 ? (
          <div style={{
            width: leftWidth, display: 'flex', flexDirection: 'column',
            background: 'rgba(255,255,255,0.5)',
            overflow: 'hidden',
            flexShrink: 0,
            borderRight: `1px solid ${s.gray700}`,
          }}>
            <div style={{ padding: 16, borderBottom: `1px solid ${s.gray700}` }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
                <h2 style={{ fontSize: 18, fontWeight: 600 }}>Chủ đề</h2>
                <div style={{ display: 'flex', gap: 4 }}>
                  <Btn size="sm" variant="ghost" onClick={handleCreateProject}>
                    <Plus size={16} />
                  </Btn>
                  <Btn size="sm" variant="ghost" onClick={() => setLeftWidth(50)} title="Thu hẹp Chủ đề">
                    <ChevronLeft size={16} />
                  </Btn>
                </div>
              </div>
              <div style={{ position: 'relative' }}>
                <Search size={16} style={{ position: 'absolute', left: 12, top: 12, color: s.gray500 }} />
                <Input_
                  placeholder="Tìm kiếm topic..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  style={{ paddingLeft: 36 }}
                />
              </div>
            </div>
            <div style={{ flex: 1, overflow: 'auto', padding: 8 }}>
              {topics.map((topic) => renderTopicNode(topic))}
            </div>
            <div style={{ padding: 16, borderTop: `1px solid ${s.gray700}` }}>
              <Btn variant="outline" onClick={handleCreateTopic} style={{ width: '100%' }}>
                <Plus size={16} style={{ marginRight: 8 }} />
                Thêm Topic
              </Btn>
            </div>
          </div>
        ) : (
          <div style={{
            width: leftWidth, display: 'flex', flexDirection: 'column',
            background: 'rgba(255,255,255,0.5)',
            overflow: 'hidden',
            alignItems: 'center',
            flexShrink: 0,
            borderRight: `1px solid ${s.gray700}`,
          }}>
            <div style={{ padding: '16px 0', borderBottom: `1px solid ${s.gray700}`, width: '100%', display: 'flex', justifyContent: 'center' }}>
              <Btn size="sm" variant="ghost" onClick={() => setLeftWidth(220)} title="Mở rộng Chủ đề">
                <ChevronRight size={16} />
              </Btn>
            </div>
            <div style={{ flex: 1, overflow: 'auto', padding: '8px 4px', width: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
              {topics.map((topic) => (
                <div
                  key={topic.id}
                  onClick={() => handleNodeClick(topic)}
                  style={{
                    display: 'flex', justifyContent: 'center', alignItems: 'center',
                    height: 40, width: 40, cursor: 'pointer',
                    background: selectedNode?.id === topic.id ? 'rgba(124, 77, 255, 0.15)' : 'transparent',
                    color: selectedNode?.id === topic.id ? '#7c4dff' : s.gray400,
                    borderRadius: 8, margin: '4px 0',
                  }}
                  title={topic.name}
                >
                  {topic.icon}
                </div>
              ))}
            </div>
            <div style={{ padding: 16, borderTop: `1px solid ${s.gray700}`, width: '100%', display: 'flex', justifyContent: 'center' }}>
              <Btn variant="outline" onClick={handleCreateTopic} style={{ padding: 8, minWidth: 0, width: 32, height: 32 }}>
                <Plus size={16} />
              </Btn>
            </div>
          </div>
        )}

        <ResizeHandle index={0} />

        {/* File Explorer Panel */}
        <div style={{
          width: midWidth, display: 'flex', flexDirection: 'column',
          background: 'rgba(255,255,255,0.5)',
          overflow: 'hidden',
          flexShrink: 0,
          borderRight: `1px solid ${s.gray700}`,
        }}>
          <div style={{ padding: 16, borderBottom: `1px solid ${s.gray700}` }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <h2 style={{ fontSize: 18, fontWeight: 600 }}>
                  Thư mục
                </h2>
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                {selectedNode && (() => {
                  const parent = selectedFolderNode || selectedNode;
                  const parentDepth = parent.path.split('/').length - 2;
                  return parentDepth < 2;
                })() && (
                  <Btn
                    size="sm"
                    variant="ghost"
                    onClick={handleCreateTopic}
                    title="Tạo thư mục con"
                  >
                    <Plus size={16} />
                  </Btn>
                )}
                <input
                  type="file"
                  ref={fileInputRef}
                  style={{ display: 'none' }}
                  onChange={handleFileChange}
                  multiple
                  disabled={isUploading}
                />
                <Btn
                  size="sm"
                  variant="ghost"
                  disabled={isUploading}
                  onClick={() => fileInputRef.current?.click()}
                  title="Tải lên tài liệu"
                >
                  {isUploading ? (
                    <div style={{
                      width: 16, height: 16,
                      border: '2px solid currentColor',
                      borderTopColor: 'transparent',
                      borderRadius: '50%',
                      animation: 'spin 0.6s linear infinite',
                    }} />
                  ) : (
                    <Upload size={16} />
                  )}
                </Btn>
              </div>
            </div>
            {uploadError && (
              <div style={{ fontSize: 12, color: s.red400, marginBottom: 8, padding: '4px 0' }}>
                {uploadError}
              </div>
            )}
            <div style={{ position: 'relative' }}>
              <Search size={16} style={{ position: 'absolute', left: 12, top: 12, color: s.gray500 }} />
              <Input_
                placeholder="Tìm kiếm tài liệu..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                style={{ paddingLeft: 36 }}
              />
            </div>
          </div>
          <div style={{ flex: 1, overflow: 'auto', padding: 16 }}>
            {/* Subfolders list */}
            {selectedNode && selectedNode.children && selectedNode.children.length > 0 && (
              <div style={{ marginBottom: 20, display: 'flex', flexDirection: 'column', gap: 8 }}>
                <div style={{ fontSize: 12, fontWeight: 600, color: s.gray500, textTransform: 'uppercase', marginBottom: 4 }}>
                  Thư mục con ({selectedNode.children.length})
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {selectedNode.children.map(sub => {
                    const isEditing = editingNodeId === sub.id;
                    const isFolderSelected = selectedFolderNode?.id === sub.id;
                    const isExpanded = expandedFolderIds[sub.id];
                    const subFolderFiles = documents.filter(doc => {
                      const docTopicId = (doc as any).topicId || (doc as any).topic_id;
                      return Number(docTopicId) === Number(sub._dbId);
                    });

                    return (
                      <div key={sub.id} style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                        {/* Folder Row */}
                        <div
                          onClick={() => {
                            if (!isEditing) {
                              handleNodeClick(sub);
                              setExpandedFolderIds(prev => ({ ...prev, [sub.id]: true }));
                            }
                          }}
                          onDoubleClick={() => {
                            setEditingNodeId(sub.id);
                            setEditValue(sub.name);
                          }}
                          onMouseEnter={() => setHoveredTopicId(sub.id)}
                          onMouseLeave={() => setHoveredTopicId(null)}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            padding: '10px 12px',
                            background: isFolderSelected ? 'rgba(16, 185, 129, 0.2)' : 'rgba(255, 255, 255, 0.05)',
                            border: isFolderSelected ? '1px solid #10b981' : '1px solid rgba(255, 255, 255, 0.08)',
                            borderRadius: 8,
                            cursor: 'pointer',
                            transition: 'background 0.2s'
                          }}
                        >
                          <div 
                            style={{ display: 'flex', alignItems: 'center', gap: 6, overflow: 'hidden', flex: 1 }}
                            onClick={e => isEditing && e.stopPropagation()}
                          >
                            <div 
                              onClick={(e) => toggleFolderExpand(sub.id, e)}
                              style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 2, color: s.gray400 }}
                            >
                              {isExpanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                            </div>
                            <Folder size={16} color="#10b981" style={{ flexShrink: 0 }} />
                            {isEditing ? (
                              <input
                                autoFocus
                                value={editValue}
                                onChange={(e) => setEditValue(e.target.value)}
                                onBlur={() => renameNode(sub.id, editValue)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') renameNode(sub.id, editValue);
                                  if (e.key === 'Escape') setEditingNodeId(null);
                                  e.stopPropagation();
                                }}
                                style={{
                                  flex: 1, fontSize: 13, fontWeight: 500,
                                  background: '#ffffff', border: '1px solid #7c4dff',
                                  borderRadius: 4, padding: '2px 6px', color: '#1f2937',
                                  outline: 'none', minWidth: 0,
                                }}
                              />
                            ) : (
                              <span style={{ fontSize: 13, fontWeight: 500, color: s.white, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                {sub.name}
                              </span>
                            )}
                          </div>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              deleteTopic(sub.id);
                            }}
                            style={{
                              background: 'none',
                              border: 'none',
                              color: '#ef4444',
                              cursor: 'pointer',
                              opacity: 0.6,
                              padding: 4,
                              display: 'flex',
                              alignItems: 'center',
                              visibility: hoveredTopicId === sub.id ? 'visible' : 'hidden',
                            }}
                            onMouseEnter={e => e.currentTarget.style.opacity = '1'}
                            onMouseLeave={e => e.currentTarget.style.opacity = '0.6'}
                          >
                            <Trash2 size={12} />
                          </button>
                        </div>

                        {/* Child Files under Expanded Folder */}
                        {isExpanded && (
                          <div style={{ paddingLeft: 12, display: 'flex', flexDirection: 'column', gap: 6, marginTop: 2, marginBottom: 6 }}>
                            {subFolderFiles.length > 0 ? (
                              subFolderFiles.map(doc => (
                                <div 
                                  key={doc.id}
                                  onMouseEnter={() => setHoveredFileId(doc.id)}
                                  onMouseLeave={() => setHoveredFileId(null)}
                                  style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'space-between',
                                    padding: '6px 10px',
                                    background: 'rgba(255, 255, 255, 0.02)',
                                    borderRadius: 6,
                                    fontSize: 12
                                  }}
                                >
                                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, overflow: 'hidden', flex: 1 }}>
                                    <div style={{
                                      width: 8, height: 8, borderRadius: '50%',
                                      background: statusColor(doc.status),
                                      boxShadow: `0 0 3px ${statusColor(doc.status)}`,
                                      flexShrink: 0
                                    }} />
                                    <button
                                      onClick={() => handlePreviewFile(doc)}
                                      style={{
                                        background: 'none', border: 'none', color: '#7c4dff', cursor: 'pointer',
                                        padding: 2, display: 'flex', alignItems: 'center', opacity: 0.8
                                      }}
                                      title="Xem trước"
                                    >
                                      <Eye size={14} />
                                    </button>
                                    <span style={{ color: s.gray400 }}>{getFileIcon(doc.fileType)}</span>
                                    <span style={{ color: s.gray300, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                      {doc.name}
                                    </span>
                                  </div>
                                  <button
                                    onClick={(e) => handleDelete(e, doc)}
                                    style={{
                                      background: 'none',
                                      border: 'none',
                                      color: '#ef4444',
                                      cursor: 'pointer',
                                      opacity: 0.6,
                                      padding: 2,
                                      visibility: hoveredFileId === doc.id ? 'visible' : 'hidden',
                                    }}
                                  >
                                    <Trash2 size={12} />
                                  </button>
                                </div>
                              ))
                            ) : (
                              <div style={{ fontSize: 11, color: s.gray500, fontStyle: 'italic', paddingLeft: 8 }}>
                                Không có tệp tin
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {isLoadingDocuments ? (
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '32px 0' }}>
                <div style={{
                  width: 32, height: 32,
                  border: '2px solid transparent',
                  borderTopColor: s.white, borderRadius: '50%',
                  animation: 'spin 0.6s linear infinite',
                }} />
              </div>
            ) : renderFileList()}
          </div>
        </div>

        <ResizeHandle index={1} />

        {/* Chat Panel */}
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', background: s.gray900 }}>
          <div style={{ flex: 1, overflow: 'hidden' }}>
            {renderChatPanel()}
          </div>
        </div>
      </div>

      {/* Upload Progress Overlay */}
      {isUploading && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          style={{
            position: 'absolute', inset: 0, background: 'rgba(0,0,0,0.2)',
            display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 50,
          }}
        >
          <div style={{
            background: s.gray800, padding: 24, borderRadius: 8,
            border: `1px solid ${s.gray600}`, maxWidth: 384, width: '100%', margin: 16,
          }}>
            <h3 style={{ fontSize: 18, fontWeight: 600, marginBottom: 16 }}>Đang tải lên tài liệu...</h3>
            <div style={{ width: '100%', background: s.gray700, borderRadius: 9999, height: 10, marginBottom: 8 }}>
              <motion.div
                style={{ background: s.blue600, height: 10, borderRadius: 9999, width: `${uploadProgress}%` }}
              />
            </div>
            <p style={{ fontSize: 14, color: s.gray400 }}>Vui lòng chờ...</p>
          </div>
        </motion.div>
      )}

      {/* File Viewer Modal */}
      {previewDoc && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          style={{
            position: 'absolute', inset: 0, 
            background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(8px)',
            display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 60,
          }}
        >
          <div style={{
            background: '#ffffff', 
            border: '1px solid rgba(0, 0, 0, 0.08)', 
            borderRadius: 16, 
            width: '90%', maxWidth: 900, 
            height: '85vh',
            display: 'flex', flexDirection: 'column', 
            boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.1)',
            overflow: 'hidden'
          }}>
            {/* Modal Header */}
            <div style={{ 
              display: 'flex', alignItems: 'center', justifyContent: 'space-between', 
              padding: '12px 20px', borderBottom: '1px solid rgba(0, 0, 0, 0.08)',
              background: '#ffffff'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, overflow: 'hidden' }}>
                <span style={{ color: '#10b981' }}>{getFileIcon(previewDoc.fileType)}</span>
                <h3 style={{ fontSize: 13, fontWeight: 600, color: '#1f2937', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {previewDoc.name}
                </h3>
              </div>
              <button 
                onClick={() => {
                  setPreviewDoc(null);
                  setPreviewContent(null);
                }}
                style={{ 
                  background: 'none', border: 'none', color: '#4b5563', 
                  cursor: 'pointer', fontSize: 20, padding: 4 
                }}
              >
                ✕
              </button>
            </div>

            {/* Modal Body */}
            <div style={{ flex: 1, overflow: 'hidden', background: '#f9fafb', position: 'relative', display: 'flex', flexDirection: 'column' }}>
              {isPreviewLoading ? (
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', flex: 1, gap: 16 }}>
                  <div style={{
                    width: 48, height: 48,
                    border: '3px solid transparent',
                    borderTopColor: '#7c4dff', borderRadius: '50%',
                    animation: 'spin 0.8s linear infinite',
                  }} />
                  <p style={{ color: '#4b5563', fontSize: 14 }}>
                    {['docx', 'xlsx', 'pptx'].includes(previewDoc.name.split('.').pop()?.toLowerCase() || '') 
                      ? 'Đang chuyển đổi định dạng tài liệu sang Markdown bằng MarkItDown...' 
                      : 'Đang tải tệp xem trước...'}
                  </p>
                </div>
              ) : (
                <div style={{ flex: 1, display: 'flex', flexDirection: 'column', height: '100%', overflow: 'hidden' }}>
                  {(() => {
                    const ext = previewDoc.name.split('.').pop()?.toLowerCase() || '';
                    const viewUrl = `/api/documents/${previewDoc.id}/view`;

                    if (ext === 'pdf') {
                      return (
                        <iframe 
                          src={viewUrl} 
                          style={{ width: '100%', height: '100%', border: 'none', background: '#ffffff' }}
                        />
                      );
                    } else if (['mp4', 'm4v', 'mov', 'webm', 'ogg'].includes(ext)) {
                      return (
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', flex: 1, padding: 16 }}>
                          <video 
                            controls 
                            autoPlay 
                            src={viewUrl} 
                            style={{ maxWidth: '100%', maxHeight: '100%', borderRadius: 8, outline: 'none' }}
                          />
                        </div>
                      );
                    } else if (['png', 'jpg', 'jpeg', 'gif', 'webp'].includes(ext)) {
                      return (
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', flex: 1, padding: 16, overflow: 'auto' }}>
                          <img 
                            src={viewUrl} 
                            alt={previewDoc.name} 
                            style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain', borderRadius: 8 }}
                          />
                        </div>
                      );
                    } else if (['txt', 'md', 'html', 'htm', 'docx', 'xlsx', 'pptx'].includes(ext)) {
                      return (
                        <div style={{ flex: 1, overflow: 'auto', padding: 24, background: '#ffffff', color: '#1f2937' }}>
                          {ext === 'html' || ext === 'htm' ? (
                            <iframe 
                              srcDoc={previewContent || ''} 
                              style={{ width: '100%', height: '100%', border: 'none', background: '#ffffff', borderRadius: 8 }}
                            />
                          ) : (
                            <MarkdownRenderer content={previewContent || ''} />
                          )}
                        </div>
                      );
                    } else {
                      return (
                        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', flex: 1, gap: 12, padding: 24 }}>
                          <AlertTriangle size={48} color="#eab308" />
                          <p style={{ color: '#374151', fontWeight: 600 }}>Không hỗ trợ xem trước trực tiếp định dạng này</p>
                          <a 
                            href={viewUrl} 
                            download 
                            style={{ 
                              background: '#7c4dff', color: '#ffffff', padding: '8px 16px', 
                              borderRadius: 8, textDecoration: 'none', fontWeight: 500,
                              marginTop: 8
                            }}
                          >
                            Tải tệp xuống máy
                          </a>
                        </div>
                      );
                    }
                  })()}
                </div>
              )}
            </div>
          </div>
        </motion.div>
      )}
    </div>
  );
}

function findNodeById(nodes: TopicNode[], id: string): TopicNode | null {
  for (const node of nodes) {
    if (node.id === id) return node;
    if (node.children) {
      const found = findNodeById(node.children, id);
      if (found) return found;
    }
  }
  return null;
}
