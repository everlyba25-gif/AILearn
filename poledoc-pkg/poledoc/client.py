import os
import shutil
import logging
import asyncio
from typing import List, Optional, AsyncGenerator, Dict, Any, BinaryIO
from sqlalchemy.orm import Session
from sqlalchemy import text

from .config import settings, Settings
from .session import engine, async_engine, SessionLocal, AsyncSessionLocal, Base
from .models import Document, Project, IngestionTask
from .services.ocr import ocr_service
from .services.llm import llm_service
from .services.graph_service import graph_service
from .services.page_index_service import page_index_service
from .services.wiki_service import wiki_service
from .services.query_engine import query_engine
from .services.agentic_engine import AgenticEngine
from .services.agent_orchestrator import orchestrator
from .services.task_queue import task_queue
from .exceptions import (
    PoledocError, ConfigurationError, DocumentNotFound,
    ProjectNotFound, IngestionError,
)

logger = logging.getLogger("poledoc.client")

UPLOAD_DIR = os.path.join(os.getcwd(), "uploads")


class PoledocClient:
    """High-level client for POLEDOC document processing.

    Usage:
        client = PoledocClient()
        await client.ensure_tables()

        doc = await client.upload_document(
            project_id=1,
            file=open("doc.pdf", "rb"),
            filename="doc.pdf",
        )
        await client.process_document(doc.id)

        async for event in client.query_stream(project_id=1, query="What is..."):
            print(event)
    """

    def __init__(self, database_url: Optional[str] = None, cfg: Optional[Settings] = None):
        self.settings = cfg or settings
        if database_url:
            import os
            os.environ["DATABASE_URL"] = database_url

    async def ensure_tables(self):
        """Create all tables and pgvector extension (idempotent)."""
        Base.metadata.create_all(bind=engine)
        try:
            with engine.connect() as conn:
                conn.execute(text("CREATE EXTENSION IF NOT EXISTS vector"))
                conn.commit()
        except Exception:
            logger.info("pgvector extension may already exist or unavailable (non-critical).")

    async def get_or_create_project(self, name: str, description: str = "") -> Project:
        """Get project by name or create if not exists."""
        db = SessionLocal()
        try:
            proj = db.query(Project).filter(Project.name == name).first()
            if proj:
                return proj
            proj = Project(name=name, description=description)
            db.add(proj)
            db.commit()
            db.refresh(proj)
            return proj
        finally:
            db.close()

    async def upload_document(
        self,
        project_id: int,
        file: BinaryIO,
        filename: str,
        replace: bool = False,
        db: Optional[Session] = None,
    ) -> Document:
        """Upload a file, create Document record, and enqueue ingestion task.

        Args:
            project_id: Target project ID.
            file: Opened file-like object (use ``open("path", "rb")``).
            filename: Original filename (used to detect file type).
            replace: If True, delete existing docs with same name before upload.
            db: Optional existing DB session. If None, creates a new one.

        Returns:
            The created Document record.
        """
        close_db = False
        if db is None:
            db = SessionLocal()
            close_db = True

        try:
            project = db.query(Project).filter(Project.id == project_id).first()
            if not project:
                raise ProjectNotFound(f"Project {project_id} not found")

            ext = os.path.splitext(filename)[1].lower().lstrip(".")
            if ext in ("jpg", "jpeg", "png", "tiff", "bmp"):
                file_type = "image"
            elif ext == "pdf":
                file_type = "pdf"
            elif ext in ("txt", "md"):
                file_type = "txt"
            else:
                file_type = ext  # docx, xlsx, etc.

            if replace:
                existing = (
                    db.query(Document)
                    .filter(Document.project_id == project_id, Document.name == filename)
                    .all()
                )
                for doc in existing:
                    db.delete(doc)
                db.commit()

            project_upload_dir = os.path.join(UPLOAD_DIR, str(project_id))
            os.makedirs(project_upload_dir, exist_ok=True)
            file_path = os.path.join(project_upload_dir, filename)
            with open(file_path, "wb") as dest:
                shutil.copyfileobj(file, dest)

            document = Document(
                project_id=project_id,
                name=filename,
                file_path=file_path,
                file_type=file_type,
                status="pending",
            )
            db.add(document)
            db.commit()
            db.refresh(document)

            task_id = await task_queue.enqueue(project_id, document.id)
            logger.info(
                "Uploaded %s (doc %d, task %d, project %d)",
                filename, document.id, task_id, project_id,
            )
            return document
        finally:
            if close_db:
                db.close()

    async def process_document(self, document_id: int) -> None:
        """Run the full ingestion pipeline for a document synchronously.

        This is a blocking call. For async background processing, use the
        task queue instead (``start_task_queue()``).
        """
        db = SessionLocal()
        try:
            await orchestrator.process_document(document_id, db)
        finally:
            db.close()

    def get_project_graph(self, project_id: int) -> Dict[str, Any]:
        """Retrieve the project's knowledge graph nodes and edges."""
        from poledoc.services.graph_service import graph_service
        return graph_service.get_project_graph(project_id)

    async def query(
        self,
        project_id: int,
        query: str,
        document_ids: Optional[List[int]] = None,
    ) -> Dict[str, Any]:
        """Run a GraphRAG query and return the full result."""
        with SessionLocal() as db:
            return await query_engine.run_graph_rag_query(project_id, query, db)

    async def query_stream(
        self,
        project_id: int,
        query: str,
        document_ids: Optional[List[int]] = None,
    ) -> AsyncGenerator[str, None]:
        """Run a GraphRAG query with SSE streaming."""
        db = SessionLocal()
        try:
            async for event in query_engine.run_graph_rag_query_stream(
                project_id, query, db=db, document_ids=document_ids,
            ):
                yield event
        finally:
            db.close()

    async def agent_query(
        self,
        project_id: int,
        query: str,
    ) -> AsyncGenerator[str, None]:
        """Run a ReAct agent query with SSE streaming."""
        db = SessionLocal()
        try:
            engine = AgenticEngine(project_id, db)
            async for event in engine.run(query):
                yield event
        finally:
            db.close()

    def start_task_queue(self):
        """Start the background task queue worker (must be called from async context)."""
        task_queue.start()

    async def stop_task_queue(self):
        """Stop the background task queue worker."""
        await task_queue.stop()

    # ------------------------------------------------------------------
    # Document management helpers
    # ------------------------------------------------------------------

    async def list_documents(self, project_id: int) -> List[Document]:
        """List all documents in a project."""
        db = SessionLocal()
        try:
            return db.query(Document).filter(Document.project_id == project_id).all()
        finally:
            db.close()

    async def get_document(self, document_id: int) -> Document:
        """Get a document by ID."""
        db = SessionLocal()
        try:
            doc = db.query(Document).filter(Document.id == document_id).first()
            if not doc:
                raise DocumentNotFound(f"Document {document_id} not found")
            return doc
        finally:
            db.close()

    async def delete_document(self, document_id: int) -> None:
        """Delete a document and its associated data."""
        from .models import Node, Edge, DocumentChunk
        db = SessionLocal()
        try:
            doc = db.query(Document).filter(Document.id == document_id).first()
            if not doc:
                raise DocumentNotFound(f"Document {document_id} not found")
            db.query(IngestionTask).filter(IngestionTask.document_id == document_id).delete()
            db.query(Node).filter(Node.source_chunk_id.in_(
                db.query(DocumentChunk.id).filter(DocumentChunk.document_id == document_id)
            )).update({"source_chunk_id": None})
            db.query(Edge).filter(Edge.source_chunk_id.in_(
                db.query(DocumentChunk.id).filter(DocumentChunk.document_id == document_id)
            )).update({"source_chunk_id": None})
            db.delete(doc)
            db.commit()
        finally:
            db.close()

    async def get_pending_documents(self) -> List[Document]:
        """Get all documents waiting for ingestion."""
        db = SessionLocal()
        try:
            return db.query(Document).filter(Document.status == "pending").all()
        finally:
            db.close()

    async def get_failed_documents(self) -> List[Document]:
        """Get all documents that failed ingestion."""
        db = SessionLocal()
        try:
            return (
                db.query(Document)
                .filter(Document.status == "failed")
                .all()
            )
        finally:
            db.close()
