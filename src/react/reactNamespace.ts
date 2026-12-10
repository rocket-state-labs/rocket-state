/**
 * React's namespace, imported in this one module and taken from here by every file of the
 * React bindings, `rocket-state/collections/react` included. The bindings are built as more
 * than one file (a chunk that both React entries share, and each entry's own file), and an
 * app's bundler makes one namespace object for every built file that says
 * `import * as React from 'react'`: with esbuild, a getter, its closure and its context for
 * each of React's 44 exports, 4.4 KB of heap at load for each object after the first
 * (measured in the benchmark app). Imported only here, there is one per app.
 */
import * as React from 'react';

export { React };
