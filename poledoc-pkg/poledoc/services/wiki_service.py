import logging
import os
from datetime import datetime, timezone
from typing import List, Optional, Dict, Any
from sqlalchemy.orm import Session

from poledoc.models import WikiPage, Project, DocumentChunk, Node, Edge

logger = logging.getLogger("poledoc.wiki")

WIKI_BASE_DIR = os.path.join(os.getcwd(), "wiki")


class WikiService:
    def _get_wiki_dir(self, project_id: int) -> str:
        return os.path.join(WIKI_BASE_DIR, str(project_id))

    async def initialize_wiki(self, project_id: int, db: Session) -> None:
        wiki_dir = self._get_wiki_dir(project_id)
        os.makedirs(wiki_dir, exist_ok=True)

        existing = db.query(WikiPage).filter(
            WikiPage.project_id == project_id,
            WikiPage.title == "index.md",
        ).first()
        if not existing:
            index_content = (
                "# Wiki Index\n\n"
                "Welcome to the project wiki. "
                "This knowledge base is built from ingested documents and LLM-generated summaries.\n\n"
                "## Quick Links\n"
                "- [[log.md|Activity Log]]\n"
            )
            await self.save_wiki_page(project_id, "index.md", index_content, db)

        existing_log = db.query(WikiPage).filter(
            WikiPage.project_id == project_id,
            WikiPage.title == "log.md",
        ).first()
        if not existing_log:
            log_content = "# Activity Log\n\n"
            await self.save_wiki_page(project_id, "log.md", log_content, db)

    async def save_wiki_page(
        self,
        project_id: int,
        title: str,
        content: str,
        db: Session,
    ) -> WikiPage:
        wiki_dir = self._get_wiki_dir(project_id)
        os.makedirs(wiki_dir, exist_ok=True)

        safe_filename = title.replace("/", "_").replace("\\", "_")
        if not safe_filename.endswith(".md"):
            safe_filename += ".md"
        filepath = os.path.join(wiki_dir, safe_filename)

        with open(filepath, "w", encoding="utf-8") as f:
            f.write(content)

        existing = db.query(WikiPage).filter(
            WikiPage.project_id == project_id,
            WikiPage.title == title,
        ).first()

        if existing:
            existing.content = content
            existing.filepath = filepath
            existing.updated_at = datetime.now(timezone.utc)
            db.commit()
            db.refresh(existing)
            return existing
        else:
            page = WikiPage(
                project_id=project_id,
                title=title,
                filepath=filepath,
                content=content,
            )
            db.add(page)
            db.commit()
            db.refresh(page)
            return page

    def get_wiki_page(
        self,
        project_id: int,
        title: str,
        db: Session,
    ) -> Optional[WikiPage]:
        return (
            db.query(WikiPage)
            .filter(WikiPage.project_id == project_id, WikiPage.title == title)
            .first()
        )

    async def list_wiki_pages(self, project_id: int, db: Session) -> List[WikiPage]:
        return (
            db.query(WikiPage)
            .filter(WikiPage.project_id == project_id)
            .all()
        )

    async def update_wiki_on_ingestion(
        self,
        project_id: int,
        doc_name: str,
        full_text: str,
        db: Session,
    ) -> None:
        from poledoc.services.llm import llm_service

        wiki_dir = self._get_wiki_dir(project_id)
        os.makedirs(wiki_dir, exist_ok=True)

        text_preview = full_text[:4000] if full_text else ""

        prompt = (
            f"A document titled '{doc_name}' has been ingested into the project.\n\n"
            f"Content preview:\n{text_preview}\n\n"
            "Please generate a concise wiki summary (Markdown). "
            "Include key entities, dates, and relationships. "
            "Use [[wikilinks]] for important terms. "
            "The article title should be the document name without extension."
        )

        summary = ""
        try:
            summary = await llm_service.generate_text(prompt)
            if summary:
                summary = summary.strip()
        except Exception as e:
            logger.warning(f"Wiki summary generation failed: {e}")
            summary = f"# {doc_name}\n\nContent ingested but summary generation failed."

        safe_title = os.path.splitext(doc_name)[0].replace("_", " ").strip()
        await self.save_wiki_page(project_id, safe_title, summary, db)

        log_page = self.get_wiki_page(project_id, "log.md", db)
        now_str = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S UTC")
        log_entry = f"- **{now_str}** — Ingested `{doc_name}` → [[{safe_title}]]\n"
        if log_page:
            new_content = log_page.content + log_entry
            await self.save_wiki_page(project_id, "log.md", new_content, db)

        index_page = self.get_wiki_page(project_id, "index.md", db)
        if index_page:
            link_line = f"- [[{safe_title}]]\n"
            if link_line not in index_page.content:
                new_index = index_page.content + link_line
                await self.save_wiki_page(project_id, "index.md", new_index, db)

    async def lint_wiki(self, project_id: int, db: Session) -> str:
        from poledoc.services.llm import llm_service

        pages = await self.list_wiki_pages(project_id, db)
        if not pages:
            return "Wiki is empty. Nothing to lint."

        combined = "\n\n---\n\n".join(
            f"# {p.title}\n{p.content[:2000]}" for p in pages
        )
        prompt = (
            "You are a wiki auditor. Review this project wiki and provide:\n"
            "1. Missing or broken [[wikilinks]]\n"
            "2. Contradictions between pages\n"
            "3. Outdated information\n"
            "4. Suggestions for improvement\n\n"
            f"WIKI CONTENT:\n{combined[:8000]}"
        )
        try:
            audit = await llm_service.generate_text(prompt)
            return audit.strip() if audit else "Lint completed. No issues found."
        except Exception as e:
            return f"Lint failed: {e}"


wiki_service = WikiService()
