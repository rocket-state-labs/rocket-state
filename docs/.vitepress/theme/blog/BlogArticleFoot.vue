<script setup lang="ts">
/**
 * What follows an article, across the page: the way into the docs, more articles of its topic,
 * and the articles just before and after it in the blog's order.
 */
import { withBase } from 'vitepress';
import BlogCallToAction from './BlogCallToAction.vue';
import BlogCard from './BlogCard.vue';
import { topicPath } from './site.ts';
import { useBlog } from './useBlog.ts';

const { isArticle, topic, related, neighbours } = useBlog();
</script>

<template>
  <div v-if="isArticle && topic" class="rs-bfoot">
    <BlogCallToAction :topic="topic" />

    <section v-if="related.length > 0" class="rs-bfoot-related" aria-labelledby="more-on-topic">
      <div class="rs-bfoot-head">
        <h2 id="more-on-topic" class="ignore-header">More on {{ topic.name.toLowerCase() }}</h2>
        <a :href="withBase(topicPath(topic.id))">Every article on {{ topic.name.toLowerCase() }}</a>
      </div>
      <div class="rs-bfoot-cards">
        <BlogCard v-for="other in related" :key="other.slug" :post="other" />
      </div>
    </section>

    <nav v-if="neighbours.previous || neighbours.next" class="rs-bfoot-pager" aria-label="Previous and next articles">
      <a v-if="neighbours.previous" class="is-previous" :href="withBase(neighbours.previous.url)">
        <span class="rs-bfoot-pager-label">Previous article</span>
        <span class="rs-bfoot-pager-title">{{ neighbours.previous.title }}</span>
      </a>
      <a v-if="neighbours.next" class="is-next" :href="withBase(neighbours.next.url)">
        <span class="rs-bfoot-pager-label">Next article</span>
        <span class="rs-bfoot-pager-title">{{ neighbours.next.title }}</span>
      </a>
    </nav>
  </div>
</template>

<style scoped>
.rs-bfoot {
  display: flex;
  flex-direction: column;
  gap: 64px;
  max-width: 1200px;
  margin: 24px auto 0;
  padding-bottom: 72px;
}

.rs-bfoot-head {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px 24px;
  margin-bottom: 22px;
}

.rs-bfoot-head h2 {
  margin: 0;
  padding: 0;
  border: 0;
  font-family: var(--rs-font-display);
  font-size: clamp(26px, 2.6vw, 34px);
  line-height: 1.1;
  font-weight: 600;
  letter-spacing: -0.04em;
  color: var(--rs-text);
}

.rs-bfoot-head a,
.rs-bfoot-pager a {
  color: var(--rs-text);
  font-weight: 500;
  text-decoration: underline;
  text-decoration-color: var(--rs-border-strong);
  text-underline-offset: 3px;
}

.rs-bfoot-head a:hover {
  text-decoration-color: var(--rs-text);
}

.rs-bfoot-cards {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 22px;
}

.rs-bfoot-pager {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
}

.rs-bfoot-pager a {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 18px 20px;
  border: 1px solid var(--rs-border);
  border-radius: 14px;
  text-decoration: none;
  transition: border-color 0.18s ease;
}

.rs-bfoot-pager a:hover {
  border-color: var(--rs-ink);
}

.rs-bfoot-pager a:focus-visible {
  outline: 2px solid var(--rs-orange);
  outline-offset: 3px;
}

.rs-bfoot-pager .is-next {
  grid-column: 2;
  text-align: right;
}

.rs-bfoot-pager-label {
  font-family: var(--rs-font-mono);
  font-size: 11px;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: var(--rs-text-faint);
}

.rs-bfoot-pager-title {
  font-family: var(--rs-font-display);
  font-size: 17px;
  font-weight: 600;
  letter-spacing: -0.02em;
}

@media (max-width: 960px) {
  .rs-bfoot-cards {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 640px) {
  .rs-bfoot {
    gap: 48px;
  }

  .rs-bfoot-cards,
  .rs-bfoot-pager {
    grid-template-columns: minmax(0, 1fr);
  }

  .rs-bfoot-pager .is-next {
    grid-column: auto;
    text-align: left;
  }
}
</style>
