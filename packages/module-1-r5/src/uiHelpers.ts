// Pure UI helpers for the single-file app (v0.4.10), tested here and
// mirrored in plain JavaScript in r5-generator.html (the HTML cannot
// import TypeScript modules, so the two copies must stay in step).
// None of these touch the .docx bytes: sharing re-uses the same Blob
// the download button saves.

/** True for iPhone / iPad / iPod user-agent strings. */
export function isIOSDevice(userAgent: string): boolean {
  return /iPad|iPhone|iPod/.test(userAgent || '');
}

export interface ShareNavigator {
  share?: (data: { files: unknown[] }) => unknown;
  canShare?: (data: { files: unknown[] }) => boolean;
}

/**
 * True only when the browser can share this exact file (Web Share API
 * level 2). Every failure mode — no navigator.share, no canShare,
 * canShare says no, canShare throws — is false, never an exception,
 * so the Share button simply does not appear on browsers that cannot
 * do it. The caller passes the real File object (same Blob as the
 * download path), so a "true" here means the share sheet will accept
 * the file it is handed.
 */
export function canShareFile(
  nav: ShareNavigator | null | undefined,
  file: unknown,
): boolean {
  try {
    return !!(
      nav &&
      typeof nav.share === 'function' &&
      typeof nav.canShare === 'function' &&
      nav.canShare({ files: [file] })
    );
  } catch {
    return false;
  }
}

export interface ScrollTarget {
  scrollIntoView?: (options?: { behavior?: string; block?: string }) => void;
  focus?: (options?: { preventScroll?: boolean }) => void;
  disabled?: boolean;
}

export interface ScrollDocument {
  getElementById: (id: string) => ScrollTarget | null;
}

/**
 * Bring the "Continue to Generate" button to the user after a bulk
 * approve, instead of leaving them at the top of the 61-item list.
 * Smooth scroll, centred, with a plain scrollIntoView() fallback for
 * browsers that reject the options object, and no scrollIntoView at
 * all. Focus moves to the button when it is enabled; a still-disabled
 * button (gate blocked) is scrolled to but not focused, because a
 * disabled button cannot take focus — the blocking reason is printed
 * next to it, so the user lands exactly where the next action is.
 * Scrolling and focus are conveniences: they never throw. Returns
 * false only when the button does not exist.
 */
export function scrollToNextStep(
  doc: ScrollDocument,
  buttonId = 'continue-to-generate',
): boolean {
  const el = doc.getElementById(buttonId);
  if (!el) return false;
  try {
    if (typeof el.scrollIntoView === 'function') {
      try {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      } catch {
        el.scrollIntoView();
      }
    }
  } catch {
    // Scrolling is a convenience — never block the review.
  }
  try {
    if (!el.disabled && typeof el.focus === 'function') {
      el.focus({ preventScroll: true });
    }
  } catch {
    // Focus is a convenience — never block the review.
  }
  return true;
}
