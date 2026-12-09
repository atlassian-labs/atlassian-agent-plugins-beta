import type { FileEntry, StoreFiles } from './store-files.js';

/** The slice of the mod host's `$` the store reaches the disk through. */
export interface StoreHost {
  fs: {
    read(path: string): Promise<string>;
    write(path: string, text: string): Promise<void>;
    list(path: string): Promise<readonly HostFileEntry[]>;
    exists(path: string): Promise<boolean>;
  };
  process: {
    run(argv: readonly string[]): Promise<{ exitCode: number; stderr: string }>;
  };
  session: { info(): Promise<{ platform?: string }> };
}

interface HostFileEntry {
  name: string;
  kind: 'file' | 'dir' | 'other';
  size: number;
  mtimeMs: number;
}

export function createHostStoreFiles(host: StoreHost): StoreFiles {
  let isWindows: boolean | undefined;

  return {
    async read(path) {
      try {
        return await host.fs.read(path);
      } catch (error) {
        if (isMissing(error)) return undefined;
        throw error;
      }
    },

    write: (path, text) => host.fs.write(path, text),

    async list(directory) {
      const entries = await listEntries(host, directory);
      return entries
        .filter((entry) => entry.kind === 'file')
        .map((entry): FileEntry => ({
          name: entry.name,
          size: entry.size,
          modifiedAt: entry.mtimeMs,
        }));
    },

    async listDirectories(directory) {
      const entries = await listEntries(host, directory);
      return entries.filter((entry) => entry.kind === 'dir').map((entry) => entry.name);
    },

    exists: (path) => host.fs.exists(path),

    async remove(paths) {
      if (paths.length === 0) return;
      isWindows ??= (await host.session.info()).platform === 'windows';
      const command = isWindows ? 'del' : 'rm';
      const argv = command === 'del' ? windowsDelete(paths) : ['rm', '-f', '--', ...paths];
      const { exitCode, stderr } = await host.process.run(argv);
      if (exitCode === 0) return;
      throw new Error(
        `Could not delete ${paths.length} work item file(s): ${command} exited ${exitCode}${stderr ? `: ${stderr.trim()}` : ''}. Check the files are not open or read-only, then retry.`,
      );
    },
  };
}

async function listEntries(host: StoreHost, directory: string): Promise<readonly HostFileEntry[]> {
  try {
    return await host.fs.list(directory);
  } catch (error) {
    if (isMissing(error)) return [];
    throw error;
  }
}

// The host gives an error no code, only a message ending in the errno.
function isMissing(error: unknown): boolean {
  return error instanceof Error && /\bENOENT\b/.test(error.message);
}

// `del` reads a leading `/` as a switch, so paths use backslashes.
function windowsDelete(paths: readonly string[]): string[] {
  return ['cmd', '/c', 'del', '/f', '/q', ...paths.map((path) => path.replaceAll('/', '\\'))];
}
