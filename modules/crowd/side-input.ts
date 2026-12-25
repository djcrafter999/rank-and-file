const STYLE = `
.rf-side { display: flex; align-items: center; gap: 6px; margin-top: 8px; font: 13px/1.35 system-ui, sans-serif; }
.rf-side[hidden] { display: none; }
.rf-side input { flex: 1; min-width: 0; padding: 4px 6px; border: 1px solid var(--rf-soft); border-radius: 4px;
  background: #fbf6e6; color: var(--rf-ink); font: inherit; }
`;

/**
 * The one line a player types to their side in, in the turn panel.
 *
 * ENGINE-GAP: https://github.com/djcrafter999/rank-and-file/issues/103. Remove
 * when the engine can open the chat box on a module's channel.
 */
export class SideInput {
  readonly element = document.createElement('div');
  private readonly input = document.createElement('input');

  constructor(send: (text: string) => void, maxLength: number) {
    const style = document.createElement('style');
    style.textContent = STYLE;
    const line = document.createElement('label');
    line.className = 'rf-side';
    line.hidden = true;
    this.input.maxLength = maxLength;
    this.input.placeholder = 'Enter sends, Escape closes';
    this.input.addEventListener('keydown', (e) => {
      // Typing is not playing.
      e.stopPropagation();
      if (e.key !== 'Enter' && e.key !== 'Escape') return;
      const text = this.input.value.trim();
      this.input.value = '';
      this.input.blur();
      if (e.key === 'Enter' && text !== '') send(text);
    });
    // A click elsewhere puts the line away and keeps what was typed.
    this.input.addEventListener('blur', () => {
      line.hidden = true;
    });
    line.append('To your side:', this.input);
    this.element.append(style, line);
    this.open = () => {
      line.hidden = false;
      this.input.focus();
    };
  }

  /** Shows the line and starts typing in it. */
  readonly open: () => void;
}
