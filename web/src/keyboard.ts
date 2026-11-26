import { icons } from './icons';

export interface KeyboardCallbacks {
  onChar: (char: string) => void;
  onBackspace: () => void;
  onSearch: () => void;
}

const LETTER_ROWS = [
  ['q', 'w', 'e', 'r', 't', 'y', 'u', 'i', 'o', 'p'],
  ['a', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l'],
  ['z', 'x', 'c', 'v', 'b', 'n', 'm'],
];

const NUMBER_ROWS = [
  ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'],
  ['-', '/', ':', ';', '(', ')', '$', '&', '@', '"'],
  ['.', ',', '?', '!', "'"],
];

export class IOSKeyboard {
  private container: HTMLElement;
  private callbacks: KeyboardCallbacks;
  private numericMode = false;
  private shiftOn = false;
  private isOpen = false;
  private flashTimers = new Map<HTMLElement, number>();

  constructor(container: HTMLElement, callbacks: KeyboardCallbacks) {
    this.container = container;
    this.callbacks = callbacks;
    this.render();
  }

  public setOpen(open: boolean): void {
    this.isOpen = open;
    this.container.classList.toggle('is-open', open);
    this.container.setAttribute('aria-hidden', String(!open));
  }

  public getOpen(): boolean {
    return this.isOpen;
  }

  public flashKey(keyLabel: string): void {
    const normalized = keyLabel === ' ' ? 'space' : keyLabel.toLowerCase();
    const el = this.container.querySelector<HTMLElement>(
      `[data-key="${CSS.escape(normalized)}"]`
    );
    if (!el) return;
    el.classList.add('is-pressed');
    const prev = this.flashTimers.get(el);
    if (prev) window.clearTimeout(prev);
    const timer = window.setTimeout(() => {
      el.classList.remove('is-pressed');
      this.flashTimers.delete(el);
    }, 130);
    this.flashTimers.set(el, timer);
  }

  private render(): void {
    const rows = this.numericMode ? NUMBER_ROWS : LETTER_ROWS;

    const row1 = rows[0]
      .map((k) => this.renderCharKey(k))
      .join('');

    const row2 = rows[1]
      .map((k) => this.renderCharKey(k))
      .join('');

    const row3Letters = rows[2]
      .map((k) => this.renderCharKey(k))
      .join('');

    const leftMod = this.numericMode
      ? `<button type="button" class="kb-key kb-key-util kb-key-mod" data-action="noop">#+=</button>`
      : `<button type="button" class="kb-key kb-key-util kb-key-mod${this.shiftOn ? ' is-shifted' : ''}" data-action="shift" aria-label="Shift">${icons.kbShift}</button>`;

    this.container.innerHTML = `
      <div class="kb-inner">
        <div class="kb-row kb-row-1">${row1}</div>
        <div class="kb-row ${this.numericMode ? 'kb-row-1' : 'kb-row-2'}">${row2}</div>
        <div class="kb-row kb-row-3">
          ${leftMod}
          <div class="kb-row-3-center">${row3Letters}</div>
          <button type="button" class="kb-key kb-key-util kb-key-mod" data-action="backspace" data-key="backspace" aria-label="Delete">
            ${icons.kbBackspace}
          </button>
        </div>
        <div class="kb-row kb-row-4">
          <button type="button" class="kb-key kb-key-util kb-key-num" data-action="toggle-num">
            ${this.numericMode ? 'ABC' : '123'}
          </button>
          <button type="button" class="kb-key kb-key-space" data-action="space" data-key="space">
            space
          </button>
          <button type="button" class="kb-key kb-key-search" data-action="search" data-key="enter">
            Search
          </button>
        </div>
        <div class="kb-footer" aria-hidden="true">
          <span class="kb-footer-icon">${icons.kbGlobe}</span>
          <span class="kb-footer-icon">${icons.kbMic}</span>
        </div>
      </div>
    `;

    this.bindEvents();
  }

  private renderCharKey(rawChar: string): string {
    const display = !this.numericMode && this.shiftOn ? rawChar.toUpperCase() : rawChar;
    return `<button type="button" class="kb-key kb-key-char" data-char="${display}" data-key="${rawChar.toLowerCase()}">${display}</button>`;
  }

  private bindEvents(): void {
    const keys = this.container.querySelectorAll<HTMLButtonElement>('.kb-key');
    keys.forEach((btn) => {
      btn.addEventListener('pointerdown', (e) => {
        // Prevent stealing focus from search input
        e.preventDefault();
        btn.classList.add('is-pressed');
      });

      const release = () => btn.classList.remove('is-pressed');
      btn.addEventListener('pointerup', release);
      btn.addEventListener('pointerleave', release);
      btn.addEventListener('pointercancel', release);

      btn.addEventListener('click', (e) => {
        e.preventDefault();
        const char = btn.dataset.char;
        const action = btn.dataset.action;

        if (char !== undefined) {
          this.callbacks.onChar(char);
          if (this.shiftOn) {
            this.shiftOn = false;
            this.render();
          }
          return;
        }

        if (action === 'backspace') {
          this.callbacks.onBackspace();
        } else if (action === 'space') {
          this.callbacks.onChar(' ');
        } else if (action === 'search') {
          this.callbacks.onSearch();
        } else if (action === 'shift') {
          this.shiftOn = !this.shiftOn;
          this.render();
        } else if (action === 'toggle-num') {
          this.numericMode = !this.numericMode;
          this.shiftOn = false;
          this.render();
        }
      });
    });
  }
}
