import { describe, expect, it } from 'vitest';
import { barColorOf, DEFAULT_BAR, setStatusBar } from '../src/ui/StatusBar';
import { wallOf } from '../src/render/Paint';

describe("the phone's status bar during a run", () => {
  it('takes the room wall colour on a play screen and the page colour elsewhere', () => {
    expect(barColorOf({ barColor: wallOf('kitchen') })).toBe(wallOf('kitchen'));
    expect(barColorOf({})).toBe(DEFAULT_BAR);
  });

  it('sets the page’s theme colour, which the phone paints behind its status bar', () => {
    const meta = { content: DEFAULT_BAR };
    const doc = { querySelector: (q: string) => (q === 'meta[name="theme-color"]' ? meta : null) };
    setStatusBar('#dce8d4', doc as never);
    expect(meta.content).toBe('#dce8d4');
    // No page, nothing to do.
    expect(() => setStatusBar('#fff', undefined)).not.toThrow();
  });
});
