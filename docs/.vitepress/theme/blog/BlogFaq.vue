<script setup lang="ts">
/**
 * The questions an article answers, at its end, each answer open on the page (nothing to click
 * open: a quoted answer is a whole one). They are the article's `faq`, the same entries its
 * `FAQPage` structured data is written from (`structuredData.ts`), so what a reader sees and what
 * a crawler is told cannot differ.
 */
import { useBlog } from './useBlog.ts';

const { post } = useBlog();
</script>

<template>
  <section v-if="post && post.faq.length > 0" class="rs-bfaq" aria-labelledby="questions">
    <h2 id="questions">Questions people ask</h2>
    <div v-for="(item, index) in post.faq" :key="index" class="rs-bfaq-item">
      <h3>
        <span class="rs-bfaq-mark" aria-hidden="true">Q</span>
        {{ item.question }}
      </h3>
      <p>{{ item.answer }}</p>
    </div>
  </section>
</template>

<style scoped>
.rs-bfaq {
  margin-top: 64px;
  padding-top: 32px;
  border-top: 1px solid var(--rs-border);
}

.rs-bfaq h2 {
  margin: 0 0 8px;
  padding: 0;
  border: 0;
  font-family: var(--rs-font-display);
  font-size: 30px;
  line-height: 1.15;
  font-weight: 600;
  letter-spacing: -0.035em;
  color: var(--rs-text);
}

.rs-bfaq-item {
  padding: 22px 0 6px;
  border-bottom: 1px solid var(--rs-border);
}

.rs-bfaq-item:last-child {
  border-bottom: 0;
}

.rs-bfaq h3 {
  display: grid;
  grid-template-columns: 30px minmax(0, 1fr);
  margin: 0;
  font-family: var(--rs-font-display);
  font-size: 19px;
  line-height: 1.35;
  font-weight: 600;
  letter-spacing: -0.02em;
  color: var(--rs-text);
}

.rs-bfaq-mark {
  display: inline-grid;
  place-items: center;
  width: 22px;
  height: 22px;
  margin-top: 1px;
  border-radius: 7px;
  background: var(--rs-orange-soft);
  font-family: var(--rs-font-mono);
  font-size: 11.5px;
  font-weight: 500;
  color: var(--rs-orange-deep);
}

.rs-bfaq p {
  margin: 10px 0 16px 30px;
  font-size: 17px;
  line-height: 1.7;
  color: var(--rs-text-muted);
}

@media (max-width: 560px) {
  .rs-bfaq h2 {
    font-size: 26px;
  }

  .rs-bfaq h3 {
    font-size: 17.5px;
  }

  .rs-bfaq p {
    margin-left: 0;
    font-size: 16.5px;
  }
}
</style>
