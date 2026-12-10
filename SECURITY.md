# Security Policy

## Supported versions

Rocket State is in its alpha series. Security fixes go into the newest release only; update to
it before reporting.

## Reporting a vulnerability

Please do not open a public issue for a security problem.

Report it privately through GitHub: on the repository's **Security** tab choose
**Report a vulnerability**
(<https://github.com/rocket-state-labs/rocket-state/security/advisories/new>). Include what you
found, how to reproduce it, and which version and entry point (`rocket-state`,
`rocket-state/react`, the `rocket-state mcp` command, ...) it concerns.

You will get an answer in the advisory thread. Once a fix is released, the advisory is published
and you are credited, unless you ask not to be.

## What is in scope

- The published package: every entry point and the `rocket-state` command.
- The MCP server (`npx rocket-state mcp`). It is a development tool that listens on `127.0.0.1`
  and accepts reports only from a program or from a page under development; a way for another
  site's page to read or write what it holds is a vulnerability.
- The DevTools bridge (`rocket-state/devtools`), which is meant for development builds.

The benchmark apps, the recipes and the docs site's demos are examples, not supported software,
but a report about them is still welcome.
