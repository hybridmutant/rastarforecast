const SWPC = 'https://services.swpc.noaa.gov';

// Solar disk geometry for the lightbox images, in the label SVG's 1024×1024
// viewBox units. A ~975″ solar radius is ~483 px in HMI's 1024×1024 image at
// 2.016″/px, and ~812 px in AIA's 2048×2048 at 1.2″/px: 406 units once scaled.
const HMI_DISK = { cx: 512, cy: 512, r: 483 };
const AIA_DISK = { cx: 512, cy: 512, r: 406 };

let lastRegions = [];

const SUVI_URL = wl =>
  `${SWPC}/images/animations/suvi/primary/${wl}/latest.png?_=${Date.now()}`;

const SDO_HMI_URL = () =>
  `https://sdo.gsfc.nasa.gov/assets/img/latest/latest_1024_HMIIC.jpg?_=${Date.now()}`;

// Full-size view of the EUV wavelengths uses SDO/AIA's 2048×2048 images, which
// are sharper than SUVI's 1280×1280. AIA has no 195 Å channel; 193 Å is closest.
const AIA_CHANNEL = { '304': '0304', '171': '0171', '195': '0193', '131': '0131' };
const SDO_AIA_URL = ch =>
  `https://sdo.gsfc.nasa.gov/assets/img/latest/latest_2048_${ch}.jpg?_=${Date.now()}`;

const IMAGE_CREDIT = {
  suvi: 'Image: NOAA GOES SUVI (primary satellite) — updates every ~1 minute during activity',
  hmi:  'Image: NASA/SDO HMI white light continuum — updates every ~15 minutes',
};

// ── Flare classification ──────────────────────────────────────────────────────

function classifyFlux(flux) {
  if (flux >= 1e-4) return { cls: 'X', level: 5, colour: '#ff4444' };
  if (flux >= 1e-5) return { cls: 'M', level: 4, colour: '#ff8800' };
  if (flux >= 1e-6) return { cls: 'C', level: 3, colour: '#ffcc00' };
  if (flux >= 1e-7) return { cls: 'B', level: 2, colour: '#88ccff' };
  return                     { cls: 'A', level: 1, colour: '#448888' };
}

function fluxSubclass(flux, info) {
  const bases = { X: 1e-4, M: 1e-5, C: 1e-6, B: 1e-7, A: 1e-8 };
  const sub = (flux / bases[info.cls]).toFixed(1);
  return `${info.cls}${sub}`;
}

// ── Imaging conditions rating ─────────────────────────────────────────────────

function calcRating(regions, fluxInfo) {
  if (!regions || regions.length === 0) {
    return { stars: 1, label: 'Quiet Sun', detail: 'No active regions on disk. Featureless disc — low interest for solar imagers.' };
  }

  const maxM = Math.max(...regions.map(r => r.m_flare_probability || 0));
  const maxX = Math.max(...regions.map(r => r.x_flare_probability || 0));
  const totalSpots = regions.reduce((s, r) => s + (r.number_spots || 0), 0);
  const count = regions.length;

  let stars = 2;
  let label = 'Low Activity';
  let detail = `${count} active region${count > 1 ? 's' : ''} on disk with ${totalSpots} sunspot${totalSpots !== 1 ? 's' : ''}.`;

  if (maxM >= 50 || fluxInfo.level >= 4) {
    stars = 5; label = 'Exceptional';
    detail += ' High flare probability — prime time for Hα imaging.';
  } else if (maxM >= 25 || maxX >= 5 || fluxInfo.level >= 3) {
    stars = 4; label = 'Good Activity';
    detail += ' Elevated flare probability. Active regions worth monitoring.';
  } else if (maxM >= 10 || count >= 2) {
    stars = 3; label = 'Moderate Activity';
    detail += ' Some interesting structure present.';
  } else {
    detail += ' Quiet conditions — good for white light or prominence work.';
  }

  return { stars, label, detail };
}

// ── DOM helpers ───────────────────────────────────────────────────────────────

function setRating({ stars, label, detail }) {
  const filled = '★'.repeat(stars) + '☆'.repeat(5 - stars);
  document.getElementById('rating-stars').textContent = filled;
  document.getElementById('rating-label').textContent = label;
  document.getElementById('rating-detail').textContent = detail;

  const colours = ['', '#448888', '#88ccff', '#ffcc00', '#ff8800', '#ff4444'];
  document.getElementById('rating-stars').style.color = colours[stars];
}

