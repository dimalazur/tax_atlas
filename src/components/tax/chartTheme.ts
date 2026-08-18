/**
 * Everything every chart paints with: the palette, the plot geometry, and the
 * CSS-variable convention that carries them into SVG. Light and dark are
 * defined together here so the two cannot drift apart.
 */

export const SERIES_LIGHT = ["#2a78d6", "#eb6834", "#1baf7a", "#eda100", "#e87ba4", "#008300"];
export const SERIES_DARK = ["#3987e5", "#d95926", "#199e70", "#c98500", "#d55181", "#008300"];

/** how many distinct series a chart can show before slots repeat */
export const SERIES_SLOTS = SERIES_LIGHT.length;

/** the paint for a series slot; a caller with more series than slots must fold them */
export const seriesVar = (slot: number) => `var(--series-${slot})`;

export const CHART_WIDTH = 720;
export const CHART_HEIGHT = 300;
export const CHART_PAD = { top: 16, right: 16, bottom: 34, left: 56 };

export const CHART_ROOT_CLASS = "viz-root";

const slots = (palette: string[]) => palette.map((c, i) => `--series-${i}: ${c};`).join(" ");

export const CHART_THEME_CSS = `
  .${CHART_ROOT_CLASS} {
    --viz-grid: rgba(120, 120, 110, 0.18);
    --viz-axis: rgba(120, 120, 110, 0.45);
    ${slots(SERIES_LIGHT)}
  }
  @media (prefers-color-scheme: dark) {
    .${CHART_ROOT_CLASS} { ${slots(SERIES_DARK)} }
  }
`;
