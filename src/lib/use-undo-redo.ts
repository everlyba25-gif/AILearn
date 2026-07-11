/**
 * Minimal undo/redo stack hook for the Co-Writer editor (Task 5).
 * Wraps the pure stack logic in `undo-redo.ts` so history survives edits.
 */

import { useCallback, useState } from 'react';
import {
  createStack,
  push,
  undo as undoStack,
  redo as redoStack,
  canUndo as stackCanUndo,
  canRedo as stackCanRedo,
  current,
  type UndoStack,
} from './undo-redo';

export function useUndoRedo(initial: string) {
  const [stack, setStack] = useState<UndoStack>(() => createStack(initial));
  const state = current(stack);

  const set = useCallback((value: string) => {
    setStack((s) => push(s, value));
  }, []);

  const undo = useCallback(() => setStack((s) => undoStack(s)), []);
  const redo = useCallback(() => setStack((s) => redoStack(s)), []);

  return {
    state,
    set,
    undo,
    redo,
    canUndo: stackCanUndo(stack),
    canRedo: stackCanRedo(stack),
  };
}
