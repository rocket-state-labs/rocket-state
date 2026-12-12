<script setup lang="ts">
/**
 * The top of an article, in the language of the home page's hero: the trail back to the blog and
 * the topic, the title, the description as the lede that answers it, who wrote it, when (both
 * dates, each a `<time>`), how long it takes to read, and the cover, drawn live beside the words.
 * A draft says so in orange, on the dev server, the one place a draft is shown.
 */
import { withBase } from 'vitepress';
import BlogAvatar from './BlogAvatar.vue';
import BlogCover from './BlogCover.vue';
import { topicPath } from './site.ts';
import { formatDay, useBlog } from './useBlog.ts';

const { post, topic, author } = useBlog();
</script>

<template>
  <header v-if="post && topic && author" class="rs-bhead">
    <div class="rs-bhead-backdrop" aria-hidden="true" />
    <div class="rs-bhead-inner">
      <div class="rs-bhead-copy">
        <nav class="rs-bhead-trail" aria-label="Breadcrumb">
          <ol>
            <li><a :href="withBase('/blog/')">Blog</a></li>
            <li><a :href="withBase(topicPath(topic.id))">{{ topic.name }}</a></li>
          </ol>
          <span v-if="post.isDraft" class="rs-bhead-draft">Draft</span>
        </nav>
        <h1>{{ post.title }}</h1>
        <p class="rs-bhead-lede">{{ post.description }}</p>
        <div class="rs-bhead-meta">
          <a class="rs-bhead-author" href="#author">
            <BlogAvatar :author="author" :size="40" />
            <span>
              <strong>{{ author.name }}</strong>
              <span v-if="author.role">{{ author.role }}</span>
            </span>
          </a>
          <dl class="rs-bhead-facts">
            <div>
              <dt>Published</dt>
              <dd><time :datetime="post.date">{{ formatDay(post.date) }}</time></dd>
            </div>
            <div v-if="post.updated">
              <dt>Updated</dt>
              <dd><time :datetime="post.updated">{{ formatDay(post.updated) }}</time></dd>
            </div>
            <div>
              <dt>Reading time</dt>
              <dd>{{ post.readingMinutes }} min read</dd>
            </div>
          </dl>
        </div>
      </div>
      <BlogCover
        class="rs-bhead-cover"
        :slug="post.slug"
        :motif="topic.motif"
        :variant="post.cover.variant"
        :component="post.cover.component"
        is-inline
      />
    </div>
  </header>
</template>
