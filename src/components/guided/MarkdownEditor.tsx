'use client';

import React, { useRef } from 'react';
import { Crepe, CrepeFeature } from '@milkdown/crepe';
import { Milkdown, MilkdownProvider, useEditor } from '@milkdown/react';
import '@milkdown/crepe/theme/common/style.css';
import '@milkdown/crepe/theme/nord.css';

export const SAMPLE_MARKDOWN = `# Học máy (Machine Learning)

Học máy là một nhánh của **trí tuệ nhân tạo** cho phép máy tính học từ dữ liệu mà không cần lập trình tường minh.

## Ba loại học máy chính

1. **Học có giám sát** — dùng dữ liệu đã gán nhãn để dự đoán.
2. **Học không giám sát** — tìm cấu trúc ẩn trong dữ liệu chưa gán nhãn.
3. **Học tăng cường** — huấn luyện tác nhân qua thưởng và phạt.

> Mạng nơ-ron nhân tạo là nền tảng của học sâu.`;

interface MarkdownEditorProps {
  value?: string;
  onChange?: (md: string) => void;
}

function EditorInner({ value, onChange }: MarkdownEditorProps) {
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  useEditor((root) => {
    const crepe = new Crepe({
      root,
      defaultValue: value || '',
      features: {
        [CrepeFeature.Toolbar]: false,
        [CrepeFeature.TopBar]: true,
      }
    });

    crepe.on((api) => {
      api.markdownUpdated((_ctx, markdown) => {
        onChangeRef.current?.(markdown);
      });
    });

    return crepe;
  });

  return <Milkdown />;
}

export default function MarkdownEditor({ value, onChange }: MarkdownEditorProps) {
  return (
    <div
      className="glass-card"
      style={{
        padding: '0',
        overflow: 'hidden',
        background: 'var(--bg-card)',
        borderRadius: 'var(--radius-md)',
        border: '1px solid var(--border-glass)'
      }}
    >
      <MilkdownProvider>
        <EditorInner value={value} onChange={onChange} />
      </MilkdownProvider>
    </div>
  );
}