// Each GOES reading says which satellite it came from. NOAA moves "primary" between
// satellites now and then, so show the live number rather than hard-coding one.
function setSatellite(id, readings) {
  const sat = readings && readings[readings.length - 1]?.satellite;
  document.getElementById(id).textContent = sat ? ` · GOES-${sat}` : '';
}

function setFlare(flux, readings) {
  const info = classifyFlux(flux);
  const sub = fluxSubclass(flux, info);
  const desc = {
    X: 'Major flare — detector may be saturating. Exceptional imaging window.',
    M: 'Significant flare in progress. Great for Hα imaging.',
    C: 'Minor flare activity. Good conditions for active region detail.',
    B: 'Background activity. Quiet but imageable.',
    A: 'Very quiet. Minimal X-ray flux.'
  };

  document.getElementById('flare-class').textContent = sub;
  document.getElementById('flare-class').style.color = info.colour;
  document.getElementById('flare-desc').textContent = desc[info.cls];

  if (readings) drawXrayChart(readings, flux);
  setSatellite('xray-sat', readings);
  return info;
}

function drawXrayChart(readings, currentFlux) {
  const NS  = 'http://www.w3.org/2000/svg';
  const svg = document.getElementById('xray-chart');
  svg.innerHTML = '';

  const W = 400, H = 80, PAD = { t: 4, b: 18, l: 28, r: 4 };
  const cw = W - PAD.l - PAD.r;
  const ch = H - PAD.t - PAD.b;

  // Log scale: -9 (floor) to -3 (X ceiling)
  const LOG_MIN = -9, LOG_MAX = -3;
  const toY = log => PAD.t + ch * (1 - (log - LOG_MIN) / (LOG_MAX - LOG_MIN));
  const toX = i  => PAD.l + (i / (readings.length - 1)) * cw;

  // Band fills
  const bands = [
    { min: -9, max: -8, colour: '#448888' },  // A
    { min: -8, max: -7, colour: '#2a5a6a' },  // B
    { min: -7, max: -6, colour: '#3a6a3a' },  // C
    { min: -6, max: -5, colour: '#6a5a20' },  // M
    { min: -5, max: -3, colour: '#6a2a20' },  // X
  ];
  bands.forEach(b => {
    const rect = document.createElementNS(NS, 'rect');
    rect.setAttribute('x', PAD.l);
    rect.setAttribute('y', toY(b.max).toFixed(1));
    rect.setAttribute('width', cw);
    rect.setAttribute('height', (toY(b.min) - toY(b.max)).toFixed(1));
    rect.setAttribute('fill', b.colour);
    rect.setAttribute('opacity', '0.25');
    svg.appendChild(rect);
  });

  // Band labels (A B C M X) on left axis
  const labels = [
    { log: -8.5, text: 'A' },
    { log: -7.5, text: 'B' },
    { log: -6.5, text: 'C' },
    { log: -5.5, text: 'M' },
    { log: -4.0, text: 'X' },
  ];
  labels.forEach(l => {
    const t = document.createElementNS(NS, 'text');
    t.setAttribute('x', PAD.l - 3);
    t.setAttribute('y', (toY(l.log) + 3).toFixed(1));
    t.setAttribute('text-anchor', 'end');
    t.setAttribute('fill', '#5a6a88');
    t.setAttribute('font-size', '8');
    t.textContent = l.text;
    svg.appendChild(t);
  });

  // Time labels (start / now)
  const timeLabel = (x, text) => {
    const t = document.createElementNS(NS, 'text');
    t.setAttribute('x', x);
    t.setAttribute('y', H - 4);
    t.setAttribute('text-anchor', x < W / 2 ? 'start' : 'end');
    t.setAttribute('fill', '#5a6a88');
    t.setAttribute('font-size', '8');
    t.textContent = text;
    svg.appendChild(t);
  };
  timeLabel(PAD.l, '−6h');
  timeLabel(W - PAD.r, 'now');

  // Flux line
  const points = readings.map((r, i) => {
    const log = Math.log10(Math.max(r.flux, 1e-9));
    return `${toX(i).toFixed(1)},${toY(Math.min(Math.max(log, LOG_MIN), LOG_MAX)).toFixed(1)}`;
  }).join(' ');

  const poly = document.createElementNS(NS, 'polyline');
  poly.setAttribute('points', points);
  poly.setAttribute('fill', 'none');
  poly.setAttribute('stroke', '#d4dff0');
  poly.setAttribute('stroke-width', '1.2');
  poly.setAttribute('stroke-linejoin', 'round');
  svg.appendChild(poly);

  // Current value dot
  const curInfo = classifyFlux(currentFlux);
  const cx = toX(readings.length - 1);
  const cy = toY(Math.log10(Math.max(currentFlux, 1e-9)));
  const dot = document.createElementNS(NS, 'circle');
  dot.setAttribute('cx', cx.toFixed(1));
  dot.setAttribute('cy', cy.toFixed(1));
  dot.setAttribute('r', '3');
  dot.setAttribute('fill', curInfo.colour);
  svg.appendChild(dot);
}


