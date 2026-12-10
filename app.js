const api = window.nova;
const $ = (s) => document.querySelector(s);
const fmtB = (b) => { if (b == null) return '–'; const u = ['B', 'KB', 'MB', 'GB', 'TB']; let i = 0; while (b >= 1024 && i < 4) { b /= 1024; i++; } return b.toFixed(i ? 1 : 0) + ' ' + u[i]; };
const hist = { cpu: [], mem: [], gpu: [], temp: [], net: [] };
const push = (k, v) => { const a = hist[k]; a.push(v); if (a.length > 60) a.shift(); };

function spark(id, data, color, max) {
  const c = document.getElementById(id), r = window.devicePixelRatio || 1;
  const w = c.clientWidth, h = c.clientHeight;
  if (c.width !== Math.round(w * r)) { c.width = w * r; c.height = h * r; }
  const x = c.getContext('2d'); x.setTransform(r, 0, 0, r, 0, 0); x.clearRect(0, 0, w, h);
  if (data.length < 2) return;
  const m = max || Math.max(1, ...data), step = w / 59, off = w - (data.length - 1) * step;
  const pts = data.map((v, i) => [off + i * step, h - (Math.min(v, m) / m) * (h - 8) - 4]);
  const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, color + '66'); g.addColorStop(1, color + '00');
  x.beginPath(); pts.forEach((p, i) => i ? x.lineTo(p[0], p[1]) : x.moveTo(p[0], p[1]));
  x.strokeStyle = color; x.lineWidth = 2; x.shadowColor = color; x.shadowBlur = 8; x.stroke(); x.shadowBlur = 0;
  x.lineTo(pts[pts.length - 1][0], h); x.lineTo(pts[0][0], h); x.closePath(); x.fillStyle = g; x.fill();
}

// window controls
$('#bMin').onclick = api.min; $('#bMax').onclick = api.max; $('#bClose').onclick = api.close; $('#bFs').onclick = api.fullscreen;

// tabs
let activeTab = 'dash';
document.querySelectorAll('.nav').forEach(b => b.onclick = () => {
  activeTab = b.dataset.tab;
  document.querySelectorAll('.nav').forEach(n => n.classList.toggle('active', n === b));
  document.querySelectorAll('.tab').forEach(t => t.classList.toggle('active', t.id === 'tab-' + activeTab));
  if (activeTab === 'proc') loadProcs();
});

// info
api.info().then(i => { $('#cCpu').textContent = '🧠 ' + i.cpu; $('#cGpu').textContent = '🎮 ' + i.gpu; $('#cOs').textContent = '🪟 ' + i.os; });

function healthMsg(h) {
  if (h >= 80) return 'Sistem kamu dalam kondisi prima. Tidak ada tindakan yang diperlukan 🎉';
  if (h >= 55) return 'Performa cukup baik, tapi ada ruang untuk dioptimalkan. Coba tab Optimize 🚀';
  return 'Beban sistem tinggi. Tutup aplikasi berat atau jalankan optimasi sekarang ⚠️';
}

async function tick() {
  const s = await api.stats(); if (!s) return;
  push('cpu', s.cpu); push('mem', s.mem.pct);
  $('#vCpu').textContent = s.cpu.toFixed(0); $('#vMem').textContent = s.mem.pct.toFixed(0);
  $('#cpuSpeed').textContent = s.speed ? s.speed.toFixed(2) + ' GHz' : '';
  $('#memDet').textContent = `${fmtB(s.mem.used)} / ${fmtB(s.mem.total)}`;

  if (s.gpu.util != null) { push('gpu', s.gpu.util); $('#vGpu').textContent = s.gpu.util.toFixed(0); }
  else { $('#vGpu').textContent = 'N/A'; $('#uGpu').textContent = ''; }
  $('#gpuDet').textContent = s.gpu.temp != null ? s.gpu.temp + ' °C' : '';

  if (s.cpuTemp != null) { push('temp', s.cpuTemp); $('#vTemp').textContent = s.cpuTemp.toFixed(0); $('#uTemp').textContent = '°C'; $('#tempDet').textContent = ''; }
  else if (s.gpu.temp != null) { push('temp', s.gpu.temp); $('#vTemp').textContent = s.gpu.temp.toFixed(0); $('#tempDet').textContent = 'dari GPU'; }
  else { $('#vTemp').textContent = 'N/A'; $('#uTemp').textContent = ''; $('#tempDet').textContent = 'sensor tidak terbaca'; }

  push('net', s.net.rx + s.net.tx);
  $('#vRx').textContent = fmtB(s.net.rx) + '/s'; $('#vTx').textContent = fmtB(s.net.tx) + '/s';

  spark('sCpu', hist.cpu, '#a855f7', 100); spark('sMem', hist.mem, '#ec4899', 100);
  spark('sGpu', hist.gpu, '#22d3ee', 100); spark('sTemp', hist.temp, '#f59e0b', 110); spark('sNet', hist.net, '#4ade80');

  $('#disks').innerHTML = s.disks.map(d => `<div class="disk"><div class="row"><span>${d.mount}</span><span>${fmtB(d.used)} / ${fmtB(d.size)}</span></div><div class="bar"><i style="width:${d.pct}%"></i></div></div>`).join('');
  $('#cores').innerHTML = s.cores.map((c, i) => `<div class="core">Core ${i + 1} · ${c.toFixed(0)}%<div class="bar"><i style="width:${c}%"></i></div></div>`).join('');

  const t = s.cpuTemp != null ? s.cpuTemp : (s.gpu.temp || 0);
  let h = 100 - s.cpu * 0.35 - s.mem.pct * 0.35 - Math.max(0, t - 60) * 1.2;
  h = Math.max(0, Math.min(100, Math.round(h)));
  $('#health').textContent = h; $('#healthMsg').textContent = healthMsg(h);
  $('#rHealth').style.strokeDashoffset = 326.7 * (1 - h / 100);

  const up = s.uptime; $('#uptime').textContent = `${Math.floor(up / 3600)}j ${Math.floor((up % 3600) / 60)}m`;
}
tick(); setInterval(tick, 1500);

// actions
document.querySelectorAll('[data-a]').forEach(b => b.onclick = async () => {
  b.disabled = true; const old = b.textContent; b.textContent = 'Running…';
  const r = await api.action(b.dataset.a);
  const log = $('#log'); if (log.firstElementChild && log.firstElementChild.classList.contains('small')) log.innerHTML = '';
  const d = document.createElement('div'); d.className = r.ok ? 'ok' : 'err';
  d.textContent = `[${new Date().toLocaleTimeString()}] ${r.ok ? '✔' : '✖'} ${r.message}`;
  log.prepend(d); b.disabled = false; b.textContent = old;
});

// processes
async function loadProcs() {
  const list = await api.procs();
  $('#procBody').innerHTML = list.map(p => `<tr><td>${p.name}</td><td>${p.pid}</td><td>${p.cpu.toFixed(1)}%</td><td>${fmtB(p.mem)}</td><td><button class="kill" data-pid="${p.pid}" data-name="${p.name}">End</button></td></tr>`).join('');
  document.querySelectorAll('.kill').forEach(b => b.onclick = async () => {
    if (!confirm(`Hentikan ${b.dataset.name}?`)) return;
    const r = await api.kill(Number(b.dataset.pid), b.dataset.name);
    alert(r.message || (r.ok ? 'Berhasil' : 'Gagal')); loadProcs();
  });
}
setInterval(() => { if (activeTab === 'proc') loadProcs(); }, 3000);
