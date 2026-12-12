<script setup lang="ts">
/**
 * The foot of the home page: where everything on the site is, in six lists that
 * follow the site's navigation (Why, Agent, Libraries, Engine, Reference, Blog), and the
 * project's own places (its repository, its package). Every link in the
 * lists is a page of this site; the repository's address is the one the site
 * was configured with, which comes from `package.json`.
 */
import { useData, withBase } from 'vitepress';
import { computed, ref } from 'vue';
import licenseText from '../../../../LICENSE?raw';
import packageFile from '../../../../package.json';
import { LIBRARIES } from '../libraries/libraries';
import { REACT_RANGE } from './engine/engineFigures';
import RocketMark from './RocketMark.vue';
import { useReveal } from './useReveal';

interface FooterLink {
  text: string;
  link: string;
}

/** The libraries an adapter serves, from the one list every picker of the site reads. */
const LIBRARY_LINKS: FooterLink[] = [
  { text: 'All libraries', link: '/libraries/' },
  ...LIBRARIES.filter((library) => library.id !== 'rocket').map((library) => ({
    text: library.name,
    link: library.link,
  })),
];

/** The site's navigation, one list per arm: Why, Agent, Libraries, Engine, Reference, Blog. */
const COLUMNS: Array<{ title: string; links: FooterLink[] }> = [
  {
    title: 'Why',
    links: [
      { text: 'Why Rocket State', link: '/why/' },
      { text: 'Every release tested', link: '/why/adapter-compatibility' },
      { text: `React ${REACT_RANGE}`, link: '/why/react-compatibility' },
      { text: 'Speed', link: '/why/speed' },
      { text: 'Bundle size', link: '/why/bundle-size' },
      { text: 'Compared with others', link: '/why/comparison' },
      { text: 'Questions', link: '/why/faq' },
    ],
  },
  {
    title: 'Agent',
    links: [
      { text: 'Agent overview', link: '/agent/' },
      { text: 'Connect your agent', link: '/agent/connect' },
      { text: 'The loop and the tools', link: '/agent/loop' },
      { text: 'What never leaves the page', link: '/agent/redaction' },
    ],
  },
  { title: 'Libraries', links: LIBRARY_LINKS },
  {
    title: 'Engine',
    links: [
      { text: 'Quick start', link: '/learn/quickstart' },
      { text: 'Install', link: '/learn/install' },
      { text: 'How it works', link: '/learn/how-it-works' },
      { text: 'Hold a value', link: '/learn/state/hold-a-value' },
      { text: 'Fetch data', link: '/learn/async/fetch-data' },
      { text: 'Render long lists', link: '/learn/react/lists' },
      { text: 'Recipes', link: '/learn/practice/recipes' },
      { text: 'Coming from another library', link: '/from/' },
    ],
  },
  {
    title: 'Reference',
    links: [
      { text: 'Cheat sheet', link: '/reference/cheat-sheet' },
      { text: 'Core', link: '/reference/core' },
      { text: 'React', link: '/reference/react' },
      { text: 'Adapters', link: '/reference/adapters' },
      { text: 'MCP server', link: '/reference/mcp' },
      { text: 'DevTools', link: '/reference/devtools' },
      { text: 'Types', link: '/reference/types' },
      { text: 'Caveats', link: '/reference/caveats' },
    ],
  },
  {
    title: 'Blog',
    links: [
      { text: 'All articles', link: '/blog/' },
      { text: 'RSS feed', link: '/blog/feed.xml' },
      { text: 'JSON Feed', link: '/blog/feed.json' },
    ],
  },
];

const { theme } = useData();

/** The repository the site was configured with, when the package names one. */
const repositoryUrl = computed<string | undefined>(() => {
  const socialLinks = (theme.value.socialLinks ?? []) as Array<{ icon: unknown; link: string }>;
  return socialLinks.find((social) => social.icon === 'github')?.link;
});

const projectLinks = computed<FooterLink[]>(() => {
  const links: FooterLink[] = [];
  if (repositoryUrl.value !== undefined) {
    links.push(
      { text: 'GitHub', link: repositoryUrl.value },
      { text: 'Issues', link: `${repositoryUrl.value}/issues` },
      { text: 'Releases', link: `${repositoryUrl.value}/releases` },
      { text: 'Contributing', link: `${repositoryUrl.value}/blob/main/CONTRIBUTING.md` },
    );
  }
  links.push({ text: 'npm', link: `https://www.npmjs.com/package/${packageFile.name}` });
  return links;
});

/** "Copyright (c) 2026 Rocket State Labs", as the licence file has it. */
const copyrightLine = (/^Copyright \(c\) (.+)$/m.exec(licenseText)?.[1] ?? '').trim();

const root = ref<HTMLElement>();
const { isRevealed, wasSeenBefore } = useReveal('footer', root);
</script>

