<script setup lang="ts">
/**
 * The badge of a place the library runs. Our own drawings, made to be recognised
 * at a glance and not to be copies of anyone's artwork.
 */
export type RuntimeId = 'javascript' | 'node' | 'react' | 'react-native' | 'next';

defineProps<{ runtime: RuntimeId }>();
</script>

<template>
  <svg class="rs-runtime-logo" viewBox="0 0 32 32" aria-hidden="true" focusable="false">
    <template v-if="runtime === 'javascript'">
      <rect width="32" height="32" rx="7" fill="#f7df1e" />
      <text x="27.5" y="26.5" text-anchor="end" class="rs-runtime-letters" fill="#16181c">JS</text>
    </template>

    <template v-else-if="runtime === 'node'">
      <path d="M16 2.2 27.9 9.1v13.8L16 29.8 4.1 22.9V9.1Z" fill="#3c873a" />
      <path
        d="M11.6 21.2V10.8l8.8 10.4V10.8"
        fill="none"
        stroke="#ffffff"
        stroke-width="2.4"
        stroke-linecap="round"
        stroke-linejoin="round"
      />
    </template>

    <template v-else-if="runtime === 'react'">
      <rect width="32" height="32" rx="7" fill="#20232a" />
      <g fill="none" stroke="#61dafb" stroke-width="1.4">
        <ellipse cx="16" cy="16" rx="11" ry="4.3" />
        <ellipse cx="16" cy="16" rx="11" ry="4.3" transform="rotate(60 16 16)" />
        <ellipse cx="16" cy="16" rx="11" ry="4.3" transform="rotate(120 16 16)" />
      </g>
      <circle cx="16" cy="16" r="2.1" fill="#61dafb" />
    </template>

    <template v-else-if="runtime === 'react-native'">
      <rect width="32" height="32" rx="7" fill="#20232a" />
      <rect x="9" y="3.6" width="14" height="24.8" rx="3.4" fill="none" stroke="#f2f3f5" stroke-width="1.4" />
      <path d="M14 25.2h4" stroke="#f2f3f5" stroke-width="1.2" stroke-linecap="round" />
      <g fill="none" stroke="#61dafb" stroke-width="1">
        <ellipse cx="16" cy="14" rx="5.4" ry="2.1" />
        <ellipse cx="16" cy="14" rx="5.4" ry="2.1" transform="rotate(60 16 14)" />
        <ellipse cx="16" cy="14" rx="5.4" ry="2.1" transform="rotate(120 16 14)" />
      </g>
      <circle cx="16" cy="14" r="1.1" fill="#61dafb" />
    </template>

    <template v-else>
      <circle cx="16" cy="16" r="16" fill="#000000" />
      <path
        d="M11.4 22V10.4L22.2 24.2M20.6 10.4v7.4"
        fill="none"
        stroke="#ffffff"
        stroke-width="2.2"
        stroke-linecap="round"
        stroke-linejoin="round"
      />
    </template>
  </svg>
</template>

<style>
.rs-runtime-logo {
  display: block;
  flex: none;
  width: 24px;
  height: 24px;
}

.rs-runtime-letters {
  font-family: var(--rs-font-display);
  font-weight: 600;
  font-size: 15px;
  letter-spacing: -0.04em;
}
</style>
