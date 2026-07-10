// TypeScript interfaces for the Skills Processing system
// following agentskills.io standard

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

export interface SkillDirectoryScanner {
  scanSkills(): Promise<Skill[]>;
}