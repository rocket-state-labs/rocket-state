/**
 * The page of a stage's frame: what the host writes into it before the app's module runs, and
 * the classes an app that renders into its element can use, so that what it renders looks as
 * the stage's own controls do:
 *
 *     <div class="stage-controls">
 *       <button class="stage-control" type="button"><b>Add a fuel cell</b><span>dispatch</span></button>
 *       <button class="stage-control is-throws" type="button">...</button>
 *     </div>
 *     <p class="stage-note">...</p>
 *
 * The site's own styles (its fonts and its colours, dark or light) are copied into the frame by
 * the host (`HubLiveStage.vue`), so these read the same variables as the page.
 */

/** The id of the element the app renders into. */
export const FRAME_APP_ELEMENT_ID = 'stage-app';

export const FRAME_STYLES = `
html, body { min-width: 0; margin: 0; padding: 0; background: transparent; overflow: hidden; }
body { font-family: var(--rs-font-body); color: var(--rs-text); -webkit-font-smoothing: antialiased; }
#${FRAME_APP_ELEMENT_ID} { display: flex; flex-direction: column; gap: 10px; padding: 2px; }
.stage-controls { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
.stage-control {
  display: flex; flex-direction: column; align-items: flex-start; gap: 3px; min-width: 0;
  padding: 9px 11px; border: 1px solid var(--rs-border-strong); border-radius: 10px;
  background: var(--rs-paper); color: var(--rs-text); font: inherit; text-align: left; cursor: pointer;
  transition: border-color 0.2s ease, background-color 0.2s ease, transform 0.12s ease;
}
.stage-control b { font-size: 13px; font-weight: 600; line-height: 1.25; }
.stage-control span {
  max-width: 100%; font-family: var(--rs-font-mono); font-size: 10.5px; line-height: 1.35;
  color: var(--rs-text-faint); overflow-wrap: anywhere;
}
.stage-control:hover { border-color: var(--rs-orange); background: var(--rs-orange-soft); }
.stage-control:active { transform: scale(0.98); }
.stage-control:focus-visible { outline: 2px solid var(--rs-orange); outline-offset: 2px; }
.stage-control.is-throws { border-style: dashed; }
.stage-note { margin: 0; font-size: 12.5px; line-height: 1.5; color: var(--rs-text-faint); }
.stage-note code { font-family: var(--rs-font-mono); font-size: 11.5px; color: var(--rs-text-muted); }
@media (max-width: 300px) { .stage-controls { grid-template-columns: minmax(0, 1fr); } }
@media (prefers-reduced-motion: reduce) { .stage-control { transition: none; } }
`;

/**
 * The frame's page: the host's own styles (`hostStyles`, the markup of its stylesheets, so that
 * the frame has the site's fonts and colours), the class of the host's root (`dark`), its
 * element for the app, its styles, and the app's module, loaded as the build made it (a module
 * where the bundler kept one, a classic script where it bundled the module into one script).
 */
export function writeFramePage(
  moduleUrl: string,
  isModule: boolean,
  hostStyles = '',
  rootClass = '',
): string {
  const script = isModule
    ? `<script type="module" src="${moduleUrl}"></script>`
    : `<script src="${moduleUrl}"></script>`;
  return [
    '<!doctype html>',
    `<html lang="en" class="${rootClass}"><head><meta charset="utf-8">`,
    hostStyles,
    `<style>${FRAME_STYLES}</style>`,
    `</head><body><div id="${FRAME_APP_ELEMENT_ID}"></div>${script}</body></html>`,
  ].join('');
}
