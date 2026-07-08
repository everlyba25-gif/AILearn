'use client';

import React from 'react';
import { motion } from 'framer-motion';
import { AlertTriangle, ArrowRight, MessageSquare, Calculator, BookOpen, Search, Activity } from 'lucide-react';

interface IntentMismatchCardProps {
  suggestedMode: string;
  reason: string;
  onSwitch: (mode: string) => void;
}

const modeConfig: Record<string, { label: string, icon: any, color: string }> = {
  chat: { label: 'Chat Chuyên sâu', icon: MessageSquare, color: '#00e5ff' },
  solve: { label: 'Giải bài tập', icon: Calculator, color: '#ff4081' },
  quiz: { label: 'Kiểm tra kiến thức', icon: BookOpen, color: '#7c4dff' },
  research: { label: 'Nghiên cứu', icon: Search, color: '#ffea00' },
  animator: { label: 'Minh họa đồ thị', icon: Activity, color: '#00ff41' }
};

export default function IntentMismatchCard({ suggestedMode, reason, onSwitch }: IntentMismatchCardProps) {
  const config = modeConfig[suggestedMode] || modeConfig.chat;
  const Icon = config.icon;

  return (
    <motion.div 
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      className="glass-card"
      style={{ 
        padding: '24px', 
        margin: '20px 0', 
        border: '2px dashed rgba(124, 77, 255, 0.4)',
        background: 'rgba(124, 77, 255, 0.05)'
      }}
    >
      <div style={{ display: 'flex', gap: '16px', alignItems: 'flex-start' }}>
        <div style={{ background: 'rgba(255, 171, 0, 0.1)', padding: '10px', borderRadius: '12px' }}>
          <AlertTriangle color="#ffab00" size={24} />
        </div>
        <div style={{ flex: 1 }}>
          <h4 style={{ color: 'white', fontSize: '16px', fontWeight: 700, marginBottom: '8px' }}>
            Không phù hợp với chế độ hiện tại
          </h4>
          <p style={{ color: 'var(--text-dim)', fontSize: '14px', lineHeight: 1.6, marginBottom: '20px' }}>
            {reason} AI gợi ý bạn sử dụng chế độ <strong>{config.label}</strong> để có trải nghiệm tốt nhất.
          </p>
          
          <button 
            onClick={() => onSwitch(suggestedMode)}
            className="glow-btn"
            style={{ 
              display: 'flex', 
              alignItems: 'center', 
              gap: '10px', 
              padding: '12px 20px',
              fontSize: '14px',
              background: `linear-gradient(45deg, var(--accent), ${config.color})`
            }}
          >
            <Icon size={18} />
            Chuyển sang {config.label} & Trả lời ngay
            <ArrowRight size={16} />
          </button>
        </div>
      </div>
    </motion.div>
  );
}
