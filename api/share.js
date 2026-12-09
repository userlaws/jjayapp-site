// Share pages: jjayapp.com/o/<id> (opportunity), /e/<id> (event) and
// /p/<id> (professor), rewritten here by vercel.json.
//
// When someone pastes a JJAY link into WhatsApp or iMessage, those apps read
// the Open Graph tags below to draw the preview card. People who tap it get a
// small page with the details, an "Open in JJAY" button and the store badge.
// The data comes from the same public, read-only Supabase tables the app reads
// signed out (row-level security limits opportunities to live, unhidden,
// unexpired posts). Everything taken from the database is HTML-escaped: posts
// are written by students and guests.

const SUPABASE_URL = process.env.SUPABASE_URL || 'https://cimbjzqcqkaenxgufhwi.supabase.co';
// The publishable anon key, the same one shipped inside the app. Set in Vercel.
const SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY;

const SITE = 'https://jjayapp.com';
const APP_STORE = 'https://apps.apple.com/app/id6761637912';
const APP_STORE_ID = '6761637912';
const ID_PATTERN = /^[A-Za-z0-9_-]{1,80}$/;
const TZ = 'America/New_York';

const KIND_LABEL = {
  job: 'Job',
  internship: 'Internship',
  fellowship: 'Fellowship',
  scholarship: 'Scholarship',
  program: 'Program',
};

const esc = (value) =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const clip = (text, max) => {
  const clean = String(text ?? '').replace(/\s+/g, ' ').trim();
  return clean.length > max ? `${clean.slice(0, max - 1).trimEnd()}…` : clean;
};

const isHttpUrl = (url) => /^https?:\/\/\S+$/i.test(String(url ?? '').trim());

const hostOf = (url) => {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
};

// deadline is a plain date (YYYY-MM-DD); read it as a calendar day, not an instant
const formatDay = (ymd) => {
  const [y, m, d] = String(ymd).split('-').map(Number);
  if (!y || !m || !d) return '';
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });
};

const formatWhen = (iso, endIso) => {
  const start = new Date(iso);
  if (Number.isNaN(start.getTime())) return '';
  const day = start.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: TZ });
  const time = (d) => d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: TZ });
  const end = endIso ? new Date(endIso) : null;
  return end && !Number.isNaN(end.getTime()) ? `${day} · ${time(start)} – ${time(end)}` : `${day} · ${time(start)}`;
};

