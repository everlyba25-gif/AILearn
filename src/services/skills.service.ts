/**
 * Skills Service — Scans, parses, and manages skills from ./skills/ directory.
 * Follows agentskills.io standard with YAML frontmatter + markdown content.
 */

import fs from 'fs';
import path from 'path';
import matter from 'gray-matter';

export interface SkillMetadata {
  name: string;
  description: string;
  license?: string;
  category?: string;
  platforms?: string[];
  requires_toolsets?: string[];
  fallback_for_toolsets?: string[];
  tags?: string[];
  version?: string;
  author?: string;
}

export interface SkillFile {
  path: string;
  name: string;
  relativePath: string;
}

export interface Skill {
  metadata: SkillMetadata;
  content: string;
  file: SkillFile;
  level0: SkillLevel0;
  level1?: string;
  level2Files?: SkillFile[];
}

export interface SkillLevel0 {
  name: string;
  description: string;
  category: string;
}

export interface SkillEnvironment {
  platform?: string;
  availableToolsets?: string[];
}

/**
 * Scan the skills directory and return all SKILL.md files
 */
export function scanSkillsDirectory(skillsDir: string = './skills'): SkillFile[] {
  const skills: SkillFile[] = [];
  const absoluteSkillsDir = path.resolve(skillsDir);

  if (!fs.existsSync(absoluteSkillsDir)) {
    console.warn(`[Skills] Skills directory not found: ${absoluteSkillsDir}`);
    return skills;
  }

  function scanDir(dir: string, relativePath: string = '') {
    const entries = fs.readdirSync(dir, { withFileTypes: true });

    for (const entry of entries) {
      const fullPath = path.join(dir, entry.name);
      const relPath = path.join(relativePath, entry.name);

      if (entry.isDirectory()) {
        // Check if this directory contains a SKILL.md
        const skillMdPath = path.join(fullPath, 'SKILL.md');
        if (fs.existsSync(skillMdPath)) {
          skills.push({
            path: skillMdPath,
            name: entry.name,
            relativePath: relPath,
          });
        }
        // Recurse into subdirectories
        scanDir(fullPath, relPath);
      }
    }
  }

  scanDir(absoluteSkillsDir);
  return skills;
}

/**
 * Parse a SKILL.md file with YAML frontmatter
 */
export function parseSkillFile(file: SkillFile): Skill | null {
  try {
    const fileContent = fs.readFileSync(file.path, 'utf-8');
    const parsed = matter(fileContent);

    const metadata = parsed.data as SkillMetadata;
    const content = parsed.content;

    // Validate required fields
    if (!metadata.name || !metadata.description) {
      console.warn(`[Skills] Invalid SKILL.md at ${file.path}: missing name or description`);
      return null;
    }

    // Find auxiliary files (scripts/, templates/, references/) - recursively
    const skillDir = path.dirname(file.path);
    const level2Files: SkillFile[] = [];

    const auxDirs = ['scripts', 'templates', 'references'];
    for (const auxDir of auxDirs) {
      const auxPath = path.join(skillDir, auxDir);
      if (fs.existsSync(auxPath)) {
        function scanAuxDir(dir: string, relativePrefix: string) {
          const entries = fs.readdirSync(dir, { withFileTypes: true });
          for (const entry of entries) {
            const fullPath = path.join(dir, entry.name);
            if (entry.isDirectory()) {
              scanAuxDir(fullPath, path.join(relativePrefix, entry.name));
            } else if (entry.isFile()) {
              level2Files.push({
                path: fullPath,
                name: entry.name,
                relativePath: path.join(file.relativePath, relativePrefix, entry.name),
              });
            }
          }
        }
        scanAuxDir(auxPath, auxDir);
      }
    }

    return {
      metadata,
      content,
      file,
      level0: {
        name: metadata.name,
        description: metadata.description,
        category: metadata.category || 'uncategorized',
      },
      level1: content,
      level2Files,
    };
  } catch (error) {
    console.error(`[Skills] Error parsing ${file.path}:`, error);
    return null;
  }
}

/**
 * Check if a skill should be visible based on environment conditions
 */
