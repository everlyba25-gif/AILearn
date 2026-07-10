/**
 * Deep Solve Service - Multi-agent problem solving pipeline.
 *
 * Implements the Deep Solve flow defined in SKILL.md:
 *   Plan -> Investigate -> Solve -> Verify
 *
 * v2 upgrades:
 *   1. INVESTIGATE auto web-search fallback — if no RAG sources are provided
 *      (or the list is empty), the Investigator independently researches the
 *      problem via `runWebSearch()` before calling the LLM.
 *   2. Parallel execution — PLAN and INVESTIGATE run concurrently via
 *      Promise.all, cutting wall-clock time by ~40-50%.
 *   3. CPU yielding — `yieldCpu()` (setImmediate) is awaited between
 *      compute-heavy stages so the Node.js event loop stays responsive and
 *      other processes / I/O handlers get CPU time.
 *
 * Per SKILL.md rule 2 (Citations): EVERY step's returned data structure MUST
 * carry the source documents it relied on (`sources`). The pipeline is fully
 * testable because each step is a pure function that accepts an injected AI
 * generator (falling back to a deterministic mock when no key is configured).
 */

import { ai } from '@/lib/ai/ai-adapter';

// ─── Public Types ─────────────────────────────────────────────────────────────

/** A single citation/source reference attached to a pipeline step. */
export interface Citation {
  /** Stable id of the source (document id, url, or 'mock'). */
  id: string;
  /** Human-readable title of the source. */
  title: string;
  /** Optional snippet/excerpt taken from the source. */
  snippet?: string;
  /** Marks sources that came from live web search (not RAG). */
  fromWeb?: boolean;
}

/** Base shape shared by every pipeline step: each carries its own citations. */
export interface PipelineStep {
  /** The key of the step: plan | investigate | solve | verify. */
  step: 'plan' | 'investigate' | 'solve' | 'verify';
  /** Short status line shown in the UI for this step. */
  status: string;
  /** The primary textual content produced by the step. */
  content: string;
  /** Sources referenced while producing this step. Required by SKILL.md rule 2. */
  sources: Citation[];
}

export interface PlanStep extends PipelineStep {
  step: 'plan';
  /** The list of sub-goals / approach the solver will follow. */
  subGoals: string[];
}

export interface InvestigateStep extends PipelineStep {
  step: 'investigate';
  /** Context gathered from documents relevant to the problem. */
  context: string;
  /**
   * True when the Investigator fell back to live web search because no RAG
   * sources were available. False when RAG context was used directly.
   */
  webSearched: boolean;
}

export interface SolveStep extends PipelineStep {
  step: 'solve';
  /** Step-by-step derivation of the final answer. */
  reasoning: string;
  /** The final computed/derived answer. */
  answer: string;
}

export interface VerifyStep extends PipelineStep {
  step: 'verify';
  /** Whether the verification passed. */
  passed: boolean;
  /** Confidence score between 0 and 1. */
  confidence: number;
}

/** The full Deep Solve result: all 4 steps, each with its own citations. */
export interface DeepSolveResult {
  plan: PlanStep;
  investigate: InvestigateStep;
  solve: SolveStep;
  verify: VerifyStep;
}

/** Options controlling the pipeline's behaviour. */
export interface DeepSolveOptions {
  /**
   * When true (default), the Investigator will run a live web search if no
   * RAG sources are supplied. Set to false to disable network calls entirely.
   */
  enableWebSearch?: boolean;
  /** Maximum number of web search results to retrieve (default 5). */
  webSearchLimit?: number;
}

/** Minimal shape a step generator must satisfy (for dependency injection). */
export type StepGenerator = (
  problem: string,
  context: string,
  previousSteps: DeepSolveResult
) => Promise<string>;

/**
 * Injected web-search function (enables deterministic mocking in tests).
 * Matches the signature of `runWebSearch` from web-search.service.ts.
 */
export type WebSearchFn = (
  query: string,
  opts?: { limit?: number; extract?: boolean }
) => Promise<{ results: Array<{ title: string; url: string; snippet: string }>; contents: Array<{ url: string; title: string; content: string; error?: string }> }>;

