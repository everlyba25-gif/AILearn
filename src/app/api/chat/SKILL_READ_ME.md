# Skill Integration for API Chat

This document explains how skills are integrated into the chat API service.

## Integration Points

### 1. System Prompt Injection (Level 0)
The chat API automatically injects Level 0 skills into the system prompt using:
- `skillsService.formatSkillsForSystemPrompt(env)` function
- Environment context: `platform: 'web'`, `availableToolsets: ['web-search', 'file-ops', 'code-execution']`

### 2. Skill Tools in Server API
The skill tools (`read_skill`, `read_skill_file`) are exposed for the LLM to use:
- Available in ALL AI modes (chat, solve, quiz, research, animator)
- Implemented in `ai.service.server.ts` for server-side processing
- Made available through the system prompt injection

### 3. Progressive Discovery
Skills can auto-trigger based on user queries:
- Trigger logic checks for keyword matches in skill names, tags, and descriptions
- Used for intelligent skill discovery and auto-suggestion
- Implemented in `ProgressiveDiscoveryEngine` in `src/lib/progressiveDiscovery.ts`

## Files Modified

1. `src/services/skills.service.ts` - Core skills service with Level 0-2 access
2. `src/lib/skillDirectoryScanner.ts` - Directory scanning implementation  
3. `src/lib/progressiveDisclosure.ts` - Progressive disclosure engine
4. `src/lib/progressiveDiscovery.ts` - Progressive discovery engine
5. `src/services/skill.types.ts` - TypeScript type definitions
6. `src/services/ai.service.server.ts` - Server-side AI with skill integration

## Testing

To verify skill integration:
1. Start the development server
2. Visit the chat interface
3. The system prompt should contain the "AVAILABLE SKILLS (Level 0)" section
4. LLM can use `read_skill` and `read_skill_file` tools in responses