export function shouldShowSkill(skill: Skill, env: SkillEnvironment): boolean {
  const meta = skill.metadata;

  // Check platforms condition
  if (meta.platforms && meta.platforms.length > 0) {
    if (!env.platform || !meta.platforms.includes(env.platform)) {
      return false;
    }
  }

  // Check requires_toolsets condition
  if (meta.requires_toolsets && meta.requires_toolsets.length > 0) {
    if (!env.availableToolsets || env.availableToolsets.length === 0) {
      return false;
    }
    const hasRequiredToolset = meta.requires_toolsets.some(
      (req) => env.availableToolsets?.includes(req)
    );
    if (!hasRequiredToolset) {
      return false;
    }
  }

  // Check fallback_for_toolsets condition
  if (meta.fallback_for_toolsets && meta.fallback_for_toolsets.length > 0) {
    if (!env.availableToolsets || env.availableToolsets.length === 0) {
      return false;
    }
    const isFallbackForAvailable = meta.fallback_for_toolsets.some(
      (fb) => env.availableToolsets?.includes(fb)
    );
    if (!isFallbackForAvailable) {
      return false;
    }
  }

  return true;
}

/**
 * Load all skills, parse them, and filter by environment conditions
 */
export function loadSkills(env: SkillEnvironment = {}): Skill[] {
  const skillFiles = scanSkillsDirectory();
  const skills: Skill[] = [];

  for (const file of skillFiles) {
    const skill = parseSkillFile(file);
    if (skill && shouldShowSkill(skill, env)) {
      skills.push(skill);
    }
  }

  // Sort by category, then name
  skills.sort((a, b) => {
    const catA = a.metadata.category || 'zzz';
    const catB = b.metadata.category || 'zzz';
    if (catA !== catB) return catA.localeCompare(catB);
    return a.metadata.name.localeCompare(b.metadata.name);
  });

  return skills;
}

/**
 * Get Level 0 data for all skills (for system prompt injection)
 * Returns minimal metadata for Progressive Disclosure Level 0
 */
export function getAllSkillsLevel0(env: SkillEnvironment = {}): SkillLevel0[] {
  const skills = loadSkills(env);
  return skills.map((s) => s.level0);
}

/**
 * Get a single skill by name (Level 1 - full content)
 */
export function readSkill(name: string, env: SkillEnvironment = {}): Skill | null {
  const skills = loadSkills(env);
  return skills.find((s) => s.metadata.name === name) || null;
}

/**
 * Get a specific auxiliary file from a skill (Level 2)
 */
export function readSkillFile(skillName: string, filePath: string, env: SkillEnvironment = {}): string | null {
  const skill = readSkill(skillName, env);
  if (!skill) return null;

  const file = skill.level2Files?.find((f) => f.relativePath.endsWith(filePath) || f.name === filePath);
  if (!file) return null;

  try {
    return fs.readFileSync(file.path, 'utf-8');
  } catch (error) {
    console.error(`[Skills] Error reading skill file ${file.path}:`, error);
    return null;
  }
}

/**
 * Get skills formatted for system prompt (Level 0 - minimal metadata)
 * Returns formatted string for system prompt injection (~600 tokens for 50 skills)
 */
export function formatSkillsForSystemPrompt(env: SkillEnvironment = {}): string {
  const level0Skills = getAllSkillsLevel0(env);

  if (level0Skills.length === 0) {
    return 'No skills available in current environment.';
  }

  const byCategory: Record<string, SkillLevel0[]> = {};
  for (const skill of level0Skills) {
    const cat = skill.category || 'uncategorized';
    if (!byCategory[cat]) byCategory[cat] = [];
    byCategory[cat].push(skill);
  }

  let output = '=== AVAILABLE SKILLS (Level 0 - Metadata Only) ===\n';
  output += 'Only metadata shown. Use read_skill tool to load full content when needed.\n\n';

  for (const [category, skills] of Object.entries(byCategory)) {
    output += `## ${category.toUpperCase()}\n`;
    for (const skill of skills) {
      output += `- **${skill.name}**: ${skill.description}\n`;
    }
    output += '\n';
  }

  return output;
}

/**
 * Build tool definitions for read_skill and read_skill_file
 * These are the tools exposed to the LLM for Progressive Disclosure
 */
