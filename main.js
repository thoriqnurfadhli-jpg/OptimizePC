const { app, BrowserWindow, ipcMain, Menu } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { exec } = require('child_process');
const si = require('systeminformation');

let win;

function createWindow() {
  Menu.setApplicationMenu(null);
  win = new BrowserWindow({
    width: 1320, height: 840, minWidth: 1024, minHeight: 680,
    frame: false, backgroundColor: '#0a0817', title: 'Nova Optimizer',
    icon: path.join(__dirname, 'build', 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true, nodeIntegration: false
    }
  });
  win.loadFile(path.join(__dirname, 'renderer', 'index.html'));
  win.webContents.on('before-input-event', (e, input) => {
    if (input.type === 'keyDown' && input.key === 'F11') { e.preventDefault(); toggleFs(); }
  });
  win.on('enter-full-screen', () => win.webContents.send('fs-state', true));
  win.on('leave-full-screen', () => win.webContents.send('fs-state', false));
}
const toggleFs = () => win && win.setFullScreen(!win.isFullScreen());

app.whenReady().then(createWindow);
app.on('window-all-closed', () => app.quit());

// ---------- window controls ----------
ipcMain.on('win:min', () => win.minimize());
ipcMain.on('win:max', () => (win.isMaximized() ? win.unmaximize() : win.maximize()));
ipcMain.on('win:fs', toggleFs);
ipcMain.on('win:close', () => win.close());

// ---------- monitoring ----------
ipcMain.handle('info', async () => {
  const [cpu, osi, gfx] = await Promise.all([
    si.cpu().catch(() => ({})), si.osInfo().catch(() => ({})), si.graphics().catch(() => ({ controllers: [] }))
  ]);
  return {
    cpu: `${cpu.manufacturer || ''} ${cpu.brand || 'CPU'}`.trim(),
    cores: cpu.cores, os: `${osi.distro || os.type()} ${osi.release || ''}`.trim(),
    host: os.hostname(), gpu: (gfx.controllers[0] && gfx.controllers[0].model) || 'GPU'
  };
});

ipcMain.handle('stats', async () => {
  try {
    const [load, mem, temp, gfx, fsz, net, speed] = await Promise.all([
      si.currentLoad(), si.mem(), si.cpuTemperature().catch(() => ({})),
      si.graphics().catch(() => ({ controllers: [] })), si.fsSize().catch(() => []),
      si.networkStats().catch(() => []), si.cpuCurrentSpeed().catch(() => ({}))
    ]);
    const g = (gfx.controllers || []).find(c => c.utilizationGpu != null || c.temperatureGpu != null) || (gfx.controllers || [])[0] || {};
    const rx = net.reduce((a, n) => a + (n.rx_sec > 0 ? n.rx_sec : 0), 0);
    const tx = net.reduce((a, n) => a + (n.tx_sec > 0 ? n.tx_sec : 0), 0);
    return {
      cpu: load.currentLoad, cores: load.cpus.map(c => c.load), speed: speed.avg,
      mem: { total: mem.total, used: mem.active, pct: (mem.active / mem.total) * 100 },
      cpuTemp: temp.main != null ? temp.main : null,
      gpu: { util: g.utilizationGpu ?? null, temp: g.temperatureGpu ?? null },
      disks: fsz.filter(d => d.size > 0).map(d => ({ mount: d.mount, used: d.used, size: d.size, pct: d.use })),
      net: { rx, tx }, uptime: os.uptime()
    };
  } catch (e) { return null; }
});

ipcMain.handle('procs', async () => {
  const p = await si.processes();
  return p.list.sort((a, b) => b.cpu - a.cpu).slice(0, 15)
    .map(x => ({ pid: x.pid, name: x.name, cpu: x.cpu, mem: x.memRss * 1024 }));
});

const PROTECTED = ['system', 'csrss.exe', 'wininit.exe', 'winlogon.exe', 'services.exe', 'lsass.exe', 'smss.exe', 'explorer.exe', 'svchost.exe', 'dwm.exe'];
ipcMain.handle('kill', (e, pid, name) => {
  if (pid === process.pid || PROTECTED.includes(String(name).toLowerCase())) {
    return { ok: false, message: 'Proses sistem dilindungi dan tidak bisa dihentikan.' };
  }
  try { process.kill(pid); return { ok: true, message: `${name} dihentikan.` }; }
  catch (err) { return { ok: false, message: err.message }; }
});

// ---------- optimizer actions ----------
const sh = (cmd) => new Promise(r => exec(cmd, { windowsHide: true, timeout: 60000 }, (err, so, se) => r({ err, out: (so || '') + (se || '') })));
const fmt = (b) => { const u = ['B', 'KB', 'MB', 'GB']; let i = 0; while (b >= 1024 && i < 3) { b /= 1024; i++; } return b.toFixed(i ? 1 : 0) + ' ' + u[i]; };

async function dirSize(p) {
  let t = 0, ents;
  try { ents = await fs.promises.readdir(p, { withFileTypes: true }); } catch { return 0; }
  for (const e of ents) {
    const f = path.join(p, e.name);
    try { t += e.isDirectory() ? await dirSize(f) : (await fs.promises.stat(f)).size; } catch {}
  }
  return t;
}
async function cleanDir(dir) {
  let freed = 0, ents;
  try { ents = await fs.promises.readdir(dir); } catch { return 0; }
  for (const n of ents) {
    const f = path.join(dir, n);
    try {
      const st = await fs.promises.stat(f);
      const size = st.isDirectory() ? await dirSize(f) : st.size;
      await fs.promises.rm(f, { recursive: true, force: true });
      freed += size;
    } catch {}
  }
  return freed;
}

const actions = {
  async temp() {
    const dirs = [...new Set([os.tmpdir(), process.env.TEMP, path.join(process.env.SystemRoot || 'C:\\Windows', 'Temp')].filter(Boolean))];
    let freed = 0;
    for (const d of dirs) freed += await cleanDir(d);
    return { ok: true, message: `File sementara dibersihkan. Ruang dibebaskan: ${fmt(freed)}.` };
  },
  async recycle() {
    const r = await sh('powershell -NoProfile -Command "Clear-RecycleBin -Force -ErrorAction SilentlyContinue"');
    return { ok: !r.err, message: r.err ? 'Gagal mengosongkan Recycle Bin (hanya untuk Windows).' : 'Recycle Bin dikosongkan.' };
  },
  async dns() {
    const r = await sh('ipconfig /flushdns');
    return { ok: !r.err, message: r.err ? 'Gagal flush DNS (hanya untuk Windows).' : 'DNS cache berhasil dibersihkan.' };
  },
  async power() {
    const r = await sh('powercfg /setactive SCHEME_MIN');
    return { ok: !r.err, message: r.err ? 'Gagal mengganti power plan. Jalankan sebagai Administrator.' : 'Power plan diubah ke High Performance.' };
  },
  async startup() { await sh('start ms-settings:startupapps'); return { ok: true, message: 'Membuka pengaturan Startup Apps Windows.' }; },
  async storage() { await sh('start ms-settings:storagesense'); return { ok: true, message: 'Membuka Storage Sense Windows.' }; }
};
ipcMain.handle('action', async (e, name) => (actions[name] ? actions[name]() : { ok: false, message: 'Aksi tidak dikenal.' }));
