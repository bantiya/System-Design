import { describe, expect, it } from 'vitest';
import { resolveTextAnchor } from './anchoring';

describe('resolveTextAnchor', () => {
  it('uses a valid saved offset for an exact quote', () => {
    const text = 'A passage lives here.';
    expect(resolveTextAnchor(text, { quote: 'passage', prefix: 'A ', suffix: ' lives', start: 2, end: 9 })).toEqual([2, 9]);
  });

  it('uses prefix and suffix context to pick a repeated quote after content shifts', () => {
    const text = 'First topic: shared phrase ends. Second topic: shared phrase continues.';
    expect(resolveTextAnchor(text, { quote: 'shared phrase', prefix: 'First topic: ', suffix: ' ends.', start: 0, end: 13 })).toEqual([13, 26]);
  });

  it('leaves repeated quotes unresolved when context cannot disambiguate them', () => {
    const text = 'shared phrase and shared phrase';
    expect(resolveTextAnchor(text, { quote: 'shared phrase', prefix: '', suffix: '', start: 1, end: 14 })).toBeNull();
  });

  it('maps collapsed whitespace back to the original text offsets', () => {
    const text = 'before a revised\n   phrase after';
    const start = text.indexOf('revised');
    expect(resolveTextAnchor(text, { quote: 'revised phrase', prefix: 'before a ', suffix: ' after', start: 0, end: 14 })).toEqual([start, start + 'revised\n   phrase'.length]);
  });

  it('does not attach when the quote no longer exists', () => {
    expect(resolveTextAnchor('The passage changed completely.', { quote: 'missing text', prefix: 'before', suffix: 'after', start: 5, end: 17 })).toBeNull();
  });
});
