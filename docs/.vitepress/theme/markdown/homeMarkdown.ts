import packageFile from '../../../../package.json';
import sizeLimits from '../../../../.size-limit.json';
import { LINE_SUMMARIES } from '../components/compatibilityData';
import { countReleases } from '../hub/libraryFacts';
import { LIBRARIES } from '../libraries/libraries';

/**
 * The home page's Markdown copy (`/index.md`): the home page is drawn, not written, so its copy is
 * an overview of the product in words, for a coding agent that reads the site's Markdown first.
 * Every figure in it is read from the repository, as the home page reads it.
 */
interface Limit {
  path: string | string[];
  limit: string;
}

function coreLimit(): string {
  return (sizeLimits as Limit[]).find((entry) => entry.path === 'dist/index.js')?.limit ?? '';
}

function reactRange(): string {
  return LINE_SUMMARIES.find((line) => line.id === 'react')?.range ?? '';
}

/** Every library an adapter serves, with its pages and the releases tested. */
function libraryList(): string {
  return LIBRARIES.filter((library) => library.id !== 'rocket')
    .map((library) => `- [${library.name}](https://rocket-state.com${library.link}): \`${library.entry}\``)
    .join('\n');
}

export function homeMarkdown(description: string): string {
  const adapterReleases = countReleases(LINE_SUMMARIES.filter((line) => line.id !== 'react'));
  return `# Rocket State

> ${description}

## What it is

Rocket State lets the coding agent driving your app read what every interaction did to its state: what changed, who changed it, what that woke up and what threw. Its MCP server (\`npx rocket-state mcp\`) reads the state where it already lives: in Redux, Zustand, MobX, Valtio, Jotai, Recoil, Legend-State, XState, TanStack Query or React's own hooks, one adapter call per store, or in Rocket State's own reactive engine for React and TypeScript, which is built around that server.

## Install

\`\`\`sh
npm install ${packageFile.name}
npx rocket-state mcp      # the MCP server your agent connects to
npx rocket-state skills   # the skills that teach your agent the loop
\`\`\`

## Every library your agent can read

${libraryList()}

Every stable release of these libraries is tested against its adapter: ${adapterReleases} releases so far (https://rocket-state.com/why/adapter-compatibility).

## The engine

Rocket State's own state: pods, satellites and computed values that never glitch, with renders that touch only what changed. The core adds at most ${coreLimit()} of gzip, and one build serves React ${reactRange()}.

## Where to start

- [Give your agent your state](https://rocket-state.com/agent/index.md): the MCP server, for whatever library holds the state.
- [Run the server, connect your agent](https://rocket-state.com/agent/connect.md)
- [Find your library](https://rocket-state.com/libraries/index.md)
- [Quick start with the engine](https://rocket-state.com/learn/quickstart.md)
- [Why Rocket State](https://rocket-state.com/why/index.md)
- [The blog](https://rocket-state.com/blog/index.md)
- [Every page, for an agent](https://rocket-state.com/llms.txt), and [all of them in one file](https://rocket-state.com/llms-full.txt)

---

The page this copy was written from: https://rocket-state.com/
`;
}

