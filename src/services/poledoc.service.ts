const POLEDOC_URL = process.env.NEXT_PUBLIC_POLEDOC_URL || 'http://localhost:9023';

export interface PoledocProject {
  id: number;
  name: string;
  description: string;
}

export interface PoledocDocument {
  id: number;
  name: string;
  file_type: string;
  status: string;
  error_message?: string;
  created_at?: string;
}

export interface QueryResult {
  answer: string;
  sources: Array<{ document_id: number; chunk_id: number; content: string }>;
  entities: Array<{ name: string; type: string }>;
}

class PoledocService {
  private baseUrl: string;

  constructor() {
    this.baseUrl = POLEDOC_URL;
  }

  private async request<T>(path: string, options: RequestInit = {}): Promise<T> {
    const resp = await fetch(`${this.baseUrl}${path}`, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...(options.headers || {}),
      },
    });
    if (!resp.ok) {
      const text = await resp.text();
      throw new Error(`Poledoc API error ${resp.status}: ${text.substring(0, 200)}`);
    }
    return resp.json();
  }

  async getOrCreateProject(name: string, description = ''): Promise<PoledocProject> {
    return this.request('/api/projects', {
      method: 'POST',
      body: JSON.stringify({ name, description }),
    });
  }

  async listProjects(): Promise<PoledocProject[]> {
    return this.request('/api/projects');
  }

  async listDocuments(projectId: number): Promise<PoledocDocument[]> {
    const resp = await fetch(`/api/documents?projectId=${projectId}`);
    if (!resp.ok) {
      throw new Error(`Failed to list documents: ${resp.status}`);
    }
    return resp.json();
  }

  async uploadDocument(projectId: number, file: File, replace = false, topicId?: number): Promise<PoledocDocument> {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('project_id', String(projectId));
    formData.append('replace', String(replace));
    if (topicId !== undefined && topicId !== null) {
      formData.append('topic_id', String(topicId));
    }
    const resp = await fetch('/api/documents/upload', {
      method: 'POST',
      body: formData,
    });
    if (!resp.ok) {
      const text = await resp.text();
      throw new Error(`Upload failed: ${text.substring(0, 200)}`);
    }
    return resp.json();
  }

  async processDocument(projectId: number, documentId: number): Promise<void> {
    await fetch(`/api/documents/${documentId}/process`, { method: 'POST' });
  }

  async deleteDocument(projectId: number, documentId: number): Promise<void> {
    await this.request(`/api/projects/${projectId}/documents/${documentId}`, {
      method: 'DELETE',
    });
  }

  async query(projectId: number, query: string, documentIds?: number[]): Promise<QueryResult> {
    return this.request(`/api/projects/${projectId}/query`, {
      method: 'POST',
      body: JSON.stringify({ query, document_ids: documentIds }),
    });
  }

  async queryStream(projectId: number, query: string, documentIds?: number[], signal?: AbortSignal): Promise<ReadableStreamDefaultReader> {
    const params = new URLSearchParams({ q: query });
    if (documentIds?.length) params.set('document_ids', documentIds.join(','));
    const resp = await fetch(`${this.baseUrl}/api/projects/${projectId}/query/stream?${params}`, { signal });
    if (!resp.ok) throw new Error(`Stream query failed: ${resp.status}`);
    return resp.body!.getReader();
  }
}

export const poledocService = new PoledocService();
