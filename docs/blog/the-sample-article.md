---
title: The sample article every post on this blog is built on
description: The sample the blog is designed against. Every heading, list, table, sample, quote, figure and live demo an article can use, set the way a reader sees it.
date: 2026-12-11
author: rocket-state-team
topic: ai-coding
keywords:
  - coding agents
  - MCP server
  - app state
takeaways:
  - This page is the sample article of the Rocket State blog, and it is never published.
  - Every part an article may use is on this page, so the design is judged on one page.
  - A coding agent connected to the MCP server reads what every interaction did to an app's state.
  - Each article is also served as plain Markdown, so a language model can read it whole.
faq:
  - question: Is this a real article?
    answer: No. It is the sample the blog's design and checks are built on. It is marked as a draft, so it is shown on the dev server and left out of the published site.
  - question: Which components can an article use?
    answer: Any component the docs register, such as the live stages, the benchmark races and the size figures. A component that draws a figure goes inside a BlogFigure, whose caption says what it shows.
  - question: How does a language model read an article?
    answer: Every published article is also written as clean Markdown next to its page, and the site's llms.txt lists each one with its address and description.
draft: true
---

This is the sample article. It shows every part an article of this blog may use, in the order a writer might use them, so that the design is judged on one page and the checks have one file to read. Its claims about the library are true, and every figure on it is read from the repository.

## What does a coding agent see in a running app?

An agent connected to the MCP server reads what every interaction did to your state: what changed, who changed it and what that woke up. It reads the state where it already lives, in Redux, Zustand, MobX or any library an [adapter](/libraries/) serves, or in Rocket State's own engine. Turning it on is one call, in development:

```ts
import { rocketStateMcp } from 'rocket-state/adapters';

if (process.env.NODE_ENV !== 'production') {
  rocketStateMcp.enable({ name: 'Orbit Supply' });
}
```

The agent then runs `npx rocket-state mcp` and asks with the server's tools, starting with `status`. See [the loop and the tools](/agent/loop) for each of them.

### Install it the way your project does

::: code-group

```sh [pnpm]
pnpm add rocket-state
```

```sh [npm]
npm install rocket-state
```

```sh [yarn]
yarn add rocket-state
```

:::

#### What the install adds

Nothing else is installed with it. The whole library, as an app uses it, adds <AddedSize /> of gzip, and an app ships only the entry points it imports.

## How is an article put together?

Its frontmatter carries the title, the description, the dates, the author, the topic, the takeaways and the questions. Its body is Markdown, with any component the docs register:

1. The header is drawn from the frontmatter: the topic, the title, the description, the author and the dates.
2. The key takeaways come before the first paragraph.
3. The body follows, with the outline beside it on a wide screen.
4. The questions, the author and the way into the docs close it.

The parts a reader meets, and where each comes from:

| Part | Written in | Also used by |
| :-- | :-- | :-- |
| Title and description | `title`, `description` | the page's `<title>`, its meta description, the feeds |
| Key takeaways | `takeaways` | the feeds, the Markdown copy |
| Questions | `faq` | the `FAQPage` structured data |
| Cover | drawn from the slug and the topic | the cards, the share image |

> An agent that can read the state stops guessing at what a click did.
>
> The idea every page of this site is built on.

::: tip A tip, as an article draws one
A callout holds what a reader should not miss: a rule, a limit, a step that is easy to skip.
:::

## What can a figure show?

A picture keeps its shape before it loads, so nothing below it moves:

<BlogFigure caption="The image a shared link to the site shows, drawn by the site itself." src="/og-image.png" alt="Rocket State: state your AI can actually see, over a night sky with the logo." width="1200" height="630" />

A live component runs on the page, as it does in the docs:

<BlogFigure caption="One write and what it woke up, played step by step on the home page's stage." wide>
  <LiveStage chapter="why" />
</BlogFigure>

An article's own drawing plays in steps when it is scrolled to. Who talks to whom takes its parts as data, so every tutorial draws it with its own client and library:

<BlogVisual id="sample.flow" />

Without a browser tool the same drawing shows that no tool of the server writes to the app:

<BlogVisual id="sample.flowAlone" />

A drawing no kind of the kit makes is a component in the article's own folder, in the same frame:

<BlogVisual id="sample.lights" />

A figure in a sentence is read from the repository by name: the server listens on port <Fact name="mcp.port" />, keeps the last <Fact name="mcp.eventLimit" /> events, and lists <Fact name="mcp.tools" /> tools; the Zustand adapter adds at most <Fact name="size.rocket-state/adapters/zustand" />, and <Fact name="releases.zustand" /> releases of Zustand passed its tests.

A sample from the recipes is imported from its file, so it is always the code that is tested:

<<< @/../recipes/patterns/change-log.ts#snippet

- **Inline code** reads as `rocketStateMcp.enable()`.
- **Links** go to a page of the docs, such as [Turn a session on](/agent/session).
- **Lists** keep to one level, as the docs' do.