export function getSkillToolDefinitions(): any[] {
  return [
    {
      name: 'read_skill',
      description: 'Load full content of a skill (Level 1). Use when you need the complete skill instructions.',
      parameters: {
        type: 'object',
        properties: {
          name: {
            type: 'string',
            description: 'Name of the skill to load (from Level 0 list)',
          },
        },
        required: ['name'],
      },
    },
    {
      name: 'read_skill_file',
      description: 'Load a specific auxiliary file from a skill (Level 2). Use for scripts, templates, references.',
      parameters: {
        type: 'object',
        properties: {
          skill_name: {
            type: 'string',
            description: 'Name of the skill',
          },
          file_path: {
            type: 'string',
            description: 'Relative path of the file within the skill (e.g., "scripts/convert.py")',
          },
        },
        required: ['skill_name', 'file_path'],
      },
    },
  ];
}

/**
 * Execute read_skill tool
 */
export function executeReadSkill(name: string, env: SkillEnvironment = {}): any {
  const skill = readSkill(name, env);
  if (!skill) {
    return { error: `Skill "${name}" not found or not available in current environment` };
  }
  return {
    name: skill.metadata.name,
    description: skill.metadata.description,
    category: skill.metadata.category,
    content: skill.level1,
    available_files: skill.level2Files?.map((f) => f.relativePath) || [],
  };
}

/**
 * Execute read_skill_file tool
 */
export function executeReadSkillFile(skillName: string, filePath: string, env: SkillEnvironment = {}): any {
  const content = readSkillFile(skillName, filePath, env);
  if (!content) {
    return { error: `File "${filePath}" not found in skill "${skillName}"` };
  }
  return { content };
}

/**
 * NLP-based skill matching - finds skills relevant to a user query
 * Uses keyword matching against skill name, description, and tags
 */
export function matchSkillsByQuery(query: string, env: SkillEnvironment = {}): SkillLevel0[] {
  const skills = getAllSkillsLevel0(env);
  const queryLower = query.toLowerCase();
  const queryWords = queryLower.split(/\s+/).filter(w => w.length > 2);

  const scored = skills.map(skill => {
    let score = 0;
    const searchText = `${skill.name} ${skill.description} ${skill.category}`.toLowerCase();

    // Exact name match
    if (searchText.includes(queryLower)) score += 100;

    // Word matching
    for (const word of queryWords) {
      if (searchText.includes(word)) score += 10;
    }

    // Category matching
    if (queryWords.some(w => skill.category.toLowerCase().includes(w))) score += 20;

    return { skill, score };
  });

  // Filter and sort by score
  return scored
    .filter(s => s.score > 0)
    .sort((a, b) => b.score - a.score)
    .map(s => s.skill);
}

/**
 * Get suggested skills for a user query (for auto-triggering)
 * Returns top N matching skills
 */
export function getSuggestedSkills(query: string, env: SkillEnvironment = {}, maxResults: number = 5): SkillLevel0[] {
  return matchSkillsByQuery(query, env).slice(0, maxResults);
}

/**
 * Check if a query should auto-trigger a skill
 * Uses strong keyword matching
 */
export function shouldAutoTriggerSkill(query: string, skillName: string, env: SkillEnvironment = {}): boolean {
  const skill = readSkill(skillName, env);
  if (!skill) return false;

  const queryLower = query.toLowerCase();
  const triggers = [
    skill.metadata.name.toLowerCase(),
    ...(skill.metadata.tags || []),
    // Extract key action words from description
    ...skill.metadata.description.toLowerCase().split(/\s+/).filter(w => w.length > 4),
  ];

  // Check for strong triggers
  for (const trigger of triggers) {
    if (trigger.length > 3 && queryLower.includes(trigger)) {
      return true;
    }
  }

  return false;
}

const skillsService = {
  scanSkillsDirectory,
  parseSkillFile,
  loadSkills,
  getAllSkillsLevel0,
  readSkill,
  readSkillFile,
  formatSkillsForSystemPrompt,
  getSkillToolDefinitions,
  executeReadSkill,
  executeReadSkillFile,
  shouldShowSkill,
  matchSkillsByQuery,
  getSuggestedSkills,
  shouldAutoTriggerSkill,
};

export default skillsService;