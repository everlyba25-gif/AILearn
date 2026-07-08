'use client';

import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { CheckCircle2, XCircle, Info, ArrowRight, RotateCcw } from 'lucide-react';

interface Question {
  question: string;
  options: string[];
  answer: string;
  explanation: string;
}

export default function InteractiveQuiz({ quizData }: { quizData: any }) {
  const [currentIdx, setCurrentIdx] = useState(0);
  const [selectedOption, setSelectedOption] = useState<string | null>(null);
  const [showExplanation, setShowExplanation] = useState(false);
  const [score, setScore] = useState(0);
  const [isFinished, setIsFinished] = useState(false);

  // Lenient parsing and safety check
  const data = React.useMemo(() => {
    if (!quizData) return null;
    if (typeof quizData === 'object' && quizData.questions) return quizData;
    
    try {
      let cleanData = typeof quizData === 'string' ? quizData.trim() : JSON.stringify(quizData);
      
      // Handle markdown fences
      if (cleanData.includes('```')) {
        cleanData = cleanData.replace(/```[a-z]*\n?/gi, '').replace(/```/g, '');
      }

      // Extract JSON part
      const start = cleanData.indexOf('{');
      const end = cleanData.lastIndexOf('}');
      if (start !== -1 && end !== -1) {
        cleanData = cleanData.substring(start, end + 1);
      }

      return JSON.parse(cleanData);
    } catch (e) {
      console.warn('Failed to parse quiz JSON:', e);
      return null;
    }
  }, [quizData]);

  if (!data || !data.questions || data.questions.length === 0) {
    return (
      <div className="glass-card" style={{ padding: '24px', color: 'var(--text-dim)', fontSize: '14px', textAlign: 'center', border: '1px dashed var(--border-glass)' }}>
        <p>Rất tiếc, dữ liệu trắc nghiệm bị lỗi hoặc đang được tạo.</p>
      </div>
    );
  }

  const currentQuestion = data.questions[currentIdx];

  const handleSelect = (option: string) => {
    if (selectedOption) return;
    setSelectedOption(option);
    setShowExplanation(true);
    if (option === currentQuestion.answer) {
      setScore(s => s + 1);
    }
  };

  const handleNext = () => {
    if (currentIdx < data.questions.length - 1) {
      setCurrentIdx(currentIdx + 1);
      setSelectedOption(null);
      setShowExplanation(false);
    } else {
      setIsFinished(true);
    }
  };

  const resetQuiz = () => {
    setCurrentIdx(0);
    setScore(0);
    setIsFinished(false);
    setSelectedOption(null);
    setShowExplanation(false);
  };

  if (isFinished) {
    return (
      <motion.div 
        initial={{ opacity: 0, scale: 0.9 }}
        animate={{ opacity: 1, scale: 1 }}
        className="glass-card" 
        style={{ padding: '32px', textAlign: 'center', margin: '20px 0' }}
      >
        <div style={{ width: '64px', height: '64px', borderRadius: '50%', background: 'var(--accent-glow)', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 20px' }}>
          <CheckCircle2 size={32} color="var(--accent)" />
        </div>
        <h3 style={{ fontSize: '20px', fontWeight: 700, marginBottom: '8px' }}>Hoàn thành bài tập!</h3>
        <p style={{ color: 'var(--text-dim)', marginBottom: '24px' }}>
          Bạn đã trả lời đúng <span style={{ color: 'var(--accent)', fontWeight: 800 }}>{score}</span> / {data.questions.length} câu hỏi.
        </p>
        <button 
          className="glow-btn" 
          onClick={resetQuiz}
          style={{ display: 'flex', alignItems: 'center', gap: '8px', margin: '0 auto' }}
        >
          <RotateCcw size={16} /> Thử lại
        </button>
      </motion.div>
    );
  }

  return (
    <div className="glass-card" style={{ padding: '24px', margin: '20px 0', border: '1px solid var(--border-glass)' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '20px', alignItems: 'center' }}>
        <span style={{ fontSize: '12px', color: 'var(--text-dim)', background: 'rgba(255,255,255,0.05)', padding: '4px 10px', borderRadius: '20px' }}>
          Câu hỏi {currentIdx + 1} / {data.questions.length}
        </span>
        <span style={{ fontSize: '11px', color: 'var(--accent)', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
          Interactive Quiz
        </span>
      </div>

      <h4 style={{ fontSize: '16px', fontWeight: 600, marginBottom: '24px', lineHeight: 1.6, color: 'var(--text-main)' }}>
        {currentQuestion.question}
      </h4>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
        {(currentQuestion?.options || []).map((opt: string, i: number) => {
          const isSelected = selectedOption === opt;
          const isCorrect = opt === currentQuestion.answer;
          const showResult = selectedOption !== null;

          let borderColor = 'var(--border-glass)';
          let bgColor = 'rgba(0,0,0,0.03)';
          let opacity = 1;

          if (showResult) {
            if (isCorrect) {
              borderColor = '#4caf50';
              bgColor = 'rgba(76, 175, 80, 0.1)';
            } else if (isSelected) {
              borderColor = '#f44336';
              bgColor = 'rgba(244, 67, 54, 0.1)';
            } else {
              opacity = 0.5;
            }
          }

          return (
            <motion.button
              key={i}
              whileHover={!selectedOption ? { scale: 1.01, background: 'rgba(0,0,0,0.06)' } : {}}
              whileTap={!selectedOption ? { scale: 0.99 } : {}}
              onClick={() => handleSelect(opt)}
              disabled={selectedOption !== null}
              style={{
                textAlign: 'left',
                padding: '16px 20px',
                borderRadius: '12px',
                background: bgColor,
                border: `1px solid ${borderColor}`,
                color: 'var(--text-main)',
                cursor: selectedOption ? 'default' : 'pointer',
                transition: 'border 0.2s, opacity 0.2s',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                opacity: opacity
              }}
            >
              <span style={{ fontSize: '14px' }}>{opt}</span>
              {showResult && (
                isCorrect ? <CheckCircle2 size={18} color="#4caf50" /> : isSelected ? <XCircle size={18} color="#f44336" /> : null
              )}
            </motion.button>
          );
        })}
      </div>

      <AnimatePresence>
        {showExplanation && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            style={{ 
              marginTop: '24px', 
              padding: '20px', 
              background: 'rgba(124, 77, 255, 0.05)', 
              borderRadius: '16px', 
              borderLeft: '4px solid var(--accent)' 
            }}
          >
            <div style={{ display: 'flex', gap: '8px', alignItems: 'center', marginBottom: '8px' }}>
              <Info size={16} color="var(--accent)" />
              <span style={{ fontWeight: 700, fontSize: '13px', color: 'var(--accent)' }}>Dành cho bạn:</span>
            </div>
            <p style={{ fontSize: '13px', lineHeight: 1.6, color: 'var(--text-main)', marginBottom: '20px' }}>
              {currentQuestion?.explanation || 'Không có giải thích cụ thể.'}
            </p>
            <button
              onClick={handleNext}
              style={{
                display: 'flex', alignItems: 'center', gap: '8px', marginLeft: 'auto',
                background: 'var(--accent)', border: 'none', color: 'white',
                padding: '10px 20px', borderRadius: '10px', fontSize: '14px', fontWeight: 600, 
                cursor: 'pointer', boxShadow: 'var(--shadow-glow)'
              }}
            >
              Tiếp theo <ArrowRight size={16} />
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
