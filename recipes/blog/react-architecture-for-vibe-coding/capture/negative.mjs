// The run "negative": a file that tries to write the cart and the total from outside their
// module, type-checked as the recipes are. It is never on disk: the compiler is handed it here, so
// that the recipes' own check does not fail on it. Each error is printed as tsc prints it.
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const folder = fileURLToPath(new URL('..', import.meta.url));
const file = join(folder, 'negative/writes-from-outside.ts');
const source = `// A component or an agent-written change that tries to write the cart without its actions.
import { cart$ } from '../src/cart/state.ts';
import { cartTotalInCents$ } from '../src/checkout/state.ts';

cart$.lines.push({ productId: 'fuel-cell', quantity: 1 });
cart$.set({ lines: [] });
cartTotalInCents$.set(0);
`;

export async function play() {
  const configPath = fileURLToPath(new URL('../../../tsconfig.blog.json', import.meta.url));
  const { config } = ts.readConfigFile(configPath, ts.sys.readFile);
  const { options } = ts.parseJsonConfigFileContent(config, ts.sys, dirname(configPath));
  const host = ts.createCompilerHost(options);
  const readFile = host.readFile.bind(host);
  host.readFile = (path) => (path === file ? source : readFile(path));
  const fileExists = host.fileExists.bind(host);
  host.fileExists = (path) => path === file || fileExists(path);
  const getSourceFile = host.getSourceFile.bind(host);
  host.getSourceFile = (path, language) =>
    path === file ? ts.createSourceFile(path, source, language) : getSourceFile(path, language);
  const program = ts.createProgram([file], options, host);
  for (const diagnostic of ts.getPreEmitDiagnostics(program, program.getSourceFile(file))) {
    if (diagnostic.file === undefined || diagnostic.start === undefined) continue;
    const { line, character } = diagnostic.file.getLineAndCharacterOfPosition(diagnostic.start);
    const message = ts.flattenDiagnosticMessageText(diagnostic.messageText, '\n');
    console.log(
      `${relative(folder, file)}(${line + 1},${character + 1}): error TS${diagnostic.code}: ${message}`,
    );
  }
}
