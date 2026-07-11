/**
 * Web Search Service — server-only.
 *
 * Free-first strategy (cost saving):
 *   - Search:    DuckDuckGo via `duck-duck-scrape` (no API key)
 *   - Extract:   Jina Reader (https://r.jina.ai/<url>, no API key)
 *
 * Opt-in paid fallback: if TAVILY_API_KEY is set, use Tavily for both search
 * and extract (reuses skills/tavily conventions).
 *
 * SECURITY: all fetched URLs pass through isSafeUrl() (SSRF guard ported from
 * Hermess tools/url_safety.py) BEFORE any network request. This module imports
 * node:dns and must NEVER be imported by a client component.
 */

import dns from 'node:dns/promises';
import { isIP } from 'node:net';

// ─── Types ────────────────────────────────────────────────────────────────────

export interface SearchResult {
  title: string;
  url: string;
  snippet: string;
}

export interface ExtractedContent {
  url: string;
  title: string;
  content: string;
  error?: string;
}

export interface WebSearchOutput {
  results: SearchResult[];
  contents: ExtractedContent[];
}

// ─── SSRF guard (ported from Hermess tools/url_safety.py) ──────────────────────

const BLOCKED_HOSTNAMES = new Set([
  'metadata.google.internal',
  'metadata.goog',
]);

const ALWAYS_BLOCKED_IPS: string[] = [
  '169.254.169.254', // AWS/GCP/Azure/DO/Oracle metadata
  '169.254.170.2',   // AWS ECS task metadata
  '169.254.169.253', // Azure IMDS wire server
  '100.100.100.200', // Alibaba Cloud metadata
];

const TRUSTED_PRIVATE_IP_HOSTS = new Set([
  'multimedia.nt.qq.com.cn',
]);

/**
 * Return true when the URL target is NOT a private/internal address.
 * Resolves the hostname and checks every resolved IP. Fails closed.
 */
export async function isSafeUrl(url: string): Promise<boolean> {
  try {
    let parsed: URL;
    try {
      parsed = new URL(url);
    } catch {
      return false;
    }

    const hostname = (parsed.hostname || '').trim().toLowerCase().replace(/\.$/, '');
    const scheme = (parsed.protocol || '').toLowerCase().replace(':', '');
    if (!hostname) return false;
    if (scheme !== 'http' && scheme !== 'https') return false;

    // Block known internal hostnames ALWAYS.
    if (BLOCKED_HOSTNAMES.has(hostname)) return false;

    // If the host is already a literal IP, check it directly.
    if (isIP(hostname)) {
      return isSafeIp(hostname, scheme === 'https' && TRUSTED_PRIVATE_IP_HOSTS.has(hostname), hostname);
    }

    let addrInfo: { address: string }[];
    try {
      addrInfo = await dns.lookup(hostname, { all: true });
    } catch {
      // DNS resolution failed — fail closed.
      return false;
    }

    const allowPrivateHost = scheme === 'https' && TRUSTED_PRIVATE_IP_HOSTS.has(hostname);

    for (const { address } of addrInfo) {
      if (!isSafeIp(address, allowPrivateHost, hostname)) return false;
    }
    return true;
  } catch {
    return false;
  }
}

function isSafeIp(ip: string, allowPrivateHost = false, hostname = ''): boolean {
  // Always block cloud metadata IPs regardless of any toggle.
  if (ALWAYS_BLOCKED_IPS.includes(ip)) return false;

  // Always block link-local range (covers most cloud metadata endpoints).
  if (isPrivateOrSpecial(ip, isIP(ip) === 4)) return false;

  // Trusted host exception: explicitly allow a known host that legitimately
  // resolves to private/benchmark space (e.g. QQ media behind local proxy).
  if (allowPrivateHost && TRUSTED_PRIVATE_IP_HOSTS.has(hostname)) {
    return true;
  }

  return true;
}

/**
 * Detect private / loopback / link-local / CGNAT / reserved ranges.
 * ip: string, isV4: true for IPv4. Returns true if the address should be blocked.
 */
function isPrivateOrSpecial(ip: string, isV4: boolean): boolean {
  if (isV4) {
    const parts = ip.split('.').map(Number);
    if (parts.length !== 4 || parts.some((p) => Number.isNaN(p))) return true;
    const [a, b] = parts;

    // 10.0.0.0/8
    if (a === 10) return true;
    // 172.16.0.0/12
    if (a === 172 && b >= 16 && b <= 31) return true;
    // 192.168.0.0/16
    if (a === 192 && b === 168) return true;
    // 127.0.0.0/8 loopback
    if (a === 127) return true;
    // 169.254.0.0/16 link-local (covers cloud metadata)
    if (a === 169 && b === 254) return true;
    // 100.64.0.0/10 CGNAT (RFC 6598)
    if (a === 100 && b >= 64 && b <= 127) return true;
    // 0.0.0.0/8
    if (a === 0) return true;
    // 192.0.0.0/24, 192.0.2.0/24, 198.18.0.0/15, 198.51.100.0/24, 203.0.113.0/24 reserved
    if (a === 192 && (b === 0 || b === 0o2)) return true;
    if (a === 198 && (b === 0o22 || b === 0o51 || b === 0o73)) return true;
    if (a === 203 && b === 0) return true;
    // 224.0.0.0/4 multicast, 240.0.0.0/4 reserved, 255.255.255.255
    if (a >= 224) return true;
    return false;
  }

  // IPv6
  const lower = ip.toLowerCase();
  if (lower === '::1') return true;                       // loopback
  if (lower.startsWith('fe80')) return true;              // link-local
  if (lower.startsWith('fc') || lower.startsWith('fd')) return true; // ULA
  if (lower.startsWith('::ffff:')) {
    // IPv4-mapped IPv6 — extract and re-check as IPv4.
    const v4 = lower.replace('::ffff:', '');
    return isPrivateOrSpecial(v4, true);
  }
  if (lower === 'fd00:ec2::254') return true;             // AWS metadata v6
  return false;
}