<template>
  <footer
    ref="root"
    class="rs-lfoot rs-reveal"
    :class="{ 'is-revealed': isRevealed, 'was-revealed': wasSeenBefore }"
  >
    <div class="rs-lfoot-inner">
      <div class="rs-lfoot-brand rs-rise">
        <a class="rs-lfoot-home" :href="withBase('/')" aria-label="Rocket State, home">
          <RocketMark :plays-launch="false" />
          <span>Rocket State</span>
        </a>
        <p>
          State your coding agent can see: in the library you already use, or in Rocket State's
          own engine for React and TypeScript.
        </p>
        <code class="rs-lfoot-command"><i>$</i>npm i {{ packageFile.name }}</code>
      </div>

      <nav class="rs-lfoot-columns" aria-label="Site">
        <div
          v-for="(column, index) in COLUMNS"
          :key="column.title"
          class="rs-lfoot-column rs-rise"
          :style="{ '--rs-rise-order': 1 + index * 0.6 }"
        >
          <h3>{{ column.title }}</h3>
          <ul>
            <li v-for="item in column.links" :key="item.link">
              <a :href="withBase(item.link)">{{ item.text }}</a>
            </li>
          </ul>
        </div>
      </nav>

      <div class="rs-lfoot-base rs-rise" style="--rs-rise-order: 4">
        <p>
          <span v-if="copyrightLine">© {{ copyrightLine }}.</span>
          Released under the {{ packageFile.license }} License.
        </p>
        <ul>
          <li v-for="item in projectLinks" :key="item.link">
            <a :href="item.link" target="_blank" rel="noopener">
              {{ item.text }}
              <svg viewBox="0 0 12 12" aria-hidden="true"><path d="M4 2.5h5.5V8M9.2 2.8 2.8 9.2" /></svg>
            </a>
          </li>
        </ul>
      </div>
    </div>
  </footer>
</template>

<style scoped>
.rs-lfoot {
  border-top: 1px solid var(--rs-border);
  background: var(--rs-paper-tint);
}

.rs-lfoot-inner {
  display: grid;
  grid-template-columns: minmax(0, 250px) minmax(0, 1fr);
  gap: 40px 64px;
  max-width: var(--rs-landing-width);
  margin: 0 auto;
  padding: 52px var(--rs-gutter) 28px;
}

/* ---------------------------------------------------------------- the brand */

.rs-lfoot-brand {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 14px;
}

.rs-lfoot-home {
  display: inline-flex;
  align-items: center;
  gap: 11px;
  font-family: var(--rs-font-display);
  font-size: 19px;
  font-weight: 600;
  letter-spacing: -0.03em;
  color: var(--rs-text);
  text-decoration: none;
}

.rs-lfoot-home :deep(.rs-mark) {
  display: block;
  width: auto;
  height: 34px;
  overflow: visible;
}

.rs-lfoot-brand p {
  margin: 0;
  font-size: 14.5px;
  line-height: 1.55;
  color: var(--rs-text-muted);
}

.rs-lfoot-command {
  display: inline-flex;
  gap: 9px;
  padding: 0 12px;
  border: 1px solid var(--rs-border-strong);
  border-radius: 9px;
  background: var(--rs-paper);
  font-family: var(--rs-font-mono);
  font-size: 12.5px;
  line-height: 32px;
  color: var(--rs-text);
}

.rs-lfoot-command i {
  font-style: normal;
  color: var(--rs-text-ghost);
  user-select: none;
}

/* ---------------------------------------------------------------- the lists */

.rs-lfoot-columns {
  display: grid;
  grid-template-columns: repeat(6, minmax(0, 1fr));
  gap: 32px 24px;
}

.rs-lfoot-column h3 {
  margin: 0 0 12px;
  border: 0;
  padding: 0;
  font-family: var(--rs-font-mono);
  font-size: 11px;
  font-weight: 500;
  letter-spacing: 0.09em;
  line-height: 1.4;
  text-transform: uppercase;
  color: var(--rs-text-faint);
}

.rs-lfoot-column ul,
.rs-lfoot-base ul {
  margin: 0;
  padding: 0;
  list-style: none;
}

.rs-lfoot-column li {
  margin: 0;
}

.rs-lfoot-column a {
  display: inline-block;
  padding: 4px 0;
  font-size: 14px;
  line-height: 1.4;
  color: var(--rs-text-muted);
  text-decoration: none;
  /* An underline that is drawn from the left as the pointer comes on */
  background: linear-gradient(var(--rs-orange), var(--rs-orange)) left calc(100% - 2px) / 0 1.5px no-repeat;
  transition:
    color 0.2s ease,
    background-size 0.3s cubic-bezier(0.2, 0.8, 0.2, 1);
}

.rs-lfoot-column a:hover,
.rs-lfoot-column a:focus-visible {
  color: var(--rs-text);
  background-size: 100% 1.5px;
}

.rs-lfoot a:focus-visible {
  outline: 2px solid var(--rs-orange);
  outline-offset: 3px;
  border-radius: 4px;
}

/* ----------------------------------------------------------------- the base */

.rs-lfoot-base {
  grid-column: 1 / -1;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px 24px;
  padding-top: 22px;
  border-top: 1px solid var(--rs-border);
}

.rs-lfoot-base p {
  margin: 0;
  font-size: 13px;
  color: var(--rs-text-faint);
}

.rs-lfoot-base ul {
  display: flex;
  flex-wrap: wrap;
  gap: 6px 22px;
}

.rs-lfoot-base li {
  margin: 0;
}

.rs-lfoot-base a {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 13px;
  font-weight: 500;
  color: var(--rs-text-muted);
  text-decoration: none;
  transition: color 0.2s ease;
}

.rs-lfoot-base a:hover {
  color: var(--rs-text);
}

.rs-lfoot-base svg {
  width: 10px;
  height: 10px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.4;
  stroke-linecap: round;
  stroke-linejoin: round;
  transition: transform 0.2s ease;
}

.rs-lfoot-base a:hover svg {
  transform: translate(1.5px, -1.5px);
}

/* ------------------------------------------------------------ small screens */

@media (max-width: 1040px) {
  .rs-lfoot-inner {
    grid-template-columns: minmax(0, 1fr);
  }

  .rs-lfoot-brand p {
    max-width: 420px;
  }
}

@media (max-width: 760px) {
  .rs-lfoot-columns {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}

@media (max-width: 480px) {
  .rs-lfoot-columns {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .rs-lfoot-inner {
    padding-top: 40px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .rs-lfoot-column a,
  .rs-lfoot-base svg {
    transition: none;
  }
}
</style>
