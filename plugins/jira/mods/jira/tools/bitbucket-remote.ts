/** Where a git remote URL serves the repository from. */
type RemoteLocation =
  | { kind: 'bitbucket'; workspace: string; repository: string }
  | { kind: 'elsewhere'; host: string };

const BITBUCKET_HOST = 'bitbucket.org';

/** Reads `git@host:path`, `ssh://…`, `https://…` and the like; null where the URL names no host. */
export function locateRemote(url: string): RemoteLocation | null {
  const parts = remoteParts(url.trim());
  if (parts === null) return null;
  if (parts.host !== BITBUCKET_HOST) return { kind: 'elsewhere', host: parts.host };
  const [workspace, repository, ...rest] = parts.path
    .replace(/^\/+/, '')
    .replace(/\/+$/, '')
    .replace(/\.git$/, '')
    .split('/');
  if (workspace === undefined || repository === undefined || rest.length > 0) {
    return { kind: 'elsewhere', host: parts.host };
  }
  return { kind: 'bitbucket', workspace, repository };
}

function remoteParts(url: string): { host: string; path: string } | null {
  const scpLike = /^(?:[^@/]+@)?([^:/]+):(?!\/\/)(.+)$/.exec(url);
  if (scpLike?.[1] !== undefined && scpLike[2] !== undefined) {
    return { host: scpLike[1].toLowerCase(), path: scpLike[2] };
  }
  if (!URL.canParse(url)) return null;
  const parsed = new URL(url);
  if (parsed.hostname === '') return null;
  return { host: parsed.hostname.toLowerCase(), path: parsed.pathname };
}
