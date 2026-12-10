<script setup lang="ts">
/**
 * The backdrop of the landing page: a slow field of pixel stars on a canvas, with
 * the occasional shooting star. It is decoration, so it is drawn behind the page,
 * ignores the pointer, stops when the tab is hidden, and is a still picture for
 * anyone who asked for reduced motion.
 */
import { onBeforeUnmount, onMounted, ref } from 'vue';

const canvas = ref<HTMLCanvasElement>();

interface Star {
  x: number;
  y: number;
  size: number;
  speed: number;
  phase: number;
}

const PIXEL = 3;
let stopAnimation: (() => void) | undefined;

onMounted(() => {
  const element = canvas.value;
  const context = element?.getContext('2d');
  if (element === undefined || context === null || context === undefined) {
    return;
  }
  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let width = 0;
  let height = 0;
  let stars: Star[] = [];
  let frame = 0;
  let shootingStar: { x: number; y: number; life: number } | undefined;

  function readInk(): string {
    return getComputedStyle(document.documentElement).getPropertyValue('--rs-text').trim();
  }

  function resize(): void {
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    width = element!.clientWidth;
    height = element!.clientHeight;
    element!.width = width * ratio;
    element!.height = height * ratio;
    context!.setTransform(ratio, 0, 0, ratio, 0, 0);
    const count = Math.round((width * height) / 9000);
    stars = Array.from({ length: count }, () => ({
      x: Math.random() * width,
      y: Math.random() * height,
      size: Math.random() < 0.12 ? PIXEL * 2 : PIXEL,
      speed: 0.02 + Math.random() * 0.08,
      phase: Math.random() * Math.PI * 2,
    }));
    draw(0);
  }

  function draw(time: number): void {
    context!.clearRect(0, 0, width, height);
    context!.fillStyle = readInk();
    for (const star of stars) {
      // Snapped to the pixel grid, so the field keeps its pixel-art look while it drifts
      const x = Math.round(star.x / PIXEL) * PIXEL;
      const y = Math.round(star.y / PIXEL) * PIXEL;
      context!.globalAlpha = 0.1 + 0.16 * (0.5 + 0.5 * Math.sin(time / 900 + star.phase));
      context!.fillRect(x, y, star.size, star.size);
    }
    if (shootingStar !== undefined) {
      for (let segment = 0; segment < 7; segment += 1) {
        context!.globalAlpha = Math.max(0, 0.5 - segment * 0.07) * (shootingStar.life / 40);
        context!.fillRect(
          Math.round((shootingStar.x - segment * 2 * PIXEL) / PIXEL) * PIXEL,
          Math.round((shootingStar.y - segment * PIXEL) / PIXEL) * PIXEL,
          PIXEL,
          PIXEL,
        );
      }
    }
    context!.globalAlpha = 1;
  }

  function tick(time: number): void {
    for (const star of stars) {
      star.x -= star.speed;
      if (star.x < -PIXEL * 2) {
        star.x = width + PIXEL;
        star.y = Math.random() * height;
      }
    }
    if (shootingStar === undefined && Math.random() < 0.0025) {
      shootingStar = { x: Math.random() * width * 0.7, y: Math.random() * height * 0.4, life: 40 };
    }
    if (shootingStar !== undefined) {
      shootingStar.x += 2 * PIXEL;
      shootingStar.y += PIXEL;
      shootingStar.life -= 1;
      if (shootingStar.life <= 0) {
        shootingStar = undefined;
      }
    }
    draw(time);
    frame = requestAnimationFrame(tick);
  }

  function onVisibilityChange(): void {
    cancelAnimationFrame(frame);
    if (!document.hidden && !prefersReducedMotion) {
      frame = requestAnimationFrame(tick);
    }
  }

  // The stars are drawn in the text colour, so a theme switch needs a redraw
  const themeObserver = new MutationObserver(() => draw(performance.now()));
  themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });

  resize();
  window.addEventListener('resize', resize);
  document.addEventListener('visibilitychange', onVisibilityChange);
  if (!prefersReducedMotion) {
    frame = requestAnimationFrame(tick);
  }

  stopAnimation = () => {
    cancelAnimationFrame(frame);
    themeObserver.disconnect();
    window.removeEventListener('resize', resize);
    document.removeEventListener('visibilitychange', onVisibilityChange);
  };
});

onBeforeUnmount(() => stopAnimation?.());
</script>

<template>
  <canvas ref="canvas" class="rs-starfield" aria-hidden="true" />
</template>
