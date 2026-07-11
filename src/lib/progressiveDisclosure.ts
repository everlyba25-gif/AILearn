// Progressive Disclosure Level 0 System Prompt Implementation
// Implements Level 0: Name, description, category for system prompt injection (~600 tokens for 50 skills)

import { Skill, SkillEnvironment, getAllSkillsLevel0 } from '../services/skills.service';

export class ProgressiveDisclosureEngine {
  private skills: Skill[] = [];
  private env: SkillEnvironment = {};

  constructor(skills: Skill[], env: SkillEnvironment = {}) {
    this.skills = skills;
    this.env = env;
  }

  // Generate Level 0 system prompt (minimal metadata)
  generateLevel0Prompt(): string {
    const level0Skills = this.getFilteredSkillsLevel0();

    if (level0Skills.length === 0) {
      return 'No skills available in current environment.';
    }

    return this.formatLevel0Skills(level0Skills);
  }

  // Get Level 0 skills list (filtered by environment)
  getFilteredSkillsLevel0() {
    return this.skills
      .filter(skill => skill.level0)
      .sort((a, b) => {
        const catA = a.level0.category || 'zzzzz';
        const catB = b.level0.category || 'zzzzz';
        if (catA !== catB) return catA.localeCompare(catB);
        return a.level0.name.localeCompare(b.level0.name);
      });
  }

  private formatLevel0Skills(level0Skills: any[]): string {
    const byCategory: Record<string, any[]> = {};
    for (const skill of level0Skills) {
      const cat = skill.level0.category || 'uncategorized';
      if (!byCategory[cat]) byCategory[cat] = [];
      byCategory[cat].push(skill.level0);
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
}

// Helper function to generate Level 0 system prompt directly
export function generateLevel0SystemPrompt(skills: Skill[], env: SkillEnvironment = {}): string {
  const engine = new ProgressiveDisclosureEngine(skills, env);
  return engine.generateLevel0Prompt();
}

// Get Level 0 skills formatted for system prompt (alias for backward compatibility)
export function formatSkillsForSystemPrompt(skills: Skill[], env: SkillEnvironment = {}): string {
  return generateLevel0SystemPrompt(skills, env);
}

// Get Level 0 skills list as flat array (for tool integration)
export function getSkillsLevel0List(skills: Skill[], env: SkillEnvironment = {}): any[] {
  const engine = new ProgressiveDisclosureEngine(skills, env);
  return engine.getFilteredSkillsLevel0();
}

// Check if a skill should be visible (Level 0 eligibility)
export function shouldShowSkillAtLevel0(skill: Skill, env: SkillEnvironment = {}): boolean {
  // This should use the same logic as shouldShowSkill in skills.service.ts
  // For now, assume all skills are Level 0 eligible if they pass env filter
  return true; // This will be implemented with the actual environment filtering logic
}