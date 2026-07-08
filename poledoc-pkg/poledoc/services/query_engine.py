import logging
import re
import json
from typing import List, Dict, Any, Optional, Tuple, AsyncGenerator, Set
from sqlalchemy.orm import Session, joinedload
from sqlalchemy import or_, func, text
import asyncio

from poledoc.models import Node, Edge, DocumentChunk, Document, WikiPage, DocumentStructure
from poledoc.services.llm import llm_service
from poledoc.services.graph_service import graph_service

logger = logging.getLogger("poledoc.query_engine")

MAX_OUTLINE_MATCHES = 5


class QueryEngine:
    def exact_match_search(
        self,
        project_id: int,
        pattern: str,
        session: Session,
        exact_phrase: bool = False,
        use_regex: bool = False,
        top_k: int = 20,
    ) -> List[Dict[str, Any]]:
        documents = session.query(Document).filter(
            Document.project_id == project_id,
        ).all()
        doc_id_to_name = {d.id: d.name for d in documents}

        chunks = session.query(DocumentChunk).join(Document).filter(
            Document.project_id == project_id,
        )

        if use_regex:
            results = []
            for chunk in chunks:
                match = re.search(pattern, chunk.content, re.IGNORECASE)
                if match:
                    start = max(0, match.start() - 100)
                    end = min(len(chunk.content), match.end() + 100)
                    context = chunk.content[start:end]
                    results.append({
                        "chunk_id": chunk.id,
                        "document_id": chunk.document_id,
                        "document_name": doc_id_to_name.get(chunk.document_id, ""),
                        "page": chunk.page_number,
                        "context": context,
                        "match_text": match.group(),
                    })
                    if len(results) >= top_k:
                        break
            return results

        if exact_phrase:
            pattern_clause = DocumentChunk.content.ilike(f"%{pattern}%")
        else:
            terms = pattern.split()
            pattern_clause = or_(*[
                DocumentChunk.content.ilike(f"%{term}%") for term in terms
            ])

        chunks = chunks.filter(pattern_clause).limit(top_k).all()

        results = []
        for chunk in chunks:
            results.append({
                "chunk_id": chunk.id,
                "document_id": chunk.document_id,
                "document_name": doc_id_to_name.get(chunk.document_id, ""),
                "page": chunk.page_number,
                "content": chunk.content[:500],
            })
        return results

    def _keyword_search(
        self,
        project_id: int,
        query: str,
        session: Session,
        top_k: int = 20,
        document_ids: Optional[List[int]] = None,
    ) -> List[Dict[str, Any]]:
        query_terms = re.sub(r'[^\w\s]', ' ', query).strip().lower()
        words = [w for w in query_terms.split() if len(w) > 2]

        base = session.query(DocumentChunk).join(Document).filter(
            Document.project_id == project_id,
        )

        if document_ids:
            base = base.filter(DocumentChunk.document_id.in_(document_ids))

        if not words:
            chunks = base.order_by(DocumentChunk.id).limit(top_k).all()
        else:
            rank = sum(
                DocumentChunk.content.ilike(f"%{w}%").cast(__import__('sqlalchemy').Integer)
                for w in words
            )
            chunks = (
                base.filter(
                    or_(*[DocumentChunk.content.ilike(f"%{w}%") for w in words])
                )
                .order_by(rank.desc())
                .limit(top_k)
                .all()
            )

        return [
            {
                "id": c.id,
                "document_id": c.document_id,
                "content": c.content,
                "page_number": c.page_number,
                "score": 1.0,
            }
            for c in chunks
        ]

    async def _graph_based_retrieval(
        self,
        project_id: int,
        query: str,
        session: Session,
        top_k: int = 20,
        document_ids: Optional[List[int]] = None,
    ) -> List[Dict[str, Any]]:
        entities = await self._extract_query_entities(query)
        if not entities:
            return []

        matched_nodes: List[Node] = []
        for ent in entities:
            nodes = (
                session.query(Node)
                .filter(
                    Node.project_id == project_id,
                    Node.name.ilike(f"%{ent}%"),
                )
                .all()
            )
            matched_nodes.extend(nodes)

        if not matched_nodes:
            return []

        seen_ids: Set[int] = set()
        unique_nodes: List[Node] = []
        for n in matched_nodes:
            if n.id not in seen_ids:
                seen_ids.add(n.id)
                unique_nodes.append(n)

        node_ids = [n.id for n in unique_nodes]

        related_edges = (
            session.query(Edge)
            .filter(
                Edge.project_id == project_id,
                or_(Edge.source_node_id.in_(node_ids), Edge.target_node_id.in_(node_ids)),
            )
            .limit(50)
            .all()
        )

        related_chunk_ids: Set[int] = set()
        for n in unique_nodes:
            if n.source_chunk_id:
                related_chunk_ids.add(n.source_chunk_id)
        for e in related_edges:
            if e.source_chunk_id:
                related_chunk_ids.add(e.source_chunk_id)

        if not related_chunk_ids:
            return []

        chunks = (
            session.query(DocumentChunk)
            .filter(DocumentChunk.id.in_(related_chunk_ids))
            .limit(top_k)
            .all()
        )

        return [
            {
                "id": c.id,
                "document_id": c.document_id,
                "content": c.content,
                "page_number": c.page_number,
                "score": 2.0,
            }
            for c in chunks
        ]

    async def _multi_pass_routing(
        self,
        project_id: int,
        query: str,
        outlines: List[Dict[str, Any]],
        session: Session,
        pass1_ids: List[int],
    ) -> List[int]:
        prompt = (
            "Given this user query and a set of document section outlines, "
            "determine which sections are most relevant.\n\n"
            f"Query: {query}\n\nOutlines:\n"
        )
        for o in outlines[:50]:
            prompt += f"- [{o['id']}] {'  ' * (o.get('level', 1) - 1)}{o['title']}\n"

        prompt += "\nReturn a JSON object: {\"section_ids\": [list of relevant IDs]}"
        schema = {
            "type": "object",
            "properties": {
                "section_ids": {"type": "array", "items": {"type": "integer"}},
            },
            "required": ["section_ids"],
        }

        try:
            result = await llm_service.generate_structured_output(prompt, schema)
            return result.get("section_ids", [])
        except Exception as e:
            logger.warning(f"Multi-pass routing failed: {e}")
            return pass1_ids[:5]

    def _validate_citations(
        self,
        answer: str,
        retrieved_chunks: List[Dict[str, Any]],
    ) -> Tuple[str, List[str]]:
        citations: List[str] = []
        pattern = r'\[(?:[Cc]hunk:?\s*)?(\d+)\]'
        matches = re.findall(pattern, answer)
        valid_ids = {str(c["id"]) for c in retrieved_chunks}

        for m in matches:
            if m in valid_ids and m not in citations:
                citations.append(m)

        return answer, citations

    def _find_paths_between_entities(
        self,
        project_id: int,
        matched_nodes: List[Node],
        session: Session,
        max_depth: int = 3,
    ) -> Dict[str, Any]:
        if len(matched_nodes) < 2:
            return {"paths": []}

        all_paths = []
        for i in range(len(matched_nodes)):
            for j in range(i + 1, len(matched_nodes)):
                try:
                    result = graph_service.find_paths(
                        project_id,
                        matched_nodes[i].id,
                        matched_nodes[j].id,
                        session,
                        max_depth,
                    )
                    if result.get("paths"):
                        all_paths.extend(result["paths"])
                except Exception:
                    continue

        return {"paths": all_paths[:10], "total_paths": len(all_paths)}

    async def _extract_query_entities(self, query: str) -> List[str]:
        prompt = (
            f"From this query, extract key entity names (people, organizations, locations, events, laws, etc.):\n\n{query}\n\n"
            "Return a JSON object: {\"entities\": [\"entity1\", \"entity2\", ...]}"
        )
        schema = {
            "type": "object",
            "properties": {
                "entities": {"type": "array", "items": {"type": "string"}},
            },
            "required": ["entities"],
        }

        try:
            result = await llm_service.generate_structured_output(prompt, schema)
            return result.get("entities", [])
        except Exception:
            return []

    CONTEXT_BUDGET_CHARS = 10000
    PREVIEW_HEAD_CHARS = 400
    PREVIEW_TAIL_CHARS = 200

    def _truncate_content(self, content: str, max_chars: int = 500) -> str:
        if len(content) <= max_chars:
            return content
        return (
            content[: self.PREVIEW_HEAD_CHARS]
            + "\n\n...[truncated]...\n\n"
            + content[-self.PREVIEW_TAIL_CHARS:]
        )

    async def _pack_context(
        self,
        chunks: List[Dict[str, Any]],
        budget: int = CONTEXT_BUDGET_CHARS,
        query: str = "",
    ) -> str:
        sections = []
        total = 0

        for c in chunks:
            if total >= budget:
                break
            content = c.get("content", "")
            if total + len(content) > budget:
                content = content[: budget - total]
            sections.append(
                f"[Chunk {c['id']}] (doc={c.get('document_id')}, page={c.get('page_number')}, score={c.get('score', 0):.1f})\n{content}"
            )
            total += len(content)

        return "\n\n---\n\n".join(sections)

    async def _retrieve_wiki_context_pages(
        self,
        project_id: int,
        query: str,
        session: Session,
    ) -> List[WikiPage]:
        entities = await self._extract_query_entities(query)
        if not entities:
            return []

        matched_pages = []
        for ent in entities:
            pages = (
                session.query(WikiPage)
                .filter(
                    WikiPage.project_id == project_id,
                    WikiPage.title.ilike(f"%{ent}%"),
                )
                .all()
            )
            matched_pages.extend(pages)

        seen = set()
        unique = []
        for p in matched_pages:
            if p.id not in seen:
                seen.add(p.id)
                unique.append(p)
        return unique[:5]

    async def run_graph_rag_query(
        self,
        project_id: int,
        query: str,
        db: Session,
    ) -> Dict[str, Any]:
        from poledoc.services.page_index_service import page_index_service

        import time
        start = time.time()

        keyword_chunks = self._keyword_search(project_id, query, db, top_k=15)
        graph_chunks = await self._graph_based_retrieval(project_id, query, db, top_k=10)

        seen_ids: Set[int] = set()
        merged: List[Dict[str, Any]] = []
        for c in keyword_chunks + graph_chunks:
            if c["id"] not in seen_ids:
                seen_ids.add(c["id"])
                merged.append(c)

        merged.sort(key=lambda x: x.get("score", 1.0), reverse=True)
        top_chunks = merged[:15]

        wiki_pages = await self._retrieve_wiki_context_pages(project_id, query, db)
        wiki_context = ""
        if wiki_pages:
            wiki_context = "\n\n".join(
                f"# {p.title}\n{p.content[:1000]}" for p in wiki_pages
            )

        context = await self._pack_context(top_chunks, query=query)
        if wiki_context:
            context += f"\n\n---\n\nWIKI CONTEXT:\n{wiki_context}"

        prompt = (
            "You are a Multi-agent AI Document Assistant (Trợ lý tài liệu AI Multi-agent). Answer the query using ONLY the provided context. "
            "If the answer cannot be found in the context, say so. "
            "You MUST cite the source chunk using the exact format [chunk:id] (e.g., [chunk:123]) at the end of the sentence or clause containing the information. Do not use other formats like [id] or [Chunk id].\n\n"
            "Guidelines:\n"
            "1. Synthesize a professional, structured response in Vietnamese.\n"
            "2. Use Markdown formatting (headings, bold, lists, and tables) where appropriate to make information readable.\n"
            "3. If the query is a short keyword/term (e.g. 'BA'), do NOT print raw chunks. Synthesize an explanation or summary of the term based on the context, using tables to group information if useful.\n"
            "4. Do not output raw chunk text or metadata verbatim.\n\n"
            f"Context:\n{context}\n\n"
            f"Query: {query}\n\n"
            "Answer:"
        )

        answer = await llm_service.generate_text(prompt)

        answer, citations = self._validate_citations(answer, top_chunks)
        latency = (time.time() - start) * 1000

        return {
            "answer": answer,
            "citations": citations,
            "source_chunks": [
                {"id": c["id"], "content": self._truncate_content(c.get("content", ""))}
                for c in top_chunks[:5]
            ],
            "wiki_pages_used": [{"id": p.id, "title": p.title} for p in wiki_pages] if wiki_pages else [],
            "latency_ms": round(latency, 1),
        }

    async def run_graph_rag_query_stream(
        self,
        project_id: int,
        query: str,
        db: Session,
        document_ids: Optional[List[int]] = None,
    ) -> AsyncGenerator[str, None]:
        from poledoc.services.page_index_service import page_index_service

        yield json.dumps({"type": "status", "message": "Đang phân tích từ khóa và tìm kiếm tài liệu..."}) + "\n"
        await asyncio.sleep(0.1)
        keyword_chunks = self._keyword_search(project_id, query, db, top_k=15, document_ids=document_ids)

        yield json.dumps({"type": "status", "message": "Đang duyệt đồ thị thực thể liên kết..."}) + "\n"
        await asyncio.sleep(0.1)
        graph_chunks = await self._graph_based_retrieval(project_id, query, db, top_k=10, document_ids=document_ids)

        yield json.dumps({"type": "status", "message": "Đang truy xuất thông tin từ Wiki..."}) + "\n"
        await asyncio.sleep(0.1)

        seen_ids = set()
        merged = []
        for c in keyword_chunks + graph_chunks:
            if c["id"] not in seen_ids:
                seen_ids.add(c["id"])
                merged.append(c)

        merged.sort(key=lambda x: x.get("score", 1.0), reverse=True)
        top_chunks = merged[:15]

        wiki_pages = await self._retrieve_wiki_context_pages(project_id, query, db)
        wiki_context = ""
        if wiki_pages:
            wiki_context = "\n\n".join(
                f"# {p.title}\n{p.content[:1000]}" for p in wiki_pages
            )

        context = await self._pack_context(top_chunks, query=query)
        if wiki_context:
            context += f"\n\n---\n\nWIKI CONTEXT:\n{wiki_context}"

        yield json.dumps({"type": "status", "message": f"Tìm thấy {len(top_chunks)} phân đoạn và {len(wiki_pages)} trang Wiki liên quan."}) + "\n"
        yield json.dumps({"type": "status", "message": "Đang tổng hợp câu trả lời..."}) + "\n"
        await asyncio.sleep(0.1)

        system = (
            "You are a Multi-agent AI Document Assistant (Trợ lý tài liệu AI Multi-agent). Answer the query using ONLY the provided context. "
            "You MUST cite the source chunk using the exact format [chunk:id] (e.g., [chunk:123]) at the end of the sentence or clause containing the information. Do not use other formats like [id] or [Chunk id].\n\n"
            "Guidelines:\n"
            "1. Synthesize a professional, structured response in Vietnamese.\n"
            "2. Use Markdown formatting (headings, bold, lists, and tables) where appropriate to make information readable.\n"
            "3. If the query is a short keyword/term (e.g. 'BA'), do NOT print raw chunks. Synthesize an explanation or summary of the term based on the context, using tables to group information if useful.\n"
            "4. Do not output raw chunk text or metadata verbatim."
        )

        prompt = f"Context:\n{context}\n\nQuery: {query}\n\nAnswer:"

        yield json.dumps({"type": "meta", "source_count": len(top_chunks), "wiki_count": len(wiki_pages)}) + "\n"

        full_answer = ""
        async for chunk in llm_service.generate_text_stream(prompt, system_instruction=system):
            full_answer += chunk
            yield json.dumps({"type": "chunk", "text": chunk}) + "\n"

        full_answer, citations = self._validate_citations(full_answer, top_chunks)

        yield json.dumps({
            "type": "done",
            "citations": citations,
            "sources": [
                {"id": c["id"], "page": c.get("page_number")}
                for c in top_chunks[:5]
            ],
        }) + "\n"


query_engine = QueryEngine()
