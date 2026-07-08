'use client';

import React, { useRef, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { Play, Pause, RotateCcw, Sparkles, X, Activity, Loader2, Maximize2, Minimize2 } from 'lucide-react';
import MarkdownRenderer from '../chat/MarkdownRenderer';
import { aiService } from '@/services/ai.service';

interface MathAnimatorProps {
  formula?: string;
  title?: string;
}

export default function MathAnimator({ formula = 'Math.sin(x + t)', title = 'Minh họa Hàm số' }: MathAnimatorProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [isPlaying, setIsPlaying] = useState(true);
  const [showAI, setShowAI] = useState(false);
  const [isMaximized, setIsMaximized] = useState(false);
  const [analysis, setAnalysis] = useState<string>('');
  const [isLoading, setIsLoading] = useState(false);
  const [mounted, setMounted] = useState(false);
  const timeRef = useRef(0);
  const animationRef = useRef<number | null>(null);

  useEffect(() => {
    setMounted(true);
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isMaximized) {
        setIsMaximized(false);
      }
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [isMaximized]);

  // 1. Helper: Compile any math string into a JS function
  const compileMath = (expr: string | number, paramNames: string[]) => {
    if (typeof expr === 'number') return () => expr;
    if (!expr) return () => 0;
    
    let f = expr.toString().trim();
    
    // Strip leading backslashes (common AI hallucination)
    f = f.replace(/^\\+/, '');
    
    // Strip common LaTeX commands that might leak in
    f = f.replace(/\\cdot/g, '*')
         .replace(/\\times/g, '*')
         .replace(/\\div/g, '/')
         .replace(/\\frac\{([^}]*)\}\{([^}]*)\}/g, '(($1)/($2))')
         .replace(/\\left\(|\\right\)/g, '')
         .replace(/\\/g, ''); // Remove all other backslashes
    
    // Strip common prefixes like 'y = ', 'f(x) = ', 'y(t) = ', 'y'', 'f'(x)'
    // Support Unicode prime ′ as well as standard '
    f = f.replace(/^[a-z]['′]\s*\([^)]*\)\s*=\s*/i, ''); 
    f = f.replace(/^[a-z]['′]\s*=\s*/i, ''); 
    f = f.replace(/^[a-z]\s*\([^)]*\)\s*=\s*/i, ''); 
    f = f.replace(/^[a-z]\s*=\s*/i, ''); 

    // Handle implicit multiplication: 2x -> 2*x, px -> p*x, (x+1)(x+2) -> (x+1)*(x+2)
    // 1. Number followed by variable/parenthesis: 2x -> 2*x, 2( -> 2*(
    f = f.replace(/(\d)([a-z_(])/gi, '$1*$2');
    
    // 2. Variable followed by variable (excluding math functions): px -> p*x
    paramNames.forEach(p => {
      const regex = new RegExp(`(\\b${p}\\b)([a-z_])`, 'gi');
      f = f.replace(regex, '$1*$2');
      const regex2 = new RegExp(`([\\d)])(\\b${p}\\b)`, 'gi');
      f = f.replace(regex2, '$1*$2');
    });

    // 3. Parentheses: (x+1)(x+2) -> (x+1)*(x+2), (x+1)y -> (x+1)*y
    f = f.replace(/\)\(/g, ')*(');
    f = f.replace(/\)([\d[a-z_])/gi, ')*$1');
    
    // 4. Variable followed by parenthesis ONLY IF it's not a known function
    // We'll skip this to be safe, as most AI output uses explicit sin(x) anyway.
    // Only handle number before parenthesis: 2(x) -> 2*(x)
    // f = f.replace(/([\d])\(/gi, '$1*('); // Already handled in step 1
    
    // Explicitly fix common 'px' or 'at' if they are parameters
    // actually the paramNames loop above handles it.
    
    f = f.replace(/Math\./gi, '');
    f = f.replace(/\^/g, '**')
         .replace(/\bpi\b/gi, 'Math.PI')
         .replace(/\be\b/gi, 'Math.E');

    const mathFuncs = ['sin', 'cos', 'tan', 'abs', 'log', 'exp', 'pow', 'sqrt', 'atan2', 'acos', 'asin'];
    mathFuncs.forEach(fn => {
      const regex = new RegExp(`\\b${fn}\\b`, 'gi');
      f = f.replace(regex, `Math.${fn}`);
    });

    // Handle variables
    if (!paramNames.includes('x')) f = f.replace(/\bx\b/g, 'x');
    if (!paramNames.includes('t')) f = f.replace(/\bt\b/g, 't');

    try {
      // Use a strict evaluation function
      const args = ['x', 't', ...paramNames];
      return new Function(...args, `try { return ${f}; } catch(e) { return 0; }`);
    } catch (e) {
      console.warn('Compilation error for:', f, e);
      return () => 0;
    }
  };

  // 2. Parse JSON configuration
  const config = React.useMemo(() => {
    try {
      if (formula.includes('{')) {
        let clean = formula.trim();
        // Remove code block fences if present
        clean = clean.replace(/```[a-z]*\n?/gi, '').replace(/```/g, '');
        clean = clean.replace(/~~~[a-z]*\n?/gi, '').replace(/~~~/g, '');
        
        const start = clean.indexOf('{');
        const end = clean.lastIndexOf('}');
        if (start !== -1 && end !== -1) {
          clean = clean.substring(start, end + 1);
        }

        const parsed = JSON.parse(clean);
        return {
          title: parsed.title || title,
          equations: parsed.equations || [],
          objects: parsed.objects || [],
          parameters: parsed.parameters || {}
        };
      }
    } catch (e) {
      console.warn('Failed to parse animator JSON:', e);
    }
    
    // Fallback for simple strings
    return {
      title: title,
      equations: [{ expr: formula, label: 'Đồ thị', color: '#7c4dff' }],
      objects: [],
      parameters: {}
    };
  }, [formula, title]);

  const [paramValues, setParamValues] = useState<Record<string, number>>(() => {
    const initial: Record<string, number> = {};
    Object.entries(config.parameters).forEach(([key, param]: [string, any]) => {
      initial[key] = param.default !== undefined ? param.default : (param.min + param.max) / 2;
    });
    return initial;
  });

  useEffect(() => {
    const initial: Record<string, number> = {};
    Object.entries(config.parameters).forEach(([key, param]: [string, any]) => {
      initial[key] = param.default !== undefined ? param.default : (param.min + param.max) / 2;
    });
    setParamValues(initial);
  }, [config]);

  // 3. Compile the whole scene
  const compiledScene = React.useMemo(() => {
    const paramNames = Object.keys(config.parameters);
    
    return {
      equations: config.equations.map((eq: any) => ({
        ...eq,
        eval: compileMath(eq.expr, paramNames)
      })),
      objects: config.objects.map((obj: any) => {
        const compiled: any = { ...obj };
        if (obj.type === 'point') {
          compiled.xEval = compileMath(obj.x, paramNames);
          compiled.yEval = compileMath(obj.y, paramNames);
        } else if (obj.type === 'vector' || obj.type === 'line') {
          compiled.xStartEval = compileMath(obj.start?.[0], paramNames);
          compiled.yStartEval = compileMath(obj.start?.[1], paramNames);
          compiled.xEndEval = compileMath(obj.end?.[0], paramNames);
          compiled.yEndEval = compileMath(obj.end?.[1], paramNames);
        } else if (obj.type === 'circle') {
          compiled.xCenterEval = compileMath(obj.center?.[0], paramNames);
          compiled.yCenterEval = compileMath(obj.center?.[1], paramNames);
          compiled.radiusEval = compileMath(obj.radius, paramNames);
        } else if (obj.type === 'curve') {
          compiled.eval = compileMath(obj.expr, paramNames);
        }
        return compiled;
      })
    };
  }, [config]);

  // 4. Drawing Helpers
  const drawArrow = (ctx: CanvasRenderingContext2D, fromX: number, fromY: number, toX: number, toY: number, color: string) => {
    const headlen = 10;
    const angle = Math.atan2(toY - fromY, toX - fromX);
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(fromX, fromY);
    ctx.lineTo(toX, toY);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(toX, toY);
    ctx.lineTo(toX - headlen * Math.cos(angle - Math.PI / 6), toY - headlen * Math.sin(angle - Math.PI / 6));
    ctx.lineTo(toX - headlen * Math.cos(angle + Math.PI / 6), toY - headlen * Math.sin(angle + Math.PI / 6));
    ctx.lineTo(toX, toY);
    ctx.fill();
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const scale = 40;

    const draw = () => {
      // Handle resizing
      if (canvas.width !== canvas.clientWidth || canvas.height !== canvas.clientHeight) {
        canvas.width = canvas.clientWidth;
        canvas.height = canvas.clientHeight;
      }
      const { width, height } = canvas;
      const centerX = width / 2;
      const centerY = height / 2;
      
      ctx.clearRect(0, 0, width, height);

      // Background Grid
      ctx.strokeStyle = 'rgba(0,0,0,0.06)';
      ctx.lineWidth = 1;
      for(let i=0; i<width; i+=scale) { ctx.beginPath(); ctx.moveTo(i,0); ctx.lineTo(i,height); ctx.stroke(); }
      for(let i=0; i<height; i+=scale) { ctx.beginPath(); ctx.moveTo(0,i); ctx.lineTo(width,i); ctx.stroke(); }
      
      // Axes
      ctx.strokeStyle = 'rgba(0,0,0,0.2)';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(0, centerY); ctx.lineTo(width, centerY); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(centerX, 0); ctx.lineTo(centerX, height); ctx.stroke();

      const t = timeRef.current;
      const paramNames = Object.keys(config.parameters);
      const paramArgs = paramNames.map(key => paramValues[key]);

      // 1. Draw Equations
      compiledScene.equations.forEach((eq: any) => {
        ctx.strokeStyle = eq.color || '#7c4dff';
        ctx.lineWidth = 3;
        ctx.beginPath();
        let first = true;
        for (let i = 0; i < width; i++) {
          const x = (i - centerX) / scale;
          const yVal = (eq as any).eval(x, t, ...paramArgs);
          const j = centerY - yVal * scale;
          if (first) { ctx.moveTo(i, j); first = false; } else { ctx.lineTo(i, j); }
        }
        ctx.stroke();
      });

      // 2. Draw Objects
      compiledScene.objects.forEach((obj: any) => {
        ctx.strokeStyle = obj.color || 'white';
        ctx.fillStyle = obj.color || 'white';
        ctx.lineWidth = 2;

        try {
          if (obj.type === 'point') {
            const x = centerX + obj.xEval(0, t, ...paramArgs) * scale;
            const y = centerY - obj.yEval(0, t, ...paramArgs) * scale;
            ctx.beginPath();
            ctx.arc(x, y, obj.size || 5, 0, Math.PI * 2);
            ctx.fill();
          } else if (obj.type === 'vector') {
            const x1 = centerX + obj.xStartEval(0, t, ...paramArgs) * scale;
            const y1 = centerY - obj.yStartEval(0, t, ...paramArgs) * scale;
            const x2 = centerX + obj.xEndEval(0, t, ...paramArgs) * scale;
            const y2 = centerY - obj.yEndEval(0, t, ...paramArgs) * scale;
            drawArrow(ctx, x1, y1, x2, y2, obj.color);
          } else if (obj.type === 'line') {
            const x1 = centerX + obj.xStartEval(0, t, ...paramArgs) * scale;
            const y1 = centerY - obj.yStartEval(0, t, ...paramArgs) * scale;
            const x2 = centerX + obj.xEndEval(0, t, ...paramArgs) * scale;
            const y2 = centerY - obj.yEndEval(0, t, ...paramArgs) * scale;
            ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
          } else if (obj.type === 'circle') {
            const x = centerX + obj.xCenterEval(0, t, ...paramArgs) * scale;
            const y = centerY - obj.yCenterEval(0, t, ...paramArgs) * scale;
            const r = Math.abs(obj.radiusEval(0, t, ...paramArgs) * scale);
            ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.stroke();
          } else if (obj.type === 'curve') {
            ctx.lineWidth = 3;
            ctx.beginPath();
            let first = true;
            for (let i = 0; i < width; i++) {
              const x = (i - centerX) / scale;
              const yVal = obj.eval(x, t, ...paramArgs);
              const j = centerY - yVal * scale;
              if (first) { ctx.moveTo(i, j); first = false; } else { ctx.lineTo(i, j); }
            }
            ctx.stroke();
          }
        } catch (e) {
          console.warn('Error drawing object:', obj, e);
        }
      });
    };

    const animate = () => {
      if (isPlaying) timeRef.current += 0.05;
      draw();
      animationRef.current = requestAnimationFrame(animate);
    };
    animationRef.current = requestAnimationFrame(animate);
    return () => { if (animationRef.current) cancelAnimationFrame(animationRef.current); };
  }, [compiledScene, isPlaying, paramValues, config]);

  const containerRef = useRef<HTMLDivElement>(null);

  // Trigger MathJax for the whole component (title, labels, etc.)
  useEffect(() => {
    if (typeof window !== 'undefined' && window.MathJax && window.MathJax.typesetPromise && containerRef.current) {
      window.MathJax.typesetPromise([containerRef.current]).catch(() => {});
    }
  }, [config, analysis]); // Analysis too when it loads

  return (
    <div 
      ref={containerRef}
      className="glass-card" 
      style={{ padding: '20px', overflow: 'hidden', position: 'relative', margin: '20px 0', border: '1px solid var(--border-glass)' }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: '12px', flex: 1, minWidth: 0 }}>
          <div style={{ background: 'var(--accent-glow)', padding: '10px', borderRadius: '12px', flexShrink: 0, marginTop: '2px' }}>
             <Activity size={20} color="var(--accent)" />
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div 
              style={{ fontSize: '16px', fontWeight: 700, color: 'white', lineHeight: 1.4 }}
            >
               {config.title}
            </div>
            <p style={{ fontSize: '12px', color: 'var(--accent)', fontWeight: 600, marginTop: '4px' }}>DeepTutor Engine v2.1</p>
          </div>
        </div>
        <button 
          onClick={async () => {
             setShowAI(true);
             if (!analysis) {
               setIsLoading(true);
               try {
                 const res = await aiService.analyzeFormula(formula);
                 setAnalysis(res.content);
               } catch (e) {
                 setAnalysis('Lỗi phân tích AI.');
               } finally { setIsLoading(false); }
             }
          }}
          className="glow-btn" 
          style={{ padding: '10px 20px', fontSize: '13px', display: 'flex', alignItems: 'center', gap: '8px' }}
        >
          <Sparkles size={14}/> Phân tích AI
        </button>
      </div>

      <div style={{ background: '#f0ece6', borderRadius: '16px', overflow: 'hidden', border: '1px solid rgba(0,0,0,0.1)', position: 'relative' }}>
        <canvas ref={canvasRef} width={600} height={300} style={{ width: '100%', display: 'block' }} />
      </div>

      {Object.keys(config.parameters).length > 0 && (
        <div style={{ marginTop: '20px', padding: '16px', background: 'rgba(0,0,0,0.02)', borderRadius: '12px' }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))', gap: '16px' }}>
            {Object.entries(config.parameters).map(([key, param]: [string, any]) => (
              <div key={key}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '6px' }}>
                  <label style={{ fontSize: '11px', color: 'var(--text-dim)' }}>{param.label || key}</label>
                  <span style={{ fontSize: '11px', color: 'var(--accent)' }}>{paramValues[key]?.toFixed(2)}</span>
                </div>
                <input type="range" min={param.min} max={param.max} step={(param.max-param.min)/100} value={paramValues[key]} onChange={(e) => setParamValues(prev => ({ ...prev, [key]: parseFloat(e.target.value) }))} style={{ width: '100%', accentColor: 'var(--accent)' }} />
              </div>
            ))}
          </div>
        </div>
      )}

      <div style={{ display: 'flex', gap: '16px', marginTop: '20px', justifyContent: 'center' }}>
        <button onClick={() => setIsPlaying(!isPlaying)} style={{ background: 'var(--bg-glass)', border: '1px solid var(--border-glass)', color: 'var(--text-main)', width: '44px', height: '44px', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          {isPlaying ? <Pause size={20}/> : <Play size={20}/>}
        </button>
        <button onClick={() => { timeRef.current = 0; }} style={{ background: 'var(--bg-glass)', border: '1px solid var(--border-glass)', color: 'var(--text-main)', width: '44px', height: '44px', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <RotateCcw size={20}/>
        </button>
      </div>

      <AnimatePresence>
        {showAI && !isMaximized && (
          <motion.div 
            initial={{ opacity: 0, scale: 0.95 }} 
            animate={{ opacity: 1, scale: 1 }} 
            exit={{ opacity: 0, scale: 0.95 }} 
            style={{ 
              position: 'absolute', 
              inset: '8px', 
              padding: '24px', 
              borderRadius: '24px', 
              zIndex: 100, 
              display: 'flex', 
              flexDirection: 'column', 
              background: 'rgba(10, 10, 15, 0.95)',
              backdropFilter: 'blur(20px)',
              border: '1px solid var(--accent)',
              boxShadow: '0 0 40px rgba(0,0,0,0.8)'
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '16px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Sparkles size={18} color="var(--accent)" />
                <span style={{ color: 'var(--accent)', fontWeight: 700 }}>Deep Think Insight</span>
              </div>
              <div style={{ display: 'flex', gap: '12px' }}>
                <button 
                  onClick={() => setIsMaximized(!isMaximized)} 
                  style={{ background: 'none', border: 'none', color: 'var(--text-dim)', display: 'flex', alignItems: 'center', gap: '4px' }}
                >
                  {isMaximized ? <Minimize2 size={16}/> : <Maximize2 size={16}/>}
                </button>
                <button onClick={() => { setShowAI(false); setIsMaximized(false); }} style={{ background: 'none', border: 'none', color: 'white' }}>
                  <X size={18}/>
                </button>
              </div>
            </div>
            <div 
              style={{ 
                flex: 1, 
                overflowY: 'auto', 
                minHeight: 0,
                wordBreak: 'break-word',
                overflowX: 'hidden'
              }}
            >
              {isLoading ? (
                <div style={{ height: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '16px' }}>
                  <Loader2 className="animate-spin" size={32} color="var(--accent)" />
                  <span style={{ fontSize: '14px', color: 'var(--accent)', fontWeight: 600 }}>Deep Thinking...</span>
                </div>
              ) : (
                <div className="analysis-content" style={{ paddingBottom: '20px' }}>
                  <MarkdownRenderer content={analysis} />
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Portaled Maximized View */}
      {mounted && isMaximized && showAI && createPortal(
        <div style={{ position: 'fixed', inset: 0, zIndex: 9999, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '20px', background: 'rgba(0,0,0,0.3)', backdropFilter: 'blur(10px)' }}>
           <motion.div 
             initial={{ opacity: 0, scale: 0.9 }} 
             animate={{ opacity: 1, scale: 1 }}
             style={{ 
               width: '100%', 
               maxWidth: '1000px', 
               height: '90vh', 
                background: '#ffffff', 
                borderRadius: '32px', 
               border: '1px solid var(--accent)',
               display: 'flex',
               flexDirection: 'column',
               padding: '32px',
               boxShadow: '0 0 100px rgba(124, 77, 255, 0.3)'
             }}
           >
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '24px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                  <Sparkles size={24} color="var(--accent)" />
                  <h2 style={{ fontSize: '24px', fontWeight: 800 }}>Phân tích chuyên sâu</h2>
                </div>
                <div style={{ display: 'flex', gap: '16px' }}>
                   <button onClick={() => setIsMaximized(false)} className="glass" style={{ padding: '8px 16px', borderRadius: '12px', display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--text-main)' }}>
                    <Minimize2 size={18}/> Thu nhỏ
                  </button>
                  <button onClick={() => { setShowAI(false); setIsMaximized(false); }} style={{ background: 'none', border: 'none', color: 'var(--text-dim)' }}>
                    <X size={24}/>
                  </button>
                </div>
              </div>
              <div style={{ flex: 1, overflowY: 'auto', paddingRight: '12px', wordBreak: 'break-word' }}>
                <MarkdownRenderer content={analysis} />
              </div>
           </motion.div>
        </div>,
        document.body
      )}
    </div>
  );
}
