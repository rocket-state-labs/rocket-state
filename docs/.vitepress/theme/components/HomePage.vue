<script setup lang="ts">
/**
 * The landing page. In order: the claim, the claim shown working, the proof,
 * everything the library gives you named by the problem it solves, the DevTools
 * view, where to come from, where to go next.
 */
import { withBase } from 'vitepress';
import { ref } from 'vue';
import { sidebar } from '../../sidebar';
import BenchChart from './BenchChart.vue';
import DevtoolsDemo from './DevtoolsDemo.vue';
import RenderFlash from './RenderFlash.vue';
import SizeChart from './SizeChart.vue';
import Starfield from './Starfield.vue';

interface ChipItem {
  text?: string;
  link?: string;
  items?: ChipItem[];
}

// The "what you type" map is the Learn sidebar itself, so the two can never drift apart
const learnGroups = (sidebar as Record<string, ChipItem[]>)['/learn/'].filter(
  (group) => group.text !== 'Start',
);

const comingFrom = (sidebar as Record<string, ChipItem[]>)['/from/'][0].items ?? [];

const installCommand = 'npm install rocket-state';
const hasCopied = ref(false);

async function copyInstallCommand(): Promise<void> {
  try {
    await navigator.clipboard.writeText(installCommand);
    hasCopied.value = true;
    setTimeout(() => {
      hasCopied.value = false;
    }, 1600);
  } catch {
    // Clipboard access can be refused; the command is on screen to copy by hand
  }
}
</script>

<template>
  <div class="rs-home">
    <section class="rs-hero">
      <Starfield />
      <div class="rs-hero-inner">
        <div class="rs-hero-copy">
          <span class="rs-eyebrow rs-eyebrow-boxed">Reactive state for React and TypeScript</span>
          <h1>State that updates only what read it.</h1>
          <p class="rs-hero-lede">
            Put your state in a <strong>pod</strong>. Every field becomes something a component can
            read on its own. Change one field and only the code that read that field runs again:
            not the list around it, not the component above it.
          </p>
          <div class="rs-hero-actions">
            <a class="rs-button is-dark" :href="withBase('/learn/quickstart')">
              Build something in 5 minutes
            </a>
            <a class="rs-button" :href="withBase('/why/')">Why Rocket State</a>
          </div>
          <button type="button" class="rs-install" @click="copyInstallCommand">
            <span class="rs-install-prompt">$</span>
            <span>{{ installCommand }}</span>
            <span class="rs-install-copy">{{ hasCopied ? 'copied' : 'copy' }}</span>
          </button>
        </div>

        <div class="rs-hero-panel">
          <img
            class="rs-hero-crew"
            :src="withBase('/art/crew-float.gif')"
            alt=""
            width="150"
            height="120"
          />
          <div class="rs-terminal">
            <div class="rs-terminal-bar">
              <span class="rs-terminal-dots" aria-hidden="true"><i /><i /><i /></span>
              <span>cart.tsx</span>
            </div>
            <pre class="rs-terminal-body"><code><span class="c">// A pod holds the state. Every key is a pod of its own.</span>
<span class="k">const</span> cart$ = <span class="f">pod</span>({ items: [], coupon: <span class="s">''</span> });

<span class="k">function</span> <span class="f">CartBadge</span>() {
  <span class="c">// Re-renders when the count changes, not the coupon.</span>
  <span class="k">const</span> count = <span class="f">usePodValue</span>(cart$.items.length);
  <span class="k">return</span> &lt;span&gt;{count}&lt;/span&gt;;
}

<span class="c">// Anywhere in your app. No provider, no action, no reducer.</span>
cart$.items.<span class="f">push</span>({ name: <span class="s">'Fuel cell'</span>, price: <span class="s">40</span> });</code></pre>
          </div>
        </div>
      </div>
    </section>

    <section class="rs-section">
      <header class="rs-section-head">
        <span class="rs-eyebrow">See it</span>
        <h2>Type one letter. Count what re-renders.</h2>
        <p>
          The same card, built three ways, all with their rows memoized. With React state the
          component that owns the state re-renders. With Context every reader of the context does.
          With Rocket State, the one row that shows the name.
        </p>
      </header>
      <RenderFlash />
    </section>

    <section class="rs-section is-tinted">
      <header class="rs-section-head">
        <span class="rs-eyebrow">Measured, not promised</span>
        <h2>The numbers, including the ones we lose.</h2>
        <p>
          Every library below ran the same app in the same browser on the same machine: the
          benchmark Legend-State publishes its own results from. Lower is better.
        </p>
      </header>
      <div class="rs-proof-grid">
        <BenchChart metric="04_select1k" title="Select a row in a list of 1,000" />
        <BenchChart metric="03_update10th1k" title="Update every 10th row of 1,000" />
        <BenchChart metric="05_swap1k" title="Swap two rows" />
        <SizeChart />
      </div>
      <p class="rs-section-foot">
        <a :href="withBase('/why/speed')">All sixteen metrics, with the method</a>
        ·
        <a :href="withBase('/why/bundle-size')">Bundle size in detail</a>
      </p>
    </section>

    <section class="rs-section">
      <header class="rs-section-head">
        <span class="rs-eyebrow">The whole library</span>
        <h2>Find it by the problem it solves.</h2>
        <p>
          Each line is a page. The words say what you want to do; the chips are what you will
          type.
        </p>
      </header>
      <div class="rs-map">
        <div v-for="group in learnGroups" :key="group.text" class="rs-map-group">
          <h3>{{ group.text }}</h3>
          <ul>
            <li v-for="page in group.items" :key="page.link">
              <a class="rs-map-page" :href="withBase(page.link ?? '/')">{{ page.text }}</a>
              <span class="rs-map-chips">
                <a
                  v-for="chip in page.items"
                  :key="chip.link"
                  :href="withBase(chip.link ?? '/')"
                  v-html="chip.text"
                />
              </span>
            </li>
          </ul>
        </div>
      </div>
    </section>

    <section class="rs-section is-tinted">
      <header class="rs-section-head">
        <span class="rs-eyebrow">Debugging</span>
        <h2>DevTools that tell you why something ran.</h2>
        <p>
          Give a pod, a satellite or a hook a label and it appears in Redux DevTools, named after
          the API you called, with the pods that triggered it. Use the cart and watch.
        </p>
      </header>
      <DevtoolsDemo />
      <p class="rs-section-foot">
        <a :href="withBase('/learn/practice/devtools')">How the DevTools reports work</a>
      </p>
    </section>

    <section class="rs-section">
      <header class="rs-section-head">
        <span class="rs-eyebrow">Coming from</span>
        <h2>Your code, side by side with ours.</h2>
        <p>What changes, what you gain, and what you give up. One page per library.</p>
      </header>
      <div class="rs-from">
        <a v-for="page in comingFrom" :key="page.link" :href="withBase(page.link ?? '/')">
          {{ page.text }}
        </a>
      </div>
    </section>

    <section class="rs-closing">
      <img :src="withBase('/art/scene-finish.gif')" alt="" width="640" height="320" />
      <div class="rs-closing-copy">
        <h2>Ready when you are.</h2>
        <p>React 16.8 through 19. React Native. No provider to wrap, nothing to configure.</p>
        <div class="rs-hero-actions">
          <a class="rs-button is-dark" :href="withBase('/learn/quickstart')">Start the quickstart</a>
          <a class="rs-button" :href="withBase('/learn/how-it-works')">How it works, in one picture</a>
        </div>
      </div>
    </section>
  </div>
</template>
