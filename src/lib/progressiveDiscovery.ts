// Progressive Discovery Engine
// Implements skill auto-triggering and discovery based on user queries
// Follows agentskills.io progressive discovery specification

import { Skill, SkillEnvironment, getSuggestedSkills, shouldAutoTriggerSkill } from '../services/skills.service';

export class ProgressiveDiscoveryEngine {
  private skills: Skill[] = [];
  private env: SkillEnvironment = {};

  constructor(skills: Skill[], env: SkillEnvironment = {}) {
    this.skills = skills;
    this.env = env;
  }

  // Find skills relevant to a user query using NLP matching
  matchSkillsByQuery(query: string): any[] {
    const skills = this.skills.map(skill => skill.level0);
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

  // Get top N suggested skills for a query
  getSuggestedSkills(query: string, maxResults: number = 5): any[] {
    return this.matchSkillsByQuery(query).slice(0, maxResults);
  }

  // Check if a query should auto-trigger a specific skill
  shouldAutoTriggerSkill(query: string, skillName: string): boolean {
    const skill = this.skills.find(s => s.metadata.name === skillName);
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

  // Get auto-triggered skills for a query
  getAutoTriggeredSkills(query: string): any[] {
    const triggered = [];
    for (const skill of this.skills) {
      if (this.shouldAutoTriggerSkill(query, skill.metadata.name)) {
        triggered.push(skill.level0);
      }
    }
    return triggered;
  }

  // Get skills formatted for system prompt (alias)
  getSystemPromptSkills(): any[] {
    return this.skills.map(skill => skill.level0);
  }
}

// Helper function to run progressive discovery
export function runProgressiveDiscovery(skills: Skill[], query: string, env: SkillEnvironment = {}): {
  suggestedSkills: any[];
  autoTriggeredSkills: any[];
  matchedSkills: any[];
} {
  const engine = new ProgressiveDiscoveryEngine(skills, env);

  return {
    suggestedSkills: engine.getSuggestedSkills(query),
    autoTriggeredSkills: engine.getAutoTriggeredSkills(query),
    matchedSkills: engine.matchSkillsByQuery(query),
  };
}

// Get skills matching a query (alias for matchSkillsByQuery)
export function getSkillsMatchingQuery(skills: Skill[], query: string, env: SkillEnvironment = {}): any[] {
  const engine = new ProgressiveDiscoveryEngine(skills, env);
  return engine.matchSkillsByQuery(query);
}

// Get auto-triggered skills for a query (alias for getAutoTriggeredSkills)
export function getAutoTriggeredSkills(skills: Skill[], query: string, env: SkillEnvironment = {}): any[] {
  const engine = new ProgressiveDiscoveryEngine(skills, env);
  return engine.getAutoTriggeredSkills(query);
}