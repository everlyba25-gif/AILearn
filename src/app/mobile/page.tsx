'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import GuidedWorkspace from '@/components/guided/GuidedWorkspace';

export default function MobileGuidedPage() {
  return (
    <main className="app-container" style={{ display: 'flex', flexDirection: 'column' }}>
      <header className="glass" style={{
        position: 'sticky',
        top: 0,
        zIndex: 100,
        padding: '12px 16px',
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        flexShrink: 0
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <Link
            href="/"
            style={{ background: 'none', border: 'none', color: 'var(--text-dim)', cursor: 'pointer', display: 'flex', alignItems: 'center' }}
          >
            <ArrowLeft size={22} />
          </Link>
          <h1 style={{ fontSize: '17px', fontWeight: 700, color: 'var(--text-main)' }}>Học tập dẫn dắt</h1>
        </div>
        <div style={{ width: '40px', height: '40px', borderRadius: '12px', background: 'linear-gradient(135deg, var(--accent), var(--secondary))', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '18px' }}>
          📚
        </div>
      </header>

      <GuidedWorkspace compact soulId={undefined} />
    </main>
  );
}
