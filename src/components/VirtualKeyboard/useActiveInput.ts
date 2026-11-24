import { useState, useEffect, useRef, useCallback } from 'react';
import { ActiveInputInfo } from './types';

export function useActiveInput(isKeyboardOpen: boolean) {
  const [activeInput, setActiveInput] = useState<ActiveInputInfo>({
    element: null,
    label: '',
    value: '',
    cursorStart: 0,
    cursorEnd: 0,
  });

  const lastElementRef = useRef<HTMLInputElement | HTMLTextAreaElement | null>(null);

  // Helper to extract human-friendly label for the target input
  const getFieldLabel = (el: HTMLInputElement | HTMLTextAreaElement): string => {
    if (el.placeholder) return el.placeholder;
    if (el.getAttribute('aria-label')) return el.getAttribute('aria-label')!;
    if (el.id) {
      const labelTag = document.querySelector(`label[for="${el.id}"]`);
      if (labelTag && labelTag.textContent) return labelTag.textContent.trim();
    }
    const closestCard = el.closest('[data-panel-title], [aria-label], section, .digital-slate');
    if (closestCard) {
      const heading = closestCard.querySelector('h1, h2, h3, h4, span.font-bold');
      if (heading && heading.textContent) return heading.textContent.trim().slice(0, 30);
    }
    return el.tagName.toLowerCase() === 'textarea' ? 'टेक्स्ट एरिया (Text Box)' : 'इनपुट फ़ील्ड (Input Field)';
  };

  const updateActiveInputState = useCallback((el: HTMLInputElement | HTMLTextAreaElement | null) => {
    if (!el || !document.body.contains(el)) {
      setActiveInput({
        element: null,
        label: 'कोई इनपुट बॉक्स सक्रिय नहीं (No Active Field)',
        value: '',
        cursorStart: 0,
        cursorEnd: 0,
      });
      return;
    }

    lastElementRef.current = el;
    setActiveInput({
      element: el,
      label: getFieldLabel(el),
      value: el.value || '',
      cursorStart: el.selectionStart ?? 0,
      cursorEnd: el.selectionEnd ?? 0,
    });
  }, []);

  // Smoothly scroll active input into visible viewport center
  const scrollToActiveInput = useCallback((el?: HTMLInputElement | HTMLTextAreaElement | null) => {
    const target = el || lastElementRef.current || activeInput.element;
    if (!target) return;

    // Slight timeout allows DOM/drawer animations to stabilize before scrolling
    setTimeout(() => {
      try {
        target.scrollIntoView({
          behavior: 'smooth',
          block: 'center',
          inline: 'nearest',
        });
      } catch {
        // Fallback for older environments
        target.scrollIntoView();
      }
    }, 120);
  }, [activeInput.element]);

  // Track global focus events on input and textarea elements
  useEffect(() => {
    const handleFocus = (e: FocusEvent) => {
      const target = e.target;
      if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) {
        // Ignore file, submit, button, checkbox, radio inputs
        if (target instanceof HTMLInputElement && ['checkbox', 'radio', 'submit', 'button', 'file', 'range', 'color'].includes(target.type)) {
          return;
        }
        updateActiveInputState(target);
        if (isKeyboardOpen) {
          scrollToActiveInput(target);
        }
      }
    };

    const handleSelectionChange = () => {
      const activeEl = document.activeElement;
      if (activeEl instanceof HTMLInputElement || activeEl instanceof HTMLTextAreaElement) {
        lastElementRef.current = activeEl;
        setActiveInput(prev => ({
          ...prev,
          element: activeEl,
          value: activeEl.value || '',
          cursorStart: activeEl.selectionStart ?? 0,
          cursorEnd: activeEl.selectionEnd ?? 0,
        }));
      }
    };

    const handleInput = (e: Event) => {
      const target = e.target;
      if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) {
        setActiveInput(prev => ({
          ...prev,
          element: target,
          value: target.value || '',
          cursorStart: target.selectionStart ?? 0,
          cursorEnd: target.selectionEnd ?? 0,
        }));
      }
    };

    document.addEventListener('focusin', handleFocus, true);
    document.addEventListener('selectionchange', handleSelectionChange, true);
    document.addEventListener('input', handleInput, true);

    return () => {
      document.removeEventListener('focusin', handleFocus, true);
      document.removeEventListener('selectionchange', handleSelectionChange, true);
      document.removeEventListener('input', handleInput, true);
    };
  }, [isKeyboardOpen, scrollToActiveInput, updateActiveInputState]);

  // When keyboard opens, auto-scroll to current element or fallback to the primary app input
  useEffect(() => {
    if (isKeyboardOpen) {
      let target = lastElementRef.current;
      if (!target || !document.body.contains(target)) {
        // Find default primary input if none is currently targeted
        const candidate = document.querySelector<HTMLInputElement | HTMLTextAreaElement>(
          'textarea:not([disabled]):not([readonly]), input[type="text"]:not([disabled]):not([readonly]), input:not([type]):not([disabled]):not([readonly])'
        );
        if (candidate) {
          target = candidate;
          updateActiveInputState(candidate);
        }
      }

      if (target) {
        scrollToActiveInput(target);
      }
    }
  }, [isKeyboardOpen, scrollToActiveInput, updateActiveInputState]);

  // Core insertion engine supporting React controlled inputs
  const injectText = useCallback((textToInsert: string) => {
    let el = lastElementRef.current;
    if (!el || !document.body.contains(el)) {
      // Find fallback visible input
      el = document.querySelector<HTMLInputElement | HTMLTextAreaElement>(
        'textarea:not([disabled]):not([readonly]), input[type="text"]:not([disabled]):not([readonly]), input:not([type]):not([disabled]):not([readonly])'
      );
      if (!el) return;
      lastElementRef.current = el;
      updateActiveInputState(el);
    }

    const start = el.selectionStart ?? el.value.length;
    const end = el.selectionEnd ?? el.value.length;
    const currentVal = el.value || '';
    const updatedVal = currentVal.slice(0, start) + textToInsert + currentVal.slice(end);

    // Call native prototype setter to bypass React 16+ synthetic event overrides
    const prototype = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    const descriptor = Object.getOwnPropertyDescriptor(prototype, 'value');
    if (descriptor && descriptor.set) {
      descriptor.set.call(el, updatedVal);
    } else {
      el.value = updatedVal;
    }

    // Trigger synthetic input and change events for reactive state synchronization
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));

    // Advance cursor immediately after the injected characters
    const newCursor = start + textToInsert.length;
    try {
      el.setSelectionRange(newCursor, newCursor);
    } catch {
      // Some input types do not support setSelectionRange
    }

    el.focus();
    updateActiveInputState(el);
    scrollToActiveInput(el);
  }, [scrollToActiveInput, updateActiveInputState]);

  // Smart Backspace handler with Unicode / Combining Character awareness
  const handleBackspace = useCallback(() => {
    let el = lastElementRef.current;
    if (!el || !document.body.contains(el)) return;

    const start = el.selectionStart ?? el.value.length;
    const end = el.selectionEnd ?? el.value.length;
    const currentVal = el.value || '';

    if (start === 0 && end === 0) return;

    let deleteFrom = start;
    let deleteTo = end;

    if (start === end) {
      // Handle surrogate pairs and combining diacritics
      deleteFrom = Math.max(0, start - 1);
      const prevCode = currentVal.charCodeAt(deleteFrom);
      // If part of a surrogate pair, delete pair
      if (prevCode >= 0xdc00 && prevCode <= 0xdfff && deleteFrom > 0) {
        deleteFrom -= 1;
      }
    }

    const updatedVal = currentVal.slice(0, deleteFrom) + currentVal.slice(deleteTo);

    const prototype = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    const descriptor = Object.getOwnPropertyDescriptor(prototype, 'value');
    if (descriptor && descriptor.set) {
      descriptor.set.call(el, updatedVal);
    } else {
      el.value = updatedVal;
    }

    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));

    try {
      el.setSelectionRange(deleteFrom, deleteFrom);
    } catch {
      // ignore
    }

    el.focus();
    updateActiveInputState(el);
  }, [updateActiveInputState]);

  // Spacebar insertion
  const handleSpace = useCallback(() => {
    injectText(' ');
  }, [injectText]);

  // Enter / Newline handler
  const handleEnter = useCallback(() => {
    const el = lastElementRef.current;
    if (!el) return;

    if (el instanceof HTMLTextAreaElement) {
      injectText('\n');
    } else {
      // Dispatch Enter keyboard event
      el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', keyCode: 13, bubbles: true }));
      el.dispatchEvent(new KeyboardEvent('keyup', { key: 'Enter', code: 'Enter', keyCode: 13, bubbles: true }));
      // If inside a form, optionally trigger form submit
      const form = el.closest('form');
      if (form) {
        form.requestSubmit ? form.requestSubmit() : form.submit();
      }
    }
  }, [injectText]);

  // Clear current field
  const handleClear = useCallback(() => {
    const el = lastElementRef.current;
    if (!el) return;

    const prototype = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    const descriptor = Object.getOwnPropertyDescriptor(prototype, 'value');
    if (descriptor && descriptor.set) {
      descriptor.set.call(el, '');
    } else {
      el.value = '';
    }

    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));

    try {
      el.setSelectionRange(0, 0);
    } catch {
      // ignore
    }

    el.focus();
    updateActiveInputState(el);
  }, [updateActiveInputState]);

  return {
    activeInput,
    injectText,
    handleBackspace,
    handleSpace,
    handleEnter,
    handleClear,
    scrollToActiveInput,
  };
}
