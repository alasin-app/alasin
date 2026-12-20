// SPDX-License-Identifier: MIT
//
// GET /api/users — who can log in to this deployment: the site repository's
// collaborators with write access, with their full names from GitHub and
// their permission on the repository; or, when the site has a team
// (`github.team`, #505), the team's members with their role in the team.
// Always read from GitHub, not the kept list, so someone who has just accepted
// an invitation shows at once (the page is opened rarely).

import { Hono } from "hono";
import type { AppEnv } from "../app";
import { members, repoPermission } from "../lib/access";
import { profileNames } from "../lib/profile-names";
import { teamMaintainers, teamUrl } from "../lib/team";
import { getUserToken } from "../session";

export const users = new Hono<AppEnv>();

users.get("/", async (c) => {
  const config = c.get("config");
  const token = await getUserToken(c);
  const { owner, repo, team } = config.github;
  const uid = c.get("session").uid;
  const people = await members(c.env, token, config, { fresh: true });
  const names = await profileNames(token, people.map((u) => u.id));
  const base = { repository: `${owner}/${repo}`, branch: config.github.branch };
  if (team) {
    const maintainers = await teamMaintainers(config, c.env.GITHUB_APP_PRIVATE_KEY);
    return c.json({
      ...base,
      team: { name: `${owner}/${team}`, url: teamUrl(config) },
      users: people.map((u) => ({ login: u.login, id: u.id, name: names.get(u.id) ?? null, role: maintainers.has(u.login) ? "maintainer" : "member", you: u.id === uid })),
    });
  }
  const list = await Promise.all(
    people.map(async (u) => ({
      login: u.login,
      id: u.id,
      name: names.get(u.id) ?? null,
      permission: await repoPermission(token, config, u.login),
      you: u.id === uid,
    })),
  );
  return c.json({ ...base, users: list });
});
