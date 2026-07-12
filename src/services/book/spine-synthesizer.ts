import { ai } from '../../lib/ai/ai-adapter';
import { Spine, Chapter, ConceptGraph, ConceptNode, ConceptEdge, ContentType, BookProposal } from '../../types/book.types';
import { randomUUID } from 'crypto';

export class SpineSynthesizer {
  async synthesize(bookId: string, proposal: BookProposal, language = 'vi'): Promise<Spine> {
    const systemPrompt = `You are the Spine Synthesizer of AILearn's BookEngine.
Your task is to design BOTH a concept graph (nodes and dependencies) and a chapter spine of chapters that cover those concepts.

Your output must be a single JSON object (no markdown formatting, no prose outside) structured exactly like:
{
  "concept_graph": {
    "nodes": [
      {
        "id": "slug_concept_1",
        "label": "Short Human Readable Concept Name",
        "description": "1 sentence description",
        "weight": 1.0
      }
    ],
    "edges": [
      {
        "src": "slug_concept_1",
        "dst": "slug_concept_2",
        "relation": "depends_on",
        "rationale": "Why concept 2 depends on concept 1"
      }
    ]
  },
  "chapters": [
    {
      "title": "Chapter Title",
      "learning_objectives": ["Objective 1", "Objective 2"],
      "content_type": "theory", // 'theory' | 'derivation' | 'history' | 'practice' | 'concept'
      "prerequisites": [], // Titles of chapters that should be read first
      "covers": ["slug_concept_1"], // concept ids covered primarily by this chapter
      "summary": "1-3 sentences summary of the chapter"
    }
  ]
}

Guidelines:
- Design between 3 to ${proposal.estimated_chapters || 6} chapters.
- Ensure all concepts in 'concept_graph.nodes' are covered by at least one chapter in 'chapters'.
- Keep Jaccard similarity low between chapters to avoid duplicate content.
- Use the target language specified: ${language}. If the language is Vietnamese ('vi' or 'vn'), respond in Vietnamese.`;

    const userPrompt = `Book Proposal:
Title: ${proposal.title}
Description: ${proposal.description}
Scope: ${proposal.scope}
Target Level: ${proposal.target_level}
Estimated Chapters: ${proposal.estimated_chapters}

Design the Spine and Concept Graph now. Respond with the JSON object only.`;

    const response = await ai.generate(userPrompt, systemPrompt);
    let jsonStr = response.trim();
    const fenceMatch = jsonStr.match(/```json\s*([\s\S]*?)```/i);
    if (fenceMatch) {
      jsonStr = fenceMatch[1];
    } else {
      const braceMatch = jsonStr.match(/\{[\s\S]*\}/);
      if (braceMatch) jsonStr = braceMatch[0];
    }

    let payload: any = {};
    try {
      payload = JSON.parse(jsonStr);
    } catch (e) {
      console.error('Failed to parse spine synthesis JSON:', response, e);
    }

    // Coerce Concept Graph
    const nodes: ConceptNode[] = [];
    const seenNodeIds = new Set<string>();
    const rawNodes = payload.concept_graph?.nodes || [];
    for (const item of Array.isArray(rawNodes) ? rawNodes : []) {
      const label = String(item.label || '').trim();
      if (!label) continue;
      const id = String(item.id || slugify(label)).trim();
      if (!id || seenNodeIds.has(id)) continue;
      seenNodeIds.add(id);
      nodes.push({
        id,
        label,
        description: item.description || '',
        weight: Number(item.weight) || 1.0,
        chapter_id: '', // filled later
      });
    }

    const edges: ConceptEdge[] = [];
    const rawEdges = payload.concept_graph?.edges || [];
    for (const item of Array.isArray(rawEdges) ? rawEdges : []) {
      const src = String(item.src || '').trim();
      const dst = String(item.dst || '').trim();
      if (!src || !dst || src === dst) continue;
      if (!seenNodeIds.has(src) || !seenNodeIds.has(dst)) continue;
      edges.push({
        src,
        dst,
        relation: item.relation || 'depends_on',
        rationale: item.rationale || '',
      });
    }

    let conceptGraph = { nodes, edges };

    // Coerce Chapters
    const chapters: Chapter[] = [];
    const rawChapters = payload.chapters || [];
    let idx = 0;
    for (const item of Array.isArray(rawChapters) ? rawChapters : []) {
      const title = String(item.title || '').trim();
      if (!title) continue;
      const chId = 'ch_' + randomUUID().replace(/-/g, '').slice(0, 10);

      const covers = Array.isArray(item.covers)
        ? item.covers.map((c: any) => String(c).trim()).filter((c: string) => seenNodeIds.has(c))
        : [];

      // Link node back to chapter
      for (const cid of covers) {
        const node = nodes.find((n) => n.id === cid);
        if (node) node.chapter_id = chId;
      }

      chapters.push({
        id: chId,
        title,
        learning_objectives: Array.isArray(item.learning_objectives) ? item.learning_objectives : [],
        content_type: (item.content_type || 'theory') as ContentType,
        source_anchors: [],
        prerequisites: Array.isArray(item.prerequisites) ? item.prerequisites : [],
        page_ids: [],
        summary: item.summary || '',
        order: idx++,
      });
    }

    // Guarantee at least one chapter
    if (chapters.length === 0) {
      const chId = 'ch_default';
      chapters.push({
        id: chId,
        title: `Tổng quan về ${proposal.title}`,
        learning_objectives: ['Hiểu tổng quan nội dung sách'],
        content_type: ContentType.THEORY,
        source_anchors: [],
        prerequisites: [],
        page_ids: [],
        summary: proposal.description,
        order: 0,
      });
    }

    // Cycle removal
    conceptGraph = removeCycles(conceptGraph);
    
    // Sort chapters topologically by dependencies
    const sortedChapters = topologicalSort(chapters, conceptGraph);

    // Map the concept graph to chapter nodes for simplified client-side Overview graph
    const chapterGraph = buildChapterGraph(sortedChapters, conceptGraph, proposal.title);

    return {
      book_id: bookId,
      chapters: sortedChapters,
      version: 1,
      updated_at: Date.now(),
      concept_graph: chapterGraph,
    };
  }
}

