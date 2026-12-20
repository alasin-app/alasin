**Everyone with write access to the site repository on GitHub can use the deployment** (write, maintain or admin), unless the site gives access through an organisation team ([below](#access-through-a-team)). Alasin asks GitHub at every login and again about once an hour during a session, so you manage people in one place, on GitHub:

- **Add someone:** invite them to the site repository with **Write** access (the repository's **Settings → Collaborators → Add people**). Once they accept, they open the app's address and sign in with GitHub. Their posts get their GitHub login in `author_id` and their full name from their GitHub profile in `author` (see [Authors](Authors.md)).
- **Remove someone:** remove them from the repository's collaborators (or lower them to *Read*). They're logged out within the hour.
- **Check:** the app's **Users** section (in the sidebar; on phones under *More*) lists everyone who can log in, with their permission on the repository. For the repository's admins it has *Invite on GitHub* and *Remove* buttons, which open the repository's collaborator settings on GitHub; Alasin's GitHub App has no permission to change collaborators itself.

Nothing in `alasin.toml` changes and nothing needs deploying. In a deployment with [several sites](Several-Sites.md), this goes for each site's repository separately: people see the sites they can write for, and someone who loses access to all of them is logged out.

## Access through a team

When the site repositories belong to a GitHub organisation, you can give access with a **team** instead: only the team's members can use the site, and nobody else, not even organisation owners or others with write access to the repository (theme developers, outside helpers). One team given Write on several site repositories is also the natural place to manage the editors of a deployment with [several sites](Several-Sites.md).

```toml
[github]
team = "editors"   # the team's slug, as in its URL: github.com/orgs/<org>/teams/editors
```

Set it in `alasin.toml` for every site, or in a site's `sites/<id>.toml` for that site only. Unset, the rule above applies.

- **The team needs Write** (or higher) on each repository that uses it, because saves are commits made with the user's own token: the repository's **Settings → Collaborators and teams → Add teams**, role *Write*.
- **The GitHub App needs the organisation permission *Members: read*** to check membership. `npm run setup` asks for it when it creates a new app for a deployment with a team. For an existing app: its settings → *Permissions & events* → *Organization permissions* → *Members* → *Read-only*, save, then approve the new permission on the installation (the organisation's **Settings → GitHub Apps**, the app, *Review request*). Without a `team`, the app needs no such permission.
- **Add or remove someone:** on the team's page on GitHub (the team's maintainers and the organisation's owners can). Only active members count; an invitation not yet accepted doesn't. Removed members are logged out within the hour, like removed collaborators.
- **Check:** the **Users** section lists the team's members, with their role in the team, and has a link to the team's page on GitHub. `npm run setup` checks that the team exists, that it has Write on each site's repository, and that the app's installation has *Members: read*, and says how to fix what's missing. It refuses `team` for a repository owned by a user: teams exist only in organisations.
- **If the team can't be checked** (no such team, the permission is missing, the app isn't installed on the organisation), nobody can log in to that site, with a message asking them to contact an admin. Access through a team never falls back to write access.

Two more things:

- **The GitHub App must be public** (*Where can this GitHub App be installed?* → *Any account*; for an existing app, its settings → *Advanced* → *Make public*). GitHub shows a private app to nobody but its owner, so nobody else could even sign in. Making it public lets nobody else in: anyone without write access is refused and their token revoked, and the app reaches only the repositories it's installed on.
- **A protected branch:** if `[github] branch` has rules that stop some writers from pushing, their saves fail with GitHub's message. Give them the right on GitHub, or use another branch.
