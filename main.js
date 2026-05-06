const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('path');
const Store = require('electron-store');
const { fetchFlightPlan, syncAirportLinks } = require('./linker');

const store = new Store({
  defaults: {
    communityFolder: '',
    addonAirportsFolder: '',
    simbriefId: ''
  }
});

let mainWindow;

app.whenReady().then(() => {
  mainWindow = new BrowserWindow({
    width: 700, height: 500,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true }
  });
  mainWindow.loadFile('index.html');
});

app.on('window-all-closed', () => app.quit());

ipcMain.handle('get-settings', () => store.store);
ipcMain.handle('save-settings', (_, settings) => {
  store.set(settings);
  return true;
});

ipcMain.handle('sync-airports', async () => {
  const { communityFolder, addonAirportsFolder, simbriefId } = store.store;
  if (!communityFolder || !addonAirportsFolder || !simbriefId) {
    return { error: 'Please configure all settings first.' };
  }
  try {
    const plan = await fetchFlightPlan(simbriefId);
    const result = await syncAirportLinks(communityFolder, addonAirportsFolder, plan.departure, plan.arrival);
    return { success: true, ...result };
  } catch (e) {
    return { error: e.message };
  }
});
