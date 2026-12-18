/**
 * Shares the file where the browser can (iOS: Save to Files), otherwise downloads it.
 * Resolves false when the share sheet is cancelled. Same approach as the Banana app.
 */
export async function saveFile(name: string, text: string, nav: Navigator = navigator): Promise<boolean> {
  const file = new File([text], name, { type: 'application/json' });
  if (nav.canShare?.({ files: [file] })) {
    try {
      await nav.share({ files: [file], title: name });
      return true;
    } catch (e) {
      if ((e as Error)?.name === 'AbortError') return false;
    }
  }
  const url = URL.createObjectURL(file);
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return true;
}

/** Opens the file picker and resolves with the chosen file's text, or null. */
export function pickFile(accept = 'application/json,.json'): Promise<string | null> {
  return new Promise((resolve) => {
    const input = Object.assign(document.createElement('input'), { type: 'file', accept });
    input.style.display = 'none';
    input.addEventListener('change', async () => {
      const f = input.files?.[0];
      input.remove();
      resolve(f ? await f.text() : null);
    });
    input.addEventListener('cancel', () => {
      input.remove();
      resolve(null);
    });
    document.body.append(input);
    input.click();
  });
}

/** "Last backup: never / today / yesterday / N days ago". */
export function lastBackupText(last: number | null, now = Date.now()): string {
  if (last == null) return 'Last backup: never';
  const day = (ms: number) => {
    const d = new Date(ms);
    return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5;
  };
  const n = day(now) - day(last);
  return `Last backup: ${n <= 0 ? 'today' : n === 1 ? 'yesterday' : `${n} days ago`}`;
}

interface InstallPrompt extends Event {
  prompt(): Promise<void>;
}

let deferred: InstallPrompt | null = null;

/** Android and desktop Chrome offer their own install prompt; keep it for the settings button. */
export function watchInstall(): void {
  addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferred = e as InstallPrompt;
  });
  addEventListener('appinstalled', () => (deferred = null));
}

export const install = {
  get available(): boolean {
    return deferred !== null;
  },
  get installed(): boolean {
    return matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
  },
  get isIos(): boolean {
    return /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  },
  async prompt(): Promise<void> {
    const d = deferred;
    deferred = null;
    await d?.prompt();
  },
};
