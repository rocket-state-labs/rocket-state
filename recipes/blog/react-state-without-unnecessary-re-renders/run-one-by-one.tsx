// run-one-by-one.tsx: the same, with the nine open todos finished as nine writes in one event.
import { runAll } from './run.tsx';

await runAll({ finishOneByOne: true });
