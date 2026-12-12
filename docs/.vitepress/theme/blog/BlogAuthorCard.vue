<script setup lang="ts">
/**
 * Who wrote the article, at its end: the byline at its top links here. The team is drawn with
 * the logo; a person with their portrait, or their initials, their role, and their own links.
 */
import { withBase } from 'vitepress';
import BlogAvatar from './BlogAvatar.vue';
import type { BlogAuthor } from './authors.ts';
import { authorPath } from './site.ts';

defineProps<{ author: BlogAuthor }>();
</script>

<template>
  <section id="author" class="rs-bauthor" aria-labelledby="author-name">
    <BlogAvatar :author="author" :size="64" />
    <div class="rs-bauthor-words">
      <p class="rs-bauthor-label">Written by</p>
      <h2 id="author-name" class="rs-bauthor-name ignore-header">
        {{ author.name }}
        <span v-if="author.role" class="rs-bauthor-role">{{ author.role }}</span>
      </h2>
      <p class="rs-bauthor-bio">{{ author.bio }}</p>
      <ul class="rs-bauthor-links">
        <li>
          <a :href="withBase(authorPath(author.id))">Every article by {{ author.kind === 'person' ? author.name : 'the team' }}</a>
        </li>
        <li v-for="link in author.links" :key="link.url">
          <a :href="link.url" target="_blank" rel="noopener me">
            {{ link.label }}
            <svg viewBox="0 0 12 12" aria-hidden="true"><path d="M4 2.5h5.5V8M9.2 2.8 2.8 9.2" /></svg>
          </a>
        </li>
      </ul>
    </div>
  </section>
</template>

<style scoped>
.rs-bauthor {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  gap: 20px;
  margin-top: 40px;
  padding: 24px;
  border: 1px solid var(--rs-border);
  border-radius: 18px;
  background: var(--rs-paper-tint);
  scroll-margin-top: calc(var(--vp-nav-height) + 24px);
}

.rs-bauthor-label {
  margin: 0;
  font-family: var(--rs-font-mono);
  font-size: 11px;
  font-weight: 500;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: var(--rs-text-faint);
}

.rs-bauthor-name {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 4px 12px;
  margin: 4px 0 0;
  padding: 0;
  border: 0;
  font-family: var(--rs-font-display);
  font-size: 22px;
  line-height: 1.2;
  font-weight: 600;
  letter-spacing: -0.03em;
  color: var(--rs-text);
}

.rs-bauthor-role {
  font-family: var(--rs-font-body);
  font-size: 14.5px;
  font-weight: 500;
  letter-spacing: 0;
  color: var(--rs-orange-deep);
}

.rs-bauthor-bio {
  margin: 8px 0 0;
  font-size: 15.5px;
  line-height: 1.6;
  color: var(--rs-text-muted);
}

.rs-bauthor-links {
  display: flex;
  flex-wrap: wrap;
  gap: 6px 18px;
  margin: 12px 0 0;
  padding: 0;
  list-style: none;
}

.rs-bauthor-links li {
  margin: 0;
}

.rs-bauthor-links a {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 14px;
  font-weight: 500;
  color: var(--rs-text);
  text-decoration: underline;
  text-decoration-color: var(--rs-border-strong);
  text-underline-offset: 3px;
}

.rs-bauthor-links a:hover {
  text-decoration-color: var(--rs-text);
}

.rs-bauthor-links a:focus-visible {
  outline: 2px solid var(--rs-orange);
  outline-offset: 3px;
  border-radius: 3px;
}

.rs-bauthor-links svg {
  width: 10px;
  height: 10px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.4;
  stroke-linecap: round;
  stroke-linejoin: round;
}

@media (max-width: 560px) {
  .rs-bauthor {
    grid-template-columns: minmax(0, 1fr);
    gap: 14px;
    padding: 20px;
  }
}
</style>
