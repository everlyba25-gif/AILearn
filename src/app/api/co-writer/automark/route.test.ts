import { describe, it, expect } from 'vitest';
import { AUTO_MARK_SYSTEM_PROMPT } from './route';

describe('AUTO_MARK_SYSTEM_PROMPT (AI Auto-Mark Task 1)', () => {
  it('defines the circle tag and guidelines', () => {
    expect(AUTO_MARK_SYSTEM_PROMPT).toContain('circle');
    expect(AUTO_MARK_SYSTEM_PROMPT).toContain('<span data-rough-notation="circle">');
  });

  it('defines the highlight tag and guidelines', () => {
    expect(AUTO_MARK_SYSTEM_PROMPT).toContain('highlight');
    expect(AUTO_MARK_SYSTEM_PROMPT).toContain('<span data-rough-notation="highlight">');
  });

  it('defines the box tag and guidelines', () => {
    expect(AUTO_MARK_SYSTEM_PROMPT).toContain('box');
    expect(AUTO_MARK_SYSTEM_PROMPT).toContain('<span data-rough-notation="box">');
  });

  it('defines the underline tag and guidelines', () => {
    expect(AUTO_MARK_SYSTEM_PROMPT).toContain('underline');
    expect(AUTO_MARK_SYSTEM_PROMPT).toContain('<span data-rough-notation="underline">');
  });

  it('defines the bracket tag and guidelines', () => {
    expect(AUTO_MARK_SYSTEM_PROMPT).toContain('bracket');
    expect(AUTO_MARK_SYSTEM_PROMPT).toContain('<span data-rough-notation="bracket">');
  });

  it('enforces core rules like no modifications and restraint', () => {
    expect(AUTO_MARK_SYSTEM_PROMPT).toContain('Exercise Restraint');
    expect(AUTO_MARK_SYSTEM_PROMPT).toContain('No Modifications');
    expect(AUTO_MARK_SYSTEM_PROMPT).toContain('Tag Placement');
  });
});
