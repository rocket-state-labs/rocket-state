# One-Time Manual Setup Checklist

The checks, the docs deploy, the dependency updates and the two compatibility watchdogs (React,
and the adapters' libraries) run by themselves, and a release is one click. A person with admin rights on GitHub, Cloudflare and npm has to do
these steps once.

The rules everything below serves:

- **Only a maintainer merges into `main`, and only what the project owner has approved.** No
  workflow pushes a commit to `main`, and no pull request is merged automatically.
- **Only the release owner releases.** A release is started by hand, by the one account
  `release.yml` names, and approved by that account in the `npm` environment.
- **No secret is ever near code from a pull request.** The two jobs that hold one (`release` and
  `deploy docs`) run for `main` only, inside an environment, and restore no Actions cache (any job
  of `main` can write one). The deploy's last job, `tell IndexNow`, holds no secret and needs no
  setup: IndexNow accepts a submission on the key file the site serves (`docs/public/<key>.txt`).

## GitHub repository

- [ ] Create the repository (`rocket-state-labs/rocket-state`, public, empty: no README,
      `.gitignore` or license from GitHub; SHA-1).
- [ ] **Organization -> People / Member privileges:** nobody but the maintainers has write
      access to the repository, and **Base permissions** is **No permission** or **Read**.
      Everyone else contributes from a fork.
- [ ] **Settings -> General -> Pull Requests:** allow **squash merging** only (the pull
      request's title becomes the commit, and it must be a Conventional Commit: it decides the
      next release). Leave **Allow auto-merge** off.
- [ ] **Settings -> Rules -> Rulesets:** a ruleset for the default branch (`main`), with an
      empty bypass list:
      - **Restrict deletions** and **Block force pushes**;
      - **Require a pull request before merging** (0 required approvals: a sole maintainer
        cannot approve their own pull request);
      - **Require status checks to pass**, with the exact job names from `ci.yml`:
        `typecheck`, `test:coverage`, `size-limit`, `react (16.8.0)`, `react (17.0.2)`,
        `react (18.3.1)`, `react (19.0.0)`, `react compiler`, `next.js app router`
        (optional: `commitlint`, `codeql` and `audit (production)` from `security.yml`, and the
        `adapters (<line> <version>)` checks of `ci.yml`, one per pinned version of each
        adapter's library; a check added here must be renamed here when its pinned version
        changes, or it is waited for forever).

      Nothing needs a bypass: the release pushes a tag, and each watchdog pushes its own branch
      (`automation/react-compatibility`, `automation/adapter-compatibility`). Add `review branch`
      (`ci.yml`) to the required checks too: it fails a pull request from an `automation/...`
      branch that changes anything but `compatibility/verified.json` and `README.md`, and passes
      every other one.
- [ ] **Optional, a ruleset for `automation/*`** (the watchdogs' branches), so that their pull
      requests stay data. The `review branch` check runs on what the branch holds when it runs;
      it cannot stop a person or a token with write access from pushing to the branch after it
      ran, or from changing `ci.yml` in the same push. Approval is dismissed by such a push (the
      second ruleset below), so what is left is an owner who approves again without looking.
      To close that too: **Restrict updates** (and **Restrict deletions**) on `automation/*`,
      with **GitHub Actions** on the bypass list if the ruleset page offers it as an app, so that
      only the watchdogs' runs push there. Leave **Block force pushes** off: every run that
      records a new release replaces the branch. This has not been tried on the repository: if
      the bypass is not offered, skip the ruleset and check, before approving such a pull
      request, that its one commit is by `github-actions[bot]` and changes the two files alone.
- [ ] **A second ruleset for `main`**, "main: owner approval", so that nothing is merged
      without the project owner having approved it:
      - **Require a pull request before merging** with **1** required approval, **Dismiss
        stale pull request approvals when new commits are pushed**, and **Require review from
        Code Owners**. `.github/CODEOWNERS` gives every file to the owner, so the approval that
        counts is theirs, and a commit pushed after it needs it again;
      - **Bypass list:** **Organization admin**, **for pull requests only**. Nobody can approve
        their own pull request, so the owner merges theirs through this bypass. It is a ruleset
        of its own so that the bypass covers the approval and nothing else: the checks of the
        first ruleset hold for the owner too.
- [ ] **Settings -> Actions -> General:**
      - **Fork pull request workflows from outside collaborators:** **Require approval for
        all external contributors**, so no workflow runs on a stranger's pull request until a
        maintainer has looked at it;
      - **Workflow permissions:** **Read repository contents and packages permissions** (each
        workflow asks for what it needs), and tick **Allow GitHub Actions to create and approve
        pull requests**. The two watchdogs open their pull requests with the job's own token,
        and GitHub refuses that without this setting. The "approve" half of it is harmless here:
        no workflow approves anything, and an approval by `github-actions[bot]` would not count,
        because the second ruleset below requires the approval of the code owner, the project
        owner, and nothing merges without a maintainer.
- [ ] **Settings -> Environments:** two environments.
      - `npm`: **Required reviewers**: the release owner alone, the account the `release`
        job of `release.yml` names (leave **Prevent self-review** off, or they cannot approve
        their own release); **Deployment branches and tags**:
        **Selected branches and tags** -> `main`. No secret, except for the first release
        (below).
      - `docs`: **Deployment branches and tags**: **Selected branches and tags** -> `main`.
        Secret `CLOUDFLARE_API_TOKEN` and variable `CLOUDFLARE_ACCOUNT_ID` (below). No required
        reviewer, or every docs deploy waits for a click.
- [ ] **Settings -> Code security:** enable **Private vulnerability reporting** (`SECURITY.md`
      sends reports to the Security tab's **Report a vulnerability**), **Dependabot alerts**,
      **Dependabot security updates** and **CodeQL** code scanning. Use the **advanced** CodeQL
      setup (the `codeql` job in `security.yml`), not the default setup: GitHub rejects
      workflow uploads while default setup is enabled.
- [ ] **Issues -> Labels:** create the `compatibility`, `react` and `adapters` labels. The React
      watchdog applies `compatibility` and `react` to its failure issues and its pull requests,
      the adapters' watchdog `compatibility` and `adapters`; without the labels they are opened
      unlabelled.

Good to know about the two watchdogs (`react-compatibility.yml`, daily at 06:00 UTC, and
`adapter-compatibility.yml`, at 07:00):

- Each release is installed and tested in Docker containers on the runner, its tests with no
  network, and nothing of the runner's (its tokens, its files, `sudo`) within their reach
  (`ARCHITECTURE.md`, "Release compatibility checks"). GitHub's hosted Ubuntu runners have Docker;
  the image is built from `node:26-slim` on Docker Hub at every run.
- When releases pass, the watchdog records them in `compatibility/verified.json` and the README's
  tables, commits that alone on top of the commit it tested to its branch
  (`automation/react-compatibility` or `automation/adapter-compatibility`), and opens a pull
  request against `main`, or updates the one that is open. The branch is pushed only when it would
  record other versions than it does, so an approval is not dismissed by a run that found nothing
  new. A failing release gets an issue, `Compatibility failure with <library> <version>`, which the
  watchdog closes when the release passes; only issues opened by the workflow's account count, and
  one run opens at most five, listing the rest in `Compatibility failures not filed one by one
  (<watchdog>)`. A release that is not to be supported goes into `excluded` in
  `.github/scripts/compatibility/supported-versions.ts`; until then it is tested every day.
- A pull request opened with a workflow's token starts no `pull_request` workflow, so the
  watchdog starts `ci.yml` on its branch itself (`workflow_dispatch`, permission `actions:
  write`). Those checks run on the pull request's head commit and should satisfy the required
  checks; this has not been seen on the real repository yet. **If the checks do not appear on
  the pull request** (or stay "Expected — Waiting for status to be reported"), close the pull
  request and reopen it: a person reopening it starts the `pull_request` checks. If that is
  needed every time, the checks started this way do not count for the ruleset on this
  repository, and the watchdogs should be changed.
- `Actions -> <watchdog> -> Run workflow` runs one by hand, with a cap on the releases per line
  (and, for the adapters, one line). Run on a branch other than `main`, it tests that branch
  and records nothing.

## Cloudflare Pages (the docs, rocket-state.com)

`deploy-docs.yml` builds the site and uploads the built files (a direct upload). Cloudflare
never reads the repository, so it needs no access to GitHub.

- [ ] **Workers & Pages -> Create -> Pages -> Upload assets** (direct upload): create a
      project named `rocket-state` (the name `deploy-docs.yml` deploys to), production branch
      `main`. Skip the first upload if the dashboard allows it, or upload any small folder: the
      first deploy from `main` replaces it.
- [ ] **The project -> Custom domains:** add `rocket-state.com` (the zone is on the same
      Cloudflare account, so the DNS record is made for you), and `www.rocket-state.com` if it
      should answer too.
- [ ] **My Profile -> API Tokens -> Create Custom Token:** one permission, **Account ->
      Cloudflare Pages -> Edit**, for this one account, with nothing else. Save it as the
      secret `CLOUDFLARE_API_TOKEN` of the GitHub environment `docs` (an environment secret,
      not a repository secret).
- [ ] Save the account's ID (the dashboard's URL and the Workers & Pages overview show it) as
      the variable `CLOUDFLARE_ACCOUNT_ID` of the environment `docs`.
- [ ] To preview the site under a sub-path somewhere else, build it with
      `DOCS_BASE=/rocket-state/ pnpm docs:build`.

## npm publishing

- [ ] Make sure the `rocket-state` package name is available on npm (or that you own it).
- [ ] **For the first release only:** create an npm granular access token that may publish
      (read and write, all packages: the package does not exist yet; tick **Bypass two-factor
      authentication**, without which a workflow cannot publish), with the shortest expiry npm
      offers, and save it as the secret `NPM_TOKEN` of the GitHub environment `npm`. npm sets
      Trusted Publishing up in a package's own settings, so the first publish cannot use it. No
      file changes: `release.yml` hands the secret on when it exists.

      npm is taking direct publishing away from tokens that bypass 2FA ("around January 2027",
      its changelog of 2026-07-08). If the token is refused, publish the first version from a
      maintainer's machine instead (`pnpm install && pnpm build && npm login && npm publish
      --tag latest`, approved with 2FA), then run the release workflow: it finds the version on
      npm and only tags it. That one version then has no provenance.
- [ ] **Right after the first release:** delete the secret and revoke the token.
- [ ] **When the second release is about to be cut:** configure **npm Trusted Publishing
      (OIDC)** on npmjs.com (the package -> Settings -> Trusted publishing -> GitHub Actions):
      organization `rocket-state-labs`, repository `rocket-state`, workflow filename
      `release.yml`, environment `npm`, and under **Allowed actions** tick **npm publish**
      (`release.yml` publishes directly; staging alone is always allowed). From then on no
      token exists anywhere: only that job, of that workflow, in that environment can publish,
      and every release has provenance. A new configuration must publish within 2 days or it
      expires and has to be made again, which is why it is set up right before a release and
      not right after the first. Then, in the package's **Publishing access**, choose
      **Require two-factor authentication and disallow tokens**. The job checks that npm is at
      least 11.5.1 (the minimum for Trusted Publishing).

## First release

- [ ] Push `main`, and create the branch `stable` from it (`git push origin main:stable`).
      semantic-release refuses to run while `main` publishes prereleases and no branch could
      publish real releases; `stable` is that branch. Nothing is pushed to it afterwards, and
      no workflow runs on it. Pushing publishes nothing.
- [ ] **Actions -> Release & npm Publish -> Run workflow** (on `main`), then approve the run
      in the `npm` environment. It publishes `0.1.0-alpha.0` (the version `release.config.js`
      and `package.json` name) under the npm tag `latest`, tags it `v0.1.0-alpha.0`, and
      creates a GitHub prerelease; semantic-release finds nothing to release after it.
- [ ] Every release after it is the same click. Commits collect on `main`; a run releases the
      next alpha (`0.1.0-alpha.1`, `0.1.0-alpha.2`, ...) when a `feat:`, `fix:`, `perf:` or
      breaking change was merged since the last one, and nothing when only `docs:`, `chore:`
      and `test:` commits were. Moving to beta and to the real release: `CONTRIBUTING.md`,
      "Moving from alpha to beta, and to the real release".