async function fetchRow(table, columns, id) {
  const url = `${SUPABASE_URL}/rest/v1/${table}?select=${columns}&id=eq.${encodeURIComponent(id)}&limit=1`;
  const res = await fetch(url, {
    headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${SUPABASE_ANON_KEY}` },
    signal: AbortSignal.timeout(5000),
  });
  if (!res.ok) throw new Error(`${table} ${res.status}`);
  const rows = await res.json();
  return rows[0] ?? null;
}

const KINDS = {
  o: {
    noun: 'opportunity',
    async load(id) {
      const row = await fetchRow(
        'opportunities',
        'id,kind,title,organization,location,pay,deadline,description,url',
        id,
      );
      if (!row) return null;
      const label = KIND_LABEL[row.kind] ?? 'Opportunity';
      const due = row.deadline ? `Apply by ${formatDay(row.deadline)}` : 'Rolling deadline';
      const facts = [row.location, row.pay].filter(Boolean).join(' · ');
      const link = isHttpUrl(row.url) ? row.url.trim() : null;
      return {
        title: `${row.title} · ${row.organization}`,
        description: clip(`${label} · ${due}${facts ? ` · ${facts}` : ''}. ${row.description}`, 200),
        body: `
          <p class="eyebrow">${esc(label)}</p>
          <h1>${esc(row.title)}</h1>
          <p class="sub">${esc(row.organization)}</p>
          <ul class="facts">
            <li><strong>${esc(due)}</strong></li>
            ${facts ? `<li>${esc(facts)}</li>` : ''}
          </ul>
          <p class="desc">${esc(clip(row.description, 900))}</p>
          ${link ? `<a class="text-link" href="${esc(link)}" rel="noopener nofollow ugc">View the posting on ${esc(hostOf(link))} →</a>` : ''}`,
        pitch: 'JJAY lists jobs, internships and scholarships for John Jay students, with deadlines, in one app.',
      };
    },
  },
  e: {
    noun: 'event',
    async load(id) {
      const row = await fetchRow(
        'events',
        'id,title,description,category,event_date,end_time,location,building,is_virtual',
        id,
      );
      if (!row) return null;
      const when = formatWhen(row.event_date, row.end_time);
      const loc = row.location;
      const building = row.building;
      const where = row.is_virtual
        ? 'Online'
        : !loc || !building
          ? loc || building || ''
          : loc.toLowerCase().includes(building.toLowerCase())
            ? loc
            : `${loc}, ${building}`;
      const category = row.category ? row.category.charAt(0).toUpperCase() + row.category.slice(1) : 'Event';
      return {
        title: row.title,
        description: clip(`${when}${where ? ` · ${where}` : ''}. ${row.description ?? ''}`, 200),
        body: `
          <p class="eyebrow">${esc(category)} event at John Jay</p>
          <h1>${esc(row.title)}</h1>
          <ul class="facts">
            ${when ? `<li><strong>${esc(when)}</strong></li>` : ''}
            ${where ? `<li>${esc(where)}</li>` : ''}
          </ul>
          ${row.description ? `<p class="desc">${esc(clip(row.description, 900))}</p>` : ''}`,
        pitch: "JJAY shows what's happening on campus today, plus building hours and deadlines.",
      };
    },
  },
  p: {
    noun: 'professor',
    async load(id) {
      const row = await fetchRow(
        'professors',
        'id,first_name,last_name,title,rmp_quality,rmp_difficulty,rmp_would_take_again,rmp_num_ratings',
        id,
      );
      if (!row) return null;
      const name = `${row.first_name} ${row.last_name}`;
      const n = Number(row.rmp_num_ratings) || 0;
      const stats = [
        row.rmp_quality != null ? ['Quality', Number(row.rmp_quality).toFixed(1)] : null,
        row.rmp_difficulty != null ? ['Difficulty', Number(row.rmp_difficulty).toFixed(1)] : null,
        row.rmp_would_take_again != null ? ['Would retake', `${Math.round(row.rmp_would_take_again)}%`] : null,
      ].filter(Boolean);
      const rating = row.rmp_quality != null ? `Rated ${Number(row.rmp_quality).toFixed(1)}/5` : 'Not rated yet';
      return {
        title: `Prof. ${name} · John Jay`,
        description: clip(
          `${rating}${n ? ` from ${n} ${n === 1 ? 'rating' : 'ratings'} on RateMyProfessors` : ''}. ${row.title ?? ''}. See reviews from John Jay students in JJAY.`,
          200,
        ),
        body: `
          <p class="eyebrow">Professor at John Jay</p>
          <h1>Prof. ${esc(name)}</h1>
          ${row.title ? `<p class="sub">${esc(row.title)}</p>` : ''}
          ${
            stats.length
              ? `<div class="stats">${stats
                  .map(([k, v]) => `<div><span class="num">${esc(v)}</span><span class="lbl">${esc(k)}</span></div>`)
                  .join('')}</div>
                 <p class="note">From ${n} ${n === 1 ? 'rating' : 'ratings'} on RateMyProfessors</p>`
              : '<p class="note">No ratings yet.</p>'
          }`,
        pitch: 'Open JJAY for reviews from John Jay students, course tags and the latest ratings.',
      };
    },
  },
};

const page = ({ status, kind, id, title, description, body, pitch }) => {
  const url = kind && id ? `${SITE}/${kind}/${encodeURIComponent(id)}` : SITE;
  const deepLink = kind && id ? `jjaycampus://${kind}/${encodeURIComponent(id)}` : 'jjaycampus://';
  return {
    status,
    html: `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(title)} | JJAY</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${esc(url)}">
<meta name="apple-itunes-app" content="app-id=${APP_STORE_ID}, app-argument=${esc(url)}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="JJAY Campus Companion">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${esc(url)}">
<meta property="og:image" content="${SITE}/og.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(title)}">
<meta name="twitter:description" content="${esc(description)}">
<meta name="twitter:image" content="${SITE}/og.png">
${status === 404 ? '<meta name="robots" content="noindex">' : ''}
<link rel="icon" href="/icon-64.png">
<link rel="apple-touch-icon" href="/icon-180.png">
<style>
  :root { color-scheme: light; --accent:#2857a4; --accent-deep:#1b3f7e; --bg:#f5f5f2; --surface:#fff;
    --ink:#0e0e11; --hair:rgba(0,0,0,.1); --t2:#3c3c43; --t3:#6e6e73; --gold:#c9942e;
    --font:-apple-system,"SF Pro",system-ui,"Segoe UI",Roboto,sans-serif; }
  * { box-sizing:border-box; }
  body { margin:0; background:var(--bg); color:var(--ink); font:17px/1.55 var(--font); -webkit-font-smoothing:antialiased; }
  main { max-width:560px; margin:0 auto; padding:20px 18px 48px; }
  header { display:flex; align-items:center; gap:10px; margin-bottom:22px; }
  header img { width:36px; height:36px; border-radius:9px; }
  header a { color:var(--ink); text-decoration:none; font-weight:700; letter-spacing:-.01em; }
  .card { background:var(--surface); border-radius:16px; padding:22px 20px; border-left:4px solid var(--accent);
    box-shadow:0 1px 2px rgba(17,17,20,.04),0 8px 24px rgba(17,17,20,.05); }
  .eyebrow { margin:0 0 6px; font-size:13px; font-weight:600; letter-spacing:.04em; text-transform:uppercase; color:var(--accent); }
  h1 { margin:0; font-size:26px; line-height:1.2; letter-spacing:-.02em; }
  .sub { margin:6px 0 0; color:var(--t2); }
  .facts { list-style:none; padding:0; margin:14px 0 0; color:var(--t2); font-size:15px; }
  .facts li + li { margin-top:2px; }
  .desc { margin:14px 0 0; padding-top:14px; border-top:1px solid var(--hair); white-space:pre-line; }
  .text-link { display:inline-block; margin-top:14px; color:var(--accent); font-weight:600; text-decoration:none; }
  .stats { display:flex; justify-content:space-around; margin:18px 0 0; padding:14px 0; border-top:1px solid var(--hair); border-bottom:1px solid var(--hair); }
  .stats div { display:flex; flex-direction:column; align-items:center; }
  .num { font-size:24px; font-weight:700; }
  .lbl { font-size:12px; color:var(--t3); }
  .note { margin:8px 0 0; font-size:13px; color:var(--t3); text-align:center; }
  .cta { margin-top:22px; display:grid; gap:10px; }
  .btn { display:flex; align-items:center; justify-content:center; min-height:50px; border-radius:14px; font-weight:600;
    text-decoration:none; font-size:17px; }
  .btn-primary { background:var(--accent); color:#fff; }
  .btn-primary:active { background:var(--accent-deep); }
  .btn-store { background:var(--ink); color:#fff; }
  .pitch { margin:18px 4px 0; color:var(--t2); font-size:15px; }
  .android { margin:8px 4px 0; color:var(--t3); font-size:14px; }
  footer { margin-top:28px; font-size:13px; color:var(--t3); text-align:center; }
  footer a { color:var(--t3); }
</style>
</head>
<body>
<main>
  <header><img src="/icon-64.png" alt=""><a href="/">JJAY · John Jay Campus Companion</a></header>
  <article class="card">${body}</article>
  <div class="cta">
    <a class="btn btn-primary" href="${esc(deepLink)}">Open in JJAY</a>
    <a class="btn btn-store" href="${APP_STORE}">Get JJAY on the App Store</a>
  </div>
  <p class="pitch">${esc(pitch)} Free, no ads, built by a John Jay student.</p>
  <p class="android">On Android? JJAY for Android is coming soon.</p>
  <footer><a href="/">jjayapp.com</a> · Not affiliated with John Jay College or CUNY.</footer>
</main>
</body>
</html>`,
  };
};

const notFound = (kind, id) =>
  page({
    status: 404,
    kind,
    id,
    title: kind && KINDS[kind] ? `This ${KINDS[kind].noun} isn't available` : 'Page not found',
    description: 'It may have closed or been taken down. JJAY has the latest jobs, events and professor ratings for John Jay students.',
    body: `<p class="eyebrow">JJAY</p><h1>${
      kind && KINDS[kind] ? `This ${esc(KINDS[kind].noun)} isn't available anymore` : 'Page not found'
    }</h1><p class="sub">It may have closed or been taken down. Open JJAY to see what's current.</p>`,
    pitch: 'JJAY has the latest jobs, events and professor ratings for John Jay students.',
  });

export default async function handler(req, res) {
  const kind = String(req.query.k ?? '');
  const id = String(req.query.id ?? '');
  let result;
  if (!KINDS[kind] || !ID_PATTERN.test(id)) {
    result = notFound(null, null);
  } else if (!SUPABASE_ANON_KEY) {
    // misconfigured deploy: still serve a working page with the app links
    console.error('share: SUPABASE_ANON_KEY is not set');
    result = notFound(kind, id);
    result.status = 503;
  } else {
    try {
      const data = await KINDS[kind].load(id);
      result = data ? page({ status: 200, kind, id, ...data }) : notFound(kind, id);
    } catch (err) {
      console.error('share: lookup failed', kind, err?.message);
      result = notFound(kind, id);
      result.status = 503;
    }
  }
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader(
    'Cache-Control',
    result.status === 200
      ? 'public, max-age=0, s-maxage=600, stale-while-revalidate=86400'
      : 'public, max-age=0, s-maxage=60',
  );
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.status(result.status).send(result.html);
}
