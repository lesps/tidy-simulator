import { applyBackup, backupName, BackupFile, makeBackup, parseBackup, summarize } from '../meta/Backup';
import { VIEW_W } from '../render/Layout';
import type { App } from './App';
import { Button, QUIET } from './Button';
import { install, lastBackupText, pickFile, saveFile } from './files';
import { card, MenuScreen } from './MenuScreen';
import { Text } from './Text';

const X = 16;
const W = VIEW_W - 32;
const GREEN = { fill: '#3c8545', text: '#fffdf7', size: 15 };
const RED = { fill: '#b8462b', text: '#fffdf7', size: 15 };

declare const __APP_VERSION__: string;

/** Sound, backups (export and import, like the Banana app), and how to install. */
export class SettingsScreen extends MenuScreen {
  private message: string | null = null;
  private loaded: BackupFile | null = null;
  private armed = false;
  private kept: boolean | null = null;
  private giveUpArmed = false;
  private y = { run: 0, backup: 0, preview: 0, install: 0, about: 0 };

  constructor(app: App) {
    super(app, 'Settings');
    void navigator.storage?.persisted?.().then((k) => {
      this.kept = k;
    });
    this.refresh();
  }

  protected layout(): void {
    const app = this.app;
    const m = app.meta;
    const b: Button[] = [];
    b.push(new Button(W - 70, 22, 78, 34, m.data.sound ? 'On' : 'Off', () => {
      app.sfx.enabled = m.toggleSound();
      this.refresh();
    }, m.data.sound ? GREEN : QUIET));
    let y = 92;
    if (app.run) {
      // A run can be ended from here whatever state it's in, mid-stop included.
      this.y.run = y;
      b.push(new Button(X + 14, y + 44, W - 28, 36, this.giveUpArmed ? 'Tap again to give up' : 'Give up this run', () => {
        if (!this.giveUpArmed) {
          this.giveUpArmed = true;
          this.refresh();
          return;
        }
        app.giveUpRun();
      }, this.giveUpArmed ? RED : QUIET));
      y += 104;
    }
    this.y.backup = y;
    b.push(new Button(X + 14, y + 62, (W - 40) / 2, 38, 'Save a backup', () => void this.exportBackup(), GREEN));
    b.push(new Button(X + 26 + (W - 40) / 2, y + 62, (W - 40) / 2, 38, 'Load a backup', () => void this.importBackup(), QUIET));
    y += 186;
    if (this.loaded) {
      this.y.preview = y;
      b.push(new Button(X + 14, y + 104, W - 28, 38, 'Merge', () => this.apply('merge'), GREEN));
      b.push(new Button(X + 14, y + 150, W - 28, 38, this.armed ? 'Tap again to replace all data' : 'Replace everything', () => this.apply('replace'), this.armed ? RED : QUIET));
      b.push(new Button(X + 14, y + 196, W - 28, 34, 'Cancel', () => {
        this.loaded = null;
        this.armed = false;
        this.refresh();
      }, QUIET));
      y += 252;
    }
    this.y.install = y;
    if (install.available && !install.installed) b.push(new Button(X + 14, y + 72, W - 28, 38, 'Install the app', () => void install.prompt().then(() => this.refresh()), GREEN));
    y += install.available && !install.installed ? 124 : 96;
    this.y.about = y;
    y += 60;
    this.rows.buttons = b;
    this.contentH = y;
  }

  private async exportBackup(): Promise<void> {
    const now = new Date();
    const text = JSON.stringify(makeBackup(this.app.store, now), null, 1);
    const done = await saveFile(backupName(now), text);
    if (done) {
      this.app.meta.markExported(now.getTime());
      this.message = 'Backup saved.';
    }
    this.refresh();
  }

  private async importBackup(): Promise<void> {
    const text = await pickFile();
    if (text == null) return;
    const parsed = parseBackup(text);
    if (!parsed.ok) {
      this.message = parsed.error;
      this.loaded = null;
    } else {
      this.loaded = parsed.file;
      this.message = null;
    }
    this.armed = false;
    this.refresh();
  }

