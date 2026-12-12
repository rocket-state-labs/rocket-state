<script setup lang="ts">
/**
 * The blog's index (`/blog/`). Its header is the home page's hero: the words on one side and,
 * where the hero plays its scene, the newest article. Then the next articles as cards, with the
 * topics as links above them, the older ones as an archive by year, the topics as tiles, and the
 * feeds. Before the first article is published it is still a finished page: the
 * picture beside the words is a launch that says the first article is coming.
 */
import { computed } from 'vue';
import BlogArchive from './BlogArchive.vue';
import BlogCard from './BlogCard.vue';
import BlogEmpty from './BlogEmpty.vue';
import BlogFeature from './BlogFeature.vue';
import BlogFeedLinks from './BlogFeedLinks.vue';
import BlogFeeds from './BlogFeeds.vue';
import BlogPageHeader from './BlogPageHeader.vue';
import BlogTopicLinks from './BlogTopicLinks.vue';
import BlogTopics from './BlogTopics.vue';
import { BLOG_DESCRIPTION } from './site.ts';
import { useBlog } from './useBlog.ts';

const { posts, topicsInUse } = useBlog();
const newest = computed(() => posts[0]);
const others = computed(() => posts.slice(1));
/**
 * Up to twelve articles after the newest are cards; past that, the first nine are, and every
 * older one is a row of the archive: forty cards would read as a wall.
 */
const CARDS_SHOWN_WHOLE = 12;
const CARDS_BEFORE_ARCHIVE = 9;
const cards = computed(() =>
  others.value.length <= CARDS_SHOWN_WHOLE ? others.value : others.value.slice(0, CARDS_BEFORE_ARCHIVE),
);
const archived = computed(() => others.value.slice(cards.value.length));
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
        <section v-if="cards.length > 0" class="rs-bpage-section" aria-labelledby="every-article">
          <div class="rs-bpage-section-head">
            <h2 id="every-article" class="rs-bpage-section-title">Every article</h2>
            <BlogTopicLinks />
          </div>
          <div class="rs-bpage-cards">
            <BlogCard v-for="post in cards" :key="post.slug" :post="post" />
          </div>
        </section>
        <section v-if="archived.length > 0" class="rs-bpage-section" aria-labelledby="earlier">
          <h2 id="earlier" class="rs-bpage-section-title">Earlier articles</h2>
          <BlogArchive :posts="archived" />
        </section>
        <section v-if="topicsInUse.length > 0" class="rs-bpage-section" aria-labelledby="topics">
          <h2 id="topics" class="rs-bpage-section-title">Topics</h2>
          <BlogTopics />
        </section>
      </template>
      <BlogFeeds />
    </div>
  </div>
</template>
