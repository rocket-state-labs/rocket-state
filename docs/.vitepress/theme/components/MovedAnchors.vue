<script setup lang="ts">
/**
 * Two pages of Learn were split across the Agent arm and the Libraries pages, and the server
 * sends their old addresses to the new first page of each (`docs/public/_redirects`). The
 * browser keeps the fragment of the old link (`#mcp-option`), which named a heading that is now
 * on another page: this sends the reader on to it. `/reference/adapters` stayed where it was,
 * but each library's own sections moved to that library's reference: a link to one of their
 * headings arrives there and is sent on the same way. A page that holds the heading itself is
 * never left. It draws nothing.
 */
import { useRouter, withBase } from 'vitepress';
import { onMounted } from 'vue';

type OldPage = 'mcp' | 'adapters' | 'reference-adapters';

const props = defineProps<{ from: OldPage }>();

/** The headings a library's section of `/reference/adapters` had, and where each is now. */
function librarySection(
  id: string,
  functions: string[],
  agent: string,
  notShown: string,
): Record<string, string> {
  const pages = `/libraries/${id}/`;
  return {
    [id]: `${pages}reference`,
    ...Object.fromEntries(functions.map((name) => [name, `${pages}reference#${name}`])),
    [`${id}-agent`]: `${pages}${agent}`,
    [`${id}-not-shown`]: `${pages}${notShown}`,
    [`${id}-in-an-app`]: `${pages}setup#where`,
    [`${id}-versions`]: `${pages}releases#by-version`,
  };
}

/** Each heading of the old page, and where that part is now. */
const MOVED: Record<OldPage, Record<string, string>> = {
  // `/learn/practice/mcp`, now `/agent/`
  mcp: {
    'first-two-minutes': '/agent/#what-it-gets',
    'mcp-option': '/agent/session#mcp-option',
    'the-server': '/agent/connect#the-server',
    security: '/agent/redaction#security',
    tools: '/agent/loop#tools',
    'reading-events': '/agent/events#reading-events',
    'start-and-stop': '/agent/connect#start-and-stop',
    broadcast: '/agent/broadcast#broadcast',
    server: '/agent/session#server',
    'good-to-know': '/agent/events#tags',
  },
  // `/learn/practice/adapters`, now `/libraries/`
  adapters: {
    'first-two-minutes': '/agent/#what-it-gets',
    rocketstatemcp: '/agent/session#rocketstatemcp',
    connect: '/libraries/#every-library',
    redux: '/libraries/redux/',
    zustand: '/libraries/zustand/',
    mobx: '/libraries/mobx/',
    valtio: '/libraries/valtio/',
    jotai: '/libraries/jotai/',
    recoil: '/libraries/recoil/',
    'legend-state': '/libraries/legend-state/',
    xstate: '/libraries/xstate/',
    'tanstack-query': '/libraries/tanstack-query/',
    react: '/libraries/react/',
    reportstore: '/agent/any-store#reportstore',
    reporterrors: '/agent/errors#reporterrors',
    'several-libraries': '/agent/session#several-libraries',
    'alongside-pods': '/agent/session#alongside-pods',
    broadcast: '/agent/broadcast#broadcast',
    redaction: '/agent/redaction#redact',
    'where-it-lives': '/agent/session#where-it-lives',
    production: '/agent/production#production',
    'what-the-agent-sees': '/agent/loop#the-loop',
    'good-to-know': '/agent/events#changes',
  },
  // The library sections of `/reference/adapters`
  'reference-adapters': {
    ...librarySection(
      'redux',
      ['reduxreporter', 'reportreduxstore'],
      'what-the-agent-reads#state',
      'privacy-and-cost#limits',
    ),
    ...librarySection(
      'zustand',
      ['zustandreporter', 'reportzustandstore'],
      'what-the-agent-reads#state',
      'privacy-and-cost#limits',
    ),
    ...librarySection(
      'mobx',
      ['reportmobxobservable'],
      'what-the-agent-reads#actions',
      'privacy-and-cost#limits',
    ),
    ...librarySection(
      'valtio',
      ['reportvaltioproxy'],
      'what-the-agent-reads#turns',
      'privacy-and-cost#limits',
    ),
    ...librarySection(
      'jotai',
      ['reportjotaiatoms', 'reportjotaifamily'],
      '#what-it-reads',
      'actions#no-action',
    ),
    ...librarySection(
      'legend-state',
      ['reportlegendobservable'],
      'what-the-agent-reads#changes',
      'privacy-and-cost#limits',
    ),
    ...librarySection(
      'xstate',
      ['xstateinspector', 'reportxstateactor', 'reportxstatestore'],
      'reference#actor-report',
      'events#not-shown',
    ),
    ...librarySection(
      'tanstack-query',
      ['reportqueryclient'],
      'reference#labels',
      'privacy-and-cost#limits',
    ),
    ...librarySection(
      'recoil',
      ['reportrecoilstate'],
      '#what-it-reads',
      'privacy-and-cost#limits',
    ),
    ...librarySection(
      'react',
      ['useactionstate', 'useoptimistic', 'usereport', 'reportrooterrors'],
      'reference#events',
      'privacy-and-cost#limits',
    ),
    // (React's three plain hooks had one heading; its reference gives each its own)
    hooks: '/libraries/react/reference#every-hook',
  },
};

const router = useRouter();

onMounted(() => {
  const anchor = decodeURIComponent(window.location.hash.slice(1));
  const target = MOVED[props.from][anchor];
  if (target !== undefined && document.getElementById(anchor) === null) {
    void router.go(withBase(target));
  }
});
</script>

<template>
  <span hidden />
</template>
