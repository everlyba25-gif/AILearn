import { describe, it, expect } from 'vitest';
import {
  createStack,
  push,
  undo,
  redo,
  canUndo,
  canRedo,
  current,
} from './undo-redo';

describe('undo/redo stack (Task 5)', () => {
  it('starts at the initial value with no undo/redo', () => {
    const s = createStack('a');
    expect(current(s)).toBe('a');
    expect(canUndo(s)).toBe(false);
    expect(canRedo(s)).toBe(false);
  });

  it('push adds a new entry and enables undo', () => {
    let s = createStack('a');
    s = push(s, 'b');
    expect(current(s)).toBe('b');
    expect(canUndo(s)).toBe(true);
    expect(canRedo(s)).toBe(false);
  });

  it('push ignores identical consecutive values', () => {
    let s = createStack('a');
    s = push(s, 'a');
    expect(s.entries.length).toBe(1);
  });

  it('undo/redo move the pointer without losing history', () => {
    let s = createStack('a');
    s = push(s, 'b');
    s = push(s, 'c');
    s = undo(s); // -> b
    expect(current(s)).toBe('b');
    expect(canRedo(s)).toBe(true);
    s = redo(s); // -> c
    expect(current(s)).toBe('c');
  });

  it('undo at the start is a no-op', () => {
    const s = createStack('a');
    expect(undo(s)).toBe(s);
  });

  it('branching after undo drops the redo tail', () => {
    let s = createStack('a');
    s = push(s, 'b');
    s = push(s, 'c');
    s = undo(s); // -> b
    s = push(s, 'd'); // should drop 'c'
    expect(current(s)).toBe('d');
    expect(canRedo(s)).toBe(false);
    expect(s.entries).toEqual(['a', 'b', 'd']);
  });
});
