#!/usr/bin/env node
/**
 * The `rocket-state` command (`npx rocket-state mcp`). Only the wiring to the real
 * process lives here; what the command does is in `command.ts`, where it is tested.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { createInterface } from 'node:readline';
import { parseCommand, startMcpServer, USAGE } from './command';
import { runSkillsCommand } from './skillsCommand';

/** The version of the installed package: this file is `dist/cli.js`, one folder below its `package.json`. */
function readVersion(): string {
  try {
    const packageFile = new URL('../package.json', import.meta.url);
    return (JSON.parse(readFileSync(packageFile, 'utf8')) as { version: string }).version;
  } catch {
    return 'unknown';
  }
}

const log = (line: string): void => {
  process.stderr.write(`${line}\n`);
};
const command = parseCommand(process.argv.slice(2), process.env, process.stdin.isTTY === true);

if (command.kind === 'help') {
  process.stdout.write(`${USAGE}\n`);
} else if (command.kind === 'version') {
  process.stdout.write(`${readVersion()}\n`);
} else if (command.kind === 'error') {
  log(`${command.message}\n\n${USAGE}`);
  process.exitCode = 1;
} else if (command.kind === 'skills') {
  runSkillsCommand(command.options, {
    // The skills are files of the package, next to its `dist/`
    readPackagedFile: (pathInSkills) =>
      readFileSync(new URL(`../skills/${pathInSkills}`, import.meta.url), 'utf8'),
    readFile: (path) => (existsSync(path) ? readFileSync(path, 'utf8') : undefined),
    writeFile: (path, text) => {
      mkdirSync(dirname(path), { recursive: true });
      writeFileSync(path, text);
    },
    print: (line) => process.stdout.write(`${line}\n`),
    isInteractive: process.stdin.isTTY === true && process.stdout.isTTY === true,
    confirm: (question) =>
      new Promise((resolve) => {
        const terminal = createInterface({ input: process.stdin, output: process.stdout });
        terminal.question(question, (answer) => {
          terminal.close();
          resolve(/^y(es)?$/i.test(answer.trim()));
        });
      }),
  }).catch((error: Error) => {
    log(error.message);
    process.exitCode = 1;
  });
} else {
  startMcpServer(command.options, readVersion(), {
    input: process.stdin,
    output: process.stdout,
    log,
  }).then(
    (server) => {
      process.on('SIGINT', () => void server.stop());
      process.on('SIGTERM', () => void server.stop());
      // Nothing is left to do once the server has stopped; an input still open must not hold the process
      void server.stopped.then(() => process.exit(0));
    },
    (error: Error) => {
      log(error.message);
      process.exitCode = 1;
    },
  );
}
