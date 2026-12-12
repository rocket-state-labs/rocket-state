<script setup lang="ts">
/**
 * Where an article leads: into the docs. On the night panel of the home page's last section
 * (its stars, its orbits, its logo over the light of a launch), the install command and the two
 * or three pages of the docs that follow from the article's topic (`nextPages` in `topics.ts`).
 * The panel carries the class `dark`, as the home page's does, so it is night in both themes.
 */
import { withBase } from 'vitepress';
import InstallTabs from '../landing/InstallTabs.vue';
import RocketMark from '../landing/RocketMark.vue';
import type { BlogTopic } from './topics.ts';

defineProps<{ topic: BlogTopic }>();

/** A number from 0 to 1 that depends only on its arguments: the same sky on the server and in the browser. */
function scatter(index: number, salt: number): number {
  const wave = Math.sin(index * 127.1 + salt * 311.7) * 43758.5453;
  return wave - Math.floor(wave);
}

const STARS = Array.from({ length: 48 }, (_unused, index) => ({
  left: `${(scatter(index, 1) * 100).toFixed(2)}%`,
  top: `${(scatter(index, 2) * 100).toFixed(2)}%`,
  size: `${(1 + scatter(index, 3) * 1.5).toFixed(2)}px`,
  isBright: scatter(index, 5) > 0.72,
}));
</script>

<template>
  <section class="rs-bcta dark" aria-labelledby="next-steps">
    <div class="rs-bcta-sky" aria-hidden="true">
      <i
        v-for="(star, index) in STARS"
        :key="index"
        :class="{ 'is-bright': star.isBright }"
        :style="{ left: star.left, top: star.top, width: star.size, height: star.size }"
      />
      <svg viewBox="0 0 1200 420" preserveAspectRatio="xMaxYMax slice">
        <g transform="translate(960 470) rotate(-9)">
          <ellipse rx="250" ry="86" />
          <ellipse rx="370" ry="132" />
          <ellipse rx="500" ry="184" />
        </g>
      </svg>
      <div class="rs-bcta-glow" />
      <div class="rs-bcta-mark"><RocketMark :plays-launch="false" /></div>
    </div>
    <div class="rs-bcta-words">
      <h2 id="next-steps" class="ignore-header">Give your agent your state.</h2>
      <p>
        One package and one command. The coding agent driving your app reads what every
        interaction did to your state, in the library you already use.
      </p>
      <InstallTabs />
      <ul class="rs-bcta-pages">
        <li v-for="page in topic.nextPages" :key="page.link">
          <a :href="withBase(page.link)">
            {{ page.text }}
            <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8h9.4M8.6 4l4 4-4 4" /></svg>
          </a>
        </li>
      </ul>
    </div>
  </section>
</template>

<style scoped>
.rs-bcta {
  position: relative;
  min-height: 380px;
  padding: 48px 52px;
  border: 1px solid var(--rs-panel-border);
  border-radius: 28px;
  background: var(--rs-panel);
  color: var(--rs-text);
  overflow: hidden;
  box-shadow:
    0 1px 2px rgba(22, 24, 28, 0.1),
    0 40px 70px -40px rgba(22, 24, 28, 0.55);
}

.rs-bcta-sky {
  position: absolute;
  inset: 0;
  pointer-events: none;
}

.rs-bcta-sky i {
  position: absolute;
  border-radius: 50%;
  background: #ffffff;
  opacity: 0.22;
}

.rs-bcta-sky i.is-bright {
  opacity: 0.7;
  animation: rs-bcta-twinkle 6s ease-in-out infinite;
}

@keyframes rs-bcta-twinkle {
  50% {
    opacity: 0.15;
  }
}

.rs-bcta-sky svg {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
}

.rs-bcta-sky ellipse {
  fill: none;
  stroke: rgba(255, 255, 255, 0.26);
  stroke-width: 1.2;
  stroke-linecap: round;
  stroke-dasharray: 1.5 7;
}

.rs-bcta-glow {
  position: absolute;
  right: -8%;
  bottom: -64%;
  width: 60%;
  aspect-ratio: 1;
  border-radius: 50%;
  background: radial-gradient(closest-side, rgba(246, 130, 31, 0.42), rgba(246, 130, 31, 0.12) 55%, transparent);
}

.rs-bcta-mark {
  position: absolute;
  right: 8%;
  bottom: 12%;
  width: min(28%, 300px);
  /* The logo's own shape (its viewBox), so the box is as tall as what it holds */
  aspect-ratio: 52.5 / 32.5;
  color: #ffffff;
}

.rs-bcta-mark :deep(.rs-mark) {
  position: absolute;
  inset: 0;
  display: block;
  width: 100%;
  height: 100%;
  overflow: visible;
  filter: drop-shadow(0 18px 30px rgba(0, 0, 0, 0.5));
}

.rs-bcta-words {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 20px;
  max-width: 540px;
}

.rs-bcta h2 {
  margin: 0;
  padding: 0;
  border: 0;
  font-family: var(--rs-font-display);
  font-size: clamp(32px, 3.6vw, 46px);
  line-height: 1.04;
  font-weight: 600;
  letter-spacing: -0.045em;
  color: #ffffff;
}

.rs-bcta-words > p {
  margin: 0;
  font-size: 17px;
  line-height: 1.6;
  color: var(--rs-text-muted);
}

.rs-bcta-pages {
  display: flex;
  flex-direction: column;
  gap: 2px;
  width: 100%;
  margin: 4px 0 0;
  padding: 0;
  list-style: none;
}

.rs-bcta-pages li {
  margin: 0;
}

.rs-bcta-pages a {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 10px 0;
  border-bottom: 1px solid var(--rs-panel-border);
  font-family: var(--rs-font-display);
  font-size: 16px;
  font-weight: 600;
  letter-spacing: -0.01em;
  color: #ffffff;
  text-decoration: none;
}

.rs-bcta-pages a:focus-visible {
  outline: 2px solid var(--rs-orange);
  outline-offset: 3px;
  border-radius: 4px;
}

.rs-bcta-pages svg {
  width: 16px;
  height: 16px;
  fill: none;
  stroke: var(--rs-orange-light);
  stroke-width: 1.8;
  stroke-linecap: round;
  stroke-linejoin: round;
  transition: transform 0.18s ease;
}

.rs-bcta-pages a:hover svg {
  transform: translateX(4px);
}

@media (max-width: 960px) {
  .rs-bcta {
    padding: 36px 28px 230px;
  }

  .rs-bcta-mark {
    right: 50%;
    bottom: 30px;
    width: min(52%, 260px);
    transform: translateX(50%);
  }

  .rs-bcta-glow {
    right: 10%;
    bottom: -36%;
    width: 80%;
  }
}

@media (max-width: 560px) {
  .rs-bcta {
    padding: 30px 20px 200px;
    border-radius: 22px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .rs-bcta-sky i.is-bright {
    animation: none;
  }

  .rs-bcta-pages a:hover svg {
    transform: none;
  }
}
</style>
