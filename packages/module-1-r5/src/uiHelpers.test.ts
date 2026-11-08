import { describe, expect, it, vi } from 'vitest';
import { canShareFile, isIOSDevice, scrollToNextStep } from './uiHelpers';

describe('isIOSDevice (v0.4.10)', () => {
  it('iPhone, iPad and iPod user agents are iOS', () => {
    expect(
      isIOSDevice(
        'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1',
      ),
    ).toBe(true);
    expect(isIOSDevice('Mozilla/5.0 (iPad; CPU OS 18_0 like Mac OS X) AppleWebKit/605.1.15')).toBe(true);
    expect(isIOSDevice('Mozilla/5.0 (iPod touch; CPU iPhone OS 17_0 like Mac OS X)')).toBe(true);
  });
  it('desktop and Android user agents are not iOS; empty is not iOS', () => {
    expect(
      isIOSDevice('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/130.0 Safari/537.36'),
    ).toBe(false);
    expect(
      isIOSDevice('Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/130.0 Mobile Safari/537.36'),
    ).toBe(false);
    expect(isIOSDevice('')).toBe(false);
  });
});

describe('canShareFile (v0.4.10)', () => {
  const file = { name: 'Plan-Summary-12345600.docx', type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' };
  it('true only when navigator.share and canShare both exist and canShare accepts the file', () => {
    expect(canShareFile({ share: () => {}, canShare: () => true }, file)).toBe(true);
  });
  it('false without share, without canShare, or when canShare refuses the file', () => {
    expect(canShareFile({ canShare: () => true }, file)).toBe(false);
    expect(canShareFile({ share: () => {} }, file)).toBe(false);
    expect(canShareFile({ share: () => {}, canShare: () => false }, file)).toBe(false);
    expect(canShareFile(null, file)).toBe(false);
    expect(canShareFile(undefined, file)).toBe(false);
  });
  it('false, never an exception, when canShare throws', () => {
    expect(
      canShareFile(
        {
          share: () => {},
          canShare: () => {
            throw new Error('boom');
          },
        },
        file,
      ),
    ).toBe(false);
  });
});

describe('scrollToNextStep (v0.4.10)', () => {
  it('smooth-scrolls the button into the centre and focuses it when enabled', () => {
    const el = { scrollIntoView: vi.fn(), focus: vi.fn(), disabled: false };
    const doc = { getElementById: vi.fn(() => el) };
    expect(scrollToNextStep(doc)).toBe(true);
    expect(doc.getElementById).toHaveBeenCalledWith('continue-to-generate');
    expect(el.scrollIntoView).toHaveBeenCalledWith({ behavior: 'smooth', block: 'center' });
    expect(el.focus).toHaveBeenCalledWith({ preventScroll: true });
  });
  it('scrolls a still-disabled button but does not focus it (a disabled button cannot take focus)', () => {
    const el = { scrollIntoView: vi.fn(), focus: vi.fn(), disabled: true };
    const doc = { getElementById: () => el };
    expect(scrollToNextStep(doc)).toBe(true);
    expect(el.scrollIntoView).toHaveBeenCalledTimes(1);
    expect(el.focus).not.toHaveBeenCalled();
  });
  it('falls back to a plain scrollIntoView() when the options call throws', () => {
    const el = {
      scrollIntoView: vi.fn((opts?: unknown) => {
        if (opts) throw new Error('no smooth scrolling here');
      }),
      focus: vi.fn(),
      disabled: false,
    };
    const doc = { getElementById: () => el };
    expect(scrollToNextStep(doc)).toBe(true);
    expect(el.scrollIntoView).toHaveBeenCalledTimes(2);
    expect(el.scrollIntoView).toHaveBeenNthCalledWith(1, { behavior: 'smooth', block: 'center' });
    expect(el.scrollIntoView).toHaveBeenNthCalledWith(2);
  });
  it('returns false when the button does not exist; never throws when scroll/focus are missing', () => {
    expect(scrollToNextStep({ getElementById: () => null })).toBe(false);
    const el = { disabled: false };
    expect(scrollToNextStep({ getElementById: () => el })).toBe(true);
  });
});
