/**
 * Pure undo/redo stack logic for the Co-Writer editor (Task 5).
 * Framework-agnostic so it is unit-testable; the React hook `useUndoRedo`
 * wraps this.
 */

export interface UndoStack {
  entries: string[];
  index: number;
}

export function createStack(initial: string): UndoStack {
  return { entries: [initial], index: 0 };
}

/** Push a new value, dropping any redo tail. No-op if identical to current. */
export function push(stack: UndoStack, value: string): UndoStack {
  if (value === stack.entries[stack.index]) return stack;
  const entries = stack.entries.slice(0, stack.index + 1);
  entries.push(value);
  return { entries, index: entries.length - 1 };
}

export function undo(stack: UndoStack): UndoStack {
  if (stack.index <= 0) return stack;
  return { ...stack, index: stack.index - 1 };
}

export function redo(stack: UndoStack): UndoStack {
  if (stack.index >= stack.entries.length - 1) return stack;
  return { ...stack, index: stack.index + 1 };
}

export function canUndo(stack: UndoStack): boolean {
  return stack.index > 0;
}

export function canRedo(stack: UndoStack): boolean {
  return stack.index < stack.entries.length - 1;
}

export function current(stack: UndoStack): string {
  return stack.entries[stack.index];
}
