/**
 * AI Adapter - Unified interface for LLM providers.
 * Supports OpenAI, Gemini, DeepSeek, and custom OpenAI-compatible endpoints.
 */

export type AIProvider = 'openai' | 'google' | 'openrouter' | 'deepseek' | 'custom';
export type EmbeddingProvider = 'local' | 'google' | 'openai';

export interface AIConfig {
  provider: AIProvider;
  apiKey: string;
  endpoint?: string;
  model: string;
  embedModel: string;
}

export interface EmbeddingConfig {
  provider: EmbeddingProvider;
  baseUrl: string;
  apiKey: string;
  model: string;
}

export class AIAdapter {
  private config: AIConfig;
  private embedConfig: EmbeddingConfig;

  constructor() {
    const isServer = typeof window === 'undefined';
    
    // Defensive environment variable loading
    const envProviderRaw = (process.env.LLM_API_PROVIDER || process.env.LLM_PROVIDER || process.env.AI_PROVIDER || '') as string;
    const envProvider = envProviderRaw.toLowerCase() as AIProvider;
    const envKey = process.env.LLM_API_KEY || process.env.AI_API_KEY || '';
    const envEndpoint = process.env.LLM_BASE_URL || process.env.AI_ENDPOINT;
    
    this.config = {
      provider: envProvider || (envKey.startsWith('sk-or-v1-') ? 'openrouter' : (isServer ? 'google' : 'openai')),
      apiKey: envKey,
      endpoint: envEndpoint,
      model: process.env.LLM_MODEL || process.env.AI_MODEL || 'gemini-1.5-flash',
      embedModel: process.env.EMBED_MODEL || 'text-embedding-004',
    };

    const embedProvider = (process.env.EMBEDDING_PROVIDER || 'google') as EmbeddingProvider;
    this.embedConfig = {
      provider: embedProvider,
      baseUrl: (process.env.EMBEDDING_BASE_URL || '').replace(/\/+$/, ''),
      apiKey: process.env.EMBEDDING_API_KEY || '',
      model: process.env.EMBEDDING_MODEL || 'text-embedding-004',
    };
  }

  public async generate(prompt: string, systemPrompt: string = 'You are a helpful AI Learning Assistant.'): Promise<string> {
    if (!this.config.apiKey) {
      return `[Mock Response] Bạn đang ở chế độ phát triển. API Key chưa được cài đặt. Nội dung: ${prompt.slice(0, 50)}...`;
    }

    const endpoint = this.getEndpoint('chat');
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };

    // Standard Authorization
    if (this.config.provider === 'google' && !this.config.endpoint) {
      headers['x-goog-api-key'] = this.config.apiKey;
    } else {
      headers['Authorization'] = `Bearer ${this.config.apiKey}`;
    }