// ── AR lightbox ───────────────────────────────────────────────────────────────

function parseLocation(loc) {
  const m = loc && loc.match(/([NS])(\d+)([EW])(\d+)/);
  if (!m) return null;
  const lat = parseInt(m[2]) * (m[1] === 'N' ? 1 : -1);
  const lon = parseInt(m[4]) * (m[3] === 'W' ? 1 : -1);
  return { lat, lon };
}

function heliographicToPixel(lat, lon, disk) {
  const latR = lat * Math.PI / 180;
  const lonR = lon * Math.PI / 180;
  return {
    x: disk.cx + disk.r * Math.sin(lonR) * Math.cos(latR),
    y: disk.cy - disk.r * Math.sin(latR),
  };
}


function drawARLabels(svg, regions, disk) {
  svg.innerHTML = '';
  if (!regions || regions.length === 0) return;
  const NS = 'http://www.w3.org/2000/svg';

  const notable = [...regions]
    .sort((a, b) => (b.m_flare_probability || 0) - (a.m_flare_probability || 0))
    .slice(0, 15);

  const items = notable.map(r => {
    const pos = parseLocation(r.location);
    if (!pos) return null;
    const { x, y } = heliographicToPixel(pos.lat, pos.lon, disk);
    const anchor = x > disk.cx ? 'end' : 'start';
    return { r, cx: x, cy: y, x: x > disk.cx ? x - 16 : x + 16, y: y - 16, anchor };
  }).filter(Boolean);

  items.forEach(({ r, cx, cy, x, y, anchor }) => {
    const text = document.createElementNS(NS, 'text');
    text.setAttribute('x', x.toFixed(1));
    text.setAttribute('y', y.toFixed(1));
    text.setAttribute('text-anchor', anchor);
    text.setAttribute('class', 'ar-label');
    text.textContent = `AR${r.region}`;
    svg.appendChild(text);
  });
}

function openLightbox() {
  const lb      = document.getElementById('ar-lightbox');
  const img     = document.getElementById('ar-lightbox-img');
  const svg     = document.getElementById('ar-lightbox-svg');
  const caption = document.getElementById('ar-lightbox-caption');
  const close   = ' · click outside to close';
  const wl      = currentWl;

  img.onerror = null;
  img.src = '';
  if (wl === 'HMI') {
    lb.classList.remove('ar-lightbox--euv');
    lb.setAttribute('aria-label', 'White light solar image with active region labels');
    img.alt = 'SDO/HMI white light full size';
    caption.textContent = 'SDO/HMI white light — active regions labelled by M-flare probability' + close;
    img.src = SDO_HMI_URL();
    drawARLabels(svg, lastRegions, HMI_DISK);
  } else {
    const ch = AIA_CHANNEL[wl];
    lb.classList.add('ar-lightbox--euv');
    lb.setAttribute('aria-label', `${wl} Å solar image with active region labels`);
    img.alt = `SDO/AIA ${parseInt(ch)} Å full size`;
    caption.textContent = `SDO/AIA ${parseInt(ch)} Å, 2048 px — active regions labelled by M-flare probability` + close;
    // If SDO's image fails, fall back to the GOES SUVI image shown in the card.
    img.onerror = () => {
      img.onerror = null;
      img.alt = `GOES SUVI ${wl} Å full size`;
      caption.textContent = `GOES SUVI ${wl} Å, 1280 px (SDO image unavailable)` + close;
      svg.replaceChildren();  // the labels are placed for AIA's disk, not SUVI's
      img.src = SUVI_URL(wl);
    };
    img.src = SDO_AIA_URL(ch);
    drawARLabels(svg, lastRegions, AIA_DISK);
  }
  lb.classList.add('open');
  lb.focus();
  document.addEventListener('keydown', closeLightboxOnEsc);
}

function closeLightbox() {
  document.getElementById('ar-lightbox').classList.remove('open');
  document.removeEventListener('keydown', closeLightboxOnEsc);
  // Give focus back to the image that opened it, for keyboard users.
  document.getElementById('suvi-img').focus();
}

// Enter or Space on the image opens the lightbox, like a click.
document.getElementById('suvi-img').addEventListener('keydown', e => {
  if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault();
    openLightbox();
  }
});

function closeLightboxOnEsc(e) {
  if (e.key === 'Escape') closeLightbox();
}

