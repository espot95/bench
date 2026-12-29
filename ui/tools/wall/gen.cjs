/**
 * Genera ui/public/wall.jpg, il muro di cemento di sfondo (tema curva pop).
 * Tutto procedurale e seminato (wall.html): macchie, sporco, crepe, colature e
 * graffiti sbiaditi inventati. Dalla cartella desktop/:
 *   npx electron ../ui/tools/wall/gen.cjs ../ui/public/wall.jpg
 */
const { app, BrowserWindow } = require('electron');
const fs = require('node:fs');
const path = require('node:path');

app.whenReady().then(async () => {
  const w = new BrowserWindow({
    show: false,
    width: 800,
    height: 600,
    webPreferences: { offscreen: true },
  });
  await w.loadFile(path.join(__dirname, 'wall.html'));
  let url = null;
  for (let i = 0; i < 240 && !url; i++) {
    await new Promise((r) => setTimeout(r, 500));
    url = await w.webContents.executeJavaScript('window.__done||null');
  }
  if (!url) {
    console.log('TIMEOUT');
    app.exit(1);
    return;
  }
  const out = path.resolve(process.argv[process.argv.length - 1]);
  fs.writeFileSync(out, Buffer.from(url.split(',')[1], 'base64'));
  console.log('ok', out, fs.statSync(out).size);
  app.exit(0);
});
