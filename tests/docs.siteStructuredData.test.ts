import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  docTrail,
  organizationData,
  repositoryAddress,
  softwareSourceCodeData,
  techArticleData,
  websiteData,
  type PackageFacts,
} from '../docs/.vitepress/siteStructuredData';

/**
 * The structured data of the home page and of every docs page: each fact of the project read from
 * `package.json`, never typed; every builder checked for what its schema.org type needs.
 */
const packageJson = JSON.parse(
  readFileSync(new URL('../package.json', import.meta.url), 'utf8'),
) as {
  name: string;
  description: string;
  license: string;
  repository: { url: string };
};
const facts: PackageFacts = {
  name: packageJson.name,
  description: packageJson.description,
  license: packageJson.license,
  repository: packageJson.repository.url,
};

describe('the home page says what the site and the project are', () => {
  it('a WebSite with its name and address', () => {
    expect(websiteData()).toEqual({
      '@context': 'https://schema.org',
      '@type': 'WebSite',
      name: 'Rocket State',
      url: 'https://rocket-state.com/',
    });
  });

  it('an Organization with a logo a crawler can fetch, and its repository and package', () => {
    const data = organizationData(facts);
    expect(data['@type']).toBe('Organization');
    expect((data['logo'] as Record<string, unknown>)['width']).toBeGreaterThanOrEqual(112);
    expect(data['sameAs']).toEqual([
      repositoryAddress(packageJson.repository.url),
      `https://www.npmjs.com/package/${packageJson.name}`,
    ]);
  });

  it('a SoftwareSourceCode, each field read from package.json', () => {
    expect(softwareSourceCodeData(facts)).toMatchObject({
      '@type': 'SoftwareSourceCode',
      description: packageJson.description,
      codeRepository: repositoryAddress(packageJson.repository.url),
      programmingLanguage: 'TypeScript',
      license: `https://spdx.org/licenses/${packageJson.license}.html`,
    });
    expect(repositoryAddress('git+https://github.com/a/b.git')).toBe('https://github.com/a/b');
  });
});

describe('a page of the docs', () => {
  it('is a TechArticle with its headline, description, last change and publisher', () => {
    const data = techArticleData({
      title: 'Install',
      description: 'One package.',
      url: '/learn/install',
      lastUpdated: Date.UTC(2026, 11, 10, 19, 58, 3),
    });
    expect(data).toMatchObject({
      '@type': 'TechArticle',
      headline: 'Install',
      description: 'One package.',
      url: 'https://rocket-state.com/learn/install',
      dateModified: '2026-12-10T19:58:03+00:00',
    });
    expect((data['publisher'] as Record<string, unknown>)['@type']).toBe('Organization');
    expect(
      techArticleData({ title: 'T', description: 'D', url: '/x' })['dateModified'],
    ).toBeUndefined();
  });

  it("is placed by the header's parts: the site, the part, the page", () => {
    const nav = [
      { text: 'Why', link: '/why/', activeMatch: '^/why/' },
      { text: 'Libraries', activeMatch: '^/libraries/' },
      { text: 'Engine', link: '/learn/quickstart', activeMatch: '^/(learn|from|recipes)/' },
    ];
    expect(docTrail({ title: 'Install', url: '/learn/install' }, nav)).toEqual([
      { name: 'Rocket State', path: '/' },
      { name: 'Engine', path: '/learn/quickstart' },
      { name: 'Install', path: '/learn/install' },
    ]);
    expect(docTrail({ title: 'Redux', url: '/libraries/redux/' }, nav)[1]).toEqual({
      name: 'Libraries',
      path: '/libraries/',
    });
    expect(docTrail({ title: 'The case for it', url: '/why/' }, nav)).toHaveLength(2);
  });
});
