import { app, autoUpdater, dialog } from 'electron';
import log from 'electron-log/main.js';

const FEED = `https://update.electronjs.org/maxqua72/mtc-repertoire-engine/${process.platform}/${app.getVersion()}/RELEASES`;

/** @param t  restituisce un testo nella lingua scelta dall'utente */
export function checkForUpdates(t) {
  log.info('Current version:', app.getVersion(), 'feed:', FEED);
  autoUpdater.setFeedURL({ url: FEED });

  autoUpdater.on('update-available', () => {
    log.info('Update available');
    dialog.showMessageBox({ type: 'info', title: t('update_title'), message: t('update_message') });
  });
  autoUpdater.on('update-not-available', () => log.info('Update not available'));
  // Solo nel registro: senza rete non deve bloccare l'avvio
  autoUpdater.on('error', (err) => log.error('Error in auto-updater.', err));
  autoUpdater.on('update-downloaded', async (event, releaseNotes, releaseName) => {
    log.info('Update downloaded:', releaseName);
    const { response } = await dialog.showMessageBox({
      type: 'info',
      buttons: [t('restart'), t('later')],
      title: t('downloaded_title'),
      message: releaseName || t('downloaded_message'),
      detail: t('downloaded_detail'),
    });
    if (response === 0) autoUpdater.quitAndInstall();
  });

  autoUpdater.checkForUpdates();
}
