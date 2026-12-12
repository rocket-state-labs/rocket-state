<script setup lang="ts">
/**
 * An author's page (`/blog/authors/<id>`): their name, role and bio in the header, beside their
 * picture on a night of its own, their links, then every article they wrote and the feeds. The
 * article's byline and its `BlogPosting.author.url` lead here.
 */
import { useData, withBase } from 'vitepress';
import { computed } from 'vue';
import BlogAvatar from './BlogAvatar.vue';
import BlogCard from './BlogCard.vue';
import BlogCover from './BlogCover.vue';
import BlogFeeds from './BlogFeeds.vue';
import BlogPageHeader from './BlogPageHeader.vue';
import { authorOf } from './authors.ts';
import { useBlog } from './useBlog.ts';

const { params } = useData();
const { posts } = useBlog();
const author = computed(() => authorOf(String(params.value?.author ?? '')));
const articles = computed(() => posts.filter((post) => post.author === author.value?.id));
/** The name, its last word underlined as the hero underlines its own. */
const words = computed(() => {
  const name = author.value?.name ?? '';
  const cut = name.lastIndexOf(' ');
  return cut === -1 ? { first: '', last: name } : { first: name.slice(0, cut), last: name.slice(cut + 1) };
});
</script>

<template>
  <div v-if="author" class="rs-blog-page">
    <BlogPageHeader :title="words.first" :underlined="words.last" :lede="author.bio">
      <template #trail>
        <nav class="rs-bhead-trail" aria-label="Breadcrumb">
          <ol>
            <li><a :href="withBase('/blog/')">Blog</a></li>
            <li aria-current="page">{{ author.role ?? 'Author' }}</li>
          </ol>
        </nav>
      </template>
      <ul v-if="author.links.length > 0" class="rs-bauthor-page-links">
        <li v-for="link in author.links" :key="link.url">
          <a :href="link.url" target="_blank" rel="noopener me">
            {{ link.label }}
            <svg viewBox="0 0 12 12" aria-hidden="true"><path d="M4 2.5h5.5V8M9.2 2.8 2.8 9.2" /></svg>
          </a>
        </li>
      </ul>
      <template #art>
        <div class="rs-bauthor-page-art">
          <BlogCover class="rs-bpage-cover" :slug="`author-${author.id}`" motif="orbits" is-inline />
          <BlogAvatar class="rs-bauthor-page-avatar" :author="author" :size="96" />
        </div>
      </template>
    </BlogPageHeader>

    <div class="rs-bpage-body">
      <section class="rs-bpage-section" aria-labelledby="articles">
        <h2 id="articles" class="rs-bpage-section-title">
          {{ articles.length === 1 ? 'One article' : `${articles.length} articles` }} by {{ author.name }}
        </h2>
        <div class="rs-bpage-cards">
          <BlogCard v-for="post in articles" :key="post.slug" :post="post" />
        </div>
      </section>
      <BlogFeeds />
    </div>
  </div>
</template>

<style scoped>
.rs-bauthor-page-art {
  position: relative;
}

/* The author stands where the cover's world would be lit: lower left, on the night */
.rs-bauthor-page-avatar {
  position: absolute;
  left: 28px;
  bottom: 28px;
}

.rs-bauthor-page-links {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.rs-bauthor-page-links li {
  margin: 0;
}

.rs-bauthor-page-links a {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  height: 38px;
  padding: 0 14px;
  border: 1px solid var(--rs-border-strong);
  border-radius: 10px;
  background: var(--rs-paper);
  font-family: var(--rs-font-display);
  font-size: 14.5px;
  font-weight: 600;
  color: var(--rs-text);
  text-decoration: none;
  transition: border-color 0.18s ease;
}

.rs-bauthor-page-links a:hover {
  border-color: var(--rs-ink);
}

.rs-bauthor-page-links a:focus-visible {
  outline: 2px solid var(--rs-orange);
  outline-offset: 3px;
}

.rs-bauthor-page-links svg {
  width: 10px;
  height: 10px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.4;
  stroke-linecap: round;
  stroke-linejoin: round;
}

@media (max-width: 640px) {
  .rs-bauthor-page-avatar {
    left: 16px;
    bottom: 16px;
    transform: scale(0.75);
    transform-origin: 0 100%;
  }
}
</style>