document.getElementById('ar-lightbox').addEventListener('click', function(e) {
  if (e.target === this || e.target === this.querySelector('.ar-lightbox-caption')) closeLightbox();
});

function decodeMcIntosh(cls) {
  if (!cls || cls.length < 1) return null;

  const z = {
    A: 'single spot, no bipolar structure',
    B: 'bipolar group, no penumbra',
    C: 'bipolar, one spot has penumbra',
    D: 'bipolar, both spots have penumbra (small group)',
    E: 'bipolar, both spots have penumbra (medium group)',
    F: 'bipolar, both spots have penumbra (large complex group)',
    H: 'single large spot with penumbra',
  };

  const p = {
    x: 'no penumbra',
    r: 'rudimentary penumbra',
    s: 'small symmetric penumbra',
    a: 'small asymmetric penumbra',
    h: 'large symmetric penumbra',
    k: 'large asymmetric penumbra',
  };

  const c = {
    x: 'no interior spots',
    o: 'few interior spots',
    i: 'mixed polarity interior spots',
    c: 'complex mixed-polarity interior',
  };

  const parts = [];
  if (z[cls[0]]) parts.push(z[cls[0]]);
  if (cls[1] && p[cls[1]]) parts.push(p[cls[1]]);
  if (cls[2] && c[cls[2]]) parts.push(c[cls[2]]);

  return parts.length ? `McIntosh ${cls}: ${parts.join(', ')}` : `McIntosh class ${cls}`;
}

// Build an element with text content only. Feed data never goes through innerHTML, so
// nothing in it can be interpreted as markup.
function el(tag, className, text, title) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  if (title) node.title = title;
  return node;
}

function setRegions(regions) {
  lastRegions = regions || [];
  const list = document.getElementById('regions-list');
  if (!regions || regions.length === 0) {
    list.replaceChildren(el('div', 'no-regions', 'No active regions reported today.'));
    return;
  }

  list.replaceChildren(...regions.map(r => {
    const probs = el('div', 'region-probs');
    probs.append(
      el('span', 'prob-c', `C: ${r.c_flare_probability ?? '—'}%`, 'C-flare probability'),
      el('span', 'prob-m', `M: ${r.m_flare_probability ?? '—'}%`, 'M-flare probability'),
      el('span', 'prob-x', `X: ${r.x_flare_probability ?? '—'}%`, 'X-flare probability'),
    );

    const row = el('div', 'region-row');
    row.append(
      el('div', 'region-id', `AR${r.region}`),
      el('div', 'region-loc', r.location || '—'),
      el('div', 'region-class', r.spot_class || '—', r.spot_class ? decodeMcIntosh(r.spot_class) : null),
      probs,
    );
    return row;
  }));
}

function setScales(scales) {
  const now = scales['0'];
  const d1  = scales['1'];

  const rScale = now.R.Scale;
  const sScale = now.S.Scale;
  const gScale = now.G.Scale;

  document.getElementById('scale-r').textContent = rScale && rScale !== '0' ? `R${rScale}` : 'None';
  document.getElementById('scale-s').textContent = sScale && sScale !== '0' ? `S${sScale}` : 'None';
  document.getElementById('scale-g').textContent = gScale && gScale !== '0' ? `G${gScale}` : 'None';

  if (d1) {
    document.getElementById('scale-r-prob').textContent =
      d1.R.MinorProb ? `24h: ${d1.R.MinorProb}% minor / ${d1.R.MajorProb}% major` : '';
    document.getElementById('scale-s-prob').textContent =
      d1.S.Prob ? `24h: ${d1.S.Prob}%` : '';
    document.getElementById('scale-g-prob').textContent =
      d1.G.Scale ? `24h forecast: G${d1.G.Scale} (${d1.G.Text})` : '';
  }
}

function setSuvi(wl) {
  const img = document.getElementById('suvi-img');
  const overlay = document.getElementById('suvi-overlay');
  const credit = document.getElementById('image-credit');

  overlay.textContent = 'Loading image…';
  overlay.style.display = 'flex';
  img.src = '';
  img.onload = () => { overlay.style.display = 'none'; };
  img.onerror = () => { overlay.textContent = 'Image unavailable'; };

  img.style.cursor = 'zoom-in';
  img.onclick = openLightbox;
  img.tabIndex = 0;
  img.setAttribute('role', 'button');

  if (wl === 'HMI') {
    img.src = SDO_HMI_URL();
    credit.textContent = IMAGE_CREDIT.hmi + ' — click image for labelled full-size view';
    img.setAttribute('aria-label', 'Open labelled full-size white light image');
  } else {
    img.src = SUVI_URL(wl);
    credit.textContent = IMAGE_CREDIT.suvi + ' — click image for labelled full-size SDO/AIA view';
    img.setAttribute('aria-label', `Open full-size ${wl} Å image`);
  }
}

