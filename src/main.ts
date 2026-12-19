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
registerSW({ immediate: true });
void main();