function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/(^_+|_+$)/g, '')
    .slice(0, 48);
}

function removeCycles(graph: ConceptGraph): ConceptGraph {
  const edges = [...graph.edges];
  const nodeIds = new Set(graph.nodes.map((n) => n.id));

  const findCycle = (activeEdges: ConceptEdge[]): string[] | null => {
    const adj: Record<string, string[]> = {};
    for (const e of activeEdges) {
      if (!adj[e.src]) adj[e.src] = [];
      adj[e.src].push(e.dst);
    }

    const color: Record<string, number> = {}; // 0: white, 1: gray, 2: black
    const stack: string[] = [];

    const dfs = (node: string): string[] | null => {
      color[node] = 1;
      stack.push(node);
      for (const nxt of adj[node] || []) {
        if (color[nxt] === 1) {
          const idx = stack.indexOf(nxt);
          return [...stack.slice(idx), nxt];
        }
        if (!color[nxt]) {
          const cyc = dfs(nxt);
          if (cyc) return cyc;
        }
      }
      stack.pop();
      color[node] = 2;
      return null;
    };

    for (const n of nodeIds) {
      if (!color[n]) {
        const cyc = dfs(n);
        if (cyc) return cyc;
      }
    }
    return null;
  };

  let safety = 0;
  while (safety < 20) {
    const cycle = findCycle(edges);
    if (!cycle) break;

    // Remove weakest edge in cycle
    let weakestEdge: ConceptEdge | null = null;
    for (let i = 0; i < cycle.length - 1; i++) {
      const src = cycle[i];
      const dst = cycle[i + 1];
      const edge = edges.find((e) => e.src === src && e.dst === dst);
      if (edge) {
        if (!weakestEdge || (edge.rationale?.length || 0) < (weakestEdge.rationale?.length || 0)) {
          weakestEdge = edge;
        }
      }
    }

    if (weakestEdge) {
      const idx = edges.indexOf(weakestEdge);
      if (idx !== -1) edges.splice(idx, 1);
    }
    safety++;
  }

  return { nodes: graph.nodes, edges };
}

