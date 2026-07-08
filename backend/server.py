import json
import os
import asyncio
import logging
from contextlib import asynccontextmanager
from typing import Optional

from fastapi import FastAPI, UploadFile, File, Form, HTTPException, BackgroundTasks
from fastapi.responses import StreamingResponse
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

from poledoc import PoledocClient

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("ailearn-backend")

client = PoledocClient()


class QueryRequest(BaseModel):
    query: str
    document_ids: Optional[list[int]] = None


class ProjectCreate(BaseModel):
    name: str
    description: str = ""


@asynccontextmanager
async def lifespan(app: FastAPI):
    await client.ensure_tables()
    client.start_task_queue()
    logger.info("poledoc ready (tables + task queue)")
    yield
    await client.stop_task_queue()
    logger.info("poledoc stopped")


app = FastAPI(title="AILearn Poledoc Backend", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/api/status")
async def status():
    return {"status": "ok", "service": "poledoc"}


@app.post("/api/projects")
async def create_project(body: ProjectCreate):
    project = await client.get_or_create_project(body.name, body.description)
    return {"id": project.id, "name": project.name, "description": project.description}


@app.get("/api/projects")
async def list_projects():
    from poledoc.models import Project
    from poledoc.session import SessionLocal
    db = SessionLocal()
    try:
        projects = db.query(Project).all()
        return [{"id": p.id, "name": p.name, "description": p.description} for p in projects]
    finally:
        db.close()


@app.get("/api/projects/{project_id}")
async def get_project(project_id: int):
    from poledoc.models import Project
    from poledoc.session import SessionLocal
    db = SessionLocal()
    try:
        proj = db.query(Project).filter(Project.id == project_id).first()
        if not proj:
            raise HTTPException(404, "Project not found")
        return {"id": proj.id, "name": proj.name, "description": proj.description}
    finally:
        db.close()


@app.post("/api/projects/{project_id}/documents/upload")
async def upload_document(project_id: int, file: UploadFile = File(...), replace: bool = Form(False)):
    doc = await client.upload_document(
        project_id=project_id,
        file=file.file,
        filename=file.filename or "untitled",
        replace=replace,
    )
    return {
        "id": doc.id,
        "name": doc.name,
        "file_type": doc.file_type,
        "status": doc.status,
    }


@app.get("/api/projects/{project_id}/documents")
async def list_documents(project_id: int):
    docs = await client.list_documents(project_id)
    return [
        {
            "id": d.id,
            "name": d.name,
            "file_type": d.file_type,
            "status": d.status,
            "error_message": d.error_message,
            "created_at": d.created_at.isoformat() if d.created_at else None,
        }
        for d in docs
    ]


@app.post("/api/projects/{project_id}/documents/{document_id}/process")
async def process_document(project_id: int, document_id: int, background_tasks: BackgroundTasks):
    try:
        background_tasks.add_task(client.process_document, document_id)
        return {"status": "ok", "document_id": document_id}
    except Exception as e:
        logger.exception("Document processing failed")
        raise HTTPException(500, str(e))


@app.delete("/api/projects/{project_id}/documents/{document_id}")
async def delete_document(project_id: int, document_id: int):
    from poledoc import DocumentNotFound
    try:
        await client.delete_document(document_id)
        return {"status": "deleted", "document_id": document_id}
    except DocumentNotFound:
        raise HTTPException(404, "Document not found")


@app.get("/api/projects/{project_id}/graph")
async def get_project_graph(project_id: int):
    try:
        return client.get_project_graph(project_id)
    except Exception as e:
        logger.exception("Failed to retrieve project graph")
        raise HTTPException(500, str(e))


@app.post("/api/projects/{project_id}/query")
async def query(project_id: int, body: QueryRequest):
    try:
        result = await client.query(project_id, body.query, body.document_ids)
        return result
    except Exception as e:
        logger.exception("Query failed")
        raise HTTPException(500, str(e))


@app.get("/api/projects/{project_id}/query/stream")
async def query_stream(project_id: int, q: str, document_ids: Optional[str] = None):
    ids = [int(x) for x in document_ids.split(",")] if document_ids else None

    async def event_stream():
        full_answer = ""
        async for event in client.query_stream(project_id, q, ids):
            full_answer += event
            yield f"data: {json.dumps({'token': event})}\n\n"
        yield f"data: {json.dumps({'done': True, 'answer': full_answer})}\n\n"

    return StreamingResponse(event_stream(), media_type="text/event-stream")


@app.post("/api/projects/{project_id}/agent")
async def agent_query(project_id: int, body: QueryRequest):
    async def event_stream():
        async for event in client.agent_query(project_id, body.query):
            yield f"data: {json.dumps({'token': event})}\n\n"
        yield f"data: {json.dumps({'done': True})}\n\n"

    return StreamingResponse(event_stream(), media_type="text/event-stream")
