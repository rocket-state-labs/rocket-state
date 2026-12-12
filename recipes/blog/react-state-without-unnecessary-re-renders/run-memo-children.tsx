// run-memo-children.tsx: the same, with the shell's three children wrapped in React.memo.
import { runAll } from './run.tsx';

await runAll({ memoChildren: true });
