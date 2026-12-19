import { registerSW } from 'virtual:pwa-register';
import { CATALOG } from './data/catalog';
import { LocalStore } from './meta/Store';
import { AssetLoader } from './render/AssetLoader';
import { App } from './ui/App';
import { watchInstall } from './ui/files';

async function main(): Promise<void> {
  const assets = new AssetLoader(`${import.meta.env.BASE_URL}art/`, CATALOG);
  await assets.load();
  const store = new LocalStore();
  // Ask the browser not to clear saves when space runs low.
  void navigator.storage?.persist?.().catch(() => false);
  const app = new App(document.getElementById('game') as HTMLCanvasElement, assets, CATALOG, store);
  app.start();
}

watchInstall();
// Look for a new version each time the game comes back to the screen, not only on a cold start:
// an installed app on a phone can sit in the background for days and never reload by itself.
// When one is found it takes over and the page reloads, and the game picks up exactly where it was.
registerSW({
  immediate: true,
  onRegisteredSW(_url, reg) {
    if (!reg) return;
    const check = () => {
      if (document.visibilityState === 'visible' && navigator.onLine !== false) void reg.update().catch(() => {});
    };
    document.addEventListener('visibilitychange', check);
    setInterval(check, 60 * 60 * 1000);
  },
});
void main();
