import type { RenderElement } from 'claude-code';

import type { ViewContext } from '../chrome';

/** The lines the field for requested changes shows at once: a longer note wraps and scrolls inside it. */
export const CHANGES_ROWS = 3;

/** Holds a field below what precedes it: the engine draws a field's text in its own theme's colour, so on the terminal the field sits on that theme's opposite. */
export function drawFieldBox(ctx: ViewContext, field: RenderElement): RenderElement {
  const { Box } = ctx.ui;
  return (
    <Box
      flexDirection="column"
      marginTop={1}
      backgroundColor={ctx.isTerminal ? 'inverseText' : undefined}
    >
      {field}
    </Box>
  );
}
