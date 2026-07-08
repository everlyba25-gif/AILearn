import asyncio
import base64
import os
import mimetypes
import logging
import pdfplumber
from pypdf import PdfReader
from typing import List, Dict, Any
import httpx
from poledoc.config import settings

logger = logging.getLogger("poledoc.ocr")

def sanitize_text(text: str) -> str:
    return text.replace("\x00", "").encode("utf-8", errors="replace").decode("utf-8")


class OCRService:
    def __init__(self):
        pass

    async def extract_text_from_file(self, file_path: str) -> List[Dict[str, Any]]:
        _, ext = os.path.splitext(file_path.lower())

        if ext == ".pdf":
            return await self._process_pdf(file_path)
        elif ext in [".png", ".jpg", ".jpeg", ".tiff", ".bmp"]:
            return await self._process_image(file_path)
        elif ext in [".txt", ".md"]:
            return await self._process_text_file(file_path)
        elif ext in [".docx", ".xlsx", ".pptx", ".doc", ".xls", ".ppt"]:
            return await self._process_via_markitdown(file_path)
        else:
            raise ValueError(f"Unsupported file format: {ext}")

    async def _process_text_file(self, file_path: str) -> List[Dict[str, Any]]:
        with open(file_path, "r", encoding="utf-8", errors="ignore") as f:
            content = f.read()
        return [{"page": 1, "text": content}]

    async def _process_via_markitdown(self, file_path: str) -> List[Dict[str, Any]]:
        logger.info(f"Processing file using MarkItDown: {file_path}")
        try:
            from markitdown import MarkItDown
            md = MarkItDown()
            result = md.convert(file_path)
            content = result.text_content or ""
            return [{"page": 1, "text": content}]
        except Exception as e:
            logger.error(f"MarkItDown conversion failed for {file_path}: {e}")
            raise RuntimeError(f"Failed to convert document to markdown: {str(e)}")

    def _extract_text_pages_sync(self, file_path: str) -> List[Dict[str, Any]]:
        try:
            with pdfplumber.open(file_path) as pdf:
                pages = []
                for i, page in enumerate(pdf.pages):
                    text = sanitize_text(page.extract_text() or "")
                    pages.append({"page": i + 1, "text": text, "is_ocr": False})
                return pages
        except Exception as e:
            logger.warning(f"Digital extraction with pdfplumber failed: {e}. Falling back to PyPDF.")
            reader = PdfReader(file_path)
            pages = []
            for i, page in enumerate(reader.pages):
                text = sanitize_text(page.extract_text() or "")
                pages.append({"page": i + 1, "text": text, "is_ocr": False})
            return pages

    async def _process_pdf(self, file_path: str) -> List[Dict[str, Any]]:
        logger.info(f"Processing PDF file: {file_path}")
        loop = asyncio.get_running_loop()
        pages_content = await loop.run_in_executor(None, self._extract_text_pages_sync, file_path)

        total_text_length = sum(len(p["text"].strip()) for p in pages_content)
        avg_text_length = total_text_length / len(pages_content) if pages_content else 0

        if avg_text_length < 100:
            logger.info(f"PDF average text length ({avg_text_length}) is very low. Treating as scanned PDF and triggering OCR...")
            return await self._ocr_scanned_pdf(file_path)

        return pages_content

    async def _ocr_scanned_pdf(self, file_path: str) -> List[Dict[str, Any]]:
        pages_content = []
        loop = asyncio.get_running_loop()
        reader = await loop.run_in_executor(None, PdfReader, file_path)

        for i, page in enumerate(reader.pages):
            page_num = i + 1
            extracted_text = ""

            images_found = page.images
            if images_found:
                logger.info(f"Found {len(images_found)} images on page {page_num}. Performing OCR...")
                for img_idx, img in enumerate(images_found):
                    try:
                        img_bytes = img.data
                        mime_type = mimetypes.guess_type(img.name)[0] or "image/png"
                        text = await self._call_llm_ocr(img_bytes, mime_type)
                        extracted_text += "\n" + text
                    except Exception as e:
                        logger.error(f"Failed to OCR image {img_idx} on page {page_num}: {e}")
            else:
                try:
                    from pdf2image import convert_from_bytes
                    with open(file_path, "rb") as f:
                        pdf_bytes = f.read()
                    page_images = convert_from_bytes(
                        pdf_bytes,
                        first_page=page_num,
                        last_page=page_num,
                        dpi=300,
                    )
                    if page_images:
                        from io import BytesIO
                        buf = BytesIO()
                        page_images[0].save(buf, format="PNG")
                        img_bytes = buf.getvalue()
                        logger.info(f"Rendered page {page_num} via pdf2image for OCR...")
                        extracted_text = await self._call_llm_ocr(img_bytes, "image/png")
                    else:
                        extracted_text = "[Scanned Page - pdf2image returned no image]"
                except ImportError:
                    logger.warning("pdf2image not installed. Install with: pip install pdf2image (also requires poppler on the system)")
                    extracted_text = "[Scanned Page - pdf2image unavailable, no embedded images found]"
                except Exception as e:
                    logger.error(f"pdf2image fallback failed on page {page_num}: {e}")
                    extracted_text = "[Scanned Page - pdf2image failed]"

            pages_content.append({
                "page": page_num,
                "text": extracted_text.strip(),
                "is_ocr": True,
            })

        return pages_content

    async def _process_image(self, file_path: str) -> List[Dict[str, Any]]:
        logger.info(f"Processing image file: {file_path}")
        with open(file_path, "rb") as f:
            img_bytes = f.read()

        mime_type, _ = mimetypes.guess_type(file_path)
        if not mime_type:
            mime_type = "image/png"

        text = await self._call_llm_ocr(img_bytes, mime_type)
        return [{"page": 1, "text": text, "is_ocr": True}]

    async def _call_llm_ocr(self, img_bytes: bytes, mime_type: str) -> str:
        if not settings.OCR_API_KEY:
            raise RuntimeError(
                "Thiếu cấu hình OCR. Vui lòng đặt OCR_API_KEY, OCR_API_MODEL, OCR_API_URL trong file .env "
                "(ví dụ: OCR_API_KEY=sk-xxx, OCR_API_MODEL=google/gemini-2.0-flash, "
                "OCR_API_URL=https://openrouter.ai/api/v1)"
            )

        base64_data = base64.b64encode(img_bytes).decode("utf-8")
        prompt = (
            "Perform OCR on this image. Extract all text accurately, preserve layout and paragraph structure, "
            "and return ONLY the extracted text. Do not write any introduction, commentary, or markdown formatting "
            "blocks like ```."
        )

        headers = {
            "Authorization": f"Bearer {settings.OCR_API_KEY}",
            "Content-Type": "application/json",
        }

        payload = {
            "model": settings.OCR_API_MODEL,
            "messages": [
                {
                    "role": "user",
                    "content": [
                        {"type": "text", "text": prompt},
                        {
                            "type": "image_url",
                            "image_url": {
                                "url": f"data:{mime_type};base64,{base64_data}",
                            },
                        },
                    ],
                }
            ],
        }

        url = f"{settings.OCR_API_URL.rstrip('/')}/chat/completions"
        async with httpx.AsyncClient(timeout=60.0) as client:
            res = await client.post(url, headers=headers, json=payload)
            if not res.is_success:
                body = await res.text()
                if "does not support image input" in body:
                    raise RuntimeError(
                        f"Model '{settings.OCR_API_MODEL}' không hỗ trợ OCR ảnh. "
                        f"Vui lòng dùng model vision-capable như google/gemini-2.0-flash, "
                        f"openai/gpt-4o, hoặc claude-3-opus trong .env (OCR_API_MODEL)."
                    )
                raise RuntimeError(f"OCR API lỗi {res.status_code}: {body[:200]}")
            data = res.json()
            try:
                return sanitize_text(data["choices"][0]["message"]["content"])
            except (KeyError, IndexError):
                raise RuntimeError(f"OCR API trả về định dạng không hợp lệ: {str(data)[:200]}")


ocr_service = OCRService()
