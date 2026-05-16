const SWPC = 'https://services.swpc.noaa.gov';

const SUVI_URL = wl =>
  `${SWPC}/images/animations/suvi/primary/${wl}/latest.png?_=${Date.now()}`;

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

function setRegions(regions) {
  const el = document.getElementById('regions-list');
  if (!regions || regions.length === 0) {
    el.innerHTML = '<div class="no-regions">No active regions reported today.</div>';
    return;
  }

  el.innerHTML = regions.map(r => `
    <div class="region-row">
      <div class="region-id">AR${r.region}</div>
      <div class="region-loc">${r.location || '—'}</div>
      <div class="region-class">${r.spot_class || '—'}</div>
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
  overlay.textContent = 'Loading image…';
  overlay.style.display = 'flex';
  img.src = '';
  img.onload = () => { overlay.style.display = 'none'; };
  img.onerror = () => { overlay.textContent = 'Image unavailable'; };
  img.src = SUVI_URL(wl);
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

    setRegions(regions);
    setScales(scales);
    setRating(calcRating(regions, fluxInfo));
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
setInterval(refresh, 5 * 60 * 1000);   // refresh data every 5 minutes
setInterval(() => setSuvi(currentWl), 60 * 1000);  // refresh image every 1 minute
