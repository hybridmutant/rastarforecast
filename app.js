const SWPC = 'https://services.swpc.noaa.gov';

// SDO HMI 1024×1024 image geometry
const HMI_CX = 512;
const HMI_CY = 512;
const HMI_R  = 490;

let lastRegions = [];

const SUVI_URL = wl =>
  `${SWPC}/images/animations/suvi/primary/${wl}/latest.png?_=${Date.now()}`;

const SDO_HMI_URL =
  `https://sdo.gsfc.nasa.gov/assets/img/latest/latest_1024_HMIIC.jpg?_=${Date.now()}`;

const IMAGE_CREDIT = {
  suvi: 'Image: NOAA/GOES-18 SUVI — updates every ~1 minute during activity',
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

function setFlare(flux) {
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

  // Position the bar: map log10(flux) from -8 (A) to -3 (X) across 0–100%
  const logFlux = Math.log10(Math.max(flux, 1e-9));
  const pct = Math.min(100, Math.max(0, ((logFlux + 8) / 5) * 100));
  const bar = document.getElementById('flux-bar');
  bar.style.width = pct + '%';
  bar.style.background = info.colour;

  return info;
}


// ── AR lightbox ───────────────────────────────────────────────────────────────

function parseLocation(loc) {
  const m = loc && loc.match(/([NS])(\d+)([EW])(\d+)/);
  if (!m) return null;
  const lat = parseInt(m[2]) * (m[1] === 'N' ? 1 : -1);
  const lon = parseInt(m[4]) * (m[3] === 'W' ? 1 : -1);
  return { lat, lon };
}

function heliographicToPixel(lat, lon) {
  const latR = lat * Math.PI / 180;
  const lonR = lon * Math.PI / 180;
  return {
    x: HMI_CX + HMI_R * Math.sin(lonR) * Math.cos(latR),
    y: HMI_CY - HMI_R * Math.sin(latR),
  };
}


function drawARLabels(svg, regions) {
  svg.innerHTML = '';
  if (!regions || regions.length === 0) return;
  const NS = 'http://www.w3.org/2000/svg';

  const notable = [...regions]
    .sort((a, b) => (b.m_flare_probability || 0) - (a.m_flare_probability || 0))
    .slice(0, 15);

  const items = notable.map(r => {
    const pos = parseLocation(r.location);
    if (!pos) return null;
    const { x, y } = heliographicToPixel(pos.lat, pos.lon);
    const anchor = x > HMI_CX ? 'end' : 'start';
    return { r, cx: x, cy: y, x: x > HMI_CX ? x - 16 : x + 16, y: y - 16, anchor };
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
  const lb    = document.getElementById('ar-lightbox');
  const img   = document.getElementById('ar-lightbox-img');
  const svg   = document.getElementById('ar-lightbox-svg');

  img.src = `https://sdo.gsfc.nasa.gov/assets/img/latest/latest_1024_HMIIC.jpg?_=${Date.now()}`;
  drawARLabels(svg, lastRegions);
  lb.classList.add('open');
  document.addEventListener('keydown', closeLightboxOnEsc);
}

function closeLightbox() {
  document.getElementById('ar-lightbox').classList.remove('open');
  document.removeEventListener('keydown', closeLightboxOnEsc);
}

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

function setRegions(regions) {
  lastRegions = regions || [];
  const el = document.getElementById('regions-list');
  if (!regions || regions.length === 0) {
    el.innerHTML = '<div class="no-regions">No active regions reported today.</div>';
    return;
  }

  el.innerHTML = regions.map(r => `
    <div class="region-row">
      <div class="region-id">AR${r.region}</div>
      <div class="region-loc">${r.location || '—'}</div>
      <div class="region-class" ${r.spot_class ? `title="${decodeMcIntosh(r.spot_class)}"` : ''}>${r.spot_class || '—'}</div>
      <div class="region-probs">
        <span class="prob-c" title="C-flare probability">C: ${r.c_flare_probability ?? '—'}%</span>
        <span class="prob-m" title="M-flare probability">M: ${r.m_flare_probability ?? '—'}%</span>
        <span class="prob-x" title="X-flare probability">X: ${r.x_flare_probability ?? '—'}%</span>
      </div>
    </div>
  `).join('');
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

  if (wl === 'HMI') {
    img.src = `https://sdo.gsfc.nasa.gov/assets/img/latest/latest_1024_HMIIC.jpg?_=${Date.now()}`;
    credit.textContent = IMAGE_CREDIT.hmi + ' — click image for labelled full-size view';
    img.style.cursor = 'zoom-in';
    img.onclick = openLightbox;
  } else {
    img.src = SUVI_URL(wl);
    credit.textContent = IMAGE_CREDIT.suvi;
    img.style.cursor = '';
    img.onclick = null;
  }
}

function setUpdated() {
  const now = new Date();
  document.getElementById('last-updated').textContent = now.toUTCString();
}

// ── Data fetching ─────────────────────────────────────────────────────────────

async function fetchJSON(path) {
  const res = await fetch(SWPC + path);
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${path}`);
  return res.json();
}

async function fetchForecastDiscussion() {
  const res = await fetch(`${SWPC}/text/discussion.txt`);
  if (!res.ok) return;
  const raw = await res.text();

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

async function refresh() {
  try {
    const [xrays, regions, scales] = await Promise.all([
      fetchJSON('/json/goes/primary/xrays-6-hour.json'),
      fetchJSON('/json/solar_regions.json'),
      fetchJSON('/products/noaa-scales.json'),
    ]);

    // X-ray: use the latest 0.1–0.8nm reading
    const longBand = xrays.filter(r => r.energy === '0.1-0.8nm');
    const latestFlux = longBand[longBand.length - 1]?.flux ?? 1e-8;
    const fluxInfo = setFlare(latestFlux);

    // Regions API returns weeks of history — keep only the most recent date
    const latestDate = regions.reduce((max, r) => r.observed_date > max ? r.observed_date : max, '');
    const todayRegions = regions.filter(r => r.observed_date === latestDate);

    setRegions(todayRegions);
    setScales(scales);
    setRating(calcRating(todayRegions, fluxInfo));
    setUpdated();

  } catch (err) {
    console.error('Data fetch error:', err);
  }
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

setSuvi(currentWl);
refresh();
fetchForecastDiscussion();
setInterval(refresh, 5 * 60 * 1000);
setInterval(fetchForecastDiscussion, 60 * 60 * 1000);  // discussion updates ~once per hour
setInterval(() => setSuvi(currentWl), 60 * 1000);