function setUpdated(partial) {
  const now = new Date();
  document.getElementById('last-updated').textContent =
    now.toUTCString() + (partial ? ' (some feeds unavailable)' : '');
}

// ── Planetary K index ─────────────────────────────────────────────────────────

function kpColour(kp) {
  if (kp >= 7) return '#ff4444';
  if (kp >= 5) return '#ff8800';
  if (kp >= 4) return '#ffcc00';
  if (kp >= 3) return '#88cc88';
  return '#448888';
}

function kpDesc(kp) {
  if (kp >= 9) return { label: 'Extreme Storm (G5)', aurora: 'Aurora possible to ~30° latitude' };
  if (kp >= 8) return { label: 'Severe Storm (G4)',  aurora: 'Aurora possible to ~35° latitude' };
  if (kp >= 7) return { label: 'Strong Storm (G3)',  aurora: 'Aurora possible to ~40° latitude' };
  if (kp >= 6) return { label: 'Moderate Storm (G2)', aurora: 'Aurora possible to ~45° latitude' };
  if (kp >= 5) return { label: 'Minor Storm (G1)',   aurora: 'Aurora possible to ~50° latitude' };
  if (kp >= 4) return { label: 'Active',             aurora: 'Aurora possible at high latitudes (>60°)' };
  if (kp >= 3) return { label: 'Unsettled',          aurora: 'Aurora at very high latitudes only' };
  if (kp >= 2) return { label: 'Quiet',              aurora: 'Quiet geomagnetic conditions' };
  return               { label: 'Very Quiet',         aurora: 'Very quiet geomagnetic conditions' };
}

function setKp(kpData) {
  const rows = kpData.filter(r => r.Kp != null);
  if (rows.length === 0) return;

  const recent = rows.slice(-8);
  const latest = recent[recent.length - 1].Kp;
  const colour = kpColour(latest);
  const { label, aurora } = kpDesc(latest);

  document.getElementById('kp-value').textContent = latest.toFixed(1);
  document.getElementById('kp-value').style.color = colour;
  document.getElementById('kp-label').textContent = label;
  document.getElementById('kp-aurora').textContent = aurora;

  drawKpChart(recent);
}

function drawKpChart(readings) {
  const NS  = 'http://www.w3.org/2000/svg';
  const svg = document.getElementById('kp-chart');
  svg.innerHTML = '';

  const W = 400, H = 80, PAD = { t: 4, b: 18, l: 28, r: 4 };
  const cw = W - PAD.l - PAD.r;
  const ch = H - PAD.t - PAD.b;
  const n = readings.length;
  const barW = cw / n;
  const KP_MAX = 9;

  const toBarY = kp => PAD.t + ch * (1 - kp / KP_MAX);
  const toBarH = kp => ch * (kp / KP_MAX);

  // Kp level reference lines
  [3, 5, 7, 9].forEach(k => {
    const y = toBarY(k).toFixed(1);
    const line = document.createElementNS(NS, 'line');
    line.setAttribute('x1', PAD.l); line.setAttribute('y1', y);
    line.setAttribute('x2', W - PAD.r); line.setAttribute('y2', y);
    line.setAttribute('stroke', '#1e2535');
    line.setAttribute('stroke-width', '1');
    svg.appendChild(line);

    const t = document.createElementNS(NS, 'text');
    t.setAttribute('x', PAD.l - 3);
    t.setAttribute('y', (parseFloat(y) + 3).toFixed(1));
    t.setAttribute('text-anchor', 'end');
    t.setAttribute('fill', '#5a6a88');
    t.setAttribute('font-size', '8');
    t.textContent = `K${k}`;
    svg.appendChild(t);
  });

  // Bars
  readings.forEach((r, i) => {
    const kp = r.Kp;
    const x = PAD.l + i * barW;
    const bh = toBarH(kp);
    const by = PAD.t + ch - bh;
    const rect = document.createElementNS(NS, 'rect');
    rect.setAttribute('x', (x + 1).toFixed(1));
    rect.setAttribute('y', by.toFixed(1));
    rect.setAttribute('width', (barW - 2).toFixed(1));
    rect.setAttribute('height', bh.toFixed(1));
    rect.setAttribute('fill', kpColour(kp));
    rect.setAttribute('opacity', i === n - 1 ? '1' : '0.55');
    svg.appendChild(rect);
  });

  // Time labels
  [[PAD.l, '−24h', 'start'], [W - PAD.r, 'now', 'end']].forEach(([x, text, anchor]) => {
    const t = document.createElementNS(NS, 'text');
    t.setAttribute('x', x);
    t.setAttribute('y', H - 4);
    t.setAttribute('text-anchor', anchor);
    t.setAttribute('fill', '#5a6a88');
    t.setAttribute('font-size', '8');
    t.textContent = text;
    svg.appendChild(t);
  });
}

