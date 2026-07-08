/**
 * Backend Llama Service - Runs Gemma 4 E2B GGUF locally on the server.
 * Uses node-llama-cpp for native performance.
 */

import path from 'path';

const MODEL_FILENAME = 'gemma-4-E2B-it-Q4_K_M.gguf';

// Define the shape of our global object for Next.js HMR support
interface GlobalLlama {
  model?: any;
  context?: any;
  session?: any;
}

const globalLlama = globalThis as unknown as { llama: GlobalLlama };

export async function getLlamaSession() {
  if (!globalLlama.llama) {
    globalLlama.llama = {};
  }

  if (!globalLlama.llama.session) {
    const modelPath = path.join(process.cwd(), 'public', 'models', MODEL_FILENAME);
    console.log('[LlamaBackend] 🚀 Đang khởi tạo bộ não AI từ tệp:', modelPath);
    
    // Dynamically import to ensure native binary is handled correctly
    const { LlamaModel, LlamaContext, LlamaChatSession } = await import('node-llama-cpp');
    
    try {
      console.log('[LlamaBackend] 💾 Đang nạp mô hình vào RAM (khoảng 3.2GB)...');
      
      // @ts-expect-error - LlamaModel/Context constructors may be typed as private but work at runtime
      const model = new LlamaModel({ 
        modelPath,
        gpuLayers: 0 
      });
      
      // @ts-expect-error - LlamaContext constructor may be typed as private
      const context = new LlamaContext({ model });
      // @ts-expect-error - LlamaChatSession options type may not match actual API
      const session = new LlamaChatSession({ context });

      globalLlama.llama = { model, context, session };
      console.log('[LlamaBackend] Session ready.');
    } catch (error) {
      console.error('[LlamaBackend Error]', error);
      throw new Error('Failed to load GGUF model. Ensure /public/models/gemma-4-e2b.gguf exists.');
    }
  }

  return globalLlama.llama.session;
}