    const body = {
      model: this.config.model,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: prompt }
      ],
      temperature: 0.7,
    };

    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers,
        body: JSON.stringify(body),
      });

      const contentType = response.headers.get('content-type');
      const responseText = await response.text();

      if (!response.ok) {
        console.error(`[AIAdapter] Chat failed at ${endpoint}. Status: ${response.status}`, responseText.slice(0, 500));
        throw new Error(`AI Provider Error [${response.status}]: ${responseText.slice(0, 100) || 'Empty response'}`);
      }

      if (!responseText) {
        throw new Error('AI Provider returned an empty response body.');
      }

      if (!contentType?.includes('application/json')) {
        throw new Error(`Unexpected response type: ${contentType}. Body: ${responseText.slice(0, 100)}`);
      }

      const data = JSON.parse(responseText);
      
      // Check for Google-specific structure
      if (this.config.provider === 'google' && !this.config.endpoint) {
          const googleContent = data.candidates?.[0]?.content?.parts?.[0]?.text;
          if (!googleContent) {
            console.warn('[AIAdapter] Google response missing content:', JSON.stringify(data));
            return data.error?.message ? `AI Error: ${data.error.message}` : 'No response from Google (possibly safety filtered).';
          }
          return googleContent;
      }

      // Check for OpenAI/OpenRouter structure
      const content = data.choices?.[0]?.message?.content;
      if (!content) {
          console.warn('[AIAdapter] Provider response missing content:', JSON.stringify(data));
          
          // If there's an error object inside the successful response (common in OpenRouter)
          if (data.error) {
            return `AI Provider Error: ${data.error.message || JSON.stringify(data.error)}`;
          }
          
          return 'No response content from AI provider. Please try again.';
      }
      return content;
    } catch (error: any) {
      console.error('[AIAdapter Generate Error]', error);
      throw error;
    }
  }

  public async generateStream(
    messages: Array<{ role: string; content: string }>,
    systemPrompt: string = 'You are a helpful AI Learning Assistant.',
    abortSignal?: AbortSignal
  ): Promise<ReadableStream<string>> {
    if (!this.config.apiKey) {
      return new ReadableStream({
        start(controller) {
          controller.enqueue(`[Mock Response] API Key chưa được cài đặt.`);
          controller.close();
        }
      });
    }

    const endpoint = this.getEndpoint('chat');
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };

    if (this.config.provider === 'google' && !this.config.endpoint) {
      headers['x-goog-api-key'] = this.config.apiKey;
    } else {
      headers['Authorization'] = `Bearer ${this.config.apiKey}`;
    }

    const formattedMessages = [
      { role: 'system', content: systemPrompt },
      ...messages
    ];

    const body = {
      model: this.config.model,
      messages: formattedMessages,
      temperature: 0.7,
      stream: true,
    };

    const response = await fetch(endpoint, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
      signal: abortSignal,
    });

    if (!response.ok) {
      const errText = await response.text();
      throw new Error(`AI Provider Stream Error [${response.status}]: ${errText.substring(0, 100)}`);
    }

    const reader = response.body?.getReader();
    const decoder = new TextDecoder('utf-8');

    return new ReadableStream({
      async start(controller) {
        if (!reader) {
          controller.close();
          return;
        }

        let buffer = '';
        try {
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;

            buffer += decoder.decode(value, { stream: true });
            const lines = buffer.split('\n');
            buffer = lines.pop() || '';

            for (const line of lines) {
              const cleaned = line.trim();
              if (!cleaned) continue;

              if (cleaned.startsWith('data: ')) {
                const dataStr = cleaned.slice(6);
                if (dataStr === '[DONE]') continue;

                try {
                  const parsed = JSON.parse(dataStr);
                  const delta = parsed.choices?.[0]?.delta?.content || '';
                  if (delta) {
                    controller.enqueue(delta);
                  }
                  const googleDelta = parsed.candidates?.[0]?.content?.parts?.[0]?.text || '';
                  if (googleDelta) {
                    controller.enqueue(googleDelta);
                  }
                } catch (e) {
                  // ignore JSON parsing errors for heartbeats
                }
              }
            }
          }
          controller.close();
        } catch (error) {
          controller.error(error);
        }
      }
    });
  }

  public async embed(text: string): Promise<number[]> {
    if (this.embedConfig.provider === 'local') {
      return this.embedLocal(text);
    }

    if (this.embedConfig.provider === 'openai') {
      return this.embedOpenAICompatible(text);
    }

    // Google (default)
    return this.embedGoogle(text);
  }

  private async embedLocal(text: string): Promise<number[]> {
    const url = `${this.embedConfig.baseUrl}/embeddings`;
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (this.embedConfig.apiKey) {
      headers['Authorization'] = `Bearer ${this.embedConfig.apiKey}`;
    }

    console.log(`[AIAdapter] Calling Local Embedding (${this.embedConfig.model}) at ${url}`);

    const resp = await fetch(url, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        model: this.embedConfig.model,
        input: text,
      }),
    });

    const textData = await resp.text();

    if (!resp.ok || !textData) {
      throw new Error(`Local Embedding Error [${resp.status}]: ${textData.slice(0, 200) || 'Empty'}`);
    }

    const data = JSON.parse(textData);
    return data.data[0].embedding;
  }

  private async embedOpenAICompatible(text: string): Promise<number[]> {
    const url = `${this.embedConfig.baseUrl}/embeddings`;
    console.log(`[AIAdapter] Calling OpenAI-compatible Embedding (${this.embedConfig.model}) at ${url}`);

    const resp = await fetch(url, {
      method: 'POST',
      headers: { 
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${this.embedConfig.apiKey}`,
      },
      body: JSON.stringify({ model: this.embedConfig.model, input: text }),
    });

    const textData = await resp.text();

    if (!resp.ok || !textData) {
      throw new Error(`OpenAI Embedding Error [${resp.status}]: ${textData.slice(0, 200) || 'Empty'}`);
    }

    const data = JSON.parse(textData);
    return data.data[0].embedding;
  }

  private async embedGoogle(text: string): Promise<number[]> {
    const geminiKey = this.embedConfig.apiKey || process.env.GEMINI_API_KEY || (this.config.provider === 'google' ? this.config.apiKey : '');

    if (!geminiKey) {
      throw new Error('No API Key available for Google Embedding.');
    }

    const modelName = this.embedConfig.model.startsWith('models/') ? this.embedConfig.model : `models/${this.embedConfig.model}`;
    const url = `https://generativelanguage.googleapis.com/v1/${modelName}:embedContent?key=${geminiKey}`;

    console.log(`[AIAdapter] Calling Google Embedding (v1): ${url.replace(geminiKey, 'HIDDEN_KEY')}`);

    const body = { 
      model: modelName,
      content: { parts: [{ text }] } 
    };

    const resp = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });

    const textData = await resp.text();

    if (!resp.ok || !textData) {
      throw new Error(`Google Embedding Error [${resp.status}]: ${textData.slice(0, 100) || 'Empty'}`);
    }

    const data = JSON.parse(textData);
    console.log(`[AIAdapter] Success using Google Embedding (${modelName}).`);
    return data.embedding.values;
  }

  private getEndpoint(type: 'chat' | 'embed'): string {
    let base = this.config.endpoint;
    
    if (base) {
      // If endpoint is explicitly provided in .env, use it as the base
      base = base.replace(/\/chat\/completions$/, '').replace(/\/embeddings$/, '').replace(/\/$/, '');
      return type === 'chat' ? `${base}/chat/completions` : `${base}/embeddings`;
    }
    
    // Fallback to provider-specific defaults
    switch (this.config.provider) {
      case 'openai': base = 'https://api.openai.com/v1'; break;
      case 'openrouter': base = 'https://openrouter.ai/api/v1'; break;
      case 'deepseek': base = 'https://api.deepseek.com/v1'; break;
      case 'google': return type === 'chat' 
          ? 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions'
          : `https://generativelanguage.googleapis.com/v1/models/${this.config.embedModel}:embedContent?key=${this.config.apiKey || process.env.GEMINI_API_KEY}`;
      default: base = 'https://api.openai.com/v1';
    }
    
    return type === 'chat' ? `${base}/chat/completions` : `${base}/embeddings`;
  }
}

export const ai = new AIAdapter();