// ── Aurora ────────────────────────────────────────────────────────────────────

const AURORA_URL = hemi =>
  `https://services.swpc.noaa.gov/images/animations/ovation/${hemi}/latest.jpg?_=${Date.now()}`;

let currentHemi = 'north';

function setAuroraImage(hemi) {
  const img     = document.getElementById('aurora-img');
  const overlay = document.getElementById('aurora-overlay');
  overlay.style.display = 'flex';
  img.onload  = () => { overlay.style.display = 'none'; };
  img.onerror = () => { overlay.textContent = 'Image unavailable'; };
  img.onclick = () => window.open(AURORA_URL(hemi), '_blank');
  img.src = AURORA_URL(hemi);
}

async function fetchAurora() {
  setAuroraImage(currentHemi);
  try {
    const data = await fetchJSON('/json/ovation_aurora_latest.json');
    const forecastTime = data['Forecast Time'];
    if (forecastTime) {
      const dt = new Date(forecastTime);
      document.getElementById('aurora-forecast-time').textContent =
        `— forecast ${dt.toUTCString()}`;
    }
  } catch (e) { /* forecast time is decorative — fail silently */ }
}

document.querySelectorAll('.hemi-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.hemi-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    currentHemi = btn.dataset.hemi;
    setAuroraImage(currentHemi);
  });
});

// ── Data fetching ─────────────────────────────────────────────────────────────

