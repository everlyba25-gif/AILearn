# POLEDOC Core

Document processing engine — OCR, ingestion, GraphRAG query, and ReAct agent.

## Installation

```bash
pip install poledoc-core
```

Or from source:

```bash
pip install /path/to/poledoc-core/
```

## Quick Start

### 1. Set environment variables

Create a `.env` file or export:

```env
DATABASE_URL=postgresql://user:pass@localhost:5432/poledoc
LLM_API_KEY=sk-...
LLM_MODEL=google/gemini-2.0-flash
LLM_BASE_URL=https://openrouter.ai/api/v1
EMBEDDING_API_KEY=sk-...
EMBEDDING_MODEL=openai/text-embedding-3-small
EMBEDDING_BASE_URL=https://openrouter.ai/api/v1
OCR_API_KEY=sk-...
OCR_API_MODEL=google/gemini-2.0-flash
OCR_API_URL=https://openrouter.ai/api/v1
```

### 2. Use the client

```python
import asyncio
from poledoc import PoledocClient

async def main():
    client = PoledocClient()

    # Create DB tables (first run only)
    await client.ensure_tables()

    # Create or get a project
    project = await client.get_or_create_project("My Project")

    # Upload a document (auto-enqueues ingestion task)
    with open("report.pdf", "rb") as f:
        doc = await client.upload_document(project.id, f, "report.pdf")

    # Process immediately (blocking)
    await client.process_document(doc.id)

    # Or start the background task queue worker
    client.start_task_queue()
    # ... documents are processed in background ...
    await client.stop_task_queue()

    # Query
    result = await client.query(project.id, "What is this document about?")
    print(result["answer"])

    # Streaming query
    async for event in client.query_stream(project.id, "Summarize"):
        print(event)

    # ReAct agent query
    async for event in client.agent_query(project.id, "Find all entities..."):
        print(event)

asyncio.run(main())
```

## Architecture

The package extracts the document processing backend from the full POLEDOC project into a standalone library. It provides:

- **OCRService** — Text extraction from PDF, images, Office docs
- **LLMService** — LLM calls with fallback chain (primary + 2 fallbacks)
- **GraphService** — POLE++ knowledge graph management
- **QueryEngine** — GraphRAG retrieval + LLM answer generation
- **AgenticEngine** — ReAct agent with 18 tools
- **TaskQueue** — Background ingestion worker
- **PoledocClient** — High-level unified API

## Database

Requires PostgreSQL with pgvector extension. Tables are auto-created via `client.ensure_tables()`.

## Requirements

- Python >= 3.9
- PostgreSQL + pgvector

All Python dependencies are installed automatically with pip.
