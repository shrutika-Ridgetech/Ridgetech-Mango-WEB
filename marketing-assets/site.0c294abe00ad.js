const track = document.getElementById("carousel-track");
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
const GRID_GRADIENT = 'radial-gradient(52% 72% at 10% 18%, hsl(210 50% 92%) 0%, transparent 60%),' +
    'radial-gradient(46% 66% at 50% 8%, hsl(222 44% 93%) 0%, transparent 60%),' +
    'radial-gradient(56% 76% at 90% 26%, hsl(200 48% 91%) 0%, transparent 60%),' +
    'radial-gradient(52% 72% at 24% 88%, hsl(216 46% 91%) 0%, transparent 60%),' +
    'radial-gradient(56% 76% at 80% 92%, hsl(206 46% 90%) 0%, transparent 60%),' +
    'linear-gradient(130deg, hsl(212 40% 94%), hsl(220 42% 89%))';
function tileGradient(grid) {
    if (!grid)
        return;
    const gw = grid.offsetWidth, gh = grid.offsetHeight;
    for (const card of grid.children) {
        card.style.backgroundImage = GRID_GRADIENT;
        card.style.backgroundRepeat = 'no-repeat';
        card.style.backgroundSize = gw + 'px ' + gh + 'px';
        card.style.backgroundPosition = (-card.offsetLeft) + 'px ' + (-card.offsetTop) + 'px';
    }
}
function retileGrids() {
    tileGradient(document.getElementById('solutions-grid'));
    tileGradient(document.getElementById('industry-grid'));
    tileGradient(document.querySelector('.hero-stats'));
}
retileGrids();
window.addEventListener('load', retileGrids);
let __retileT;
window.addEventListener('resize', () => { clearTimeout(__retileT); __retileT = setTimeout(retileGrids, 120); }, { passive: true });
const observer = new IntersectionObserver(entries => {
    entries.forEach(e => { if (e.isIntersecting) {
        e.target.classList.add('visible');
        observer.unobserve(e.target);
    } });
}, { threshold: 0.12 });
document.querySelectorAll('.fade-in').forEach(el => {
    if (!reducedMotion && el.getBoundingClientRect().top >= innerHeight)
        el.classList.add('pending-reveal');
    observer.observe(el);
});
(function () {
    const wrap = document.querySelector('.carousel-wrap');
    if (!wrap || !track.getAnimations || reducedMotion)
        return;
    let speed = 1, targetSpeed = 1, frame = 0;
    function tick() {
        speed += (targetSpeed - speed) * 0.05;
        if (Math.abs(targetSpeed - speed) < 0.001)
            speed = targetSpeed;
        const anim = track.getAnimations()[0];
        if (anim)
            anim.playbackRate = speed;
        frame = speed === targetSpeed ? 0 : requestAnimationFrame(tick);
    }
    function change(value) { targetSpeed = value; if (!frame)
        frame = requestAnimationFrame(tick); }
    wrap.addEventListener('mouseenter', () => change(0));
    wrap.addEventListener('mouseleave', () => change(1));
})();
(function () {
    const nums = Array.from(document.querySelectorAll('.hero-stat-num[data-count]'));
    if (!nums.length || reducedMotion)
        return;
    const easeOutQuart = p => 1 - Math.pow(1 - p, 4);
    function countUp(el, target, suffix, duration) {
        return new Promise(resolve => {
            const start = performance.now();
            (function frame(now) {
                const p = Math.min((now - start) / duration, 1);
                el.textContent = Math.round(easeOutQuart(p) * target) + suffix;
                if (p < 1)
                    requestAnimationFrame(frame);
                else {
                    el.textContent = target + suffix;
                    resolve();
                }
            })(start);
        });
    }
    async function runSequence() {
        for (const el of nums) {
            await countUp(el, +el.dataset.count, el.dataset.suffix || '', 1500);
        }
    }
    const statsEl = document.querySelector('.hero-stats');
    const statObs = new IntersectionObserver((entries, obs) => {
        entries.forEach(e => { if (e.isIntersecting) {
            runSequence();
            obs.disconnect();
        } });
    }, { threshold: 0.3 });
    statObs.observe(statsEl);
})();
(function () {
    const root = document.getElementById('hero-constellation');
    if (!root)
        return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const svg = root.querySelector('.hcon-links');
    const linesG = root.querySelector('.hcon-lines');
    const dotsG = root.querySelector('.hcon-dots');
    const NS = 'http://www.w3.org/2000/svg';
    const nodes = Array.from(root.querySelectorAll('.hcon-node')).map(el => ({
        el, r: +el.dataset.r || 24, x: 0, y: 0, vx: 0, vy: 0, active: true
    }));
    const N = nodes.length;
    const pairs = [];
    for (let i = 0; i < N; i++)
        for (let j = i + 1; j < N; j++)
            pairs.push([i, j]);
    const lineEls = pairs.map(() => linesG.appendChild(document.createElementNS(NS, 'line')));
    const dotEls = pairs.map(() => {
        const c = document.createElementNS(NS, 'circle');
        c.setAttribute('r', 2.4);
        return dotsG.appendChild(c);
    });
    let W = 0, H = 0, LINK = 180;
    const mobile = () => window.innerWidth <= 760;
    function init() {
        W = root.clientWidth;
        H = root.clientHeight;
        svg.setAttribute('width', W);
        svg.setAttribute('height', H);
        LINK = Math.min(W, H) * 0.55;
        const mob = mobile();
        nodes.forEach((n, i) => {
            n.active = mob ? i < 5 : true;
            n.el.style.display = n.active ? 'flex' : 'none';
            const d = n.r * 2;
            n.el.style.width = d + 'px';
            n.el.style.height = d + 'px';
            n.x = 2 * n.r + Math.random() * Math.max(1, W - 4 * n.r);
            n.y = 2 * n.r + Math.random() * Math.max(1, H - 4 * n.r);
            const sp = 13 + Math.random() * 9;
            const a = Math.random() * Math.PI * 2;
            n.vx = Math.cos(a) * sp;
            n.vy = Math.sin(a) * sp;
        });
    }
    function remeasure() {
        W = root.clientWidth;
        H = root.clientHeight;
        svg.setAttribute('width', W);
        svg.setAttribute('height', H);
        LINK = Math.min(W, H) * 0.55;
        const mob = mobile();
        nodes.forEach((n, i) => {
            const was = n.active;
            n.active = mob ? i < 5 : true;
            n.el.style.display = n.active ? 'flex' : 'none';
            if (n.active && !was) {
                n.x = 2 * n.r + Math.random() * Math.max(1, W - 4 * n.r);
                n.y = 2 * n.r + Math.random() * Math.max(1, H - 4 * n.r);
            }
            n.x = Math.max(2 * n.r, Math.min(W - 2 * n.r, n.x));
            n.y = Math.max(2 * n.r, Math.min(H - 2 * n.r, n.y));
        });
    }
    function step(dt) {
        const act = nodes.filter(n => n.active);
        for (const n of act) {
            n.x += n.vx * dt;
            n.y += n.vy * dt;
            const lo = 2 * n.r, hiX = W - 2 * n.r, hiY = H - 2 * n.r;
            if (n.x < lo) {
                n.x = lo;
                n.vx = Math.abs(n.vx);
            }
            else if (n.x > hiX) {
                n.x = hiX;
                n.vx = -Math.abs(n.vx);
            }
            if (n.y < lo) {
                n.y = lo;
                n.vy = Math.abs(n.vy);
            }
            else if (n.y > hiY) {
                n.y = hiY;
                n.vy = -Math.abs(n.vy);
            }
        }
        for (let a = 0; a < act.length; a++)
            for (let b = a + 1; b < act.length; b++) {
                const p = act[a], q = act[b];
                const dx = q.x - p.x, dy = q.y - p.y, dist = Math.hypot(dx, dy) || 0.001, min = p.r + q.r;
                if (dist < min) {
                    const nx = dx / dist, ny = dy / dist, ov = (min - dist) / 2;
                    p.x -= nx * ov;
                    p.y -= ny * ov;
                    q.x += nx * ov;
                    q.y += ny * ov;
                    const pvn = p.vx * nx + p.vy * ny, qvn = q.vx * nx + q.vy * ny;
                    p.vx += (qvn - pvn) * nx;
                    p.vy += (qvn - pvn) * ny;
                    q.vx += (pvn - qvn) * nx;
                    q.vy += (pvn - qvn) * ny;
                }
            }
        for (const n of act) {
            n.el.style.transform = 'translate(' + (n.x - n.r).toFixed(1) + 'px,' + (n.y - n.r).toFixed(1) + 'px)';
        }
    }
    function links(t) {
        for (let k = 0; k < pairs.length; k++) {
            const [i, j] = pairs[k], p = nodes[i], q = nodes[j], le = lineEls[k], de = dotEls[k];
            if (!p.active || !q.active) {
                le.style.opacity = 0;
                de.style.opacity = 0;
                continue;
            }
            const dx = q.x - p.x, dy = q.y - p.y, dist = Math.hypot(dx, dy);
            if (dist < LINK) {
                const o = 1 - dist / LINK;
                le.setAttribute('x1', p.x.toFixed(1));
                le.setAttribute('y1', p.y.toFixed(1));
                le.setAttribute('x2', q.x.toFixed(1));
                le.setAttribute('y2', q.y.toFixed(1));
                le.style.opacity = (0.55 * o).toFixed(2);
                let f = (t * 0.16 + k * 0.137) % 1;
                if ((i + j) % 2)
                    f = 1 - f;
                de.setAttribute('cx', (p.x + dx * f).toFixed(1));
                de.setAttribute('cy', (p.y + dy * f).toFixed(1));
                de.style.opacity = (0.85 * o).toFixed(2);
            }
            else {
                le.style.opacity = 0;
                de.style.opacity = 0;
            }
        }
    }
    init();
    if (reduce) {
        const renderStatic = () => { remeasure(); step(0); links(0); };
        renderStatic();
        window.addEventListener('resize', renderStatic, { passive: true });
        return;
    }
    let last = 0, running = false, frameId = 0;
    function loop(ts) {
        if (!running)
            return;
        const t = ts * 0.001;
        const dt = last ? Math.min(0.05, t - last) : 0.016;
        last = t;
        step(dt);
        links(t);
        frameId = requestAnimationFrame(loop);
    }
    const io = new IntersectionObserver(es => es.forEach(e => {
        if (e.isIntersecting && !running) {
            running = true;
            last = 0;
            frameId = requestAnimationFrame(loop);
        }
        else if (!e.isIntersecting) {
            running = false;
            cancelAnimationFrame(frameId);
        }
    }), { threshold: 0 });
    io.observe(root);
    let rt;
    window.addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(remeasure, 150); }, { passive: true });
})();
(function () {
    const canvas = document.getElementById('cta-mesh-canvas');
    if (!canvas)
        return;
    const ctx = canvas.getContext('2d');
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const COLS = 24, ROWS = 15;
    let W = 0, H = 0, DPR = 1;
    function resize() {
        DPR = Math.min(window.devicePixelRatio || 1, 2);
        W = canvas.clientWidth;
        H = canvas.clientHeight;
        if (!W || !H)
            return;
        canvas.width = Math.round(W * DPR);
        canvas.height = Math.round(H * DPR);
        ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    }
    const ridged = a => 1 - Math.abs(Math.sin(a));
    const PEAK = 84;
    function terrain(u, v, t) {
        const drag = t * 0.13;
        const tx = u * 4.6 - drag;
        const ty = v * 3.0;
        let h = ridged(tx * 1.8 + ty * 0.5)
            + ridged(tx * 3.0 - ty * 0.9 + 1.6) * 0.55
            + ridged(tx * 1.1 + ty * 1.4 + 3.4) * 0.7;
        return Math.pow(Math.max(0, h) / 2.25, 1.9);
    }
    function pt(i, j, t) {
        const u = i / (COLS - 1), v = j / (ROWS - 1);
        const depth = v;
        const sc = 1 - depth * 0.5;
        const h = terrain(u, v, t);
        const x = W * 0.5 + (u - 0.5) * W * 0.96 * sc;
        const y = H * 0.86 - depth * H * 0.6 - h * PEAK * (0.6 + 0.5 * (1 - depth));
        return [x, y, Math.min(1, h * 1.35)];
    }
    function draw(t) {
        if (!W || !H) {
            resize();
            if (!W || !H)
                return;
        }
        ctx.clearRect(0, 0, W, H);
        const G = [];
        for (let j = 0; j < ROWS; j++) {
            G[j] = [];
            for (let i = 0; i < COLS; i++)
                G[j][i] = pt(i, j, t);
        }
        ctx.lineWidth = 1;
        ctx.strokeStyle = 'rgba(150,175,235,0.11)';
        ctx.beginPath();
        for (let j = 0; j < ROWS; j++) {
            for (let i = 0; i < COLS; i++) {
                const p = G[j][i];
                if (i < COLS - 1) {
                    const q = G[j][i + 1];
                    ctx.moveTo(p[0], p[1]);
                    ctx.lineTo(q[0], q[1]);
                }
                if (j < ROWS - 1) {
                    const q = G[j + 1][i];
                    ctx.moveTo(p[0], p[1]);
                    ctx.lineTo(q[0], q[1]);
                }
            }
        }
        ctx.stroke();
        for (let j = 0; j < ROWS; j++) {
            for (let i = 0; i < COLS; i++) {
                const p = G[j][i], e = p[2];
                ctx.fillStyle = 'rgba(195,212,255,' + (0.16 + e * 0.55).toFixed(3) + ')';
                ctx.beginPath();
                ctx.arc(p[0], p[1], 1.1 + e * 1.7, 0, 6.2832);
                ctx.fill();
            }
        }
    }
    let running = false, frameId = 0;
    function loop(ts) { if (!running)
        return; draw(ts * 0.001); frameId = requestAnimationFrame(loop); }
    window.addEventListener('resize', resize, { passive: true });
    resize();
    if (reduce) {
        draw(0);
        return;
    }
    const io = new IntersectionObserver(es => es.forEach(e => {
        if (e.isIntersecting && !running) {
            running = true;
            frameId = requestAnimationFrame(loop);
        }
        else if (!e.isIntersecting) {
            running = false;
            cancelAnimationFrame(frameId);
        }
    }), { threshold: 0 });
    io.observe(canvas);
})();
(function () {
    const canvas = document.getElementById('topo-canvas');
    if (!canvas)
        return;
    const ctx = canvas.getContext('2d');
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let W = 0, H = 0, DPR = 1;
    const mouse = { x: 0, y: 0 };
    const target = { x: 0, y: 0 };
    let hasMouse = false;
    function hash(x, y) {
        let h = (x * 374761393) ^ (y * 668265263);
        h = Math.imul(h ^ (h >>> 13), 1274126177);
        return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
    }
    const ease = t => t * t * (3 - 2 * t);
    function valueNoise(x, y) {
        const xi = Math.floor(x), yi = Math.floor(y);
        const xf = x - xi, yf = y - yi;
        const u = ease(xf), v = ease(yf);
        const tl = hash(xi, yi), tr = hash(xi + 1, yi);
        const bl = hash(xi, yi + 1), br = hash(xi + 1, yi + 1);
        const top = tl + (tr - tl) * u;
        const bot = bl + (br - bl) * u;
        return top + (bot - top) * v;
    }
    function fbm(x, y) {
        return valueNoise(x, y) * 0.6
            + valueNoise(x * 2.1 + 11.3, y * 2.1 - 4.7) * 0.3
            + valueNoise(x * 4.7 - 7.1, y * 4.7 + 9.9) * 0.1;
    }
    const SCALE_X = 0.0028;
    const SCALE_Y = 0.006;
    const AMP = 210;
    const WARP_AMP = 30;
    const SPACING = 14;
    const STEP_X = 9;
    const BASE_ALPHA = 0.13;
    const PAGE_FADE = 1.4;
    const PAGE_FLOOR = 0.18;
    let peakR = 360;
    function heightAt(px, py, t) {
        let h = fbm(px * SCALE_X + t * 0.6, py * SCALE_Y - t * 0.25);
        h = h * h * (3 - 2 * h);
        const dx = px - mouse.x, dy = py - mouse.y;
        const d2 = dx * dx + dy * dy;
        h += Math.exp(-d2 / (2 * peakR * peakR)) * 0.4;
        return h;
    }
    function warpAt(px, py, t) {
        return fbm(px * 0.0009 + 50, py * 0.006 - t * 0.4) - 0.5;
    }
    const NAV_FADE = 120;
    function addSmoothPath(path, pts) {
        if (pts.length < 2)
            return;
        path.moveTo(pts[0][0], pts[0][1]);
        for (let i = 1; i < pts.length - 1; i++) {
            const mx = (pts[i][0] + pts[i + 1][0]) / 2;
            const my = (pts[i][1] + pts[i + 1][1]) / 2;
            path.quadraticCurveTo(pts[i][0], pts[i][1], mx, my);
        }
        const n = pts.length - 1;
        path.lineTo(pts[n][0], pts[n][1]);
    }
    function resize() {
        DPR = Math.min(window.devicePixelRatio || 1, 2);
        W = window.innerWidth;
        H = window.innerHeight;
        canvas.width = Math.round(W * DPR);
        canvas.height = Math.round(H * DPR);
        canvas.style.width = W + 'px';
        canvas.style.height = H + 'px';
        ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
        peakR = Math.min(W, H) * 0.42;
        if (!hasMouse) {
            target.x = mouse.x = W / 2;
            target.y = mouse.y = H / 2;
        }
    }
    function draw(t) {
        ctx.clearRect(0, 0, W, H);
        ctx.lineWidth = 0.85;
        ctx.lineJoin = 'round';
        ctx.lineCap = 'round';
        const scrollY = window.pageYOffset || document.documentElement.scrollTop || 0;
        const pageFade = Math.max(PAGE_FLOOR, 1 - scrollY / (H * PAGE_FADE));
        ctx.strokeStyle = `rgba(10,10,10,${BASE_ALPHA * pageFade})`;
        for (let baseY = -SPACING * 2; baseY <= H + SPACING * 2; baseY += SPACING) {
            const pts = [];
            for (let x = -STEP_X; x <= W + STEP_X; x += STEP_X) {
                const y = baseY - AMP * heightAt(x, baseY, t) + WARP_AMP * warpAt(x, baseY, t);
                pts.push([x, y]);
            }
            const strand = new Path2D();
            addSmoothPath(strand, pts);
            ctx.stroke(strand);
        }
        const fade = ctx.createLinearGradient(0, 0, 0, NAV_FADE);
        fade.addColorStop(0, 'rgba(0,0,0,1)');
        fade.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.globalCompositeOperation = 'destination-out';
        ctx.fillStyle = fade;
        ctx.fillRect(0, 0, W, NAV_FADE);
        ctx.globalCompositeOperation = 'source-over';
    }
    window.addEventListener('resize', resize);
    window.addEventListener('pointermove', e => {
        target.x = e.clientX;
        target.y = e.clientY;
        hasMouse = true;
    }, { passive: true });
    resize();
    if (reduceMotion || window.innerWidth <= 768) {
        draw(0);
        let pending = false;
        const redraw = () => { pending = false; draw(0); };
        window.addEventListener('scroll', () => {
            if (!pending) {
                pending = true;
                requestAnimationFrame(redraw);
            }
        }, { passive: true });
        window.addEventListener('resize', () => draw(0), { passive: true });
    }
    else {
        const DRIFT = 0.00004;
        function loop(ts) {
            if (window.scrollY > window.innerHeight || document.hidden) {
                terrainFrame = 0;
                return;
            }
            mouse.x += (target.x - mouse.x) * 0.025;
            mouse.y += (target.y - mouse.y) * 0.025;
            draw(ts * DRIFT);
            terrainFrame = requestAnimationFrame(loop);
        }
        let terrainFrame = requestAnimationFrame(loop);
        const resume = () => { if (!terrainFrame && !document.hidden && window.scrollY <= window.innerHeight)
            terrainFrame = requestAnimationFrame(loop); };
        window.addEventListener("scroll", resume, { passive: true });
        document.addEventListener("visibilitychange", resume);
    }
})();
