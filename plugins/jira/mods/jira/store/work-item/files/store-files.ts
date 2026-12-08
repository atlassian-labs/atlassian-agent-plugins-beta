/** The only place that knows the platform's delete command. */
export interface StoreFiles {
  /** Undefined where the file is missing. */
  read(path: string): Promise<string | undefined>;
  /** Creates parent directories. */
  write(path: string, text: string): Promise<void>;
  /** The files directly inside. Empty where the directory is missing. */
  list(directory: string): Promise<readonly FileEntry[]>;
  /** The names of the directories directly inside. Empty where the directory is missing. */
  listDirectories(directory: string): Promise<readonly string[]>;
  exists(path: string): Promise<boolean>;
  /** A file that is already gone is not an error. */
  remove(paths: readonly string[]): Promise<void>;
}

export interface FileEntry {
  name: string;
  size: number;
  modifiedAt: number;
}
