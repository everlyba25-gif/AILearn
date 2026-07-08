#!/bin/bash

# AILearn - Cấu trúc thư mục mô hình
mkdir -p public/models

# URL mô hình - Dual Path (Lưu ý: Bạn cần tự tải và đặt vào public/models)
# .task dành cho Mobile (Gemma 4 E2B)
# .gguf dành cho Web (Gemma 4 E2B)
URL_TASK="https://your-private-link-to/gemma-4-E2B-it.task"
URL_GGUF="https://your-private-link-to/gemma-4-E2B-it-Q4_K_M.gguf"

DEST_TASK="public/models/gemma-4-E2B-it.task"
DEST_GGUF="public/models/gemma-4-E2B-it-Q4_K_M.gguf"

echo "------------------------------------------------------------"
echo "AILearn - Chuẩn bị tải bộ đôi mô hình Gemma 4 E2B (~3GB)"
echo "------------------------------------------------------------"

# Tải bản .task nếu chưa có
if [ ! -f "$DEST_TASK" ]; then
    echo "⬇️ Đang tải bản .task cho Mobile..."
    curl -L "$URL_TASK" -o "$DEST_TASK" --progress-bar
else
    echo "✅ Đã có bản .task"
fi

# Tải bản .gguf nếu chưa có
if [ ! -f "$DEST_GGUF" ]; then
    echo "⬇️ Đang tải bản .gguf cho Web/Backend..."
    curl -L "$URL_GGUF" -o "$DEST_GGUF" --progress-bar
else
    echo "✅ Đã có bản .gguf"
fi

echo ""
echo "🚀 TẤT CẢ ĐÃ SẴN SÀNG!"
echo "- Mobile App sẽ dùng: $DEST_TASK"
echo "- Web Browser sẽ dùng: $DEST_GGUF (thông qua Backend)"
