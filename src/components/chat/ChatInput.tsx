'use client';

import React, { useState, useEffect, useRef } from 'react';
import { Send, Sparkles, Mic, X, Camera, Loader2, Square, Folder, FileText, ChevronRight } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

interface ChatInputProps {
  onSend: (msg: string, projectId: number | null, documentId: number | null, topicId?: number | null) => void;
  mode: string;
  isLoading?: boolean;
  onStop?: () => void;
}

interface TopicNode {
  id: string;
  name: string;
  type: string;
  projectId?: string;
  _dbId?: number;
  children?: TopicNode[];
}

export default function ChatInput({ onSend, mode, isLoading, onStop }: ChatInputProps) {
  const [input, setInput] = useState('');
  const [attachments, setAttachments] = useState<{ id: string, type: 'image' | 'audio', url: string }[]>([]);
  
  // Topic/RAG context mention states
  const [topics, setTopics] = useState<TopicNode[]>([]);
  const [hoveredTopicId, setHoveredTopicId] = useState<string | null>(null);
  const [showMentionMenu, setShowMentionMenu] = useState(false);
  const [selectedContext, setSelectedContext] = useState<{
    projectId: number | null;
    topicId: number | null;
    documentId: number | null;
    label: string;
  } | null>(null);

  const containerRef = useRef<HTMLDivElement>(null);

  // Fetch topics list
  useEffect(() => {
    const fetchTopics = async () => {
      try {
        const res = await fetch('/api/topics');
        if (res.ok) {
          const data = await res.json();
          setTopics(data);
        }
      } catch (err) {
        console.error('Failed to fetch topics:', err);
      }
    };
    fetchTopics();
  }, []);

  // Listen for clicks outside mention menu to close it
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setShowMentionMenu(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleInputChange = (val: string) => {
    setInput(val);
    // Detect @ symbol at the end or currently typing
    if (val.endsWith('@') || /@\w*$/.test(val)) {
      setShowMentionMenu(true);
    } else {
      setShowMentionMenu(false);
    }
  };

  const getSubfoldersFlat = (node: TopicNode): TopicNode[] => {
    const folders: TopicNode[] = [];
    if (node.children) {
      for (const child of node.children) {
        if (child.type === 'topic' || child.type === 'folder') {
          folders.push(child);
          folders.push(...getSubfoldersFlat(child));
        }
      }
    }
    return folders;
  };

  const selectTopicContext = (topic: TopicNode) => {
    setSelectedContext({
      projectId: topic.projectId ? parseInt(topic.projectId) : null,
      topicId: topic._dbId || null,
      documentId: null,
      label: `Chủ đề: ${topic.name}`
    });
    // Remove the '@' symbol from input
    setInput(prev => prev.replace(/@\w*$/, ''));
    setShowMentionMenu(false);
  };

  const selectFolderContext = (topic: TopicNode, folder: TopicNode) => {
    setSelectedContext({
      projectId: topic.projectId ? parseInt(topic.projectId) : null,
      topicId: folder._dbId || null,
      documentId: null,
      label: `Chủ đề: ${topic.name} / ${folder.name}`
    });
    // Remove the '@' symbol from input
    setInput(prev => prev.replace(/@\w*$/, ''));
    setShowMentionMenu(false);
  };

  const handleSend = () => {
    if (isLoading) {
      if (onStop) onStop();
      return;
    }
    if (input.trim() || attachments.length > 0) {
      const finalMsg = input + (attachments.length > 0 ? ` [Has ${attachments.length} attachments]` : '');
      onSend(
        finalMsg,
        selectedContext?.projectId || null,
        selectedContext?.documentId || null,
        selectedContext?.topicId || null
      );
      setInput('');
      setAttachments([]);
    }
  };

  const addAttachment = (type: 'image' | 'audio') => {
    const mockUrl = type === 'image' 
      ? 'https://images.unsplash.com/photo-1518133910546-b6c2fb7d79e3?w=200' 
      : '#audio';
    setAttachments(prev => [...prev, { id: Date.now().toString(), type, url: mockUrl }]);
  };

  const getPlaceholder = () => {
    switch(mode) {
      case 'solve': return 'Chụp ảnh bài tập hoặc nhập đề bài (gõ @ chọn tài liệu)...';
      case 'quiz': return 'Nhập chủ đề để tạo trắc nghiệm (gõ @ chọn tài liệu)...';
      case 'research': return 'Bạn muốn nghiên cứu sâu về vấn đề gì (gõ @)...';
      case 'animate': return 'Nhập công thức Toán/Lý để hoạt động (gõ @)...';
      default: return 'Hỏi AI Tutor bất cứ điều gì (gõ @ để chọn tài liệu)...';
    }
  };

  return (
    <div 
      ref={containerRef}
      style={{
        background: 'linear-gradient(to top, var(--bg-dark) 80%, transparent)',
        zIndex: 100,
        width: '100%',
        maxWidth: '800px',
        margin: '0 auto',
        position: 'relative'
      }}
    >
      {/* Context Badge */}
      <AnimatePresence>
        {selectedContext && (
          <motion.div
            initial={{ opacity: 0, y: 5 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 5 }}
            style={{
              padding: '0 32px',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              marginBottom: '-8px'
            }}
          >
            <div style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              background: 'rgba(59, 130, 246, 0.15)',
              border: '1px solid rgba(59, 130, 246, 0.3)',
              color: '#60a5fa',
              padding: '4px 10px',
              borderRadius: '8px',
              fontSize: '12px',
              fontWeight: 500
            }}>
              <Folder size={12} />
              <span>{selectedContext.label}</span>
              <button 
                onClick={() => setSelectedContext(null)}
                style={{
                  background: 'none',
                  border: 'none',
                  color: '#60a5fa',
                  cursor: 'pointer',
                  padding: '2px',
                  display: 'inline-flex',
                  alignItems: 'center'
                }}
              >
                <X size={12} />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Autocomplete Mention Menu */}
      <AnimatePresence>
        {showMentionMenu && topics.length > 0 && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 10 }}
            style={{
              position: 'absolute',
              bottom: '100%',
              left: '32px',
              marginBottom: '12px',
              background: '#ffffff',
              border: '1px solid rgba(0, 0, 0, 0.08)',
              borderRadius: '12px',
              boxShadow: '0 4px 24px rgba(0,0,0,0.08)',
              width: '260px',
              zIndex: 1000,
              overflow: 'hidden'
            }}
          >
            <div style={{ padding: '10px 14px', fontSize: '11px', color: '#6b7280', borderBottom: '1px solid rgba(0, 0, 0, 0.05)', fontWeight: 600 }}>
              CHỌN CHỦ ĐỀ
            </div>
            {topics.filter(t => t.type === 'project').map(topic => {
              const subfolders = getSubfoldersFlat(topic);
              const hasSubfolders = subfolders.length > 0;

              return (
                <div
                  key={topic.id}
                  onMouseEnter={() => setHoveredTopicId(topic.id)}
                  onClick={() => selectTopicContext(topic)}
                  style={{
                    padding: '10px 14px',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    background: hoveredTopicId === topic.id ? '#f3f4f6' : 'transparent',
                    transition: 'background 0.2s',
                    position: 'relative'
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', overflow: 'hidden' }}>
                    <Folder size={14} color="#4b5563" />
                    <span style={{ fontSize: '13px', color: '#1f2937', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {topic.name}
                    </span>
                  </div>
                  {hasSubfolders && <ChevronRight size={14} color="#9ca3af" />}

                  {/* Submenu for subfolders */}
                  {hoveredTopicId === topic.id && hasSubfolders && (
                    <div
                      style={{
                        position: 'absolute',
                        left: '262px',
                        top: 0,
                        background: '#ffffff',
                        border: '1px solid rgba(0, 0, 0, 0.08)',
                        borderRadius: '12px',
                        boxShadow: '0 4px 24px rgba(0,0,0,0.08)',
                        width: '220px',
                        zIndex: 1001,
                        overflow: 'hidden'
                      }}
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div style={{ padding: '8px 12px', fontSize: '10px', color: '#6b7280', borderBottom: '1px solid rgba(0, 0, 0, 0.05)', fontWeight: 600 }}>
                        DANH SÁCH THƯ MỤC
                      </div>
                      {subfolders.map(sub => (
                        <div
                          key={sub.id}
                          onClick={() => selectFolderContext(topic, sub)}
                          style={{
                            padding: '8px 12px',
                            cursor: 'pointer',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '8px',
                            fontSize: '12px',
                            color: '#4b5563',
                            transition: 'background 0.2s, color 0.2s',
                            background: 'transparent'
                          }}
                          onMouseEnter={(e) => { 
                            e.currentTarget.style.background = '#f3f4f6';
                            e.currentTarget.style.color = '#111827';
                          }}
                          onMouseLeave={(e) => { 
                            e.currentTarget.style.background = 'transparent';
                            e.currentTarget.style.color = '#4b5563';
                          }}
                        >
                          <Folder size={12} color="#6b7280" />
                          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {sub.name}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </motion.div>
        )}
      </AnimatePresence>

      <div className="chat-input-container" style={{ padding: '20px 32px', position: 'relative' }}>
        <AnimatePresence>
          {attachments.length > 0 && (
            <motion.div 
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 10 }}
              style={{ 
                display: 'flex', gap: '8px', marginBottom: '12px', overflowX: 'auto', paddingBottom: '8px' 
              }}
            >
              {attachments.map(att => (
                <div key={att.id} style={{ position: 'relative', width: '60px', height: '60px', borderRadius: '8px', overflow: 'hidden', border: '1px solid var(--border-glass)' }}>
                  {att.type === 'image' ? (
                    <img src={att.url} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                  ) : (
                    <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--bg-glass)' }}>
                      <Mic size={20} color="var(--accent)"/>
                    </div>
                  )}
                  <button 
                    onClick={() => setAttachments(prev => prev.filter(a => a.id !== att.id))}
                    style={{ position: 'absolute', top: 2, right: 2, background: 'rgba(0,0,0,0.2)', border: 'none', borderRadius: '50%', padding: '2px', color: 'white' }}
                  >
                    <X size={12}/>
                  </button>
                </div>
              ))}
            </motion.div>
          )}
        </AnimatePresence>

        <div style={{ position: 'relative', display: 'flex', alignItems: 'center', gap: '8px' }}>
          <div style={{ display: 'flex', gap: '4px' }}>
            <button 
              onClick={() => addAttachment('image')}
              style={{ width: '40px', height: '40px', borderRadius: '12px', background: 'var(--bg-glass)', border: '1px solid var(--border-glass)', color: 'var(--text-dim)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
            >
              <Camera size={18}/>
            </button>
            <button 
              onClick={() => addAttachment('audio')}
              style={{ width: '40px', height: '40px', borderRadius: '12px', background: 'var(--bg-glass)', border: '1px solid var(--border-glass)', color: 'var(--text-dim)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
            >
              <Mic size={18}/>
            </button>
          </div>

          <div style={{ position: 'relative', flex: 1 }}>
            <div style={{ position: 'absolute', left: '16px', top: '50%', transform: 'translateY(-50%)', color: 'var(--accent)', opacity: 0.7 }}>
              <Sparkles size={18} />
            </div>
            <input
              type="text"
              value={input}
              onChange={(e) => handleInputChange(e.target.value)}
              onKeyDown={(e) => {
                if (e.nativeEvent.isComposing) return;
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleSend();
                }
              }}
              placeholder={getPlaceholder()}
              style={{
                width: '100%',
                padding: '14px 48px 14px 44px',
                borderRadius: '16px',
                border: '1px solid var(--border-glass)',
                background: 'var(--bg-glass)',
                color: 'var(--text-main)',
                fontSize: '15px',
                outline: 'none',
                boxShadow: '0 2px 12px rgba(0,0,0,0.06)',
                transition: 'all 0.3s ease'
              }}
            />
          </div>

          <button 
            onClick={handleSend}
            className="send-button"
            style={{
              width: '48px',
              height: '48px',
              borderRadius: '14px',
              background: isLoading ? '#ef4444' : 'var(--accent)',
              border: 'none',
              color: 'white',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
              transition: '0.3s'
            }}
          >
            {isLoading ? <Square size={18} fill="white"/> : <Send size={20} />}
          </button>
        </div>
      </div>
      
      <p style={{
        textAlign: 'center',
        fontSize: '10px',
        color: 'var(--text-dim)',
        marginTop: '8px',
        paddingBottom: '16px',
        opacity: 0.6
      }}>
        AI Learn có thể cung cấp thông tin không chính xác. Hãy kiểm tra các nguồn quan trọng.
      </p>
    </div>
  );
}
