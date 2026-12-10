import React from 'react';
import { createRoot } from 'react-dom/client';
import { DevtoolsStage } from './devtools/DevtoolsStage';
import { DevtoolsDemo } from './DevtoolsDemo';
import { QuickstartStage } from './quickstart/TodoStage';
import { RenderFlash } from './RenderFlash';
import { findDocChapter } from './syntax/docChapters';
import { PROOF_CHAPTER } from './syntax/proofChapter';
import { SyntaxStage } from './syntax/SyntaxStage';

/** The live stage at the width of a doc page: one chapter, the code above the panel. */
function ProofStage(props: DemoProps) {
  return <SyntaxStage {...props} chapters={[PROOF_CHAPTER]} isStacked />;
}

/**
 * One chapter of the live stage, by its id, at the width of a doc page: the Learn
 * page for a thing shows the home page's own chapter about it.
 */
function ChapterStage({ chapterId, ...props }: DemoProps) {
  return <SyntaxStage {...props} chapters={[findDocChapter(chapterId)]} isStacked />;
}

/** What a page can hand a demo when it mounts it. */
export interface DemoProps {
  /** Settles when the part of the page the demo is in has arrived: it may start moving. */
  whenArrived?: Promise<void>;
  /** For the demo `chapter`: which chapter of the live stage to show. */
  chapterId?: string;
}

const DEMOS: Record<string, React.ComponentType<DemoProps>> = {
  'render-flash': RenderFlash,
  devtools: DevtoolsDemo,
  syntax: SyntaxStage,
  proof: ProofStage,
  chapter: ChapterStage,
  quickstart: QuickstartStage,
  'devtools-stage': DevtoolsStage,
};

/** Renders the named demo into `container` and returns the function that removes it. */
export function mountDemo(name: string, container: HTMLElement, props: DemoProps = {}): () => void {
  const Demo = DEMOS[name];
  if (Demo === undefined) {
    throw new Error(`Unknown demo "${name}"`);
  }
  const root = createRoot(container);
  root.render(<Demo {...props} />);
  return () => root.unmount();
}