  private apply(mode: 'merge' | 'replace'): void {
    if (!this.loaded) return;
    if (mode === 'replace' && !this.armed) {
      this.armed = true;
      this.refresh();
      return;
    }
    this.app.resume.save({ screen: 'settings' });
    applyBackup(this.app.store, this.loaded, mode);
    // Everything reads its save again from the start.
    location.reload();
  }

  protected drawContent(ctx: CanvasRenderingContext2D): void {
    const m = this.app.meta;
    card(ctx, X, 8, W, 62);
    Text.draw(ctx, 'Sound', X + 14, 39, { size: 16, align: 'left' });
    const run = this.app.run;
    if (run) {
      const y = this.y.run;
      card(ctx, X, y, W, 92);
      Text.draw(ctx, 'Run in progress', X + 14, y + 20, { size: 16, align: 'left' });
      Text.draw(ctx, `Stop ${Math.min(run.state.stop + 1, run.stopCount)} of ${run.stopCount}`, X + W - 14, y + 20, { size: 12, weight: 700, color: '#76462e', align: 'right' });
    }
    // Backups.
    let y = this.y.backup;
    card(ctx, X, y, W, 170);
    Text.draw(ctx, 'Backup', X + 14, y + 20, { size: 16, align: 'left' });
    Text.draw(ctx, lastBackupText(m.data.lastExport), X + 14, y + 44, { size: 13, weight: 700, color: '#76462e', align: 'left' });
    const hint = 'Progress lives only on this device. Save a backup now and then; load it to restore or move to a new phone. Merging never loses anything.';
    Text.para(ctx, hint, X + 14, y + 118, W - 28, { size: 11, align: 'left', color: '#4a3a46' });
    if (this.message) Text.draw(ctx, this.message, X + W - 14, y + 20, { size: 12, weight: 700, color: this.message === 'Backup saved.' ? '#3c8545' : '#b8462b', align: 'right' });
    if (this.loaded) {
      y = this.y.preview;
      const s = summarize(this.loaded);
      card(ctx, X, y, W, 238, '#fff3d6');
      const when = s.exported ? new Date(s.exported).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) : 'an unknown date';
      Text.draw(ctx, `Backup from ${when}`, X + 14, y + 20, { size: 15, align: 'left' });
      const lines = [`${s.found} items found · ${s.keepsakes} keepsakes`, s.runInProgress ? 'Has a run in progress' : 'No run in progress'];
      lines.forEach((l, i) => Text.draw(ctx, l, X + 14, y + 46 + i * 20, { size: 12, weight: 700, align: 'left', color: '#4a3a46' }));
      Text.draw(ctx, 'Merge keeps the best of both.', X + 14, y + 88, { size: 11, weight: 700, align: 'left', color: '#76462e' });
    }
    // Install.
    y = this.y.install;
    card(ctx, X, y, W, install.available && !install.installed ? 116 : 86);
    Text.draw(ctx, 'Play offline', X + 14, y + 20, { size: 16, align: 'left' });
    const how = install.installed
      ? 'Installed. It works without internet.'
      : install.isIos
        ? 'On iPhone: open in Safari, tap Share, then Add to Home Screen.'
        : install.available
          ? 'Add it to your home screen to play without internet.'
          : "Use your browser's menu to install or add to home screen.";
    Text.para(ctx, how, X + 14, y + 44, W - 28, { size: 12, align: 'left', color: '#4a3a46' });
    // About.
    y = this.y.about;
    const kept = this.kept === true ? 'The browser has agreed to keep your saves.' : 'Installing the app and keeping a backup protects your saves.';
    Text.draw(ctx, kept, VIEW_W / 2, y + 10, { size: 11, weight: 700, color: '#76462e', maxW: VIEW_W - 32 });
    Text.draw(ctx, `Tidy Simulator ${typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : ''} · no ads, ever`, VIEW_W / 2, y + 32, { size: 11, weight: 700, color: '#76462e' });
  }
}