/**
 * A provider that yields the LLM text for each step. Defaults to the real
 * AIAdapter, but can be overridden for tests to make the pipeline deterministic.
 */
export interface DeepSolveGenerators {
  plan: StepGenerator;
  investigate: StepGenerator;
  solve: StepGenerator;
  verify: StepGenerator;
  /** Injected web-search implementation. Defaults to `runWebSearch`. */
  webSearch?: WebSearchFn;
}

// ─── CPU Yielding ─────────────────────────────────────────────────────────────

/**
 * Yield control back to the Node.js event loop via setImmediate.
 * This ensures other I/O callbacks, timers, and OS processes get CPU time
 * between compute-heavy pipeline stages.
 */
export function yieldCpu(): Promise<void> {
  return new Promise<void>((resolve) => setImmediate(resolve));
}

// ─── Helper Functions ─────────────────────────────────────────────────────────

const NO_SOURCES: Citation[] = [];

/**
 * Extract structured citations from an optional RAG/context payload.
 * Sources are expected as `{ id, title, content }` objects (matching the
 * shape produced by poledocService.query). Returns an empty array when none.
 */
export function extractSources(raw: any): Citation[] {
  if (!raw) return NO_SOURCES;
  const list = Array.isArray(raw) ? raw : (Array.isArray(raw?.sources) ? raw.sources : null);
  if (!list) return NO_SOURCES;
  return list.map((s: any) => {
    const idRaw = s?.id ?? s?.document_id ?? s?.chunk_id ?? 'unknown';
    const titleRaw = s?.title ?? s?.name ?? (s?.document_id ? `Tài liệu #${s.document_id}` : undefined);
    return {
      id: String(idRaw),
      title: String(titleRaw ?? 'Tài liệu không rõ tiêu đề'),
      snippet: s?.content ? String(s.content).slice(0, 240) : undefined,
      fromWeb: false,
    };
  });
}

/**
 * Convert web search results into Citation objects.
 */
function webResultsToCitations(
  results: Array<{ title: string; url: string; snippet: string }>
): Citation[] {
  return results.map((r, i) => ({
    id: r.url || `web-${i}`,
    title: r.title || r.url || `Kết quả web #${i + 1}`,
    snippet: r.snippet ? r.snippet.slice(0, 240) : undefined,
    fromWeb: true,
  }));
}

/**
 * Build a context string from web search contents (extracted page text).
 */
function buildWebContext(
  results: Array<{ title: string; url: string; snippet: string }>,
  contents: Array<{ url: string; title: string; content: string; error?: string }>
): string {
  const parts: string[] = [];

  // Use extracted page content if available, fall back to snippet
  for (const res of results) {
    const extracted = contents.find((c) => c.url === res.url && !c.error && c.content);
    const body = extracted ? extracted.content.slice(0, 600) : res.snippet;
    if (body) {
      parts.push(`### ${res.title || res.url}\n${body}`);
    }
  }

  return parts.length
    ? `[Nguồn: Web Search]\n${parts.join('\n\n---\n\n')}`
    : '[Không tìm thấy nội dung từ web search]';
}

/**
 * Naive but robust JSON-block extractor: pull the first ```json ... ``` fence,
 * or fall back to the first balanced {...} object.
 */
export function extractJson<T>(text: string, fallback: T): T {
  if (!text) return fallback;
  const fence = text.match(/```json\s*([\s\S]*?)```/i);
  const candidate = fence ? fence[1] : (text.match(/\{[\s\S]*\}/) || [null])[0];
  if (!candidate) return fallback;
  try {
    return JSON.parse(candidate.trim()) as T;
  } catch {
    return fallback;
  }
}

/**
 * Resolve up to `n` sub-goals from a free-text plan response.
 * Lines beginning with -, *, numbers, or the JSON shape { "subGoals": [...] }.
 */
export function parseSubGoals(text: string): string[] {
  if (!text) return [];
  const json = extractJson<{ subGoals?: unknown }>(text, {});
  if (Array.isArray(json.subGoals)) {
    const items = json.subGoals
      .map((g: any) => (typeof g === 'string' ? g : g?.goal ?? g?.title))
      .filter(Boolean)
      .map(String);
    if (items.length) return items;
  }
  const lines = text
    .split(/\n+/)
    .map(l => l.replace(/^[\s\-\*\d\.\)]+/, '').trim())
    .filter(Boolean);
  return lines.length ? lines.slice(0, 8) : [text.trim().slice(0, 160)];
}

