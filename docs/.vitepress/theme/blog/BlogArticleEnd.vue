<script setup lang="ts">
/**
 * The end of an article's column, under its last paragraph: the questions it answers, who wrote
 * it, and the links to share it. (What comes after the column, across the page, is
 * `BlogArticleFoot.vue`.)
 */
import BlogAuthorCard from './BlogAuthorCard.vue';
import BlogFaq from './BlogFaq.vue';
import BlogShare from './BlogShare.vue';
import { useBlog } from './useBlog.ts';

const { isArticle, author } = useBlog();
</script>

<template>
  <div v-if="isArticle" class="rs-bend">
    <BlogFaq />
    <BlogAuthorCard v-if="author" :author="author" />
    <BlogShare />
  </div>
</template>
