# One-Time Manual Setup Checklist

The checks, the docs deploy, the dependency updates and the React watchdog run by themselves,
and a release is one click. A person with admin rights on GitHub, Cloudflare and npm has to do
these steps once.

The rules everything below serves:

- **Only a maintainer merges into `main`, and only what the project owner has approved.** No
  workflow pushes a commit to `main`, and no pull request is merged automatically.
- **Only the release owner releases.** A release is started by hand, by the one account
  `release.yml` names, and approved by that account in the `npm` environment.
- **No secret is ever near code from a pull request.** The two jobs that hold one (`release` and
  `deploy docs`) run for `main` only, inside an environment.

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
        (optional: `commitlint`, and `codeql` and `audit (production)` from `security.yml`).

      Nothing needs a bypass: the release pushes a tag, and the React watchdog pushes its own
      branch (`automation/react-compatibility`).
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
      - **Workflow permissions:** **Read repository contents and packages permissions**, and
        leave **Allow GitHub Actions to create and approve pull requests** unticked. Each
        workflow asks for what it needs.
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
- [ ] **Issues -> Labels:** create the `compatibility` and `react` labels (the React watchdog
      applies both when a new React release fails; without them it opens the issue
      unlabelled).

Good to know: when new React releases pass the suite, the watchdog pushes the README row to
the branch `automation/react-compatibility` and opens an issue with the link that turns the
branch into a pull request. A maintainer opens and merges it; a pull request a person opens
runs the checks, and one opened by a workflow's token would not.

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
