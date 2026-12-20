import { describe, expect, it } from 'vitest';
import { getNextTabId, getNextTabIndex } from './tabNavigation';

describe('tabNavigation', () => {
  it('moves forward and backward with wrap-around on ArrowRight and ArrowLeft', () => {
    const tabs = ['simulator', 'exporter', 'validator', 'live'] as const;

    expect(getNextTabId(tabs, 'simulator', 'ArrowRight')).toBe('exporter');
    expect(getNextTabId(tabs, 'live', 'ArrowRight')).toBe('simulator');
    expect(getNextTabId(tabs, 'simulator', 'ArrowLeft')).toBe('live');
    expect(getNextTabId(tabs, 'validator', 'ArrowLeft')).toBe('exporter');
  });

  it('jumps to first and last tabs on Home and End', () => {
    const tabs = ['session-json', 'ts-browser', 'py-websockets', 'node-token', 'openai-migration', 'rest-tts'] as const;

    expect(getNextTabId(tabs, 'node-token', 'Home')).toBe('session-json');
    expect(getNextTabId(tabs, 'session-json', 'Home')).toBe('session-json');
    expect(getNextTabId(tabs, 'session-json', 'End')).toBe('rest-tts');
    expect(getNextTabId(tabs, 'rest-tts', 'End')).toBe('rest-tts');
  });

  it('ignores unrelated keys and invalid bounds safely', () => {
    const tabs = ['session', 'tools'] as const;

    expect(getNextTabId(tabs, 'session', 'Enter')).toBeNull();
    expect(getNextTabId(tabs, 'session', 'Tab')).toBeNull();
    expect(getNextTabId(tabs, 'session', 'ArrowDown')).toBeNull();
    expect(getNextTabIndex(0, 0, 'ArrowRight')).toBeNull();
    expect(getNextTabIndex(-1, 2, 'ArrowRight')).toBeNull();
    expect(getNextTabIndex(2, 2, 'ArrowLeft')).toBeNull();
  });

  it('handles single-tab lists without throwing', () => {
    expect(getNextTabIndex(0, 1, 'ArrowRight')).toBe(0);
    expect(getNextTabIndex(0, 1, 'ArrowLeft')).toBe(0);
    expect(getNextTabIndex(0, 1, 'Home')).toBe(0);
    expect(getNextTabIndex(0, 1, 'End')).toBe(0);
  });
});
