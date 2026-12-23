/* Draws a pixel-art cover with the plugin's name on it: pluginCover({ name, color, icon }) -> image src */
(function () {
    'use strict';

    var FONT = {
        A: '0e11111f111111', B: '1e11111e11111e', C: '0e11101010110e', D: '1e11111111111e', E: '1f10101e10101f', F: '1f10101e101010',
        G: '0e11101713110f', H: '1111111f111111', I: '1f04040404041f', J: '0702020202120c', K: '11121418141211', L: '1010101010101f',
        M: '111b1515111111', N: '11191513111111', O: '0e11111111110e', P: '1e11111e101010', Q: '0e11111115120d', R: '1e11111e141211',
        S: '0f10100e01011e', T: '1f040404040404', U: '1111111111110e', V: '11111111110a04', W: '11111115151b11', X: '11110a040a1111',
        Y: '11110a04040404', Z: '1f01020408101f',
        0: '0e11131519110e', 1: '040c040404040e', 2: '0e11010204081f', 3: '1f02040201110e', 4: '02060a121f0202', 5: '1f101e0101110e',
        6: '0608101e11110e', 7: '1f010204080808', 8: '0e11110e11110e', 9: '0e11110f01020c', '-': '0000001f000000', '+': '0004041f040400',
        '.': '00000000000c0c', '!': '04040404040004', '&': '0c12140815120d'
    };

    /* k outline, m main, l light, d dark, w white, b wood, n dark wood */
    var ICONS = {
        axe: ['...kkkk.........', '..khhhlk.kkk....', '.khlllllkbnk....', '.khllllmbnkk....', '.khlllmbnmk.....', '.khllmbnmmk.....', '..klmbnkmmk.....', '...kbnk.kk......', '..kbnk..........', '.kbnk...........', 'kbnk............', 'knk.............', '.k..............'],
        chat: ['..kkkkkkkkkkk...', '.kwwwwwwwwwwwk..', 'kwwwwmmmmmwwwwk.', 'kwwwmwwwwwmwwwk.', 'kwwmwwmmmwwmwwk.', 'kwwmwmwwmwwmwwk.', 'kwwmwmwwmwwmwwk.', 'kwwmwwmmmmmwwwk.', 'kwwwmwwwwwwwwwk.', 'kwwwwmmmmmwwwwk.', '.kwwwwwwwwwwwk..', '..kkkwwkkkkkk...', '....kwwk........', '....kwk.........', '....kk..........'],
        horn: ['..........kkk...', '.........kllk.w.', '.......kkhllkw..', '..kkkkkhhlllk...', '.kddkhhhllmmk.ww', '.kddkllllmmmk...', '.kddklllmmmmk.ww', '..kkkkkmmmmmk...', '...kdk.kkmmmkw..', '...kdk...kmmk.w.', '...kddk...kkk...', '....kkk.........'],
        door: ['..kkkkkkkkkkk...', '..kbbbbbbbbbk...', '..kbhhkbkhhbk...', '..kbhlkbkhlbk...', '..kbkkkbkkkbk...', '..kbbbbbbbbbk...', '..kbnnnbnnnbk...', '..kbnnnbnnnbk...', '..kbbbbbbblbk...', '..kbnnnbnnnbk...', '..kbnnnbnnnbk...', '..kbnnnbnnnbk...', '..kbbbbbbbbbk...', '..kkkkkkkkkkk...'],
        snow: ['.......w.......', '.....w.w.w.....', '......www......', '..ww...w...ww..', '..wl...l...lw..', '.....l.l.l.....', '.w....lll....w.', 'wwwwlllhlllwwww', '.w....lll....w.', '.....l.l.l.....', '..wl...l...lw..', '..ww...w...ww..', '......www......', '.....w.w.w.....', '.......w.......'],
        shield: ['.......kk.......', '.....kkllkk.....', '.kkkkllllmmkkkk.', '.klllkkkkkkmmmk.', '.klkkkkkwkkkkmk.', '.klkkkkkwkkkkmk.', '.klkkkwkwwkkkmk.', '.klwwwwwkwwwwmk.', '.klkkkkkkwkkkmk.', '..klkkkkkwkkmk..', '..klkkkkkkkkmk..', '...klkkkkkkmk...', '....kllkkmmk....', '.....kklmkk.....', '.......kk.......'],
        block: ['.kkkkkkkkkkkkkk.', '.khhhhhhhhhhhhk.', '.khlllllllllmdk.', '.khllhllllllmdk.', '.kllhllllmllmdk.', '.khllllllllmmdk.', '.khlllmlllllmdk.', '.khlllllhlllmdk.', '.klllllhllllmdk.', '.khlmllllllmmdk.', '.khlllllllmlmdk.', '.kmmmmmmmmmmmdk.', '.kddddddddddddk.', '.kkkkkkkkkkkkkk.']
    };

    function mix(a, b, t) {
        var o = '#';
        for (var i = 1; i < 7; i += 2) {
            var x = parseInt(a.substr(i, 2), 16), y = parseInt(b.substr(i, 2), 16);
            o += ('0' + Math.round(x + (y - x) * t).toString(16)).slice(-2);
        }
        return o;
    }
    function rng(str) {
        var s = 7;
        for (var i = 0; i < str.length; i++) s = (s * 31 + str.charCodeAt(i)) >>> 0;
        return function () { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
    }
    function lines(name) {
        var words = name.replace(/([a-z])([A-Z])/g, '$1$2').toUpperCase().split(/\s+/).filter(Boolean);
        if (words.length < 2) return words;
        var best = null;
        for (var i = 1; i < words.length; i++) {
            var a = words.slice(0, i).join(' '), b = words.slice(i).join(' ');
            if (!best || Math.max(a.length, b.length) < Math.max(best[0].length, best[1].length)) best = [a, b];
        }
        return best;
    }

    var W = 128, H = 72;

    window.pluginCover = function (p) {
        var c = /^#[0-9a-f]{6}$/i.test(p.color || '') ? p.color : '#4169e1';
        var px = [], r = rng(p.name || '?');
        function set(x, y, v) { if (x >= 0 && y >= 0 && x < W && y < H) px[y * W + x] = v; }
        function box(x, y, w, h, v) { for (var j = 0; j < h; j++) for (var i = 0; i < w; i++) set(x + i, y + j, v); }

        /* night sky, hills, pines, ground, all tinted with the plugin's colour */
        for (var y = 0; y < H; y++) box(0, y, W, 1, mix('#0b0e18', c, 0.05 + 0.055 * Math.floor(y / 14)));
        for (var i = 0; i < 40; i++) set(Math.floor(r() * W), Math.floor(r() * 40), mix('#8c97b8', c, 0.2));
        var ph = r() * 9;
        for (var x = 0; x < W; x++) box(x, Math.round(42 + 5 * Math.sin(x / 15 + ph) + 2 * Math.sin(x / 6)), 1, H, mix('#0e1220', c, 0.17));
        for (var t = -2; t < W; t += 9) {
            var tx = t + Math.floor(r() * 5), th = 12 + Math.floor(r() * 3) * 4;
            for (var k = 0; k < th; k++) { var half = (k % 4) + (k >> 2); box(tx - half, 64 - th + k, half * 2 + 1, 1, mix('#0a0d16', c, 0.1)); }
        }
        box(0, 64, W, 8, mix('#0a0c12', c, 0.22));
        for (var g = 0; g < W; g += 8) box(g, 63 + ((g >> 3) % 2), 8, 1, mix('#1a1f2c', c, 0.55));

        var ls = lines(p.name || ''), longest = Math.max.apply(null, ls.map(function (l) { return l.length; }).concat(1));
        var s = Math.max(1, Math.min(ls.length > 1 ? 2 : 3, Math.floor(118 / (longest * 6 - 1))));
        var textH = ls.length * (7 * s + 4) - 4;
        var icon = ICONS[p.icon] || ICONS.block, iw = icon[0].length;
        var top = Math.round((H - (icon.length * 2 + 5 + textH)) / 2);

        function sprite(ox, oy, col) {
            var pal = { k: '#0d0e14', m: col, h: mix(col, '#ffffff', 0.65), l: mix(col, '#ffffff', 0.25), d: mix(col, '#0d0e14', 0.4), w: '#f4f6fc', b: '#a8703c', n: '#6e4524' };
            icon.forEach(function (row, j) { for (var i = 0; i < row.length; i++) if (pal[row[i]]) box(ox + i * 2, oy + j * 2, 2, 2, pal[row[i]]); });
        }
        var mid = Math.round(W / 2 - iw);
        if (p.icon === 'axe') { sprite(mid - 36, top + 2, '#7fb546'); sprite(mid + 40, top + 2, '#e8604c'); sprite(mid + 2, top - 1, '#5ad0ee'); }
        else {
            if (p.icon === 'snow') for (i = 0; i < 46; i++) set(Math.floor(r() * W), Math.floor(r() * 64), '#e8eefc');
            sprite(mid, top, c);
        }

        /* block letters: outline, depth, then the face */
        var on = [];
        ls.forEach(function (l, n) {
            var x0 = Math.round((W - (l.length * 6 - 1) * s) / 2), y0 = top + icon.length * 2 + 5 + n * (7 * s + 4);
            l.split('').forEach(function (ch, ci) {
                var f = FONT[ch]; if (!f) return;
                for (var j = 0; j < 7; j++) {
                    var bits = parseInt(f.substr(j * 2, 2), 16);
                    for (var i = 0; i < 5; i++) if (bits & (16 >> i)) on.push([x0 + (ci * 6 + i) * s, y0 + j * s, j]);
                }
            });
        });
        var depth = s > 1 ? 2 : 1;
        on.forEach(function (o) { box(o[0] - 1, o[1] - 1, s + 2, s + 2 + depth, '#0d0e14'); });
        on.forEach(function (o) { box(o[0], o[1], s, s + depth, mix(c, '#0d0e14', 0.35)); });
        on.forEach(function (o) { box(o[0], o[1], s, s, o[2] < 3 ? '#ffffff' : mix('#ffffff', c, 0.28)); });

        var out = '';
        for (y = 0; y < H; y++) for (x = 0; x < W;) {
            var v = px[y * W + x], n = 1;
            while (x + n < W && px[y * W + x + n] === v) n++;
            out += '<path fill="' + v + '" d="M' + x + ' ' + y + 'h' + n + 'v1h-' + n + 'z"/>';
            x += n;
        }
        return 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="720" viewBox="0 0 128 72" shape-rendering="crispEdges">' + out + '</svg>');
    };
    window.pluginCover.icons = Object.keys(ICONS);
})();
