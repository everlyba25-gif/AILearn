import { describe, it, expect } from 'vitest';
import { renderWordDiff } from './text-diff';

describe('renderWordDiff (SurgicalEdit diff, Task 4)', () => {
  it('marks removed words with diff-removed in the original pane', () => {
    const { original } = renderWordDiff('the quick brown fox', 'the slow fox');
    expect(original).toContain('diff-removed');
    expect(original).toContain('quick');
    expect(original).toContain('brown');
  });

  it('marks added words with diff-added in the edited pane', () => {
    const { edited } = renderWordDiff('the quick fox', 'the quick red fox');
    expect(edited).toContain('diff-added');
    expect(edited).toContain('red');
  });

  it('preserves unchanged words without a diff span', () => {
    const { original } = renderWordDiff('keep this', 'keep this');
    expect(original).not.toContain('diff-removed');
    expect(original).not.toContain('diff-added');
  });

  it('escapes HTML in the input', () => {
    const { original } = renderWordDiff('<script>x</script>', 'y');
    expect(original).toContain('&lt;script&gt;');
    expect(original).not.toContain('<script>');
  });
});
