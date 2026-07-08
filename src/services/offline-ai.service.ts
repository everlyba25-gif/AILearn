/**
 * Offline AI Service - On-device Multimodal LLM (Gemma 4 E2B).
 * Uses MediaPipe tasks-genai for inference.
 */

import type { LlmInference as LlmInferenceType } from '@mediapipe/tasks-genai';
import { Capacitor } from '@capacitor/core';

const BACKEND_URL = process.env.NEXT_PUBLIC_BACKEND_URL || 'http://localhost:9022';

export interface InferenceProgress {
  status: 'loading' | 'ready' | 'error';
  progress: number;
  message: string;
}

export class OfflineAIService {
  private static instance: OfflineAIService;
  private llmInference: LlmInferenceType | null = null;
  // RESTORED .task for Mobile Mode (Gemma 4 E2B)
  private modelPathMobile = '/models/gemma-4-E2B-it.task'; 
  public isNative = false;
  
  private constructor() {
    // Check environment (Client-side only)
    if (typeof window !== 'undefined') {
        this.isNative = Capacitor.isNativePlatform();
    }
  }

  public static getInstance(): OfflineAIService {
    if (!OfflineAIService.instance) {
      OfflineAIService.instance = new OfflineAIService();
    }
    return OfflineAIService.instance;
  }

  /**
   * Initialize the Local LLM.
   * @param onProgress Callback for download/init progress.
   */
  public async init(onProgress: (p: InferenceProgress) => void) {
    if (this.isNative) {
        // --- MOBILE NATIVE PATH (MediaPipe) ---
        if (this.llmInference) {
            onProgress({ status: 'ready', progress: 100, message: 'Gemma 4 (On-Device) is ready.' });
            return;
        }

        try {
            onProgress({ status: 'loading', progress: 5, message: 'Khởi tạo bộ máy AI di động...' });
            
            // Dynamic import for browser-only library
            const { FilesetResolver, LlmInference } = await import('@mediapipe/tasks-genai');
            
            const genaiFileset = await FilesetResolver.forGenAiTasks(
                'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-genai/wasm'
            );

            onProgress({ status: 'loading', progress: 20, message: 'Đang nạp mô hình .task (1.5GB)...' });

            this.llmInference = await LlmInference.createFromOptions(genaiFileset, {
                baseOptions: { modelAssetPath: this.modelPathMobile },
                maxTokens: 1024,
                topK: 40,
                temperature: 0.7,
                randomSeed: 101,
            });

            onProgress({ status: 'ready', progress: 100, message: 'Private Tutor (Mobile) đã sẵn sàng.' });
        } catch (error: any) {
            console.error('[OfflineAI Mobile Error]', error);
            onProgress({ status: 'error', progress: 0, message: `Lỗi Mobile: ${error.message}` });
        }
    } else {
        // --- WEB BROWSER PATH (Backend API) ---
        onProgress({ status: 'loading', progress: 30, message: 'Đang khởi động Backend (Mô hình 3.2GB)...' });
        
        try {
            // Give it multiple retries since 3.2GB GGUF loading takes time
            let success = false;
            for (let i = 0; i < 5; i++) {
                try {
                    console.log(`[OfflineAI] Checking backend (attempt ${i+1})...`);
                    const resp = await fetch(`${BACKEND_URL}/api/local-ai`, { 
                        method: 'POST', 
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ prompt: 'Ping' }) 
                    });
                    
                    if (resp.ok) {
                        success = true;
                        break;
                    }
                } catch (e) {
                    console.log(`[OfflineAI] Backend retry ${i+1}...`);
                    onProgress({ status: 'loading', progress: 30 + (i*10), message: `Đang nạp mô hình... (${i+1}/5)` });
                }
                await new Promise(r => setTimeout(r, 5000)); // Wait 5s between retries
            }
            
            if (success) {
                onProgress({ status: 'ready', progress: 100, message: 'Backend Local AI (GGUF) đã sẵn sàng.' });
            } else {
                throw new Error('Backend AI không phản hồi sau 30 giây nạp mô hình.');
            }
        } catch (e: any) {
            onProgress({ status: 'error', progress: 0, message: `Lỗi: ${e.message}. Hãy đảm bảo bạn đã nạp tệp GGUF vào public/models/` });
        }
    }
  }

  /**
   * Multimodal Generation
   */
  public async generate(prompt: string, options?: { image?: Blob, audio?: Blob }): Promise<string> {
    if (this.isNative) {
        if (!this.llmInference) throw new Error('Native LLM not initialized.');
        const result = await this.llmInference.generateResponse(prompt);
        return result;
    } else {
        // Route to Backend
        const resp = await fetch(`${BACKEND_URL}/api/local-ai`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ prompt })
        });
        const data = await resp.json();
        if (data.error) throw new Error(data.message || data.error);
        return data.response;
    }
  }
}

export const offlineAIService = OfflineAIService.getInstance();
