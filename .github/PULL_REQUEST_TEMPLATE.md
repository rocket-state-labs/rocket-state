## What this changes

<!-- What the change does and why. Link the issue it closes, if there is one. -->

## Checklist

- [ ] The title follows [Conventional Commits](https://www.conventionalcommits.org/) (`fix: ...`, `feat(react): ...`); it decides the next release.
- [ ] `pnpm gates` passes.
- [ ] New behaviour has a test, and a fixed bug has a test that fails without the fix.
- [ ] `ARCHITECTURE.md` is updated if an invariant of the engine changed.
- [ ] Docs and recipes are updated if the public API or its behaviour changed.
- [ ] No size limit in `.size-limit.json` was raised (or the reason is explained above).
