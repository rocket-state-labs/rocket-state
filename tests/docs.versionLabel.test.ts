import { describe, expect, it } from 'vitest';
import { toDocsLabel } from '../docs/.vitepress/docsVersion';

describe('the version label of the docs', () => {
  it('shows a release by its major and minor, since a patch changes no page', () => {
    expect(toDocsLabel('1.4.2')).toBe('1.4');
    expect(toDocsLabel('0.1.0')).toBe('0.1');
    expect(toDocsLabel('12.30.7')).toBe('12.30');
  });

  it('names the stage of a pre-release, so that its pages are never taken for a release', () => {
    expect(toDocsLabel('0.1.0-alpha.0')).toBe('0.1 alpha');
    expect(toDocsLabel('0.1.0-alpha.10')).toBe('0.1 alpha');
    expect(toDocsLabel('0.1.0-beta.2')).toBe('0.1 beta');
    expect(toDocsLabel('2.0.0-rc.1')).toBe('2.0 rc');
  });

  it('calls a pre-release whose stage is only a number a pre-release', () => {
    expect(toDocsLabel('1.0.0-0')).toBe('1.0 pre-release');
  });

  it('leaves build metadata out', () => {
    expect(toDocsLabel('1.4.2+build.7')).toBe('1.4');
    expect(toDocsLabel('0.1.0-alpha.3+sha.5114f85')).toBe('0.1 alpha');
  });

  it('shows anything that is no version as it is', () => {
    expect(toDocsLabel('next')).toBe('next');
    expect(toDocsLabel('1.4')).toBe('1.4');
  });
});
