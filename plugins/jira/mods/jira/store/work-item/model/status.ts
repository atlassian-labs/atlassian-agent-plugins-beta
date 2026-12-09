import type { Named } from './named.js';

export interface Status extends Named {
  category: 'new' | 'indeterminate' | 'done';
}
