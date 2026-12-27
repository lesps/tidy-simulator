import { registerSW } from 'virtual:pwa-register';
import { CATALOG } from './data/catalog';
import { LocalStore } from './meta/Store';
import { AssetLoader, neededFirst } from './render/AssetLoader';
import { App } from './ui/App';
import { watchDownloads } from './ui/Download';
import { watchInstall } from './ui/files';
import { updates } from './ui/Updates';

async function main(): Promise<void> {
  const assets = new AssetLoader(`${import.meta.env.BASE_URL}art/`, CATALOG);
  // Canvas text only uses a font once it's loaded; a slow or missing one never holds the game up.
  const fonts = Promise.all([700, 800, 900].map((w) => document.fonts?.load(`${w} 16px Nunito`))).catch(() => []);
  // The first screen and a new run's Kitchen first; the rest (other rooms, earlier plans) after it shows.
  await assets.load(neededFirst);
  await Promise.race([fonts, new Promise((r) => setTimeout(r, 1500))]);
  const store = new LocalStore();
  // Ask the browser not to clear saves when space runs low.
  void navigator.storage?.persist?.().catch(() => false);
  const app = new App(document.getElementById('game') as HTMLCanvasElement, assets, CATALOG, store);
  app.start();
}

watchInstall();
// Look for a new version each time the game comes back to the screen, not only on a cold start:
// an installed app on a phone can sit in the background for days and never reload by itself.
// When one is found it takes over in the background, and the page reloads into it at a calm moment
// (between stops, or when the app is put away); the game picks up exactly where it was. A notice says one
// is on its way, with how much of it is in (`watchDownloads`), and in a run offers it at a tap.
// It starts once the first screen is up, so the offline copy's download doesn't slow the first pictures.
const offline = () =>
  registerSW({
    immediate: true,
    // The new version has already taken over; the page reloads into it at a calm moment, not mid-stop.
    onNeedReload: () => updates.ready(() => location.reload()),
    onRegisteredSW(_url, reg) {
      if (!reg) return;
      const check = () => {
        if (document.visibilityState === 'visible' && navigator.onLine !== false) void reg.update().catch(() => {});
      };
      watchDownloads(reg, updates, () => location.reload(), check);
      document.addEventListener('visibilitychange', check);
      setInterval(check, 60 * 60 * 1000);
    },
  });
void main().finally(offline);