// ─── Search ───────────────────────────────────────────────────────────────────

/**
 * Search the web. Uses Tavily when TAVILY_API_KEY is present, otherwise DuckDuckGo.
 */
export async function searchWeb(query: string, limit = 5): Promise<SearchResult[]> {
  const tavilyKey = process.env.TAVILY_API_KEY?.trim();
  if (tavilyKey) {
    try {
      return await searchTavily(query, limit, tavilyKey);
    } catch (err) {
      console.error('[web-search] Tavily search failed, falling back to DuckDuckGo:', err);
    }
  }
  return searchDuckDuckGo(query, limit);
}

async function searchDuckDuckGo(query: string, limit: number): Promise<SearchResult[]> {
  try {
    const mod = await import('duck-duck-scrape');
    const ddg: any = mod.default ?? mod;
    const raw = await ddg.text(query, { maxResults: limit });
    const items = Array.isArray(raw) ? raw : (raw?.results ?? []);
    return items.slice(0, limit).map((r: any) => ({
      title: String(r.title || ''),
      url: String(r.url || r.href || ''),
      snippet: String(r.description || r.body || ''),
    })).filter((r: SearchResult) => r.url);
  } catch (err: any) {
    // DuckDuckGo may rate-limit or block — fail soft so chat continues.
    console.warn('[web-search] DuckDuckGo search failed:', err?.message || err);
    return [];
  }
}

async function searchTavily(query: string, limit: number, apiKey: string): Promise<SearchResult[]> {
  const res = await fetch('https://api.tavily.com/search', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      api_key: apiKey,
      query,
      max_results: Math.min(limit, 20),
      include_raw_content: false,
      include_images: false,
    }),
  });
  if (!res.ok) throw new Error(`Tavily ${res.status}`);
  const data = await res.json();
  return (data.results || []).slice(0, limit).map((r: any) => ({
    title: String(r.title || ''),
    url: String(r.url || ''),
    snippet: String(r.content || ''),
  })).filter((r: SearchResult) => r.url);
}

// ─── Extract ──────────────────────────────────────────────────────────────────

/**
 * Extract readable content from a single URL. SSRF-guarded.
 * Uses Tavily when key present, otherwise Jina Reader (free).
 */
export async function extractContent(
  url: string,
  maxChars = 4000
): Promise<ExtractedContent> {
  if (!(await isSafeUrl(url))) {
    return { url, title: '', content: '', error: 'Blocked: private or internal URL' };
  }

  const tavilyKey = process.env.TAVILY_API_KEY?.trim();
  try {
    let content: string;
    let title = '';

    if (tavilyKey) {
      const r = await extractTavily(url, tavilyKey);
      content = r.content;
      title = r.title;
    } else {
      const r = await extractJina(url);
      content = r.content;
      title = r.title;
    }

    if (!content) {
      return { url, title, content: '', error: 'Content was inaccessible or not found' };
    }

    const trimmed = content.length > maxChars ? content.slice(0, maxChars) + '\n\n[... nội dung được cắt ngắn để tiết kiệm token ...]' : content;
    return { url, title, content: trimmed };
  } catch (err: any) {
    return { url, title: '', content: '', error: err?.message || 'Extraction failed' };
  }
}

async function extractJina(url: string): Promise<{ title: string; content: string }> {
  const res = await fetch('https://r.jina.ai/' + encodeURIComponent(url), {
    headers: { 'Accept': 'text/markdown' },
    signal: AbortSignal.timeout(30000),
  });
  if (!res.ok) throw new Error(`Jina ${res.status}`);
  const text = await res.text();
  return { title: '', content: text };
}

async function extractTavily(url: string, apiKey: string): Promise<{ title: string; content: string }> {
  const res = await fetch('https://api.tavily.com/extract', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ api_key: apiKey, urls: [url], include_images: false }),
  });
  if (!res.ok) throw new Error(`Tavily extract ${res.status}`);
  const data = await res.json();
  const result = (data.results || [])[0] || {};
  const content = result.raw_content || result.content || '';
  return { title: result.title || '', content };
}

// ─── Orchestration ──────────────────────────────────────────────────────────────

const MAX_EXTRACT = 3;

/**
 * Run a full web search: search -> extract top URLs in parallel.
 */
export async function runWebSearch(
  query: string,
  opts: { limit?: number; extract?: boolean } = {}
): Promise<WebSearchOutput> {
  const limit = Math.min(Math.max(opts.limit ?? 5, 1), 10);
  const doExtract = opts.extract !== false;

  const results = await searchWeb(query, limit);

  let contents: ExtractedContent[] = [];
  if (doExtract && results.length > 0) {
    const urls = results.slice(0, MAX_EXTRACT).map((r) => r.url);
    contents = await Promise.all(urls.map((u) => extractContent(u)));
  }

  return { results, contents };
}

/**
 * Extract content from a list of explicit URLs (no search step).
 */
export async function extractUrls(urls: string[]): Promise<ExtractedContent[]> {
  const safe = urls.filter((u) => typeof u === 'string' && u.trim());
  return Promise.all(safe.slice(0, MAX_EXTRACT).map((u) => extractContent(u)));
}
