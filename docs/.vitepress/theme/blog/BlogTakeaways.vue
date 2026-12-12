<script setup lang="ts">
/**
 * "Key takeaways": the article's claims, before its first paragraph. Each is a sentence that
 * stands alone when it is quoted, so a reader in a hurry, a search engine and a language model
 * all have the answer first. It is a heading of the page, so "On this page" lists it.
 */
import { useBlog } from './useBlog.ts';

const { post } = useBlog();
</script>

<template>
  <section v-if="post && post.takeaways.length > 0" class="rs-btake" aria-labelledby="key-takeaways">
    <h2 id="key-takeaways" class="rs-btake-title">Key takeaways</h2>
    <ol>
      <li v-for="(takeaway, index) in post.takeaways" :key="index">
        <span class="rs-btake-number" aria-hidden="true">{{ String(index + 1).padStart(2, '0') }}</span>
        <p>{{ takeaway }}</p>
      </li>
    </ol>
  </section>
</template>

<style scoped>
.rs-btake {
  position: relative;
  margin: 0 0 44px;
  padding: 22px 24px 8px;
  border: 1px solid var(--rs-border);
  border-radius: 16px;
  background:
    radial-gradient(60% 90% at 100% 0%, var(--rs-orange-soft), transparent 70%),
    var(--rs-paper-tint);
  overflow: hidden;
}

/* The orange edge of the home page's turn line, along the block's left */
.rs-btake::before {
  content: '';
  position: absolute;
  left: 0;
  top: 22px;
  bottom: 22px;
  width: 3px;
  border-radius: 0 3px 3px 0;
  background: var(--rs-orange);
}

.rs-btake-title {
  margin: 0 0 8px;
  padding: 0;
  border: 0;
  font-family: var(--rs-font-mono);
  font-size: 11.5px;
  font-weight: 500;
  letter-spacing: 0.14em;
  line-height: 1.4;
  text-transform: uppercase;
  color: var(--rs-text-faint);
}

.rs-btake ol {
  margin: 0;
  padding: 0;
  list-style: none;
}

.rs-btake li {
  display: grid;
  grid-template-columns: 34px minmax(0, 1fr);
  gap: 4px;
  margin: 0;
  padding: 12px 0 14px;
  border-top: 1px solid var(--rs-border);
}

.rs-btake li:first-child {
  border-top: 0;
}

.rs-btake-number {
  padding-top: 4px;
  font-family: var(--rs-font-mono);
  font-size: 12px;
  font-weight: 500;
  color: var(--rs-orange-deep);
}

.rs-btake p {
  margin: 0;
  font-size: 16.5px;
  line-height: 1.6;
  font-weight: 500;
  color: var(--rs-text);
}

@media (max-width: 560px) {
  .rs-btake {
    margin-bottom: 36px;
    padding: 18px 18px 4px 20px;
  }

  .rs-btake li {
    grid-template-columns: 28px minmax(0, 1fr);
  }

  .rs-btake p {
    font-size: 16px;
  }
}
</style>
