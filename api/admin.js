import crypto from 'crypto';

/*
  Backend for /admin. Publishing makes one commit to this site's GitHub repo,
  and Vercel then redeploys the site by itself.

  Vercel environment variables:
    ADMIN_PASSWORD  the password for /admin (at least 12 characters)
    GITHUB_TOKEN    fine-grained token for this repo only, with Contents: Read and write
    GITHUB_REPO     optional, "owner/name", if Vercel doesn't fill it in
    GITHUB_BRANCH   optional, defaults to the deployed branch
*/

const DATA_FILE = 'js/projects-data.js';
const HEADER = '/* Edit this from /admin. The panel rewrites the whole file when you publish. */\nwindow.SITE_DATA = ';
const SESSION_HOURS = 12;
const attempts = new Map();

class Problem extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

function settings() {
  const env = process.env;
  const repo = env.GITHUB_REPO || (env.VERCEL_GIT_REPO_OWNER && env.VERCEL_GIT_REPO_SLUG
    ? `${env.VERCEL_GIT_REPO_OWNER}/${env.VERCEL_GIT_REPO_SLUG}` : '');
  const missing = [];
  if (!env.ADMIN_PASSWORD || env.ADMIN_PASSWORD.length < 12) missing.push('ADMIN_PASSWORD');
  if (!env.GITHUB_TOKEN) missing.push('GITHUB_TOKEN');
  if (!/^[\w.-]+\/[\w.-]+$/.test(repo)) missing.push('GITHUB_REPO');
  return {
    missing, repo,
    password: env.ADMIN_PASSWORD, token: env.GITHUB_TOKEN,
    branch: env.GITHUB_BRANCH || env.VERCEL_GIT_COMMIT_REF || 'main'
  };
}

const sha = (v) => crypto.createHash('sha256').update(v).digest();
const same = (a, b) => crypto.timingSafeEqual(sha(a), sha(b));
const sign = (cfg, v) => crypto.createHmac('sha256', `${cfg.password}:${cfg.token}`).update(v).digest('base64url');

function loggedIn(req, cfg) {
  const m = /(?:^|;\s*)admin=(\d+)\.([\w-]+)/.exec(req.headers.cookie || '');
  return !!m && Number(m[1]) > Date.now() && same(m[2], sign(cfg, m[1]));
}

function cookie(value, seconds) {
  return `admin=${value}; Path=/api/admin; Max-Age=${seconds}; HttpOnly; Secure; SameSite=Strict`;
}

async function github(cfg, path, method = 'GET', body) {
  const r = await fetch(`https://api.github.com/repos/${cfg.repo}/${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${cfg.token}`,
      Accept: 'application/vnd.github+json',
      'User-Agent': 'portfolio-admin',
      ...(body ? { 'Content-Type': 'application/json' } : {})
    },
    body: body ? JSON.stringify(body) : undefined
  });
  if (!r.ok) {
    if (r.status === 401) throw new Problem(502, 'GitHub refused the token. It may have expired.');
    if (r.status === 403 || r.status === 404) throw new Problem(502, `GitHub can't open ${cfg.repo}. Check that the token covers this repo with Contents: Read and write.`);
    if (r.status === 409 || r.status === 422) throw new Problem(409, 'The repo changed while publishing. Try again.');
    throw new Problem(502, `GitHub answered with an error (${r.status}).`);
  }
  return r.json();
}

/* ---------- checking what gets published ---------- */

const text = (v, max) => String(v ?? '').trim().slice(0, max);
const list = (v, max, len) => (Array.isArray(v) ? v : []).map((x) => text(x, len)).filter(Boolean).slice(0, max);

function link(v, what) {
  const s = text(v, 300);
  if (!s) return '';
  let u;
  try { u = new URL(s); } catch { u = null; }
  if (!u || u.protocol !== 'https:') throw new Problem(400, `${what} must start with https://`);
  return u.href;
}
function image(v, what) {
  const s = text(v, 200);
  if (s && !/^img\/(?:[\w-]+\/)*[\w-][\w.-]*\.(?:png|jpe?g|webp|gif|svg)$/i.test(s)) throw new Problem(400, `${what} has an image that isn't valid.`);
  return s;
}
function shared(p, kind) {
  const name = text(p?.name, 60);
  if (!name) throw new Problem(400, `Every ${kind} needs a name.`);
  return {
    name,
    color: /^#[0-9a-f]{6}$/i.test(p.color) ? p.color : '#4169e1',
    about: text(p.about, 1200),
    shots: (Array.isArray(p.shots) ? p.shots : []).slice(0, 20).map((s) => ({ src: image(s?.src, name), label: text(s?.label, 60) })).filter((s) => s.src)
  };
}
function clean(data) {
  if (!Array.isArray(data?.servers) || !Array.isArray(data?.plugins)) throw new Problem(400, 'The data is not complete.');
  return {
    servers: data.servers.slice(0, 100).map((p) => {
      const s = shared(p, 'server');
      const logo = image(p.logo, s.name);
      if (!logo) throw new Problem(400, `${s.name} needs a logo.`);
      return {
        name: s.name, logo, cover: !!p.cover, color: s.color, role: text(p.role, 60), client: text(p.client, 60),
        status: text(p.status, 60), about: s.about, work: list(p.work, 20, 200), stack: list(p.stack, 15, 30),
        discord: link(p.discord, `${s.name}: the Discord link`), shots: s.shots
      };
    }),
    plugins: data.plugins.slice(0, 200).map((p) => {
      const s = shared(p, 'plugin');
      return {
        name: s.name, color: s.color, icon: text(p.icon, 20), tags: list(p.tags, 6, 24), madeFor: text(p.madeFor, 60),
        about: s.about, commands: list(p.commands, 15, 60), cover: image(p.cover, s.name), shots: s.shots,
        github: link(p.github, `${s.name}: the GitHub link`), spigot: link(p.spigot, `${s.name}: the SpigotMC link`),
        builtbybit: link(p.builtbybit, `${s.name}: the BuiltByBit link`)
      };
    })
  };
}

