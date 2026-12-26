/** The page's theme colour as written in index.html: what the phone paints behind its status bar off a run. */
export const DEFAULT_BAR = '#f3e7d3';

/** What a screen wants behind the phone's status bar: its own colour where it has one (a run's wall). */
export const barColorOf = (screen: { barColor?: string }): string => screen.barColor ?? DEFAULT_BAR;

/**
 * Paints the phone's status bar: browsers and installed apps take its colour from the page's theme
 * colour, so a run's wall can run on up behind the clock.
 */
export function setStatusBar(color: string, doc: Pick<Document, 'querySelector'> | undefined = globalThis.document): void {
  const meta = doc?.querySelector?.('meta[name="theme-color"]') as { content: string } | null | undefined;
  if (meta && meta.content !== color) meta.content = color;
}
