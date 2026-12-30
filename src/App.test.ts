import { describe, expect, it } from 'vitest';
import { App } from './App';

describe('App scaffold', () => {
  it('exports the root App component function', () => {
    expect(typeof App).toBe('function');
  });
});
