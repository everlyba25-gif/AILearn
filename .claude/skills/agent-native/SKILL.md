---
name: agent-native
description: >
  Hợp nhất 6 chế độ học (Chat, Solve, Quiz, Research, Animator, Deep Solve)
  vào một vòng lặp tác tử duy nhất với 2 layer: Tool Registry & Capability Registry.
  Người học chỉ đổi mục tiêu, không đổi engine. Tham khảo DeepTutor AGENTS.md.
user_invocable: true
---

# SKILL.md - Quy ước xây dựng Agent-Native Architecture

## Bối cảnh (Context)
AILearn hiện có 6 chế độ học riêng biệt (Chat, Solve, Quiz, Research, Animator, Deep Solve)
và yêu cầu người dùng hoặc AI phải chủ động chuyển đổi chế độ, gây đứt gãy mạch ngữ cảnh.
Cần hợp nhất vào một vòng lặp tác tử (agent loop) duy nhất.

## Quy tắc thực thi cốt lõi (Architecture Rules)

### 1. Hai Layer: Tools và Capabilities

**Layer 1 — Tool Registry** (`src/services/tool-registry.service.ts`):
- Singleton ToolRegistry chứa danh sách tools.
- Mỗi tool implement interface BaseTool:
  - `name: string` — tên tool (vd `rag`, `web_search`, `reason`, `brainstorm`)
  - `description: string` — mô tả cho LLM
  - `parameters: object` — JSON Schema của params
  - `handler: (params, context) => Promise<any>` — hàm xử lý
- Methods: `register(tool)`, `get(name)`, `list()`, `buildPromptText(names, format)`.
- KHÔNG hardcode tool list — tools tự register qua decorator hoặc init.

**Layer 2 — Capability Registry** (`src/services/capability-registry.service.ts`):
- Singleton CapabilityRegistry chứa danh sách capabilities.
- Mỗi capability implement interface BaseCapability:
  - `id: string` — vd `chat`, `deep_solve`, `deep_question`, `research`, `visualize`, `quiz`
  - `name: string` — tên hiển thị
  - `description: string` — mô tả
  - `stages: Stage[]` — pipeline các bước (vd `[thinking, acting, responding]`)
  - `systemPrompt: string` — system prompt riêng
  - `run(context, stream) => Promise<void>` — hàm chạy
- Methods: `register(capability)`, `get(id)`, `list()`, `getDefault()`.
- Mặc định: `chat` capability khi không có capability nào được chọn.

### 2. UnifiedContext (`src/lib/unified-context.ts`)
- Dataclass chứa tất cả context xuyên suốt:
  ```typescript
  {
    sessionId: string;
    messages: Message[];
    enabledTools: string[];
    activeCapability: string;
    knowledgeBases: string[];
    language: string;
    configOverrides: Record<string, any>;
    metadata: Record<string, any>;
  }
  ```
- KHÔNG mất context khi chuyển capability.
- Mỗi capability có thể đọc/ghi vào context.

### 3. Progressive Disclosure cho Skills
- Kế thừa từ build-skills-engine SKILL.md:
  - Level 0 (System Prompt): chỉ metadata (tên, mô tả, danh mục).
  - Level 1+ (Tools): `read_skill`, `read_skill_file` khi cần.
- Danh sách capability Level 0 được inject vào system prompt.

### 4. Tương thích ngược
- ModeSelector UI (`src/components/chat/ModeSelector.tsx`) giữ nguyên nhưng
  dùng capability registry để render danh sách.
- Chat route (`src/app/api/chat/route.ts`) chuyển từ if-else mode switching
  sang capability dispatch.
- Chat hiện tại KHÔNG bị phá vỡ — song song tồn tại cho đến khi migration hoàn tất.