function topologicalSort(chapters: Chapter[], graph: ConceptGraph): Chapter[] {
  const n = chapters.length;
  const chapterOf: Record<string, number> = {};
  chapters.forEach((ch, idx) => {
    // Map covers to chapter index
    const covers = (ch as any).covers || [];
    covers.forEach((cid: string) => {
      if (chapterOf[cid] === undefined) {
        chapterOf[cid] = idx;
      }
    });
  });

  const adj: Record<number, Set<number>> = {};
  const indeg: Record<number, number> = {};
  for (let i = 0; i < n; i++) {
    indeg[i] = 0;
    adj[i] = new Set();
  }

  graph.edges.forEach((edge) => {
    const srcIdx = chapterOf[edge.src];
    const dstIdx = chapterOf[edge.dst];
    if (srcIdx !== undefined && dstIdx !== undefined && srcIdx !== dstIdx) {
      if (!adj[srcIdx].has(dstIdx)) {
        adj[srcIdx].add(dstIdx);
        indeg[dstIdx]++;
      }
    }
  });

  const ready: number[] = [];
  for (let i = 0; i < n; i++) {
    if (indeg[i] === 0) ready.push(i);
  }
  ready.sort((a, b) => a - b);

  const ordered: number[] = [];
  while (ready.length > 0) {
    const i = ready.shift()!;
    ordered.push(i);
    adj[i].forEach((j) => {
      indeg[j]--;
      if (indeg[j] === 0) {
        ready.push(j);
        ready.sort((a, b) => a - b);
      }
    });
  }

  if (ordered.length !== n) {
    return chapters; // fallback to original order on cycle
  }

  return ordered.map((i) => {
    const ch = chapters[i];
    ch.order = ordered.indexOf(i);
    return ch;
  });
}

function buildChapterGraph(chapters: Chapter[], rawGraph: ConceptGraph, bookTitle: string): ConceptGraph {
  const nodes: ConceptNode[] = [];
  const conceptToSlug: Record<string, string> = {};
  const titleToSlug: Record<string, string> = {};

  chapters.forEach((ch, idx) => {
    const slug = slugify(ch.title) || `ch_${idx}`;
    conceptToSlug[ch.id] = slug;
    titleToSlug[ch.title.toLowerCase()] = slug;

    const covers = (ch as any).covers || [];
    covers.forEach((cid: string) => {
      conceptToSlug[cid] = slug;
    });

    nodes.push({
      id: slug,
      label: ch.title,
      description: ch.summary,
      weight: 1.0,
      chapter_id: ch.id,
    });
  });

  const edges: ConceptEdge[] = [];
  const seenEdges = new Set<string>();

  rawGraph.edges.forEach((edge) => {
    const srcSlug = conceptToSlug[edge.src];
    const dstSlug = conceptToSlug[edge.dst];
    if (srcSlug && dstSlug && srcSlug !== dstSlug) {
      const key = `${srcSlug}->${dstSlug}`;
      if (!seenEdges.has(key)) {
        seenEdges.add(key);
        edges.push({ src: srcSlug, dst: dstSlug, relation: 'depends_on', rationale: edge.rationale });
      }
    }
  });

  // Connect roots to a virtual book root if there's multiple roots
  const incoming = new Set(edges.map((e) => e.dst));
  const roots = nodes.filter((n) => !incoming.has(n.id));
  if (roots.length > 1 && bookTitle) {
    const rootSlug = slugify(bookTitle) || 'book_root';
    nodes.unshift({
      id: rootSlug,
      label: bookTitle,
      description: 'Chủ đề chính',
      weight: 1.0,
      chapter_id: '',
    });
    roots.forEach((r) => {
      edges.push({ src: rootSlug, dst: r.id, relation: 'related' });
    });
  }

  return { nodes, edges };
}

export const spineSynthesizer = new SpineSynthesizer();
