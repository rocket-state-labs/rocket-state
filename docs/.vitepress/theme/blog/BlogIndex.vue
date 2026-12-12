<script setup lang="ts">
/**
 * The blog's index (`/blog/`). Its header is the home page's hero: the words on one side and,
 * where the hero plays its scene, the newest article. Then the topics, every other article as a
 * card, and the feeds. Before the first article is published it is still a finished page: the
 * picture beside the words is a launch that says the first article is coming. The topics come
 * before the list, as its way in when it grows long.
 */
import { computed } from 'vue';
import BlogCard from './BlogCard.vue';
import BlogEmpty from './BlogEmpty.vue';
import BlogFeature from './BlogFeature.vue';
import BlogFeedLinks from './BlogFeedLinks.vue';
import BlogFeeds from './BlogFeeds.vue';
import BlogPageHeader from './BlogPageHeader.vue';
import BlogTopics from './BlogTopics.vue';
import { BLOG_DESCRIPTION } from './site.ts';
import { useBlog } from './useBlog.ts';

const { posts, topicsInUse } = useBlog();
const newest = computed(() => posts[0]);
const others = computed(() => posts.slice(1));
</script>

<template>
  <div class="rs-blog-page">
    <BlogPageHeader title="The Rocket State" underlined="blog" :lede="BLOG_DESCRIPTION">
      <template #trail>
        <p class="rs-bpage-eyebrow">Field notes from the team</p>
      </template>
      <BlogFeedLinks />
      <template #art>
        <BlogEmpty v-if="newest === undefined" />
        <BlogFeature v-else :post="newest" />
      </template>
    </BlogPageHeader>

    <div class="rs-bpage-body">
      <template v-if="newest !== undefined">
        <section v-if="topicsInUse.length > 0" class="rs-bpage-section" aria-labelledby="topics">
          <h2 id="topics" class="rs-bpage-section-title">Topics</h2>
          <BlogTopics />
        </section>
        <section v-if="others.length > 0" class="rs-bpage-section" aria-labelledby="every-article">
          <h2 id="every-article" class="rs-bpage-section-title">Every article</h2>
          <div class="rs-bpage-cards">
            <BlogCard v-for="post in others" :key="post.slug" :post="post" />
          </div>
        </section>
      </template>
      <BlogFeeds />
    </div>
  </div>
</template>
