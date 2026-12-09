import { atom, read, update } from 'claude-code';
import type { EngineInterface } from 'claude-code';

import { runPaneAction, type ActionOutcome, type PaneAction } from '../analytics/index';
import { messageOf } from '../message';
import {
  applyStep,
  beginSetup,
  enginePort,
  previewBlock,
  readSetup,
  skipStep,
  type BeginMode,
  type Changed,
  type Preview,
  type Setup,
  type SetupStop,
  templateHost,
} from '../setup/index';
import { TemplateInvalidError, templatesInForce, TEMPLATE_KINDS } from '../template/index';
import { DEFAULT_VIEW } from './shared';
import type {
  SetupStepName,
  SetupTab,
  SetupTabOutcome,
  SetupTabRead,
  SetupTabTemplates,
} from '../types';

const EMPTY_SETUP_TAB: SetupTab = {
  read: { kind: 'unread' },
  busy: false,
  outcome: { kind: 'none' },
};
const NO_OUTCOME: SetupTabOutcome = { kind: 'none' };

const setupTab = atom({ plugin: 'jira', key: 'setupTab' } as const, EMPTY_SETUP_TAB);
const view = atom({ plugin: 'jira', key: 'view' } as const, DEFAULT_VIEW);

const ANOTHER_SPACE_PROMPT = 'Set the default Jira space for this repository';
const ADD_TEMPLATE_PROMPT = 'Add a Jira template for this repository';

/** The Setup tab's state, read while drawing. */
export async function readSetupTab($: EngineInterface): Promise<SetupTab> {
  return read($, setupTab);
}

export function refreshSetupTab($: EngineInterface): Promise<void> {
  return runPaneAction($, 'setupRefreshed', async () => {
    await loadSetupTab($);
    return (await read($, setupTab)).outcome.kind === 'notice' ? 'failed' : 'done';
  });
}

export async function loadSetupTab($: EngineInterface): Promise<void> {
  await update($, setupTab, (held) => ({ ...held, busy: true }));
  let setup: Setup | null;
  try {
    setup = await readSetup(enginePort($));
  } catch (thrown) {
    const outcome: SetupTabOutcome = {
      kind: 'notice',
      text: `Reading setup failed: ${messageOf(thrown)}. Press Refresh to try again.`,
    };
    await update($, setupTab, (held) => ({ ...held, busy: false, outcome }));
    return;
  }
  const next: SetupTabRead =
    setup === null ? { kind: 'outside' } : toTabRead(setup, await readTemplates($));
  await update($, setupTab, (held) => ({ ...held, busy: false, read: next }));
}

/** Re-reads the tab where it is the one drawn; the others read it when selected. */
export async function reloadSetupTabIfShown($: EngineInterface): Promise<void> {
  if ((await read($, view)) === 'setup') await loadSetupTab($);
}

function toTabRead(setup: Setup, templates: SetupTabTemplates): SetupTabRead {
  const { repository, status } = setup;
  return {
    kind: 'repository',
    name: repository.name,
    state: status.state.kind,
    detectedSpace: repository.detectedSpace,
    steps: [...status.steps],
    templates,
  };
}

/** The templates in force of every kind; a broken file is the answer, not a failed read of the tab. */
async function readTemplates($: EngineInterface): Promise<SetupTabTemplates> {
  try {
    const host = await templateHost($);
    const inForce = await Promise.all(TEMPLATE_KINDS.map((kind) => templatesInForce(host, kind)));
    const templates = inForce
      .flat()
      .map(({ template, source }) => ({ kind: template.kind, name: template.name, source }));
    return { kind: 'read', templates };
  } catch (thrown) {
    const detail = thrown instanceof TemplateInvalidError ? thrown.detail : messageOf(thrown);
    return { kind: 'failed', message: `The templates could not be read: ${detail}` };
  }
}

export async function begin($: EngineInterface, mode: BeginMode): Promise<void> {
  await pressSetupAction($, 'setupBegun', (setup) => beginSetup(enginePort($), setup, mode));
}

export async function apply(
  $: EngineInterface,
  step: SetupStepName,
  key: string | null,
): Promise<void> {
  await pressSetupAction($, 'setupStepApplied', (setup) =>
    applyStep(enginePort($), setup, { step, key }),
  );
}

export async function skip($: EngineInterface, step: SetupStepName): Promise<void> {
  await pressSetupAction($, 'setupStepSkipped', (setup) => skipStep(enginePort($), setup, step));
}

export async function showPreview($: EngineInterface): Promise<void> {
  await pressSetupAction($, 'setupPreviewShown', async (setup) => previewBlock(setup));
}

/** Runs one setup action against a fresh read, then shows what it did and reads again; reported failed where it ends in a notice. */
async function pressSetupAction(
  $: EngineInterface,
  action: PaneAction,
  act: (setup: Setup) => Promise<Changed | Preview | SetupStop>,
): Promise<void> {
  if ((await read($, setupTab)).busy) return;
  await runPaneAction($, action, () => changeSetup($, act));
}

async function changeSetup(
  $: EngineInterface,
  act: (setup: Setup) => Promise<Changed | Preview | SetupStop>,
): Promise<ActionOutcome> {
  await update($, setupTab, (held) => ({ ...held, busy: true, outcome: NO_OUTCOME }));
  let outcome: SetupTabOutcome = NO_OUTCOME;
  try {
    const setup = await readSetup(enginePort($));
    const done = setup === null ? null : await act(setup);
    if (done?.kind === 'refused' || done?.kind === 'unavailable') {
      outcome = { kind: 'notice', text: done.message };
    }
    if (done?.kind === 'preview') {
      outcome = { kind: 'preview', path: done.path, text: done.text, placement: done.placement };
    }
  } catch (thrown) {
    outcome = {
      kind: 'notice',
      text: `Setup failed: ${messageOf(thrown)}. Press Refresh, then try again.`,
    };
  }
  await update($, setupTab, (held) => ({ ...held, busy: false, outcome }));
  await loadSetupTab($);
  return outcome.kind === 'notice' ? 'failed' : 'done';
}

/** Asks for the default space in chat. */
export function askForSpace($: EngineInterface): Promise<void> {
  return runPaneAction($, 'setupSpaceAsked', () => askInChat($, ANOTHER_SPACE_PROMPT));
}

/** Asks in chat to add a template, which the agent copies from one in force or starts blank. */
export function askForTemplate($: EngineInterface): Promise<void> {
  return runPaneAction($, 'setupTemplateAsked', () => askInChat($, ADD_TEMPLATE_PROMPT));
}

async function askInChat($: EngineInterface, prompt: string): Promise<ActionOutcome> {
  try {
    await $.prompt.submit({ text: prompt, asUser: true });
    return 'done';
  } catch (thrown) {
    const outcome: SetupTabOutcome = {
      kind: 'notice',
      text: `Could not ask in chat (${messageOf(thrown)}); say "${prompt}" there.`,
    };
    await update($, setupTab, (held) => ({ ...held, outcome }));
    return 'failed';
  }
}

export function closePreview($: EngineInterface): Promise<void> {
  return runPaneAction($, 'setupPreviewClosed', async () => {
    await update($, setupTab, (held) => ({ ...held, outcome: NO_OUTCOME }));
  });
}
