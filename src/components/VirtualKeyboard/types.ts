export type KeyboardLanguage = 'santali' | 'hindi' | 'english';
export type KeyboardLayer = 'normal' | 'shift' | 'matras' | 'symbols';
export type KeyboardMode = 'docked' | 'floating';

export interface KeyItem {
  label: string;
  value?: string;
  type?: 'char' | 'action' | 'modifier' | 'space' | 'backspace' | 'enter' | 'tab' | 'caps' | 'quick_affix';
  width?: 'normal' | 'wide' | 'wider' | 'extra-wide' | 'space';
  subLabel?: string;
  tooltip?: string;
  highlight?: boolean;
}

export interface ActiveInputInfo {
  element: HTMLInputElement | HTMLTextAreaElement | null;
  label: string;
  value: string;
  cursorStart: number;
  cursorEnd: number;
}
