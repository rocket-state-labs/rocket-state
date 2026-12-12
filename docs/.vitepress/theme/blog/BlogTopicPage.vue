<script setup lang="ts">
/**
 * A topic's page (`/blog/topics/<id>`): its name and description in the header beside its cover,
 * its articles, newest first, then the other topics and the feeds.
 */
import { useData, withBase } from 'vitepress';
import { computed } from 'vue';
import BlogCard from './BlogCard.vue';
import BlogCover from './BlogCover.vue';
import BlogFeeds from './BlogFeeds.vue';
import BlogPageHeader from './BlogPageHeader.vue';
import BlogTopicLinks from './BlogTopicLinks.vue';
import BlogTopics from './BlogTopics.vue';
import { topicOf } from './topics.ts';
import { useBlog } from './useBlog.ts';

const { params } = useData();
const { posts, topicsInUse } = useBlog();
const topic = computed(() => topicOf(String(params.value?.topic ?? '')));
const articles = computed(() => posts.filter((post) => post.topic === topic.value?.id));
/** The name, its last word underlined as the hero underlines its own. */
const words = computed(() => {
  const name = topic.value?.name ?? '';
  const cut = name.lastIndexOf(' ');
  return cut === -1 ? { first: '', last: name } : { first: name.slice(0, cut), last: name.slice(cut + 1) };
});
</script>

<template>
  <div v-if="topic" class="rs-blog-page">
    <BlogPageHeader :title="words.first" :underlined="words.last" :lede="topic.description">
      <template #trail>
        <nav class="rs-bhead-trail" aria-label="Breadcrumb">
          <ol>
            <li><a :href="withBase('/blog/')">Blog</a></li>
            <li aria-current="page">{{ topic.name }}</li>
          </ol>
        </nav>
      </template>
      <p class="rs-bpage-eyebrow">{{ articles.length }} {{ articles.length === 1 ? 'article' : 'articles' }}</p>
      <template #art>
        <BlogCover class="rs-bpage-cover" :slug="`topic-${topic.id}`" :motif="topic.motif" is-inline />
      </template>
    </BlogPageHeader>

    <div class="rs-bpage-body">
      <section class="rs-bpage-section" aria-labelledby="articles">
        <div class="rs-bpage-section-head">
          <h2 id="articles" class="rs-bpage-section-title">Articles on {{ topic.name.toLowerCase() }}</h2>
          <BlogTopicLinks v-if="topicsInUse.length > 1" :current="topic.id" />
        </div>
        <div class="rs-bpage-cards">
          <BlogCard v-for="post in articles" :key="post.slug" :post="post" />
        </div>
      </section>
      <section v-if="topicsInUse.length > 1" class="rs-bpage-section" aria-labelledby="other-topics">
        <h2 id="other-topics" class="rs-bpage-section-title">Other topics</h2>
        <BlogTopics :current="topic.id" />
      </section>
      <BlogFeeds />
    </div>
  </div>
</template>
