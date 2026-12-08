import type { SetupRecord } from './record';

/** What setup reaches outside the mod through. */
export interface SetupPort {
  /** The session repository's top-level directory, or `null` outside one. */
  readonly repositoryRoot: () => Promise<string | null>;
  /** Runs git in the session repository. */
  readonly git: (args: readonly string[]) => Promise<GitRun>;
  /** A file's text, or `null` where no file is there. */
  readonly readText: (path: string) => Promise<string | null>;
  /** Writes a file, creating its directories. */
  readonly writeText: (path: string, text: string) => Promise<void>;
  /** Which Jira site has a space with this key. */
  readonly lookUpSpace: (key: string) => Promise<SpaceLookup>;
  readonly readRecord: (root: string) => Promise<SetupRecord | null>;
  readonly writeRecord: (root: string, record: SetupRecord) => Promise<void>;
  /** True the first time it is asked in a session, false after. */
  readonly claimOffer: () => Promise<boolean>;
}

export interface GitRun {
  readonly exitCode: number;
  readonly stdout: string;
}

export type SpaceLookup =
  | { readonly kind: 'found'; readonly site: string }
  /** Each site read, with why the space was not there. */
  | { readonly kind: 'not-found'; readonly answers: readonly string[] }
  | { readonly kind: 'failed'; readonly message: string };
