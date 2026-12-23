(function () {
    'use strict';

    var $ = function (id) { return document.getElementById(id); };
    var data, version, files = [], local = {}, kind = 'servers', index = 0, dirty = false, busy = 0;

    function esc(s) {
        return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; });
    }
    /* Fresh uploads aren't on the site until it redeploys, so show the local copy */
    function url(path) { return local[path] || path; }
    function face(p) { return kind === 'servers' ? (p.logo ? url(p.logo) : '') : (p.cover ? url(p.cover) : window.pluginCover(p)); }

    async function api(body) {
        var r;
        try {
            r = await fetch('/api/admin', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
        } catch (e) { throw new Error("Can't reach the server. Check your connection."); }
        var out = await r.json().catch(function () { return null; });
        if (!out) throw new Error(r.status === 413 ? 'That file is too big.' : 'The admin panel only works on the live Vercel site, not from a local file.');
        if (!r.ok) { var e = new Error(out.error); e.status = r.status; e.missing = out.missing; throw e; }
        return out;
    }

    /* ---------- login ---------- */

    async function open() {
        try {
            var out = await api({ action: 'load' });
            data = out.data; version = out.version; files = []; dirty = false;
            $('gate').hidden = true; $('app').hidden = false;
            status(''); tab(kind);
        } catch (e) {
            $('gate').hidden = false; $('app').hidden = true;
            if (e.missing) {
                $('login').hidden = true; $('setup').hidden = false;
                var help = {
                    ADMIN_PASSWORD: 'the password you want to use here, at least 12 characters',
                    GITHUB_TOKEN: 'a fine-grained GitHub token for this repo, with Contents set to Read and write',
                    GITHUB_REPO: 'your repo as owner/name'
                };
                $('missing').innerHTML = e.missing.map(function (m) { return '<li><code>' + m + '</code>: ' + help[m] + '</li>'; }).join('');
            } else if (e.status !== 401) $('gate-msg').textContent = e.message;
        }
    }
    $('login').addEventListener('submit', async function (e) {
        e.preventDefault();
        var b = e.target.querySelector('button');
        b.disabled = true; $('gate-msg').textContent = '';
        try {
            await api({ action: 'login', password: $('password').value });
            $('password').value = '';
            await open();
        } catch (err) { $('gate-msg').textContent = err.message; }
        b.disabled = false;
    });
    $('logout').addEventListener('click', async function () {
        if (dirty && !confirm('You have changes that are not published. Log out anyway?')) return;
        await api({ action: 'logout' }).catch(function () {});
        dirty = false; location.reload();
    });

    /* ---------- status and publish ---------- */

    function status(msg, cls) { $('status').textContent = msg; $('status').className = cls || ''; }
    function buttons() { $('publish').disabled = !dirty || busy > 0; }
    function touched() { dirty = true; buttons(); status('Changes not published yet'); }
    window.addEventListener('beforeunload', function (e) { if (dirty) e.preventDefault(); });

    $('publish').addEventListener('click', async function () {
        busy++; buttons(); status('Publishing...');
        var sent = JSON.stringify(data);
        try {
            var out = await api({ action: 'publish', data: data, version: version, files: files });
            version = out.version;
            dirty = JSON.stringify(data) !== sent;
            status(dirty ? 'Published. Newer changes are not published yet' : 'Published. The site updates in about a minute', dirty ? '' : 'good');
        } catch (e) {
            status(e.status === 401 ? 'Your login ran out. Log in again in another tab, then publish here.' : e.message, 'bad');
        }
        busy--; buttons();
    });

    /* ---------- list ---------- */

    function tab(k) {
        kind = k; index = 0;
        document.querySelectorAll('#tabs button').forEach(function (b) { b.setAttribute('aria-pressed', b.dataset.kind === k); });
        $('add').textContent = k === 'servers' ? 'Add server' : 'Add plugin';
        draw(); edit();
    }
    $('tabs').addEventListener('click', function (e) { if (e.target.dataset.kind) tab(e.target.dataset.kind); });

    function draw() {
        var items = data[kind];
        $('list').innerHTML = items.map(function (p, i) {
            var name = esc(p.name) || 'New', src = face(p);
            return '<li class="' + (i === index ? 'on' : '') + '"><button type="button" class="pick" data-i="' + i + '">' +
                (src ? '<img src="' + esc(src) + '" alt="">' : '<img alt="">') + '<span>' + name +
                (kind === 'servers' && !p.discord ? '<small>No Discord link</small>' : '') + '</span></button>' +
                '<button type="button" class="move" data-i="' + i + '" data-d="-1" aria-label="Move ' + name + ' up"' + (i ? '' : ' disabled') + '><i class="fa fa-arrow-up"></i></button>' +
                '<button type="button" class="move" data-i="' + i + '" data-d="1" aria-label="Move ' + name + ' down"' + (i < items.length - 1 ? '' : ' disabled') + '><i class="fa fa-arrow-down"></i></button></li>';
        }).join('');
    }
    $('list').addEventListener('click', function (e) {
        var b = e.target.closest('button');
        if (!b) return;
        var i = +b.dataset.i, items = data[kind];
        if (b.dataset.d) {
            var j = i + +b.dataset.d, me = items[index];
            items.splice(j, 0, items.splice(i, 1)[0]);
            index = items.indexOf(me); touched(); draw();
        } else { index = i; draw(); edit(); }
    });
    $('add').addEventListener('click', function () {
        data[kind].push(kind === 'servers' ?
            { name: '', logo: '', cover: false, color: '#4169e1', role: 'Developer', client: '', status: 'Active', about: '', work: [], stack: [], discord: '', shots: [] } :
            { name: '', color: '#4169e1', icon: 'block', tags: [], madeFor: '', about: '', commands: [], cover: '', shots: [], github: '', spigot: '', builtbybit: '' });
        index = data[kind].length - 1; touched(); draw(); edit();
        $('list').lastChild.scrollIntoView({ block: 'nearest' });
        $('editor').querySelector('[name=name]').focus();
    });

    /* ---------- editor ---------- */

    function field(name, label, o) {
        o = o || {};
        var v = data[kind][index][name], val = Array.isArray(v) ? v.join(o.lines ? '\n' : ', ') : v;
        var attrs = ' name="' + name + '"' + (Array.isArray(v) ? ' data-split="' + (o.lines ? 'n' : ',') + '"' : '');
        var input = o.area ? '<textarea' + attrs + '>' + esc(val) + '</textarea>' :
            o.options ? '<select' + attrs + '>' + o.options.map(function (x) { return '<option' + (x === val ? ' selected' : '') + '>' + x + '</option>'; }).join('') + '</select>' :
            '<input type="' + (o.type || 'text') + '"' + attrs + ' value="' + esc(val) + '" placeholder="' + esc(o.hint || '') + '">';
        return '<label class="' + (o.wide || o.area ? 'wide' : '') + '"><b>' + label + '</b>' + input + (o.help ? '<em>' + o.help + '</em>' : '') + '</label>';
    }
    function picker(target, label, many) {
        return '<label class="btn">' + label + '<input type="file" accept="image/png,image/jpeg,image/webp,image/gif" data-target="' + target + '"' + (many ? ' multiple' : '') + ' hidden></label>';
    }
    function allTags() {
        var t = {};
        data.plugins.forEach(function (p) { p.tags.forEach(function (x) { t[x] = 1; }); });
        return Object.keys(t).sort().join(', ');
    }

    function edit() {
        var p = data[kind][index], html;
        if (!p) { $('editor').innerHTML = '<p class="wide">Nothing here yet. Add the first one.</p>'; return; }
        var src = face(p), img = '<img class="preview" id="face"' + (src ? ' src="' + esc(src) + '"' : '') + ' alt="">';
        if (kind === 'servers') {
            html = '<div class="field wide"><b>Logo</b>' + img + '<div class="row">' + picker('logo', p.logo ? 'Change logo' : 'Choose logo') + '</div><em>A transparent PNG looks best.</em></div>' +
                field('name', 'Name') + field('discord', 'Discord link', { type: 'url', hint: 'https://discord.gg/...' }) +
                field('role', 'Role', { hint: 'Developer' }) + field('status', 'Status or dates', { hint: 'Active' }) +
                field('client', 'Client') + field('color', 'Hover color', { type: 'color' }) +
                field('about', 'About', { area: true }) +
                field('work', 'What you do there', { area: true, lines: true, help: 'One thing per line.' }) +
                field('stack', 'Built with', { wide: true, hint: 'Java, Paper', help: 'Separate with commas.' }) +
                '<label class="wide check"><input type="checkbox" name="cover"' + (p.cover ? ' checked' : '') + '> The logo has its own background, so let it fill the whole tile</label>';
        } else {
            html = '<div class="field wide"><b>Cover</b>' + img + '<div class="row">' + picker('cover', p.cover ? 'Change cover' : 'Use my own cover') +
                (p.cover ? '<button type="button" class="btn" data-do="auto">Use the drawn cover</button>' : '') + '</div>' +
                (p.cover ? '' : '<em>This cover is drawn from the name, icon and color below.</em>') + '</div>' +
                field('name', 'Name') + field('tags', 'Tags', { hint: 'Chat, Utility', help: 'Separate with commas. In use: ' + esc(allTags()) }) +
                field('icon', 'Cover icon', { options: window.pluginCover.icons }) + field('color', 'Color', { type: 'color' }) +
                field('about', 'About', { area: true }) +
                field('commands', 'Commands', { hint: '/axe', help: 'Separate with commas.' }) + field('madeFor', 'Made for', { hint: 'AxeSMP' }) +
                field('github', 'GitHub link', { type: 'url', hint: 'https://github.com/...', wide: true }) +
                field('spigot', 'SpigotMC link', { type: 'url' }) + field('builtbybit', 'BuiltByBit link', { type: 'url' });
        }
        html += '<div class="field wide"><b>Preview images</b><div class="shots">' + p.shots.map(function (s, i) {
            return '<div><img src="' + esc(url(s.src)) + '" alt=""><input type="text" data-shot="' + i + '" value="' + esc(s.label) + '" placeholder="Caption" aria-label="Caption for image ' + (i + 1) + '">' +
                (i ? '<button type="button" data-do="first" data-i="' + i + '">Move first</button>' : '') + '<button type="button" data-do="drop" data-i="' + i + '">Remove</button></div>';
        }).join('') + '</div><div class="drop row" id="drop">' + picker('shots', 'Add images', true) + '<span>or drop them here</span></div></div>' +
            '<div class="wide"><button type="button" class="btn danger" data-do="delete">Delete ' + (kind === 'servers' ? 'server' : 'plugin') + '</button></div>';
        $('editor').innerHTML = html;
    }

    $('editor').addEventListener('submit', function (e) { e.preventDefault(); });
    $('editor').addEventListener('input', function (e) {
        var t = e.target, p = data[kind][index];
        if (t.type === 'file') return;
        if (t.dataset.shot) p.shots[t.dataset.shot].label = t.value;
        else if (t.type === 'checkbox') p[t.name] = t.checked;
        else if (t.dataset.split) p[t.name] = t.value.split(t.dataset.split === 'n' ? '\n' : ',').map(function (x) { return x.trim(); }).filter(Boolean);
        else p[t.name] = t.value.trim();
        touched();
        if (/^(name|icon|color|discord)$/.test(t.name)) { draw(); if (kind === 'plugins' && !p.cover) $('face').src = face(p); }
    });
    $('editor').addEventListener('change', function (e) {
        if (e.target.type === 'file') { add(e.target.dataset.target, [].slice.call(e.target.files)); e.target.value = ''; }
    });
    $('editor').addEventListener('click', function (e) {
        var b = e.target.closest('[data-do]'), p = data[kind][index];
        if (!b) return;
        var i = +b.dataset.i;
        if (b.dataset.do === 'delete') {
            if (!b.classList.contains('sure')) { b.classList.add('sure'); b.textContent = 'Click again to delete'; return; }
            data[kind].splice(index, 1); index = Math.max(0, index - 1);
        }
        if (b.dataset.do === 'drop') p.shots.splice(i, 1);
        if (b.dataset.do === 'first') p.shots.unshift(p.shots.splice(i, 1)[0]);
        if (b.dataset.do === 'auto') p.cover = '';
        touched(); draw(); edit();
    });
    ['dragover', 'dragleave', 'drop'].forEach(function (n) {
        document.addEventListener(n, function (e) {
            e.preventDefault();
            var d = e.target.closest && e.target.closest('#drop');
            if ($('drop')) $('drop').classList.toggle('over', n === 'dragover' && !!d);
            if (n === 'drop' && d) add('shots', [].slice.call(e.dataTransfer.files));
        });
    });

    /* ---------- images ---------- */

    function read(blob) {
        return new Promise(function (ok, no) { var r = new FileReader(); r.onload = function () { ok(r.result); }; r.onerror = no; r.readAsDataURL(blob); });
    }
    /* Big images are scaled down to 1920px WebP before upload. GIFs stay as they are, so they keep moving. */
    async function shrink(file) {
        if (file.type === 'image/gif') return read(file);
        var bmp;
        try { bmp = await createImageBitmap(file); } catch (e) { throw new Error(file.name + " isn't an image this browser can open."); }
        var k = Math.min(1, 1920 / Math.max(bmp.width, bmp.height));
        if (k === 1 && file.size < 400000) return read(file);
        var c = document.createElement('canvas');
        c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
        c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
        return c.toDataURL('image/webp', 0.88);
    }
    async function add(target, list) {
        var p = data[kind][index], failed = '';
        busy++; buttons();
        for (var i = 0; i < list.length; i++) {
            status('Uploading ' + (i + 1) + ' of ' + list.length + '...');
            try {
                var src = await shrink(list[i]);
                var out = await api({ action: 'upload', name: list[i].name, data: src.split(',')[1] });
                files.push({ path: out.path, sha: out.sha }); local[out.path] = src;
                if (target === 'shots') p.shots.push({ src: out.path, label: '' }); else p[target] = out.path;
                dirty = true;
            } catch (e) { failed = e.message; }
        }
        busy--; buttons();
        if (failed) status(failed, 'bad'); else touched();
        draw();
        if (data[kind][index] === p) edit();
    }

    open();
})();
