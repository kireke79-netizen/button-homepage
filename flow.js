/* BUTTON 홈페이지 배경: 글줄이 느린 물살처럼 흐르다가 고요한 면(웨이퍼)에 닿으면 느려지며 칸에 가라앉는다.
   canvas 2D, 외부 라이브러리 없음. 배경 글자는 홈페이지 문구와 반도체 문구만 쓴다.
   움직임 원칙: 멈췄다 가는 동작 없음, 모든 값은 시간에 대해 연속, 글줄의 위치는 원의 위치와 무관. */
(function () {
  /* P = 홍보 문구, S = 반도체 문구 */
  var HEAD = [
    ['P', '당신의 브랜드가 문을 여는 순간, push the BUTTON.'],
    ['P', '브랜드가 처음 알려지는 순간부터 위기를 넘기는 순간까지.'],
    ['P', 'BUTTON is a branding PR agency for artists, companies and creative works.'],
    ['P', '아티스트, 컴퍼니, 작품을 위한 브랜딩 PR']
  ];
  var BODY = [
    ['S', '한국과 중국에서 반도체 부품을 수급합니다.'],
    ['P', '버튼은 아티스트, 컴퍼니, 작품을 위한 브랜딩 PR 에이전시입니다.'],
    ['S', '부품 번호가 정확히 맞는 것만 찾습니다.'],
    ['P', '브랜드 진단과 컨셉 설계에서 시작해 언론 홍보, 콘텐츠 제작, 위기 관리까지 한 팀이 처음부터 끝까지 맡습니다.'],
    ['S', '사양 확인, 공급처 확인, 견적과 납기 비교, 발주와 납품.'],
    ['S', 'SEMICONDUCTOR PARTS SOURCING, KOREA AND CHINA.'],
    ['P', '在你的品牌开启大门的那一刻，为艺人、企业与作品提供品牌公关。'],
    ['S', '비슷한 모델로 임의로 바꾸지 않습니다.'],
    ['S', '半导体零部件，韩国与中国。']
  ];
  var PAPER = '#E4E2DC', WAFER = '#EDF1F2';
  var INK = 'rgb(22,22,22)', BLUE = 'rgb(15,53,87)', LIT = 'rgb(24,92,138)', LINE = '15,53,87';
  var FLOW_FAMILY = '"Button Batang","Noto Serif KR","SimSun","Songti SC",serif';
  var GRID_FAMILY = '"Button Sans","Noto Sans KR","Microsoft YaHei","PingFang SC",sans-serif';
  var BLOCKS = [6, 5, 8, 6, 7, 5];            /* 제목 줄 아래 본문 줄 수 */
  var OMEGA = 5.3;                            /* 선택 전환(3중 임계 감쇠). 약 1.6초에 가라앉는다 */

  function smooth(a, b, x) { var t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); }

  window.ButtonFlow = function (canvas, opts) {
    opts = opts || {};
    /* 영문·중문 첫 화면은 그 언어 문구만 흐른다 */
    var HEADS = opts.head ? opts.head.map(function (s) { return ['P', s]; }) : HEAD, BODIES = opts.body ? opts.body.map(function (s) { return typeof s === 'string' ? ['P', s] : s; }) : BODY;
    var GRID = opts.grid || GRID_FAMILY;
    var FLOW = opts.family || FLOW_FAMILY;
    var ctx = canvas.getContext('2d');
    var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var RATE = opts.rate || 1;
    var FACE = opts.base || WAFER, DIM = opts.dim || 1;
    var W = 0, H = 0, dpr = 1, cell = 24, fsB = 16, fsH = 27, gfs = 15, cols = 0, rows = 0, gx0 = 0, gy0 = 0;
    var corH = null, corB = null, corP = null, rowType = [], rowOff = [], rowMul = [], g0 = null;
    var sel = 0, vel = 0, acc = 0, target = 0, clock = 20, age = 0, last = 0;
    var raf = 0, running = false, clearRects = [], patch = null;
    var atB = null, atH = null, atS = null, atL = null;
    var V0 = 340, VG = 75, LAM = 40, AMP = 4.2;

    /* ---- 글자 조각(아틀라스): 소수점 위치에서도 매끄럽게 움직이고, 농도·크기·글꼴 교차를 연속 값으로 다룬다 ---- */
    var CHARS = (function () {
      var seen = {}, out = [];
      HEADS.concat(BODIES).forEach(function (s) { for (var i = 0; i < s[1].length; i++) { var c = s[1][i]; if (c !== ' ' && !seen[c]) { seen[c] = 1; out.push(c); } } });
      return out;
    })();
    function atlas(font, size, color) {
      var AS = (dpr >= 2 ? 1.5 : 2) * dpr, box = Math.ceil(size * 1.5), per = 24;
      var cv = document.createElement('canvas');
      cv.width = Math.ceil(per * box * AS); cv.height = Math.ceil(Math.ceil(CHARS.length / per) * box * AS);
      var c = cv.getContext('2d'); c.scale(AS, AS); c.font = font; c.fillStyle = color; c.textAlign = 'center'; c.textBaseline = 'middle';
      var map = {};
      CHARS.forEach(function (ch, i) {
        var x = (i % per) * box, y = Math.floor(i / per) * box;
        c.fillText(ch, x + box / 2, y + box / 2 + size * 0.05);
        map[ch] = [x * AS, y * AS];
      });
      return { cv: cv, map: map, box: box, bs: box * AS };
    }
    var ident = false;
    function spr(at, ch, x, y, sc, al, rot) {
      var m = at.map[ch]; if (!m || al <= 0.004) return;
      var b = at.box * sc;
      ctx.globalAlpha = al > 1 ? 1 : al;
      if (rot) {
        var c = Math.cos(rot) * dpr, s = Math.sin(rot) * dpr;
        ctx.setTransform(c, s, -s, c, x * dpr, y * dpr); ident = false;
        ctx.drawImage(at.cv, m[0], m[1], at.bs, at.bs, -b / 2, -b / 2, b, b);
      } else {
        if (!ident) { ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ident = true; }
        ctx.drawImage(at.cv, m[0], m[1], at.bs, at.bs, x - b / 2, y - b / 2, b, b);
      }
    }

    function corpus(list, font, size) {
      var c = [], cat = [], i, j, s;
      for (i = 0; i < list.length; i++) {
        s = list[i][1] + '   ';
        for (j = 0; j < s.length; j++) { c.push(s[j]); cat.push(list[i][0] === 'S' ? 1 : 0); }
      }
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.font = font;
      var K = c.length, A = new Float32Array(K), w = new Float32Array(K), x = 0;
      for (i = 0; i < K; i++) { w[i] = c[i] === ' ' ? size * 0.30 : ctx.measureText(c[i]).width; A[i] = x; x += w[i]; }
      return { c: c, cat: cat, K: K, A: A, w: w, tot: x };
    }
    /* 흐름 좌표 a 이상에서 시작하는 첫 글자 번호 */
    function firstK(cor, a) {
      var n = Math.floor(a / cor.tot), r = a - n * cor.tot, lo = 0, hi = cor.K - 1;
      while (lo < hi) { var md = (lo + hi) >> 1; if (cor.A[md] + cor.w[md] < r) lo = md + 1; else hi = md; }
      return n * cor.K + lo;
    }

    function resize() {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = canvas.clientWidth; H = canvas.clientHeight;
      if (!W || !H) return;
      canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
      var small = W <= 760;
      cell = small ? 26 : 24; fsB = small ? 15 : 16; fsH = small ? 22 : 27; gfs = small ? 16 : 15;
      V0 = (small ? 260 : 340) * (opts.flowRate || 1); VG = (small ? 60 : 75) * RATE; LAM = small ? 30 : 40; AMP = small ? 3 : 4.2;
      cols = Math.ceil(W / cell) + 2; rows = Math.ceil(H / cell) + 1;
      gx0 = -cell; gy0 = 0;
      corH = corpus(HEADS, 'bold ' + fsH + 'px ' + FLOW, fsH);
      corB = corpus(opts.flowOnly ? BODIES.filter(function (b) { return b[0] === 'P'; }) : BODIES, fsB + 'px ' + FLOW, fsB);
      corP = opts.prLines ? corpus(BODIES.filter(function (b) { return b[0] === 'P'; }), fsB + 'px ' + FLOW, fsB) : corB;
      atB = atlas(fsB + 'px ' + FLOW, fsB, INK);
      atH = atlas('bold ' + fsH + 'px ' + FLOW, fsH, INK);
      atS = atlas(gfs + 'px ' + GRID, gfs, BLUE);
      atL = atlas(gfs + 'px ' + GRID, gfs, LIT);
      g0 = opts.layout(W, H);
      readClear();
      /* 지면 짜임: 빈 줄, 제목 줄, 본문 여러 줄이 되풀이된다 */
      rowType = []; rowOff = []; rowMul = [];
      var r, b = 0, n;
      rowType.push(2, 2);
      while (rowType.length < rows + 2) { rowType.push(0, 1); n = BLOCKS[b++ % BLOCKS.length]; while (n--) rowType.push(2); }
      /* 선택 글과 같은 높이에는 큰 제목 줄을 두지 않는다 */
      var cbT = canvas.getBoundingClientRect();
      clearRects.concat((opts.thin || []).map(function (el) { var b = el.getBoundingClientRect(); return { y0: b.top - cbT.top, y1: b.bottom - cbT.top }; })).forEach(function (c) {
        if (c.img) return;
        for (var q = 0; q < rowType.length; q++) { var yq = gy0 + q * cell + cell / 2; if (rowType[q] === 1 && yq > c.y0 - 20 && yq < c.y1 + 20) rowType[q] = 2; }
      });
      for (r = 0; r < rowType.length; r++) {
        rowOff.push((r * 211.7 + 37) % 900);
        /* 줄마다 물살 빠르기가 조금 다르다. 이웃한 줄은 비슷하고 먼 줄은 다르다 */
        rowMul.push(1 + 0.16 * Math.sin(0.29 * r + 0.6) + 0.08 * Math.sin(0.13 * r + 2));
      }
      draw();
    }
    function readClear() {
      clearRects = [];
      var cb = canvas.getBoundingClientRect();
      (opts.clear || []).forEach(function (el) {
        if (!el) return; var b;
        if (el.tagName === 'IMG' || !document.createRange || getComputedStyle(el).display !== 'block') b = el.getBoundingClientRect();
        else { var rg = document.createRange(); rg.selectNodeContents(el); b = rg.getBoundingClientRect(); }
        if (!b.width) return;
        clearRects.push({ lo: (opts.faint || []).indexOf(el) >= 0 ? 0.13 : 0, img: el.tagName === 'IMG', x0: b.left - cb.left, y0: b.top - cb.top, x1: b.right - cb.left, y1: b.bottom - cb.top });
      });
      /* 글 둘레의 칸 선을 서서히 지우는 부드러운 덮개(한 번만 만든다) */
      patch = document.createElement('canvas');
      var ps = 0.5; patch.width = Math.ceil(W * ps); patch.height = Math.ceil(H * ps);
      var p = patch.getContext('2d'); p.scale(ps, ps);
      p.shadowColor = FACE; p.shadowBlur = 26 * ps; p.shadowOffsetX = 20000 * ps; p.fillStyle = FACE;
      for (var pass = 0; pass < 3; pass++) clearRects.forEach(function (c) {
        p.fillRect(c.x0 - 14 - 20000, c.y0 - 7, c.x1 - c.x0 + 28, c.y1 - c.y0 + 14);
      });
    }
    function softOpen(x, y, f) {
      var a = 1;
      for (var i = 0; i < clearRects.length; i++) {
        var c = clearRects[i];
        var dx = Math.max(c.x0 - 20 - x, 0, x - c.x1 - 20), dy = Math.max(c.y0 - 8 - y, 0, y - c.y1 - 8);
        if (dx > f || dy > f) continue;
        a = Math.min(a, c.lo + (1 - c.lo) * smooth(0, c.lo ? f * 0.6 : f, Math.sqrt(dx * dx + dy * dy)));   /* lo: 완전히 비우지 않고 옅게 남긴다 */
      }
      return a;
    }

    /* 물살의 장: 높낮이와 줄별 이동 거리. 모두 느리고 연속 */
    function eta(x, row, t) {
      return AMP * (0.62 * Math.sin(x * 0.0041 + row * 0.31 - t * 0.33) + 0.38 * Math.sin(x * 0.0019 - row * 0.19 + t * 0.21 + 1.7));
    }
    function slope(x, row, t) {
      return AMP * (0.62 * 0.0041 * Math.cos(x * 0.0041 + row * 0.31 - t * 0.33) + 0.38 * 0.0019 * Math.cos(x * 0.0019 - row * 0.19 + t * 0.21 + 1.7));
    }
    function travel(row, t) {
      return V0 * (rowMul[row] * t + 2.6 * Math.sin(0.11 * t + 0.37 * row) + 1.5 * Math.sin(0.063 * t - 0.21 * row + 2.1));
    }

    function draw() {
      if (!W || !g0) return;
      var t = clock, i, r, c, x, y;
      var sub = sel < 0 ? Math.min(1, -sel) : 0, subG = smooth(0, 0.7, sub), subF = smooth(0.25, 1, sub);                 /* 홍보를 고르면 격자가 물러나고 글줄이 그 위로 흐른다 */
      var grow = sel > 0 ? sel : 0;                 /* 반도체를 고르면 고요한 면이 화면으로 번진다 */
      var far = Math.max(Math.hypot(g0.cx, g0.cy), Math.hypot(W - g0.cx, g0.cy), Math.hypot(g0.cx, H - g0.cy), Math.hypot(W - g0.cx, H - g0.cy)) + cell * 4;
      /* 번지는 정도는 sel 하나로만 정한다(속도를 쓰지 않는다). 그래서 시작과 끝, 도중에 마음을 바꿀 때도 값이 튀지 않는다 */
      var cx = g0.cx, cy = g0.cy, R = g0.R + (far - g0.R) * grow * grow;
      var bump = Math.sin(Math.PI * Math.min(1, grow)); bump *= bump;
      var wob = opts.allGrid ? 0 : 0.026 * bump;                             /* 번지는 동안에만 가장자리가 일렁인다 */
      var lamA = LAM * (1 + 3.5 * smooth(0, 0.45, grow));
      var calm = 1 - smooth(0, 0.6, grow);
      function edgeR(th) { return wob ? R * (1 + wob * (0.5 * Math.sin(3 * th + 0.9 * t) + 0.3 * Math.sin(5 * th - 1.3 * t + 1) + 0.2 * Math.sin(8 * th + 1.7 * t + 2.3))) : R; }
      function depth(px, py) {
        var dx = px - cx, dy = py - cy;
        return (wob ? edgeR(Math.atan2(dy, dx)) : R) - Math.sqrt(dx * dx + dy * dy);
      }
      function edgePath() {
        ctx.beginPath();
        if (!wob) { ctx.arc(cx, cy, R, 0, Math.PI * 2); return; }
        for (var q = 0; q <= 144; q++) { var th = q / 144 * Math.PI * 2, rr = edgeR(th); if (q) ctx.lineTo(cx + rr * Math.cos(th), cy + rr * Math.sin(th)); else ctx.moveTo(cx + rr, cy); }
        ctx.closePath();
      }

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ident = true; ctx.globalAlpha = 1;
      ctx.fillStyle = opts.base || PAPER; ctx.fillRect(0, 0, W, H);

      /* 면을 지나가는 빛: 비스듬한 띠 두 개가 아주 천천히 지나간다 */
      var nx = 0.82, ny = 0.57;
      var vx0 = opts.allGrid ? 0 : Math.max(0, cx - R), vx1 = opts.allGrid ? W : Math.min(W, cx + R), vy0 = opts.allGrid ? 0 : Math.max(0, cy - R), vy1 = opts.allGrid ? H : Math.min(H, cy + R);
      var smin = vx0 * nx + vy0 * ny, smax = vx1 * nx + vy1 * ny, bw = Math.max(120, (smax - smin) * 0.2), span = smax - smin + bw * 4;
      var T = 18, ph = ((t % T) + T) % T / T;
      var pos1 = smin - bw * 2 + span * ph, pos2 = smin - bw * 2 + span * ((ph + 0.5) % 1);
      function light(px, py) {
        var s = px * nx + py * ny, a = (s - pos1) / bw, b = (s - pos2) / bw;
        return Math.max(Math.exp(-a * a), Math.exp(-b * b));
      }

      /* ---- 고요한 면과 칸 선. 칸 선은 글자와 한 몸으로 아주 천천히 흐른다 ---- */
      var shift = VG * t / cell, sh0 = Math.floor(shift), phi = shift - sh0;
      var dR = opts.allGrid ? g0.R : R, lineA = opts.allGrid ? 0.07 : 0.085;
      if (!opts.flowOnly) {
      ctx.save();
      if (opts.allGrid) { ctx.beginPath(); ctx.arc(cx, cy, g0.R, 0, Math.PI * 2); } else edgePath();
      ctx.clip();
      ctx.fillStyle = FACE; ctx.fillRect(0, 0, W, H);
      [pos1, pos2].forEach(function (ps) {
        var gx = ps * nx, gy = ps * ny, d = bw * 1.7;
        var lg = ctx.createLinearGradient(gx - d * nx, gy - d * ny, gx + d * nx, gy + d * ny);
        lg.addColorStop(0, 'rgba(255,255,255,0)'); lg.addColorStop(0.5, 'rgba(255,255,255,0.6)'); lg.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = lg; ctx.fillRect(0, 0, W, H);
      });
      var c0 = Math.max(-1, Math.floor((cx - dR - gx0) / cell) - 1), c1 = Math.min(cols + 1, Math.ceil((cx + dR - gx0) / cell));
      var r0 = Math.max(0, Math.floor((cy - dR - gy0) / cell)), r1 = Math.min(rows + 1, Math.ceil((cy + dR - gy0) / cell));
      ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(' + LINE + ',' + (lineA * (1 - 0.6 * sub)) + ')'; ctx.beginPath();
      for (c = c0; c <= c1; c++) { x = gx0 + (c + phi) * cell; ctx.moveTo(x, 0); ctx.lineTo(x, H); }
      for (r = r0; r <= r1; r++) { y = gy0 + r * cell; ctx.moveTo(0, y); ctx.lineTo(W, y); }
      ctx.stroke();
      if (patch) ctx.drawImage(patch, 0, 0, W, H);
      ctx.restore();
      /* 테두리 선. 글 위는 지나가지 않는다 */
      ctx.save();
      for (i = 0; i < clearRects.length; i++) { var cr = clearRects[i]; ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.rect(cr.x0 - 5, cr.y0 - 3, cr.x1 - cr.x0 + 10, cr.y1 - cr.y0 + 6); ctx.clip('evenodd'); }
      ctx.strokeStyle = 'rgba(' + LINE + ',' + (0.62 * (1 - 0.35 * sub)) + ')'; ctx.lineWidth = 1.25;
      if (opts.allGrid) { ctx.beginPath(); ctx.arc(cx, cy, g0.R, 0, Math.PI * 2); } else edgePath();
      ctx.stroke(); ctx.restore();
      }

      var row, type, cor, yc, k, m, ch, d, a;
      /* ---- 글줄: 물살을 타고 흐른다. 원의 위치와 무관하게 제 길을 간다 ---- */
      if (!opts.allGrid) {
        var reach = R * 1.03 + lamA;
        for (row = 0; row < rows; row++) {
          type = rowType[row]; if (!type) continue;
          cor = type === 1 ? corH : corP;
          var at = type === 1 ? atH : atB;
          yc = gy0 + row * cell + cell / 2 + (type === 1 ? -5 : 0);
          var s = travel(row, t) + rowOff[row];
          var near = !opts.flowOnly && Math.abs(yc - cy) < reach + 12;
          for (k = firstK(cor, -44 - s), i = 0; i < 400; i++, k++) {
            m = ((k % cor.K) + cor.K) % cor.K;
            x = Math.floor(k / cor.K) * cor.tot + cor.A[m] + s + cor.w[m] / 2;
            if (x > W + 44) break;
            ch = cor.c[m]; if (ch === ' ') continue;
            y = yc + eta(x, row, t);
            a = type === 1 ? 0.93 : (cor.cat[m] ? 0.34 : 0.56);
            var ins = 0;
            if (near && Math.abs(x - cx) < reach) {
              d = depth(x, y);
              ins = smooth(-0.9 * lamA, 0.6 * lamA, d);         /* 면에 닿으면 가라앉으며 옅어진다 */
              a *= 1 - ins * (1 - 0.85 * subF);
            }
            a *= softOpen(x, y, 64) * DIM;
            if (a < 0.012) continue;
            spr(at, ch, x, y + 2.5 * ins * (1 - sub), 1 - 0.05 * ins * (1 - sub), a, slope(x, row, t));
          }
        }
      }
      /* ---- 격자 글자: 언제나 흐르는 칸 안에 있다. 가장자리에서 태어난 글자는 물살의 빠르기로 들어와 느려지며 제 칸에 앉는다 ---- */
      var offM = (opts.allGrid ? 0 : 1.3 * LAM) * calm;
      var rr0 = Math.max(0, Math.floor((cy - dR - LAM - gy0) / cell)), rr1 = Math.min(rows - 1, Math.ceil((cy + dR + LAM - gy0) / cell));
      if (opts.allGrid) { rr0 = 0; rr1 = rows - 1; }
      if (opts.flowOnly) rr1 = rr0 - 1;
      for (row = rr0; row <= rr1; row++) {
        type = rowType[row]; if (!type) continue;
        if (opts.allGrid && gy0 + (row + 1) * cell > H) continue;
        cor = type === 1 ? corH : corB;
        yc = gy0 + row * cell + cell / 2;
        var ca = opts.allGrid ? -1 : c0, cb2 = opts.allGrid ? cols + 1 : c1;
        var base = (row * 53 + 11) - sh0;
        for (c = ca; c <= cb2; c++) {
          var X = gx0 + (c + phi + 0.5) * cell;
          k = c + base; m = ((k % cor.K) + cor.K) % cor.K;
          ch = cor.c[m]; if (ch === ' ') continue;
          var vis, ex = 0, sx = 0;
          x = X; y = yc;
          if (opts.allGrid) {
            vis = 0.15 + 0.85 * smooth(-8, 44, g0.R - Math.sqrt((X - cx) * (X - cx) + (yc - cy) * (yc - cy)));
          } else {
            d = depth(X, yc);
            if (d < -6) continue;
            sx = (cx - X) / Math.sqrt((cx - X) * (cx - X) + 0.16 * R * R);
            /* 자리 잡는 정도는 평소 원 기준. 원이 번져도 글자가 끌려가지 않는다 */
            var dd = g0.R - Math.sqrt((X - cx) * (X - cx) + (yc - cy) * (yc - cy));
            ex = dd >= 0 ? Math.exp(-dd / LAM) : Math.exp(-dd / LAM - dd * dd / 900);   /* 평소 가장자리 둘레에서만 */
            x = X - sx * offM * ex;
            var asx = Math.abs(sx) * calm;
            y = yc + eta(x, row, t) * ex * asx;
            vis = smooth(0, 1.5 * lamA, depth(x, y));
            ex *= asx;
          }
          var cat = cor.cat[m], L = light(X, yc);
          a = (cat ? 0.95 : 0.42) * (0.68 + 0.32 * L) * vis * (1 - 0.97 * subG);
          if (a < 0.012) continue;
          a *= softOpen(x, y, 84);
          if (a < 0.012) continue;
          var ec = smooth(0.22, 0.9, ex);                     /* 바탕체에서 고딕으로 서서히 겹쳐 바뀐다 */
          var rot = ex > 0.02 ? slope(x, row, t) * ex : 0;
          if (ec > 0.004) spr(atB, ch, x, y, gfs / fsB * (1 + 0.06 * ec), a * ec, rot);
          if (ec < 0.996) {
            spr(atS, ch, x, y, 1, a * (1 - ec), rot);
            if (cat && L > 0.04) spr(atL, ch, x, y, 1, a * (1 - ec) * L * 0.85, rot);
          }
        }
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ident = true; ctx.globalAlpha = 1;
    }

    /* 3중 임계 감쇠: 위치, 속도, 가속도가 모두 이어진다. 풀이식으로 계산해 주사율과 무관하고, 도중에 방향을 바꿔도 튀지 않는다 */
    function spring(dt) {
      if (!dt) return;
      var w = OMEGA, A = sel - target, B = vel + w * A, C = (acc + 2 * w * vel + w * w * A) / 2;
      var e = Math.exp(-w * dt), p = A + B * dt + C * dt * dt, q = B + 2 * C * dt;
      sel = target + p * e; vel = (q - w * p) * e; acc = (2 * C - 2 * w * q + w * w * p) * e;
      if (Math.abs(sel - target) < 0.0001 && Math.abs(vel) < 0.0004 && Math.abs(acc) < 0.002) { sel = target; vel = 0; acc = 0; }
    }
    function advance(dt) {
      age += dt;
      clock += dt * (1 - Math.exp(-age / 1.4));      /* 처음에는 흐름이 조용히 시작된다 */
      spring(dt);
    }
    function loop(now) {
      if (!running) return;
      var dt = last ? Math.min(0.05, (now - last) / 1000) : 0; last = now;
      advance(dt);
      draw();
      raf = requestAnimationFrame(loop);
    }
    function start() { if (running || reduce) return; running = true; last = 0; raf = requestAnimationFrame(loop); }
    function stop() { running = false; cancelAnimationFrame(raf); }
    /* 화면이 가려지면 멈춘다 */
    document.addEventListener('visibilitychange', function () { if (document.hidden) stop(); else start(); });
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (es) { if (es[0].isIntersecting) { if (!document.hidden) start(); } else stop(); }).observe(canvas);
    }
    window.addEventListener('resize', resize);
    var ready = (document.fonts && document.fonts.load)
      ? Promise.all([document.fonts.load('16px "Button Batang"'), document.fonts.load('bold 27px "Button Batang"'), document.fonts.load('15px "Button Sans"')].concat(opts.family ? ['', 'bold '].map(function (w) { return document.fonts.load(w + '16px ' + FLOW, CHARS.join('')); }).concat(opts.grid ? document.fonts.load('15px ' + GRID, CHARS.join('')) : []) : [], [document.fonts.ready]))
      : Promise.resolve();
    function go() { resize(); start(); }
    ready.then(go, go);

    return {
      select: function (v) { target = v; if (reduce) { sel = v; vel = 0; acc = 0; draw(); } }
    };
  };
})();
