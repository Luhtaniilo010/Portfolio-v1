/* Builds the server tiles, their popups and the plugin list from projects-data.js */
(function () {
    'use strict';

    var calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    function esc(s) {
        return String(s).replace(/[&<>"]/g, function (c) {
            return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
        });
    }

    /* ---------- portfolio.html ---------- */

    function tile(p) {
        return '<li><figure class="tile' + (p.cover ? ' tile-cover' : '') + '" style="--c:' + p.color + '" tabindex="0" role="button" aria-label="' + esc(p.name) + ', open details">' +
            '<canvas class="tile-px" width="20" height="15" aria-hidden="true"></canvas>' +
            '<img src="' + p.logo + '" alt="' + esc(p.name) + ' logo">' +
            '<span class="tile-tag"><b>' + esc(p.name) + '</b><i>' + esc(p.role) + '</i></span>' +
            '</figure></li>';
    }

    function info(icon, label, value) {
        return value ? '<div class="pop-info"><i class="fa ' + icon + '"></i><span>' + label + '</span><b>' + esc(value) + '</b></div>' : '';
    }

    var SITES = { github: ['GitHub', 'github'], spigot: ['SpigotMC', 'spigotmc'], builtbybit: ['BuiltByBit', 'builtbybit'] };

    function links(p) {
        return '<div class="plugin-links">' + Object.keys(SITES).map(function (k) {
            var img = '<img src="img/svg/' + SITES[k][1] + '.svg" alt="">';
            return p[k] ?
                '<a href="' + esc(p[k]) + '" target="_blank" rel="noopener" title="' + SITES[k][0] + '" aria-label="' + esc(p.name) + ' on ' + SITES[k][0] + '">' + img + '</a>' :
                '<span title="' + SITES[k][0] + ': coming soon" role="img" aria-label="' + SITES[k][0] + ', coming soon">' + img + '</span>';
        }).join('') + '</div>';
    }

    function discord(p) {
        var icon = '<span class="button-icon"><img src="img/svg/discord-mark.svg" alt=""></span>';
        return p.discord ?
            '<a class="button" href="' + esc(p.discord) + '" target="_blank" rel="noopener"><span class="button-text">Join Discord</span>' + icon + '</a>' :
            '<span class="button button-soon"><span class="button-text">Discord soon</span>' + icon + '</span>';
    }

    /* A plugin uses its own cover if it has one, otherwise a drawn one with its name */
    function coverOf(p) { return p.cover || window.pluginCover(p); }

    function pluginTile(p) {
        return '<li><figure class="tile tile-cover tile-wide" style="--c:' + p.color + '" tabindex="0" role="button" aria-label="' + esc(p.name) + ', open details">' +
            '<canvas class="tile-px" width="24" height="14" aria-hidden="true"></canvas>' +
            '<img src="' + esc(coverOf(p)) + '" alt="' + esc(p.name) + '">' +
            '</figure><p class="tile-under"><b>' + esc(p.name) + '</b>' + p.tags.map(function (t) { return '<span>' + esc(t) + '</span>'; }).join('') + '</p></li>';
    }

    function popup(p, plugin) {
        var face = plugin ? coverOf(p) : p.logo, wide = plugin || p.cover;
        var shots = p.shots.length ? [{ src: face, label: plugin ? 'Cover' : 'Logo', first: true }].concat(p.shots) : [];
        return '<li><figure class="pop' + (plugin ? ' pop-plugin' : '') + '" style="--c:' + p.color + '">' +
            '<div class="pop-stage' + (wide ? ' pop-cover' : '') + '">' +
                '<canvas width="48" height="18" aria-hidden="true"></canvas>' +
                (wide ? '<img class="pop-blur" src="' + esc(face) + '" alt="">' : '') +
                '<img class="pop-logo" src="' + esc(face) + '" alt="' + esc(p.name) + '">' +
                '<a class="pop-shot" target="_blank" rel="noopener" title="Open full size" hidden><img alt=""></a>' +
            '</div>' +
            (shots.length ? '<div class="pop-shots">' + shots.map(function (s) {
                return '<button type="button" class="' + (s.first ? 'on' : '') + '" data-src="' + (s.first ? '' : esc(s.src)) + '" data-label="' + esc(s.label) + '">' +
                    '<img class="' + (s.first && !plugin ? 'is-logo' : '') + '" src="' + esc(s.src) + '" alt=""><span>' + (esc(s.label) || '&nbsp;') + '</span></button>';
            }).join('') + '</div>' : '') +
            '<figcaption><div class="pop-head"><h3>' + esc(p.name) + '</h3>' + (plugin ? '' : discord(p)) + '</div>' +
                '<p class="pop-about open-sans-font">' + esc(p.about) + '</p>' +
                (plugin ?
                    '<div class="pop-infos open-sans-font">' +
                        info('fa-tags', 'Tags', p.tags.join(', ')) + info('fa-server', 'Made for', p.madeFor) + info('fa-terminal', 'Commands', p.commands.join(', ')) +
                    '</div>' + links(p) :
                    '<div class="pop-infos open-sans-font">' +
                        info('fa-code', 'Role', p.role) + info('fa-user-o', 'Client', p.client) + info('fa-calendar', 'Status', p.status) + info('fa-cubes', 'Built with', p.stack.join(', ')) +
                    '</div>' +
                    (p.work.length ? '<h4>What I ' + (/^Ex/.test(p.role) ? 'did' : 'do') + ' here</h4><div class="pop-work open-sans-font">' + p.work.map(function (w) {
                        return '<p>' + esc(w) + '</p>';
                    }).join('') + '</div>' : '')) +
            '</figcaption></figure></li>';
    }

    /* Blocks light up around the cursor in the server's own colour */
    function pixels(fig) {
        var cv = fig.querySelector('.tile-px'), g = cv.getContext('2d');
        var W = cv.width, H = cv.height, on = false, mx = W / 2, my = H / 2, raf = 0;
        var lit = new Float32Array(W * H), seed = new Float32Array(W * H);
        for (var i = 0; i < seed.length; i++) seed[i] = Math.random();
        var color = getComputedStyle(fig).getPropertyValue('--c').trim();

        function draw(t) {
            var busy = on;
            g.clearRect(0, 0, W, H);
            g.fillStyle = color;
            for (var y = 0; y < H; y++) for (var x = 0; x < W; x++) {
                var k = y * W + x, d = Math.hypot(x - mx, y - my), want = 0;
                if (on) {
                    want = Math.max(0, 1 - d / 9) * (0.35 + 0.65 * seed[k]);
                    want *= calm ? 1 : 0.8 + 0.2 * Math.sin(t / 260 + seed[k] * 40);
                }
                lit[k] += (want - lit[k]) * (want > lit[k] ? 0.22 : 0.07);
                if (lit[k] > 0.01) {
                    busy = true;
                    g.globalAlpha = Math.round(lit[k] * 6) / 6;
                    g.fillRect(x, y, 1, 1);
                }
            }
            raf = busy ? requestAnimationFrame(draw) : 0;
        }
        function start() { on = true; if (!raf) raf = requestAnimationFrame(draw); }
        function stop() {
            on = false;
            fig.style.setProperty('--rx', '0deg'); fig.style.setProperty('--ry', '0deg');
            fig.style.setProperty('--tx', '0px'); fig.style.setProperty('--ty', '0px');
        }
        fig.addEventListener('pointerenter', function (e) { if (e.pointerType === 'mouse') start(); });
        fig.addEventListener('pointermove', function (e) {
            if (e.pointerType !== 'mouse') return;
            var r = fig.parentNode.getBoundingClientRect();
            var x = Math.min(1, Math.max(0, (e.clientX - r.left - 15) / (r.width - 30)));
            var y = Math.min(1, Math.max(0, (e.clientY - r.top - 15) / (r.height - 30)));
            mx = x * W; my = y * H;
            if (calm) return;
            fig.style.setProperty('--rx', (0.5 - y) * 14 + 'deg'); fig.style.setProperty('--ry', (x - 0.5) * 16 + 'deg');
            fig.style.setProperty('--tx', (x - 0.5) * 18 + 'px'); fig.style.setProperty('--ty', (y - 0.5) * 14 + 'px');
        });
        fig.addEventListener('pointerleave', stop);
        fig.addEventListener('focus', function () { if (fig.matches(':focus-visible')) { mx = W / 2; my = H / 2; start(); } });
        fig.addEventListener('blur', stop);
        fig.addEventListener('click', stop);
        fig.addEventListener('keydown', function (e) {
            if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fig.click(); }
        });
    }

    function stage(pop) {
        var cv = pop.querySelector('.pop-stage canvas'), g = cv.getContext('2d');
        g.fillStyle = getComputedStyle(pop).getPropertyValue('--c').trim();
        for (var y = 0; y < cv.height; y++) for (var x = 0; x < cv.width; x++) {
            var a = (y / cv.height) * 0.75 * (0.25 + 0.75 * Math.random());
            g.globalAlpha = Math.round(a * 8) / 8;
            g.fillRect(x, y, 1, 1);
        }
        var shot = pop.querySelector('.pop-shot'), logo = pop.querySelector('.pop-logo');
        var btns = pop.querySelectorAll('.pop-shots button');
        btns.forEach(function (b) {
            b.addEventListener('click', function () {
                btns.forEach(function (o) { o.classList.toggle('on', o === b); });
                var src = b.dataset.src;
                shot.hidden = !src; logo.style.visibility = src ? 'hidden' : '';
                pop.querySelector('.pop-stage').classList.toggle('has-shot', !!src);
                if (src) { shot.href = src; shot.firstChild.src = src; shot.firstChild.alt = b.dataset.label; }
            });
        });
    }

    /* ---------- put it on the page ---------- */

    var gallery = document.getElementById('grid-gallery'), data = window.SITE_DATA;
    if (!gallery || !data) return;

    /* The side menu hides while a popup is open */
    var header = document.getElementById('navbar-collapse-toggle');
    new MutationObserver(function () {
        header.classList.toggle('hide-header', gallery.classList.contains('slideshow-open'));
    }).observe(gallery, { attributes: true, attributeFilter: ['class'] });

    var isPlugins = document.body.classList.contains('projects');
    var frame = gallery.innerHTML;

    function show(items) {
        gallery.innerHTML = frame;
        gallery.querySelector('.grid').innerHTML = items.map(isPlugins ? pluginTile : tile).join('');
        gallery.querySelector('.slideshow > ul').innerHTML = items.map(function (p) { return popup(p, isPlugins); }).join('');
        gallery.querySelectorAll('.tile').forEach(pixels);
        gallery.querySelectorAll('.pop').forEach(stage);
    }

    show(isPlugins ? data.plugins : data.servers);

    var bar = document.getElementById('tag-bar');
    if (bar) {
        var tags = [];
        data.plugins.forEach(function (p) { p.tags.forEach(function (t) { if (tags.indexOf(t) < 0) tags.push(t); }); });
        tags.sort();
        bar.innerHTML = ['All'].concat(tags).map(function (t, i) {
            return '<button type="button" data-tag="' + (i ? esc(t) : '') + '" aria-pressed="' + !i + '">' + esc(t) + '</button>';
        }).join('');
        bar.addEventListener('click', function (e) {
            var b = e.target.closest('button');
            if (!b) return;
            bar.querySelectorAll('button').forEach(function (o) { o.setAttribute('aria-pressed', o === b); });
            show(data.plugins.filter(function (p) { return !b.dataset.tag || p.tags.indexOf(b.dataset.tag) >= 0; }));
            new CBPGridGallery(gallery);
        });
    }
})();
