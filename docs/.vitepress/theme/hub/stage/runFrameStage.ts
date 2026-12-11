/**
 * The frame side of a live stage, for a library that needs a page to run in (React's own hooks,
 * Recoil): the same `runStage()` as a worker's, run in a frame of the page instead, with an
 * element the app renders into.
 *
 * Why a frame, and a frame of this site: a frame is a window of its own, with its own `fetch`
 * (which the stage replaces to take the session's requests), its own `error` and
 * `unhandledrejection` events (which `reportErrors()` listens to), its own React, loaded from its
 * own module (with its own DevTools hook and its own roots), and its own `document`. Nothing the
 * library, the adapter or the session replaces or listens to is the hosting page's. It is of the
 * site's own origin because its module is the site's: a frame of no origin (a sandbox without
 * `allow-same-origin`) could not load it from a server that sends no CORS headers.
 *
 * A library's frame module calls `runFrameStage({ sessionName, createApp })` exactly as a worker
 * module calls `runStage()`; its `createApp(showView, appElement)` may render into `appElement`.
 * `defineFrameStage()` puts the frame in the page.
 */
import { runStage, type StageDefinition, type StageScope } from './runStage';
import type { StageCommand, StageMessage } from './stageProtocol';
import { FRAME_APP_ELEMENT_ID } from './frameStyles';

export function runFrameStage(definition: StageDefinition): void {
  const frameWindow = window;
  const hostWindow = window.parent;
  // (A frame made from `srcdoc` has the host's origin, though its address is `about:srcdoc`)
  const origin = frameWindow.origin;

  const scope: StageScope = {
    get fetch(): unknown {
      return frameWindow.fetch;
    },
    // The frame's own `fetch`: the host's is never touched
    set fetch(fetchOfStage: unknown) {
      frameWindow.fetch = fetchOfStage as typeof fetch;
    },
    postMessage(message: StageMessage) {
      hostWindow.postMessage(message, origin);
    },
    addEventListener(_type, listener) {
      frameWindow.addEventListener('message', (event: MessageEvent<StageCommand>) => {
        // (Only the page that hosts the frame commands it)
        if (event.source === hostWindow && event.origin === origin) {
          listener(event);
        }
      });
    },
  };

  const appElement = document.getElementById(FRAME_APP_ELEMENT_ID) ?? document.body;
  // The page gives the frame the height of what the app renders, as it changes: the bottom of
  // the app's element, which grows and shrinks with it. (The frame's root is never shorter than
  // the frame itself, so measured there the frame could grow and never shrink back)
  let heightTold = -1;
  const tellHeight = (): void => {
    const height = Math.ceil(appElement.getBoundingClientRect().bottom);
    if (height !== heightTold) {
      heightTold = height;
      scope.postMessage({ kind: 'size', height });
    }
  };
  new ResizeObserver(tellHeight).observe(appElement);

  runStage(definition, scope, appElement);
  tellHeight();
}