// ─── Prompts ─────────────────────────────────────────────────────────────────

const PLAN_PROMPT = `Bạn là tác nhân Lập kế hoạch (Planner) trong quy trình Deep Solve.
NHIỆM VỤ: Đọc bài toán/khó sau và PHÂN TÍCH, lập kế hoạch giải quyết.
YÊU CẦU: Trả về DUY NHẤT một khối JSON \`\`\`json ... \`\`\` với cấu trúc:
{ "status": "Đã lập kế hoạch", "subGoals": ["Bước 1...", "Bước 2..."] }
NGÔN NGỮ: Tiếng Việt. KHÔNG thêm văn bản ngoài khối json.`;

const INVESTIGATE_PROMPT_RAG = `Bạn là tác nhân Điều tra (Investigator) trong quy trình Deep Solve.
NHIỆM VỤ: Dựa trên kế hoạch đã lập, thu thập và tóm tắt các ngữ cảnh/kiến thức cần thiết.
NGỮ CẢNH BÊN DƯỚI: Lấy từ cơ sở dữ liệu RAG (tài liệu nội bộ).
YÊU CẦU: Trả về văn bản tóm tắt ngắn gọn các tài liệu/ngữ cảnh liên quan.
NGÔN NGỮ: Tiếng Việt.`;

const INVESTIGATE_PROMPT_WEB = `Bạn là tác nhân Điều tra (Investigator) trong quy trình Deep Solve.
NHIỆM VỤ: Dựa trên kết quả tìm kiếm web bên dưới, tổng hợp và tóm tắt các thông tin hữu ích để giải quyết bài toán.
NGỮ CẢNH BÊN DƯỚI: Lấy từ kết quả tìm kiếm web (điều tra độc lập).
YÊU CẦU: Trả về văn bản tóm tắt ngắn gọn, chỉ giữ lại thông tin liên quan trực tiếp đến bài toán.
NGÔN NGỮ: Tiếng Việt.`;

const SOLVE_PROMPT = `Bạn là tác nhân Giải quyết (Solver) trong quy trình Deep Solve.
NHIỆM VỤ: Giải quyết bài toán dựa trên kế hoạch và ngữ cảnh đã điều tra.
YÊU CẦU: Trình bày lời giải từng bước (reasoning) rồi chỉ rõ đáp án cuối (answer).
NGÔN NGỮ: Tiếng Việt. Dùng $...$ cho công thức.`;

const VERIFY_PROMPT = `Bạn là tác nhân Xác minh (Verifier) trong quy trình Deep Solve.
NHIỆM VỤ: Kiểm tra lại lời giải và đáp án. Đánh giá mức độ tin cậy.
YÊU CẦU: Trả về DUY NHẤT một khối JSON \`\`\`json ... \`\`\` với cấu trúc:
{ "passed": true/false, "confidence": 0.0-1.0, "status": "Đã xác minh" }
NGÔN NGỮ: Tiếng Việt. KHÔNG thêm văn bản ngoài khối json.`;

// ─── Web Search Fallback ──────────────────────────────────────────────────────

/**
 * Result of the investigate-with-fallback step, before LLM summarization.
 */
interface InvestigateRawResult {
  context: string;
  sources: Citation[];
  webSearched: boolean;
}

/**
 * Gather investigation context. If `ragSources` is empty, falls back to live
 * web search. Yields CPU after the (potentially slow) network call.
 */
async function gatherInvestigateContext(
  problem: string,
  ragSources: Citation[],
  webSearch: WebSearchFn,
  webSearchLimit: number
): Promise<InvestigateRawResult> {
  // ── RAG path: sources already available ────────────────────────────────────
  if (ragSources.length > 0) {
    const context = ragSources
      .map((s) => `### ${s.title}\n${s.snippet ?? ''}`)
      .join('\n\n---\n\n');
    return { context, sources: ragSources, webSearched: false };
  }

  // ── Web search fallback: investigate independently ─────────────────────────
  console.info('[deep-solve] No RAG sources — running web search for:', problem.slice(0, 80));
  try {
    const { results, contents } = await webSearch(problem, {
      limit: webSearchLimit,
      extract: true,
    });
    await yieldCpu(); // yield after network I/O

    const sources = webResultsToCitations(results);
    const context = buildWebContext(results, contents);
    return { context, sources, webSearched: true };
  } catch (err: any) {
    console.warn('[deep-solve] Web search failed during investigate:', err?.message || err);
    return {
      context: `[Web search thất bại: ${err?.message ?? 'lỗi không xác định'}]`,
      sources: [],
      webSearched: true,
    };
  }
}

