import type { KeyboardEvent } from 'react';

const FOCUSABLE_SELECTOR =
  'input:not([type="hidden"]):not([type="file"]):not([disabled]):not([readonly]), select:not([disabled]), textarea:not([disabled])';

function getFocusableFields(form: HTMLElement): HTMLElement[] {
  return Array.from(form.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter((el) => {
    if (el.getAttribute('data-skip-nav') === 'true') return false;
    const rect = el.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  });
}

function focusAndSelect(el: HTMLElement): void {
  el.focus();
  if (el instanceof HTMLInputElement && (el.type === 'text' || el.type === 'search' || el.type === 'tel')) {
    try {
      el.select();
    } catch {
      // ignore
    }
  }
}

function findSpatialNeighbor(
  current: HTMLElement,
  fields: HTMLElement[],
  dir: 'up' | 'down' | 'left' | 'right'
): HTMLElement | null {
  const cRect = current.getBoundingClientRect();
  const cx = cRect.left + cRect.width / 2;
  const cy = cRect.top + cRect.height / 2;

  let best: HTMLElement | null = null;
  let bestScore = Infinity;

  for (const el of fields) {
    if (el === current) continue;
    const r = el.getBoundingClientRect();
    const x = r.left + r.width / 2;
    const y = r.top + r.height / 2;
    const dx = x - cx;
    const dy = y - cy;

    let valid = false;
    let primary = 0;
    let secondary = 0;

    if (dir === 'right') {
      valid = dx > 12 && Math.abs(dy) < 42;
      primary = dx;
      secondary = Math.abs(dy) * 3;
    } else if (dir === 'left') {
      valid = dx < -12 && Math.abs(dy) < 42;
      primary = -dx;
      secondary = Math.abs(dy) * 3;
    } else if (dir === 'down') {
      valid = dy > 16;
      primary = dy;
      secondary = Math.abs(dx) * 1.4;
    } else {
      valid = dy < -16;
      primary = -dy;
      secondary = Math.abs(dx) * 1.4;
    }

    if (!valid) continue;
    const score = primary + secondary;
    if (score < bestScore) {
      bestScore = score;
      best = el;
    }
  }

  return best;
}

/**
 * Rapid keyboard entry handler for invoice & settlement forms:
 * - Numpad Enter (and regular Enter on single-line inputs) advances to the next input field.
 * - Ctrl/Cmd+Enter lets the form submit from any field.
 * - ArrowUp / ArrowDown / ArrowLeft / ArrowRight move between fields (while preserving normal cursor
 *   editing inside text/textarea inputs when not at the boundary).
 */
export function handleRapidFormKeyDown(e: KeyboardEvent<HTMLFormElement>): void {
  const target = e.target;
  if (!(target instanceof HTMLElement)) return;
  if (e.altKey) return;

  const isTextarea = target instanceof HTMLTextAreaElement;
  const isInput = target instanceof HTMLInputElement;
  const isSelect = target instanceof HTMLSelectElement;

  if (!isInput && !isSelect && !isTextarea) return;

  // Ctrl+Enter or Cmd+Enter submits the form immediately.
  if ((e.ctrlKey || e.metaKey) && (e.key === 'Enter' || e.code === 'NumpadEnter')) {
    e.preventDefault();
    e.currentTarget.requestSubmit();
    return;
  }

  const fields = getFocusableFields(e.currentTarget);
  const idx = fields.indexOf(target);
  if (idx === -1) return;

  // Enter / Numpad Enter moves to next box (except plain Enter inside textarea for newlines).
  const isNumpadEnter = e.code === 'NumpadEnter';
  if ((e.key === 'Enter' || isNumpadEnter) && (!isTextarea || isNumpadEnter)) {
    if (idx < fields.length - 1) {
      e.preventDefault();
      focusAndSelect(fields[idx + 1]);
    }
    return;
  }

  // Four-direction arrow key navigation.
  if (
    e.key !== 'ArrowUp' &&
    e.key !== 'ArrowDown' &&
    e.key !== 'ArrowLeft' &&
    e.key !== 'ArrowRight'
  ) {
    return;
  }

  // Keep native arrow behavior inside open <select> dropdowns only when using Up/Down.
  if (isSelect && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
    return;
  }

  // Keep natural horizontal cursor movement inside text inputs unless already at the edge.
  if ((isInput && target.type !== 'number' && target.type !== 'checkbox') || isTextarea) {
    const valLen = target.value.length;
    const selStart = target.selectionStart ?? 0;
    const selEnd = target.selectionEnd ?? 0;
    const isAllSelected = valLen > 0 && selStart === 0 && selEnd === valLen;

    if (e.key === 'ArrowLeft' && !isAllSelected && selStart > 0) return;
    if (e.key === 'ArrowRight' && !isAllSelected && selEnd < valLen) return;

    if (isTextarea && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
      const before = target.value.slice(0, selStart);
      const after = target.value.slice(selEnd);
      if (e.key === 'ArrowUp' && before.includes('\n')) return;
      if (e.key === 'ArrowDown' && after.includes('\n')) return;
    }
  }

  const dir =
    e.key === 'ArrowUp'
      ? 'up'
      : e.key === 'ArrowDown'
        ? 'down'
        : e.key === 'ArrowLeft'
          ? 'left'
          : 'right';

  const neighbor = findSpatialNeighbor(target, fields, dir);
  if (neighbor) {
    e.preventDefault();
    focusAndSelect(neighbor);
    return;
  }

  // Fallback to sequential next/previous if no strict spatial match in that row/column.
  const isRtl = document.documentElement.dir === 'rtl';
  if (dir === 'right' || dir === 'left') {
    const goForward = isRtl ? dir === 'left' : dir === 'right';
    const nextIdx = goForward ? idx + 1 : idx - 1;
    if (nextIdx >= 0 && nextIdx < fields.length) {
      e.preventDefault();
      focusAndSelect(fields[nextIdx]);
    }
  } else {
    const nextIdx = dir === 'down' ? idx + 1 : idx - 1;
    if (nextIdx >= 0 && nextIdx < fields.length) {
      e.preventDefault();
      focusAndSelect(fields[nextIdx]);
    }
  }
}