function imageType(b) {
  if (b.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return 'png';
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'jpg';
  if (b.toString('latin1', 0, 4) === 'GIF8') return 'gif';
  if (b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP') return 'webp';
  return '';
}

/* ---------- actions ---------- */

async function login(req, res, cfg, body) {
  const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0] || 'unknown';
  const now = Date.now();
  const recent = (attempts.get(ip) || []).filter((t) => now - t < 15 * 60 * 1000);
  if (recent.length >= 6) throw new Problem(429, 'Too many tries. Wait 15 minutes.');
  if (!same(String(body.password || ''), cfg.password)) {
    attempts.set(ip, [...recent, now]);
    await new Promise((r) => setTimeout(r, 800));
    throw new Problem(401, 'Wrong password.');
  }
  attempts.delete(ip);
  const until = String(now + SESSION_HOURS * 3600 * 1000);
  res.setHeader('Set-Cookie', cookie(`${until}.${sign(cfg, until)}`, SESSION_HOURS * 3600));
  return { ok: true };
}

async function load(cfg) {
  const f = await github(cfg, `contents/${DATA_FILE}?ref=${encodeURIComponent(cfg.branch)}`);
  const src = Buffer.from(f.content, 'base64').toString('utf8');
  let data;
  try {
    data = JSON.parse(src.slice(src.indexOf('window.SITE_DATA') + 16).replace(/^\s*=/, '').trim().replace(/;$/, ''));
  } catch {
    throw new Problem(500, `${DATA_FILE} in the repo can't be read. Was the new version of the site pushed to GitHub?`);
  }
  return { data, version: f.sha };
}

async function upload(cfg, body) {
  const bytes = Buffer.from(String(body.data || ''), 'base64');
  const type = imageType(bytes);
  if (!type) throw new Problem(400, 'Use a PNG, JPG, WebP or GIF image.');
  if (bytes.length > 3 * 1024 * 1024) throw new Problem(400, 'That image is over 3 MB.');
  const name = text(body.name, 60).replace(/\.[^.]*$/, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'image';
  const blob = await github(cfg, 'git/blobs', 'POST', { content: bytes.toString('base64'), encoding: 'base64' });
  return { path: `img/uploads/${name}-${blob.sha.slice(0, 8)}.${type}`, sha: blob.sha };
}

async function publish(cfg, body) {
  const data = clean(body.data);
  const used = JSON.stringify(data);
  const files = (Array.isArray(body.files) ? body.files : []).slice(0, 100).filter((f) =>
    /^img\/uploads\/[a-z0-9-]+\.(?:png|jpg|webp|gif)$/.test(f?.path) && /^[0-9a-f]{40}$/.test(f?.sha) && used.includes(`"${f.path}"`));

  const branch = cfg.branch.split('/').map(encodeURIComponent).join('/');
  const head = (await github(cfg, `git/ref/heads/${branch}`)).object.sha;
  const current = await github(cfg, `contents/${DATA_FILE}?ref=${head}`);
  if (current.sha !== body.version) throw new Problem(409, 'Someone published a newer version. Reload the page to get it, then make your changes again.');

  const base = (await github(cfg, `git/commits/${head}`)).tree.sha;
  const blob = await github(cfg, 'git/blobs', 'POST', { content: `${HEADER}${JSON.stringify(data, null, 2)};\n`, encoding: 'utf-8' });
  const entry = (path, id) => ({ path, mode: '100644', type: 'blob', sha: id });
  const tree = await github(cfg, 'git/trees', 'POST', { base_tree: base, tree: [entry(DATA_FILE, blob.sha), ...files.map((f) => entry(f.path, f.sha))] });
  const commit = await github(cfg, 'git/commits', 'POST', { message: 'Update projects from the admin panel', tree: tree.sha, parents: [head] });
  await github(cfg, `git/refs/heads/${branch}`, 'PATCH', { sha: commit.sha });
  return { ok: true, version: blob.sha, data };
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  try {
    if (req.method !== 'POST') throw new Problem(405, 'Method not allowed.');
    if (!String(req.headers['content-type'] || '').startsWith('application/json')) throw new Problem(415, 'JSON only.');
    const origin = req.headers.origin;
    if (origin && new URL(origin).host !== (req.headers['x-forwarded-host'] || req.headers.host)) throw new Problem(403, 'Wrong site.');

    const cfg = settings();
    if (cfg.missing.length) return res.status(503).json({ error: 'The admin panel is not set up yet.', missing: cfg.missing });

    const body = (typeof req.body === 'string' ? JSON.parse(req.body) : req.body) || {};
    if (body.action === 'login') return res.status(200).json(await login(req, res, cfg, body));
    if (!loggedIn(req, cfg)) throw new Problem(401, 'Log in first.');

    if (body.action === 'load') return res.status(200).json(await load(cfg));
    if (body.action === 'upload') return res.status(200).json(await upload(cfg, body));
    if (body.action === 'publish') return res.status(200).json(await publish(cfg, body));
    if (body.action === 'logout') {
      res.setHeader('Set-Cookie', cookie('', 0));
      return res.status(200).json({ ok: true });
    }
    throw new Problem(400, 'Unknown action.');
  } catch (e) {
    if (!(e instanceof Problem)) console.error(e);
    return res.status(e.status || 500).json({ error: e instanceof Problem ? e.message : 'Something went wrong.' });
  }
}
