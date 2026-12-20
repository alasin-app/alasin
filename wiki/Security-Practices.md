Alasin can commit to your site's repository and write to the bucket that serves your site's images, so security is part of every change, not a separate step. This page explains how it's handled. What Alasin does to protect your site is on [Security](Security.md).

## The standard

Alasin follows **OWASP ASVS 5.0, Level 2**, a widely used standard for web applications that handle sensitive data. It covers sign-in and sessions, access control, input and file handling, the browser, secrets and the supply chain. Each change is measured against it; the [Security Model](Security-Model.md) lists every rule with its requirements and tests.

## Principles

- **Least access.** Only people who can already edit the site repository on GitHub can sign in. Alasin acts with their own GitHub permissions, so it can never do more than they could themselves.
- **Fail closed.** When Alasin can't check something, such as someone's access, an upload or whether an image is still in use, it refuses rather than guess.
- **Nothing is lost by mistake.** Published images are never overwritten. Posts, pages and images are deleted for good only from the Bin. Every save checks that nobody else changed the file meanwhile.
- **Secrets stay on the server.** GitHub tokens and keys never reach the browser and are never logged.
- **Private by default.** No analytics or trackers. The location is removed from photos before they're uploaded.

## How it's checked

- **Every change** goes through a pull request; nothing is pushed to the main branches directly. Automated checks must pass first: tests (including security tests for sign-in, access, uploads and data safety), code scanning, a dependency audit, and a check that nothing identifying a real site slips into the code.
- **Security review.** Changes that touch sign-in, access, uploads or data are reviewed for security before they're merged.
- **Dependencies** are few and pinned to exact versions. Updates come through Dependabot and are reviewed before merging. Install scripts run only for versions someone has reviewed, and build actions are pinned to exact commits.
- **Releases are signed.** Each release tag is signed by the release workflow with Sigstore's gitsign, so you can check that the code you deploy is a real release ([Updating](Updating.md)). Production deploys from CI check the signature too.
- **Repository settings.** [OpenSSF Scorecard](https://scorecard.dev/viewer/?uri=github.com/alasin-app/alasin) checks the repository's own practices every week (pinned actions, token permissions, branch protection, code scanning), so a setting that drifts is noticed.
- **Audits.** The whole codebase is audited against the standard from time to time. Each finding becomes an issue and is fixed in a release. The latest audit: [#551](https://github.com/alasin-app/alasin/issues/551).

## Reporting a problem

Report a vulnerability privately, as described in [SECURITY.md](https://github.com/alasin-app/alasin/blob/main/SECURITY.md), not in a public issue. You'll get an answer within a week. Once a fix is released, the advisory is published, with credit to you if you want it.

Only the latest release gets security fixes.

## Your part

- **Keep Alasin up to date** ([Updating](Updating.md)), and check the release tag's signature before deploying it. Fixes reach your site only when you update.
- **Keep the site repository private.** Drafts and the Bin live in it.
- **Give write access only to people who should edit the site.** Removing someone on GitHub removes their access to Alasin within the hour.
- **Rotate secrets when Alasin reminds you** ([Housekeeping](Housekeeping.md#rotating-secrets)).
- **Protect your GitHub and Cloudflare accounts** with two-factor authentication. Settings in those accounts are outside what Alasin can protect.