async function fetchJSON(path) {
  const res = await fetch(SWPC + path);
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${path}`);
  return res.json();
}

async function fetchForecastDiscussion() {
  let raw;
  try {
    const res = await fetch(`${SWPC}/text/discussion.txt`);
    if (!res.ok) throw new Error(`HTTP ${res.status} for discussion.txt`);
    raw = await res.text();
  } catch (err) {
    console.error('Could not fetch forecast discussion:', err);
    reportFailure('forecast', 'fetch');
    showUnavailable('forecast');
    return;
  }
  loaded.add('forecast');

  const lines = raw.split('\n');
  const issued = (lines.find(l => l.startsWith(':Issued:')) || '').replace(':Issued:', '').trim();
  const body = lines
    .filter(l => !l.startsWith(':') && !l.startsWith('#'))
    .map(l => l.startsWith('.') ? l.slice(1) : l)
    .join('\n')
    .trim();

  document.getElementById('forecast-issued').textContent = issued ? `— issued ${issued}` : '';
  document.getElementById('forecast-text').textContent = body;
}

function setProton(readings) {
  const band = readings.filter(r => r.energy === '>=10 MeV');
  const latest = band[band.length - 1]?.flux ?? 0;

  // S-scale thresholds (pfu)
  let level, colour, desc;
  if      (latest >= 100000) { level = 'S5'; colour = '#ff4444'; desc = 'Extreme radiation storm.'; }
  else if (latest >= 10000)  { level = 'S4'; colour = '#ff4444'; desc = 'Severe radiation storm.'; }
  else if (latest >= 1000)   { level = 'S3'; colour = '#ff8800'; desc = 'Strong radiation storm.'; }
  else if (latest >= 100)    { level = 'S2'; colour = '#ffcc00'; desc = 'Moderate radiation storm.'; }
  else if (latest >= 10)     { level = 'S1'; colour = '#88ccff'; desc = 'Minor radiation storm.'; }
  else                       { level = latest.toFixed(2) + ' pfu'; colour = '#448888'; desc = 'Background levels. No radiation storm.'; }

  document.getElementById('proton-level').textContent = level;
  document.getElementById('proton-level').style.color = colour;
  document.getElementById('proton-desc').textContent = desc;

  drawProtonChart(band, latest);
  setSatellite('proton-sat', band);
}

function drawProtonChart(readings, currentFlux) {
  const NS  = 'http://www.w3.org/2000/svg';
  const svg = document.getElementById('proton-chart');
  svg.innerHTML = '';

  const W = 400, H = 80, PAD = { t: 4, b: 18, l: 28, r: 4 };
  const cw = W - PAD.l - PAD.r, ch = H - PAD.t - PAD.b;

  // Log scale: 0.01 to 100000 pfu (log -2 to 5)
  const LOG_MIN = -2, LOG_MAX = 5;
  const toY = log => PAD.t + ch * (1 - (log - LOG_MIN) / (LOG_MAX - LOG_MIN));
  const toX = i   => PAD.l + (i / (readings.length - 1)) * cw;

  // S-scale band fills
  const bands = [
    { min: -2,  max:  1,  colour: '#448888' },  // background
    { min:  1,  max:  2,  colour: '#2a5a6a' },  // S1
    { min:  2,  max:  3,  colour: '#6a5a20' },  // S2
    { min:  3,  max:  4,  colour: '#6a4010' },  // S3
    { min:  4,  max:  5,  colour: '#6a2a20' },  // S4+
  ];
  bands.forEach(b => {
    const rect = document.createElementNS(NS, 'rect');
    rect.setAttribute('x', PAD.l);
    rect.setAttribute('y', toY(b.max).toFixed(1));
    rect.setAttribute('width', cw);
    rect.setAttribute('height', (toY(b.min) - toY(b.max)).toFixed(1));
    rect.setAttribute('fill', b.colour);
    rect.setAttribute('opacity', '0.25');
    svg.appendChild(rect);
  });

  // S-scale labels on left axis
  [{ log: 0.5, text: 'bg' }, { log: 1.5, text: 'S1' }, { log: 2.5, text: 'S2' },
   { log: 3.5, text: 'S3' }, { log: 4.5, text: 'S4' }].forEach(l => {
    const t = document.createElementNS(NS, 'text');
    t.setAttribute('x', PAD.l - 3);
    t.setAttribute('y', (toY(l.log) + 3).toFixed(1));
    t.setAttribute('text-anchor', 'end');
    t.setAttribute('fill', '#5a6a88');
    t.setAttribute('font-size', '8');
    t.textContent = l.text;
    svg.appendChild(t);
  });

  // Time labels
  [{ x: PAD.l, text: '−6h', anchor: 'start' },
   { x: W - PAD.r, text: 'now', anchor: 'end' }].forEach(l => {
    const t = document.createElementNS(NS, 'text');
    t.setAttribute('x', l.x);
    t.setAttribute('y', H - 4);
    t.setAttribute('text-anchor', l.anchor);
    t.setAttribute('fill', '#5a6a88');
    t.setAttribute('font-size', '8');
    t.textContent = l.text;
    svg.appendChild(t);
  });

  // Flux line
  const points = readings.map((r, i) => {
    const log = Math.log10(Math.max(r.flux, Math.pow(10, LOG_MIN)));
    return `${toX(i).toFixed(1)},${toY(Math.min(Math.max(log, LOG_MIN), LOG_MAX)).toFixed(1)}`;
  }).join(' ');

  const poly = document.createElementNS(NS, 'polyline');
  poly.setAttribute('points', points);
  poly.setAttribute('fill', 'none');
  poly.setAttribute('stroke', '#d4dff0');
  poly.setAttribute('stroke-width', '1.2');
  poly.setAttribute('stroke-linejoin', 'round');
  svg.appendChild(poly);

  // Current dot
  const logCurrent = Math.log10(Math.max(currentFlux, Math.pow(10, LOG_MIN)));
  const colour = currentFlux >= 10 ? '#ff8800' : '#448888';
  const dot = document.createElementNS(NS, 'circle');
  dot.setAttribute('cx', toX(readings.length - 1).toFixed(1));
  dot.setAttribute('cy', toY(Math.min(Math.max(logCurrent, LOG_MIN), LOG_MAX)).toFixed(1));
  dot.setAttribute('r', '3');
  dot.setAttribute('fill', colour);
  svg.appendChild(dot);
}

// ── Failure handling ──────────────────────────────────────────────────────────

const UNAVAILABLE = 'Data unavailable — will retry in a few minutes.';

// Cards that have shown real data at least once. If a later refresh fails, they keep the
// last good values rather than being blanked; only cards that never loaded show an error.
const loaded = new Set();

function showUnavailable(card) {
  if (loaded.has(card)) return;
  const text = (id, value) => { document.getElementById(id).textContent = value; };
  switch (card) {
    case 'flare':
      text('flare-class', '—');
      text('flare-desc', UNAVAILABLE);
      break;
    case 'proton':
      text('proton-level', '—');
      text('proton-desc', UNAVAILABLE);
      break;
    case 'regions':
      document.getElementById('regions-list').replaceChildren(el('div', 'no-regions', UNAVAILABLE));
      break;
    case 'scales':
      ['scale-r', 'scale-s', 'scale-g'].forEach(id => text(id, '—'));
      text('scale-r-prob', UNAVAILABLE);
      break;
    case 'kp':
      text('kp-value', '—');
      text('kp-label', UNAVAILABLE);
      break;
    case 'rating':
      text('rating-label', 'Unavailable');
      text('rating-detail', 'Needs the X-ray and active region feeds, which could not be loaded.');
      break;
    case 'forecast':
      text('forecast-text', UNAVAILABLE);
      break;
  }
}

// Tell the site's own access logs that a card failed in this browser. The feeds are fetched
// from NOAA directly, so this is the only way a failure shows up anywhere but the console.
// /beacon.gif doesn't exist: the request is refused, but CloudFront logs its path and query.
// It's an image, not fetch(), because the CSP allows same-origin images but limits fetch to NOAA.
// reason is 'fetch' (network or HTTP error) or 'render' (the data wasn't the expected shape).
function reportFailure(card, reason) {
  new Image().src = `/beacon.gif?card=${encodeURIComponent(card)}&reason=${reason}`;
}

// Render one card from one feed. A failure (network or unexpected data) only affects that card.
function renderCard(card, result, render) {
  if (result.status === 'fulfilled') {
    try {
      const out = render(result.value);
      loaded.add(card);
      return out;
    } catch (err) {
      console.error(`Could not render ${card}:`, err);
      reportFailure(card, 'render');
    }
  } else {
    console.error(`Could not fetch ${card}:`, result.reason);
    // The rating has no feed of its own; the X-ray or regions card has already reported.
    if (card !== 'rating') reportFailure(card, 'fetch');
  }
  showUnavailable(card);
  return undefined;
}

async function refresh() {
  const [xrays, protons, regions, scales, kpIndex] = await Promise.allSettled([
    fetchJSON('/json/goes/primary/xrays-6-hour.json'),
    fetchJSON('/json/goes/primary/integral-protons-6-hour.json'),
    fetchJSON('/json/solar_regions.json'),
    fetchJSON('/products/noaa-scales.json'),
    fetchJSON('/products/noaa-planetary-k-index.json'),
  ]);

  // X-ray: use the latest 0.1–0.8nm reading
  const fluxInfo = renderCard('flare', xrays, data => {
    const longBand = data.filter(r => r.energy === '0.1-0.8nm');
    const latestFlux = longBand[longBand.length - 1]?.flux ?? 1e-8;
    return setFlare(latestFlux, longBand);
  });

  // Regions API returns weeks of history — keep only the most recent date
  const todayRegions = renderCard('regions', regions, data => {
    const latestDate = data.reduce((max, r) => r.observed_date > max ? r.observed_date : max, '');
    const today = data.filter(r => r.observed_date === latestDate);
    setRegions(today);
    return today;
  });

  renderCard('proton', protons, setProton);
  renderCard('scales', scales, setScales);
  renderCard('kp', kpIndex, setKp);

  // The rating combines two feeds, so it needs both.
  const ratingInput = fluxInfo && todayRegions
    ? { status: 'fulfilled', value: null }
    : { status: 'rejected', reason: 'missing X-ray or region data' };
  renderCard('rating', ratingInput, () => setRating(calcRating(todayRegions, fluxInfo)));

  const results = [xrays, protons, regions, scales, kpIndex];
  const failed = results.filter(r => r.status === 'rejected').length;
  if (failed < results.length) setUpdated(failed > 0);
}

// ── Wavelength picker ─────────────────────────────────────────────────────────

let currentWl = '304';

document.querySelectorAll('.wl-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.wl-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    currentWl = btn.dataset.wl;
    setSuvi(currentWl);
  });
});

// ── Init ──────────────────────────────────────────────────────────────────────

// Run fn now and then every `ms`, but only while the tab is visible: a background tab
// doesn't poll NOAA. When the tab comes back, anything overdue runs straight away.
const pollers = [];

function every(ms, fn) {
  const poller = { ms, fn, last: Date.now() };
  pollers.push(poller);
  fn();
  setInterval(() => {
    if (document.hidden) return;
    poller.last = Date.now();
    fn();
  }, ms);
}

document.addEventListener('visibilitychange', () => {
  if (document.hidden) return;
  const now = Date.now();
  pollers.forEach(p => {
    if (now - p.last >= p.ms) {
      p.last = now;
      p.fn();
    }
  });
});

every(5 * 60 * 1000, refresh);
every(60 * 60 * 1000, fetchForecastDiscussion);
every(10 * 60 * 1000, fetchAurora);
every(60 * 1000, () => setSuvi(currentWl));
