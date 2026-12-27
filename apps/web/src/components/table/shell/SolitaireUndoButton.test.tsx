import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { SolitaireUndoButton } from './SolitaireUndoButton';

describe('SolitaireUndoButton', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.append(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  it('shows real undo presses in a focusable control and disables it at zero', () => {
    const onUndo = vi.fn();
    act(() => root.render(<SolitaireUndoButton depth={3} testId="undo" onUndo={onUndo} />));

    const button = container.querySelector<HTMLButtonElement>('[data-testid="undo"]')!;
    expect(button.textContent).toBe('بازگرداندن · ۳ حرکت');
    expect(button.disabled).toBe(false);
    button.focus();
    expect(document.activeElement).toBe(button);
    act(() => button.click());
    expect(onUndo).toHaveBeenCalledOnce();

    act(() => root.render(<SolitaireUndoButton depth={0} testId="undo" onUndo={onUndo} />));
    expect(button.textContent).toBe('بازگرداندن · ۰ حرکت');
    expect(button.disabled).toBe(true);
  });
});
