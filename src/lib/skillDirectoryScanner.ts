// Skill Directory Scanner
// Implements progressive disclosure and Level 0 filtering according to SKILL.md specification

import path from 'path';
import fs from 'fs';
import matter from 'gray-matter';
import { parseSkillFile, Skill, SkillEnvironment, shouldShowSkill } from '../services/skills.service';

export class SkillDirectoryScanner {
  private skillsDir: string;

  constructor(skillsDir: string = './skills') {
    this.skillsDir = path.resolve(skillsDir);
  }

  async scanSkills(env: SkillEnvironment = {}): Promise<Skill[]> {
    // Level 0 progressive disclosure: only include skills that meet environment criteria
    const skills: Skill[] = [];

    if (!fs.existsSync(this.skillsDir)) {
      console.warn(`[Skills] Skills directory not found: ${this.skillsDir}`);
      return skills;
    }

    // Scan directory recursively for SKILL.md files
    const skillFiles = this.findSkillFiles(this.skillsDir);

    for (const skillFile of skillFiles) {
      const skill = parseSkillFile(skillFile);
      if (!skill) continue;

      // Progressive disclosure filtering
      if (!shouldShowSkill(skill, env)) {
        continue;
      }

      skills.push(skill);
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

  private findSkillFiles(dir: string, relativePath: string = ''): any[] {
    // Find all directories containing SKILL.md files (skills/)
    const files: any[] = [];
    const entries = fs.readdirSync(dir, { withFileTypes: true });

    for (const entry of entries) {
      const fullPath = path.join(dir, entry.name);
      const relPath = path.join(relativePath, entry.name);

      if (entry.isDirectory()) {
        // Check if this directory contains a SKILL.md
        const skillMdPath = path.join(fullPath, 'SKILL.md');
        if (fs.existsSync(skillMdPath)) {
          files.push({
            path: skillMdPath,
            name: entry.name,
            relativePath: relPath,
          });
        }
        // Recurse into subdirectories
        files.push(...this.findSkillFiles(fullPath, relPath));
      }
    }

    return files;
  }
}