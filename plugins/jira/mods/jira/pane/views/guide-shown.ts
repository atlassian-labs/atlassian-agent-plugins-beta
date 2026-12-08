import type { View } from '../../types';
import type { Ask } from '../guide-ask';

/** One paragraph as the terminal's rows: each at most 56 columns, so a 60-column pane never wraps one. The other surfaces join them. */
export type Paragraph = readonly string[];

export const GUIDE_HEADINGS = {
  signIn: 'Before you start',
  tabs: 'Around the pane',
  commands: 'Commands',
  goodToKnow: 'Good to know',
} as const;

/** One tab of the pane: what it holds and what to press there, what to ask Claude that opens it, and whether the tab row offers it now. */
export type GuideTab = {
  readonly view: View;
  readonly lines: Paragraph;
  readonly asks: readonly Ask[];
  readonly canOpen: boolean;
};

/** What the Guide draws, on every surface. */
export type GuideShown = {
  about: readonly Paragraph[];
  signIn: Paragraph;
  tabs: readonly GuideTab[];
  commands: readonly (readonly [command: string, text: string])[];
  goodToKnow: readonly Paragraph[];
  onOpenView: (view: View) => void;
  onPressAsk: (ask: Ask) => void;
};

/** How each kind of ask draws: its button key's word, the terminal's button, the button's label off the terminal, and the mark after its text there. */
export const ASK_LOOK: Record<
  Ask['kind'],
  { readonly key: string; readonly button: string; readonly label: string; readonly mark: string }
> = {
  send: { key: 'ask', button: '[ Ask ]', label: 'Ask Claude', mark: '↵' },
  fill: { key: 'try', button: '[ Try ]', label: 'Try', mark: '✎' },
};

export function askKey(view: View, ask: Ask, index: number): string {
  return `guide:${ASK_LOOK[ask.kind].key}:${view}:${index}`;
}