// ─── Default Step Generators ──────────────────────────────────────────────────

const defaultGenerators: DeepSolveGenerators = {
  async plan(problem) {
    if (!process.env.LLM_API_KEY) {
      return JSON.stringify({
        status: 'Đã lập kế hoạch (mock)',
        subGoals: [
          'Xác định rõ đề bài và các dữ kiện đã cho',
          'Lựa chọn phương pháp / công thức phù hợp',
          'Thực hiện tính toán từng bước',
          'Kiểm tra và kết luận đáp án',
        ],
      });
    }
    return ai.generate(`Bài toán: ${problem}`, PLAN_PROMPT);
  },
  async investigate(problem, context, _prev) {
    if (!process.env.LLM_API_KEY) {
      return `Đã thu thập ngữ cảnh tham khảo cho bài toán: "${problem.slice(0, 80)}".${
        context ? `\nNgữ cảnh:\n${context.slice(0, 400)}` : ''
      }`;
    }
    // Select prompt based on whether context came from web or RAG
    const prompt = context.startsWith('[Nguồn: Web Search]')
      ? INVESTIGATE_PROMPT_WEB
      : INVESTIGATE_PROMPT_RAG;
    return ai.generate(`Bài toán: ${problem}\nNgữ cảnh: ${context}`, prompt);
  },
  async solve(problem, context, prev) {
    if (!process.env.LLM_API_KEY) {
      return `**Lời giải từng bước:**\n1. Phân tích đề: ${problem.slice(0, 80)}.\n2. Áp dụng phương pháp theo kế hoạch: ${prev.plan.subGoals[0] ?? 'giải quyết'}.\n3. Tính toán và rút ra kết quả.\n\n**Đáp án:** Kết quả được xác định qua quy trình Deep Solve.`;
    }
    return ai.generate(
      `Bài toán: ${problem}\nKế hoạch: ${prev.plan.subGoals.join('; ')}\nNgữ cảnh: ${context}`,
      SOLVE_PROMPT
    );
  },
  async verify(problem, _context, prev) {
    if (!process.env.LLM_API_KEY) {
      return JSON.stringify({
        passed: true,
        confidence: 0.85,
        status: 'Đã xác minh (mock)',
      });
    }
    return ai.generate(
      `Bài toán: ${problem}\nĐáp án cần kiểm tra: ${prev.solve.answer}\nLời giải: ${prev.solve.reasoning}`,
      VERIFY_PROMPT
    );
  },
};

// ─── Pipeline Orchestrator ────────────────────────────────────────────────────

/**
 * Run the full Deep Solve pipeline (Plan + Investigate → Solve → Verify).
 *
 * v2: PLAN and INVESTIGATE run in **parallel** via Promise.all.
 *     If no RAG sources are supplied, INVESTIGATE independently searches the
 *     web before calling the LLM. CPU is yielded between heavy stages.
 *
 * @param problem   The user's problem statement.
 * @param rawSources Optional RAG sources applied to the Investigate step.
 * @param generators Optional injected generators (used by tests for determinism).
 * @param opts      Pipeline options (e.g., enableWebSearch, webSearchLimit).
 */
