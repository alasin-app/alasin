New versions of Alasin are published as [releases](https://github.com/alasin-app/alasin/releases). Read the release notes first and follow any upgrade steps they list. Then, in your `alasin` folder:

```sh
git fetch --tags
gitsign verify-tag vX.Y.Z \
  --certificate-identity=https://github.com/alasin-app/alasin/.github/workflows/release-please.yml@refs/heads/main \
  --certificate-oidc-issuer=https://token.actions.githubusercontent.com
git checkout vX.Y.Z
npm install
npm run setup -- --site <site>     # updates alasin.toml (see below)
npm run deploy -- --site <site>
```

`gitsign verify-tag` checks that the tag was made by Alasin's release workflow: it must end with *Validated Certificate claims: true*. If it fails, don't deploy that version; [report it](https://github.com/alasin-app/alasin/blob/main/SECURITY.md). Install [gitsign](https://github.com/sigstore/gitsign) once (`brew install gitsign` on a Mac; other systems: its releases or `go install github.com/sigstore/gitsign@latest`). Release tags are signed from the release after 1.18.1; earlier tags have no signature. GitHub doesn't show these signatures as *Verified*, so check them with gitsign.

`npm run setup` keeps an existing `alasin.toml` in step with `alasin.example.toml`: it updates options that were renamed or removed, and adds sections and options that are new in this version, with their comments, set to their default values (or commented out), so new options are visible without changing what your configuration does. Everything else in the file, including your comments, stays as it is. It lists every change it makes.

Do it for each site in `deployments/` (`npm run sites` lists them). A [test environment](Test-Environment.md) isn't updated from releases: it runs the `dev` branch's code.

Releases are tested before they're published, so production needs only a few checks after updating: sign in, see that the account sheet shows the new version, and open a post.

Breaking changes, which need something done by hand, are marked in the release notes and come with their upgrade steps.