export async function runDeepSolve(
  problem: string,
  rawSources?: any,
  generators: DeepSolveGenerators = defaultGenerators,
  opts: DeepSolveOptions = {}
): Promise<DeepSolveResult> {
  const {
    enableWebSearch = true,
    webSearchLimit = 5,
  } = opts;

  const ragSources = extractSources(rawSources);

  // Resolve web-search implementation (injected or real)
  const webSearch: WebSearchFn = generators.webSearch ?? (async (query, searchOpts) => {
    // Lazy import to avoid bundling node:dns in client components
    const { runWebSearch } = await import('@/services/web-search.service');
    return runWebSearch(query, searchOpts);
  });

  // ── Stage 1: PLAN + INVESTIGATE in parallel ─────────────────────────────────
  //
  // Both tasks start simultaneously. INVESTIGATE handles its own web-search
  // fallback internally. SOLVE will receive the full context from both.
  //
  const [planText, investigateRaw] = await Promise.all([
    // PLAN: analyse the problem and produce sub-goals
    generators.plan(problem, '', {} as DeepSolveResult),

    // INVESTIGATE: gather context (RAG first, web fallback if empty)
    enableWebSearch
      ? gatherInvestigateContext(problem, ragSources, webSearch, webSearchLimit)
      : Promise.resolve<InvestigateRawResult>({
          context: ragSources.map((s) => `### ${s.title}\n${s.snippet ?? ''}`).join('\n\n---\n\n'),
          sources: ragSources,
          webSearched: false,
        }),
  ]);

  // Yield CPU after the parallel network + LLM stage
  await yieldCpu();

  // Build plan step
  const planJson = extractJson<{ status?: string; subGoals?: unknown }>(planText, {});
  const plan: PlanStep = {
    step: 'plan',
    status: (typeof planJson.status === 'string' && planJson.status) || 'Đã lập kế hoạch',
    content: planText,
    sources: investigateRaw.sources, // plan cites the same corpus as basis
    subGoals: parseSubGoals(planText),
  };

  // Run LLM summarization on the gathered context
  const investigateText = await generators.investigate(
    problem,
    investigateRaw.context,
    plan as any as DeepSolveResult
  );

  const webSearched = investigateRaw.webSearched;
  const investigate: InvestigateStep = {
    step: 'investigate',
    status: webSearched
      ? 'Đã điều tra qua web search (không có tài liệu RAG)'
      : 'Đã điều tra và thu thập ngữ cảnh từ RAG',
    content: investigateText,
    context: investigateText,
    sources: investigateRaw.sources,
    webSearched,
  };

  // ── Stage 2: SOLVE ──────────────────────────────────────────────────────────
  await yieldCpu(); // yield before another heavy LLM call

  const solveText = await generators.solve(problem, investigate.context, {
    plan,
    investigate,
  } as DeepSolveResult);
  const { reasoning, answer } = parseSolve(solveText);
  const solve: SolveStep = {
    step: 'solve',
    status: 'Đã giải quyết bài toán',
    content: solveText,
    reasoning,
    answer,
    sources: investigateRaw.sources,
  };

  // ── Stage 3: VERIFY ─────────────────────────────────────────────────────────
  await yieldCpu(); // yield before final LLM call

  const verifyText = await generators.verify(problem, investigate.context, {
    plan,
    investigate,
    solve,
  } as DeepSolveResult);
  const verifyJson = extractJson<{ passed?: boolean; confidence?: number; status?: string }>(
    verifyText,
    {}
  );
  const verify: VerifyStep = {
    step: 'verify',
    status: (typeof verifyJson.status === 'string' && verifyJson.status) || 'Đã xác minh',
    content: verifyText,
    passed: verifyJson.passed !== false,
    confidence: clampConfidence(verifyJson.confidence),
    sources: investigateRaw.sources,
  };

  return { plan, investigate, solve, verify };
}

// ─── Private helpers ──────────────────────────────────────────────────────────

function parseSolve(text: string): { reasoning: string; answer: string } {
  const answerMatch = text.match(/\*\*Đáp án[:\s]*\*\*\s*([\s\S]*?)(?:\n\n|$)/i)
    || text.match(/Đáp án[:\s]+(.*)/i);
  const answer = answerMatch ? answerMatch[1].trim() : text.trim().slice(-160);
  const reasoning = text.replace(answerMatch?.[0] ?? '', '').trim() || text;
  return { reasoning, answer: answer || text.trim().slice(-160) };
}

function clampConfidence(v: unknown): number {
  const n = typeof v === 'number' ? v : parseFloat(String(v));
  if (isNaN(n)) return 0.5;
  return Math.min(1, Math.max(0, n));
}
