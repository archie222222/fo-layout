/* Regression suite. Run with: npm test
   Every check that caught a real bug during development is kept here. */

const { boot, ready } = require('./harness');
const crypto = require('crypto');

let pass = 0, fail = 0;
const group = name => console.log('\n' + name);
function ok(label, cond, detail) {
  if (cond) { pass++; console.log('  ok   ' + label + (detail ? '   ' + detail : '')); }
  else { fail++; console.log('  FAIL ' + label + (detail ? '   ' + detail : '')); }
}
const near = (a, b, tol) => Math.abs(a - b) <= tol;

/* Mirrors of FROZEN and FROZEN_ROWS in index.html, plus the viewing set the
   lock deliberately leaves alone. Kept here so the retired and the working
   build are asserted against exactly the same lists. */
const FROZEN_IDS = ['margin', 'addPanel', 'resetPanels', 'addZone', 'resetZones',
  'dTop', 'dMid', 'dBot', 'curveMode', 'target', 'normalize', 'even', 'bias',
  'crystals', 'crysAll', 'crysBias', 'seed', 'reseed', 'title', 'sheet', 'trueScale'];
const EXPORT_IDS = ['expPdf', 'expSvg', 'expCsv', 'expPreview', 'saveCfg', 'loadCfg', 'cfgFile'];
const ROW_IDS = ['panelRows', 'zoneRows', 'fibRows', 'crysRows'];
const VIEWING_IDS = ['modeNight', 'modeDay', 'showSizes', 'showZones', 'showDims', 'showFigure',
  'dotScale', 'glow', 'starColor', 'glowColor', 'crysDia', 'crysColor',
  'twinkle', 'twSpeed', 'twDepth', 'figH', 'figX', 'figY',
  'present', 'fit', 'zoomIn', 'zoomOut', 'shareLink'];

(async () => {
  const h = await ready(boot());
  const { ev, doc, $, qsa, settle, fire } = h;

  /* ---------------------------------------------------------------- */
  group('panel geometry, traced from EAU-SD-DV-GF-EL-00-003.1 at 1:50');
  const widths = ev('S.panels.map(p=>Math.round(p.w)).join()');
  ok('widths match the dimensioned drawing', widths === '898,900,1162,2013,1065,2034', widths);
  ok('six panels', ev('S.panels.length') === 6);
  /* 76.01 traced, less the speaker zones, which come out of the usable area
     rather than merely displacing the dots they cover. The traced figure is
     asserted on its own in the speaker zone group below. */
  ok('total panel area 75.66 m2, net of the speaker zones',
    near(ev('stats.grossArea'), 75.66, 0.02), ev('stats.grossArea').toFixed(2));
  ok('arrangement extents', Math.round(ev('stats.g.wallW')) === 12008 && Math.round(ev('stats.g.wallH')) === 10835);
  ok('P1 keeps its arched head', ev('S.panels[0].poly.length') > 20, ev('S.panels[0].poly.length') + ' vertices');

  /* ---------------------------------------------------------------- */
  group('fibre generation');
  ok('average lands on the 30 per m2 target', near(ev('stats.gross'), 30, 0.4), ev('stats.gross').toFixed(2) + ' /m2');
  ok('no dots dropped', ev('stats.dropped') === 0);
  const bins = ev(`(function(){var H=stats.g.wallH,b=[0,0,0];
    dots.forEach(function(d){b[Math.min(2,Math.floor(d.y/H*3))]++});return b.join()})()`).split(',').map(Number);
  ok('density rises with height', bins[0] < bins[1] && bins[1] < bins[2], bins.join(' / '));
  ok('every dot inside its polygon and clear of the edge keep out',
    ev(`(function(){var n=0;dots.forEach(function(d){var p=S.panels[d.p];
      if(!inside(p.poly,d.px,d.py)||!edgeClear(p.poly,d.px,d.py,S.margin-0.5))n++});return n})()`) === 0);
  ok('same seed reproduces the same first dot', (() => {
    const a = ev('JSON.stringify(dots[0])');
    ev('generate()');
    return ev('JSON.stringify(dots[0])') === a;
  })());

  /* ---------------------------------------------------------------- */
  group('crystals');
  ok('default six per panel', ev('stats.crysPanel').join('/') === '6/6/6/6/6/6');
  ok('one sub slider per panel', qsa('input[data-cr]').length === 6);

  /* The bias must be inert at 0. Every share link made before the control
     existed omits crysBias, so applyState leaves it at the default, and a
     default that moved anything would silently change those layouts.
     Baseline captured from the pre-change build, seed 4821, 36 crystals. */
  const crysSig = () => crypto.createHash('sha256')
    .update(ev('crystals.map(function(c){return c.x.toFixed(2)+","+c.y.toFixed(2)}).join(";")'))
    .digest('hex').slice(0, 16);
  /* Checked with the speaker zones cleared. Those came later and legitimately
     move the crystals on the four panels that carry one, so the baseline only
     means anything against the geometry it was taken from. That it comes back
     bit for bit when they are cleared is itself the proof that the zones are
     the only thing that moved. */
  ev('S.zones = []; generate()');
  ok('bias 0 reproduces the pre-change scatter exactly',
    ev('S.crysBias') === 0 && crysSig() === 'deefc09ddf0c9add', crysSig());
  ev('S.zones = cloneZones(DRAWING_ZONES); generate()');

  /* thirds of the whole arrangement, not of each panel, because the gradient
     is referenced to overall height so the six panels read as one sky */
  const crysThirds = () => JSON.parse(ev(`(function(){
    var H = stats.g.wallH, b = [0, 0, 0];
    crystals.forEach(function(c){ b[Math.min(2, Math.floor(c.y / H * 3))]++; });
    return JSON.stringify(b);
  })()`));

  const crysBase = crysThirds();
  ev('S.crysBias = 1; generate()');
  const crysUp = crysThirds();
  ok('positive bias moves crystals up the wall',
    crysUp[2] > crysBase[2] && crysUp[0] < crysBase[0],
    crysBase.join('/') + '  ->  ' + crysUp.join('/'));

  ev('S.crysBias = -1; generate()');
  const crysDn = crysThirds();
  ok('negative bias mirrors it',
    crysDn[0] > crysBase[0] && crysDn[2] < crysBase[2],
    crysBase.join('/') + '  ->  ' + crysDn.join('/'));

  ok('counts are untouched at every bias', [-1, 0, 1].every(b => {
    ev('S.crysBias = ' + b + '; generate()');
    return ev('stats.crysPanel').join('/') === '6/6/6/6/6/6';
  }));

  /* the spacing target has to scale with the local weight or it fights the
     sampler back toward uniform. Pre-fix the mean height only spread 0.123
     between full bias; the sampler's intent is about 0.222. Measured after
     the fix, 0.170, threshold set with headroom below that and clear of the
     pre-fix figure. */
  const crysMeanHeight = () => ev(`(function(){
    var H = stats.g.wallH, s = 0, n = 0;
    crystals.forEach(function(c){ s += c.y / H; n++; });
    return s / n;
  })()`);
  ev('S.crysBias = 1; generate()');
  const crysMeanUp = crysMeanHeight();
  ev('S.crysBias = -1; generate()');
  const crysMeanDn = crysMeanHeight();
  ok('the spacing target scales with local weight, not just the sampler',
    crysMeanUp - crysMeanDn > 0.15,
    'mean height up ' + crysMeanUp.toFixed(3) + ', down ' + crysMeanDn.toFixed(3) +
    ', spread ' + (crysMeanUp - crysMeanDn).toFixed(3));

  /* the bias only picks the slice. Everything that runs on the candidate
     afterwards must still hold at the extremes. */
  ok('keep out, polygon and fibre clearance all hold at full bias',
    [-1, 1].every(b => {
      ev('S.crysBias = ' + b + '; generate()');
      return ev(`(function(){
        var bad = 0;
        crystals.forEach(function(c){
          var p = S.panels[c.p];
          if (!inside(p.poly, c.px, c.py)) bad++;
          if (!edgeClear(p.poly, c.px, c.py, S.margin - 0.5)) bad++;
          dots.forEach(function(d){
            if (d.p !== c.p) return;
            var dx = d.x - c.x, dy = d.y - c.y;
            var need = CRYS_NOMINAL / 2 + FIBRES[d.f].d / 2 + CRYS_WEB;
            if (Math.sqrt(dx * dx + dy * dy) < need - 0.001) bad++;
          });
        });
        return bad;
      })()`) === 0;
    }));
  ok('the slider drives the scatter and the readout', (() => {
    const el = $('crysBias');
    el.value = '0.6';
    el.dispatchEvent(new h.win.Event('input'));
    return ev('S.crysBias') === 0.6 && $('crysBiasVal').textContent === '+0.60';
  })());
  ok('a restored state resyncs the slider', (() => {
    ev('S.crysBias = -0.35'); ev('syncInputs()');
    return $('crysBias').value === '-0.35' && $('crysBiasVal').textContent === '-0.35';
  })());
  ev('S.crysBias = 0; generate()');

  ok('every crystal inside its polygon and clear of the edge',
    ev(`(function(){var n=0;crystals.forEach(function(c){var p=S.panels[c.p];
      if(!inside(p.poly,c.px,c.py)||!edgeClear(p.poly,c.px,c.py,S.margin-0.5))n++});return n})()`) === 0);
  /* the symbol size is unitless illustration, so nothing issued may quote a
     crystal dimension. The keep out runs off CRYS_NOMINAL instead. */
  ok('no issued document states a crystal dimension', (() => {
    const svg = ev('buildSVG()'), csv = ev('buildCSV()');
    const bad = /crystal[^\n]*?\d+(\.\d+)?\s*mm|\d+(\.\d+)?\s*mm[^\n]*?crystal/i;
    return !bad.test(svg) && !bad.test(csv) && !svg.includes('id="Crystals-');
  })());
  ok('the CSV defers crystal size to the supplier',
    ev('buildCSV()').split('\n').filter(l => l.includes(',crystal,')).every(l => l.endsWith(',by supplier')));
  ok('eight streaks, drawn as four capsules through the centre',
    doc.querySelector('[data-crystal] g').querySelectorAll('rect').length === 4);
  ok('each streak is close to the drawn symbol across', (() => {
    const w = +doc.querySelector('[data-crystal] rect').getAttribute('height');
    return near(w / ev('S.crysDia * S.dotScale'), 0.9, 0.001);
  })(), (100 * +doc.querySelector('[data-crystal] rect').getAttribute('height') /
    ev('S.crysDia * S.dotScale')).toFixed(0) + '% of the symbol');
  ok('the streaks fade to nothing at the tip', (() => {
    const st = qsa('#crs stop');
    return st.length > 1 && +st[0].getAttribute('stop-opacity') === 1 &&
      +st[st.length - 1].getAttribute('stop-opacity') === 0;
  })());

  /* a crystal bore landing on a 0.75mm tail is not visible on screen, the
     streaks cover it, but the fabricator gets both holes in the CSV. The
     keep out is measured against the assumed bore, never the symbol size. */
  ok('the keep out does not ride on the unitless symbol size', (() => {
    const before = ev('S.crysDia'), a = ev('JSON.stringify(crystals)');
    ev('S.crysDia = 40; generate()');
    const b = ev('JSON.stringify(crystals)');
    ev('S.crysDia = ' + before + '; generate()');
    return a === b;
  })());
  const web = ev(`(function(){
    var mn = Infinity;
    for (var s = 0; s < 40; s++) {
      S.seed = 1000 + s * 7; generate();
      crystals.forEach(function(c){
        dots.forEach(function(d){
          if (d.p !== c.p) return;
          var dx = d.x - c.x, dy = d.y - c.y;
          var gap = Math.sqrt(dx*dx + dy*dy) - CRYS_NOMINAL/2 - FIBRES[d.f].d/2;
          if (gap < mn) mn = gap;
        });
      });
    }
    S.seed = 4821; generate();
    return mn;
  })()`);
  ok('no crystal bore breaks into a fibre hole, over 40 seeds', web >= 2.999,
    'thinnest web ' + web.toFixed(2) + ' mm');

  const others = () => ev('JSON.stringify(crystals.filter(function(c){return c.p>0}))');
  ev('S.crysPer=[6,6,6,6,6,6]; generate()');
  const b4 = others();
  ev('S.crysPer=[9,6,6,6,6,6]; generate()');
  ok('retuning one panel leaves the other five untouched', others() === b4);
  ev('S.crysPer=[6,6,6,6,6,6]; generate()');

  $('crysAll').value = 22; fire('crysAll'); await settle();
  ok('master slider drives every panel', ev('stats.crysPanel').join('/') === '22/22/22/22/22/22');
  const s3 = doc.querySelector('input[data-cr="2"]');
  s3.value = 3; s3.dispatchEvent(new h.win.Event('input')); await settle();
  ok('sub slider overrides one panel', ev('stats.crysPanel').join('/') === '22/22/3/22/22/22');
  ev('S.crysAll=6; S.crysPer=S.panels.map(function(){return 6}); generate(); renderCanvas()');

  /* ---------------------------------------------------------------- */
  group('twinkle');
  const css = $('twCSS').textContent;
  ok('no var() in the keyframes, it silently no-ops in some engines', !/var\(/.test(css));
  ok('72 literal keyframe blocks', (css.match(/@keyframes/g) || []).length === 72);
  /* jsdom leaves ownerNode undefined, so identify the sheet by what is in it */
  const sheet = [...doc.styleSheets].find(s =>
    [...s.cssRules].some(r => /^fot[gc]\d+$/.test(r.name || '')));
  ok('the CSSOM actually parsed them', sheet && sheet.cssRules.length === 144, sheet ? sheet.cssRules.length + ' rules' : 'no sheet');
  ok('class selectors match the SVG groups', doc.querySelector('[class^=fotg]').matches('.fotg0'));
  ok('halo dips further than the core', (() => {
    const g = +css.match(/fotg0\{0%,100%\{opacity:([\d.]+)\}/)[1];
    const c = +css.match(/fotc0\{0%,100%\{opacity:([\d.]+)\}/)[1];
    return g < c;
  })());

  /* render and read the clock in one synchronous step, otherwise the
     measurement lag swamps what we are trying to measure */
  const mark = () => {
    /* read the clock before the render, since that is when the twinkle
       delays are computed. Reading it after folds the render time in. */
    const t = ev('(function(){var t=elapsed();renderCanvas();return t})()');
    const m = $('twCSS').textContent.match(/\.fotg0\{animation:fotg0 ([\d.]+)s ease-in-out (-?[\d.]+)s/);
    return { t: t, dur: +m[1], delay: +m[2] };
  };
  const advance = (a, b) => ((-b.delay) - (-a.delay) + b.dur) % b.dur;

  const a = mark();
  await settle(700);
  const b = mark();
  ok('phase survives a rebuild rather than snapping to zero',
    near(advance(a, b), b.t - a.t, 0.05),
    'advanced ' + advance(a, b).toFixed(3) + 's over ' + (b.t - a.t).toFixed(3) + 's');
  ok('a rebuild does not reset to the canonical start phase',
    Math.abs(b.delay - ev('twinkleTiming(false)[0].delay')) > 0.01);

  /* ---------------------------------------------------------------- */
  group('crystal toggle, the reported glitch');
  const pb = mark();
  $('crystals').checked = false; fire('crystals', 'change'); await settle();
  ok('toggling off clears the crystals', ev('stats.crysTotal') === 0 && qsa('[data-crystal]').length === 0);
  $('crystals').checked = true; fire('crystals', 'change'); await settle();
  ok('toggling back on restores them', ev('stats.crysTotal') === 36);
  const pa = mark();
  ok('no animation flash across the toggle', near(advance(pb, pa), pa.t - pb.t, 0.05),
    'advanced ' + advance(pb, pa).toFixed(3) + 's over ' + (pa.t - pb.t).toFixed(3) + 's');
  ok('fibre pattern untouched by the toggle', ev('stats.total') === 2268);

  /* ---------------------------------------------------------------- */
  group('themes');
  for (const [mode, lit] of [['night', true], ['afternoon', true], ['day', false], ['sheet', false]]) {
    $('mode' + mode[0].toUpperCase() + mode.slice(1)).click();
    const halos = qsa('g[fill^="url"]').length;
    const spikes = doc.querySelector('[data-crystal] rect') ? 1 : 0;
    ok(mode + ' renders correctly', lit ? (halos > 0 && spikes === 1) : (halos === 0 && spikes === 0));
  }
  $('modeNight').click();

  /* ---------------------------------------------------------------- */
  group('sidebar toggles');
  /* The checkbox behind each toggle is hidden but still focusable. Left
     absolutely positioned with no positioned ancestor it resolves against the
     document, stops scrolling with the sidebar, and clicking the label focuses
     a box thousands of pixels down the page. The browser scrolls to reveal it
     and the whole UI lurches up, with no scrollbar back because body is
     overflow:hidden. Measured at up to 2272px. jsdom does no layout, so this
     asserts the containing block rather than the scroll. */
  ok('every toggle label establishes a containing block',
    qsa('label.tgl').length > 0 &&
    qsa('label.tgl').every(l => h.win.getComputedStyle(l).position === 'relative'),
    qsa('label.tgl').length + ' labels');
  ok('the hidden checkbox is confined to its own label', (() => {
    const s = h.win.getComputedStyle(doc.querySelector('label.tgl input'));
    return s.position === 'absolute' && s.width === '1px' && s.height === '1px';
  })());
  ok('the share link fallback textarea cannot scroll the page either',
    /ta\.style\.top\s*=/.test(ev('String(fallbackCopy)')) &&
    /ta\.style\.left\s*=/.test(ev('String(fallbackCopy)')));

  /* ---------------------------------------------------------------- */
  group('speaker zones');

  ok('four zones, on P1, P3, P5 and P6',
    ev('S.zones.length') === 4 &&
    ev('S.zones.map(function(z){return S.panels[z.p].name}).join()') === 'P1,P3,P5,P6');
  ok('the issued sizes and positions',
    ev('S.zones.map(function(z){return [z.w,z.h,z.x,z.y].join("x")}).join(";")') ===
    '346x109x262x2695;346x109x398x2458;286x109x400x2642;349x723x815x6324');

  /* a zone hanging off an arched head or a notch would subtract area the panel
     never had, so every corner has to land on the outline it belongs to */
  ok('every zone lies inside its own panel', ev(`(function(){
    return S.zones.every(function(z){
      var p = S.panels[z.p];
      return [[z.x,z.y],[z.x+z.w,z.y],[z.x,z.y+z.h],[z.x+z.w,z.y+z.h]]
        .every(function(c){ return inside(p.poly, c[0], c[1]); });
    });
  })()`));

  /* the point of the whole feature. Swept over seeds because a single seed
     proves nothing about a rejection test. */
  const zoneHits = ev(`(function(){
    var n = 0;
    for (var s = 0; s < 25; s++) {
      S.seed = 300 + s * 13; generate();
      dots.concat(crystals).forEach(function(d){
        if (inZone(zonesFor(d.p), d.px, d.py)) n++;
      });
    }
    S.seed = 4821; generate();
    return n;
  })()`);
  ok('no fibre and no crystal lands in a zone, over 25 seeds', zoneHits === 0,
    zoneHits + ' hits');

  /* the slice cut quantises to the 320 slice grid, so the area it takes off is
     within a slice height of the true rectangle rather than exactly it */
  const netArea = ev('stats.grossArea');
  ev('S.zones = []; generate()');
  ok('clearing the zones restores the traced 76.01 m2',
    near(ev('stats.grossArea'), 76.01, 0.02), ev('stats.grossArea').toFixed(2));
  ok('and restores every dot the zones removed', ev('stats.total') === 2278);
  ok('the zones take off the area they cover, and no more',
    near(ev('stats.grossArea') - netArea, 0.359, 0.01),
    ((ev('stats.grossArea') - netArea) * 1e6).toFixed(0) + ' mm2 of 358929');
  ev('S.zones = cloneZones(DRAWING_ZONES); generate()');

  /* A zone is cut into its own panel's slice table, so what a panel is worth
     depends only on its own geometry. Positions are another matter: the fibres
     run off one shared stream, so changing how many P1 takes shifts every dot
     after it. That is the documented behaviour of the main stream, not a leak
     between zones. */
  const p6Count = () => ev('stats.perPanel[5].reduce(function(a,b){return a+b},0)');
  const p6Before = p6Count();
  ev('S.zones[0].w = 600; generate()');
  ok('widening a zone on P1 does not change what P6 is worth', p6Count() === p6Before,
    p6Before + ' -> ' + p6Count());
  ev('S.zones = cloneZones(DRAWING_ZONES); generate()');

  const zoneRectsIn = s => (s.match(/<rect[^>]*stroke-dasharray/g) || []).length;
  ok('drawn on the canvas', zoneRectsIn(doc.getElementById('canvas').innerHTML) === 4);

  const zsvg = ev('buildSVG()');
  ok('the fabrication SVG puts them in their own deletable group',
    zsvg.includes('id="Speaker-zones"') && zoneRectsIn(zsvg) === 4);
  ok('and draws no lettering a machine might try to cut',
    !zsvg.slice(zsvg.indexOf('id="Speaker-zones"')).split('</g>')[0].includes('<text'));
  ok('they stay out of the CSV, which is one row per hole',
    !ev('buildCSV()').toLowerCase().includes('speaker'));

  const zpdf = () => ev('buildPDF()').arrayBuffer().then(b => Buffer.from(b).toString('latin1'));
  const pdfOn = await zpdf();
  ok('both PDF drawing sheets carry them', (pdfOn.match(/\[1\.2 0\.9\] 0 d/g) || []).length >= 2);
  ok('the PDF legend explains the dashed rectangle', pdfOn.includes('Speaker zone, no fibres'));

  $('showZones').checked = false; fire('showZones', 'change'); await settle();
  const pdfOff = await zpdf();
  ok('the toggle clears them from the canvas',
    zoneRectsIn(doc.getElementById('canvas').innerHTML) === 0);
  ok('and from the SVG and the PDF',
    !ev('buildSVG()').includes('id="Speaker-zones"') && !pdfOff.includes('Speaker zone, no fibres'));
  /* hiding the outline must not put the dots back, or a display setting has
     quietly changed the setting out */
  ok('but not from the layout', ev('stats.total') === 2268 &&
    near(ev('stats.grossArea'), 75.66, 0.02));
  /* and the sheet still has to say why those areas are blank. Read through the
     text operators rather than the raw stream: the notes are wrapped at 64
     characters, so any sentence worth asserting straddles a line. */
  const pdfText = s => (s.match(/\(([^()]*)\) Tj/g) || [])
    .map(t => t.slice(1, -4)).join(' ').replace(/\s+/g, ' ');
  ok('the note survives the toggle, so a hidden zone is still declared',
    pdfText(pdfOff).includes('Speaker zones, 4 nr') &&
    pdfText(pdfOff).includes('Speaker 4 on P6, 349 x 723 at 815, 6324'));

  $('showZones').checked = true; fire('showZones', 'change'); await settle();
  ok('and come back', zoneRectsIn(doc.getElementById('canvas').innerHTML) === 4);

  const zonesBefore = ev('JSON.stringify(S.zones)');
  ev('S.zones[1].name = "Sub bass"; S.zones[1].x = 500');
  ok('a share link carries an edited zone', (() => {
    const blob = ev('encodeState()');
    ev('S.zones = cloneZones(DRAWING_ZONES)');
    ev('applyState("' + blob + '")');
    return ev('S.zones[1].name') === 'Sub bass' && ev('S.zones[1].x') === 500;
  })());
  ev('S.zones = ' + zonesBefore + '; generate()');
  ok('and the default set stays out of the blob, so links stay short',
    !ev('decodeURIComponent(escape(atob(encodeState().replace(/-/g,"+").replace(/_/g,"/"))))')
      .includes('"zones"'));
  /* a link made before the feature existed has to land on the real wall, not
     on a wall with four speakers drilled through it */
  ok('a link made before the zones existed still gets them', (() => {
    ev('applyState(btoa(JSON.stringify({seed:4821})))');
    return ev('S.zones.length') === 4;
  })());
  ev('S.zones = cloneZones(DRAWING_ZONES); generate()');
  await settle();

  /* ---------------------------------------------------------------- */
  group('figure for scale');
  ok('stands on the specified set out level', ev('S.figY') === 1400, ev('S.figY') + ' mm');
  ok('the whole figure sits inside the arrangement',
    ev('S.figY') >= 0 && ev('S.figY + S.figH') < ev('stats.g.wallH'),
    'head at ' + ev('S.figY + S.figH') + ' of ' + Math.round(ev('stats.g.wallH')));
  ok('1650 tall gives 372mm shoulders', near(ev('0.113*2*S.figH'), 372, 1));
  ok('clear of P2 and P3 at the default position',
    ev('S.figX - 0.137*S.figH') > ev('S.panels[1].x+S.panels[1].w') &&
    ev('S.figX + 0.137*S.figH') < ev('S.panels[2].x'));

  /* ---------------------------------------------------------------- */
  group('exports');
  const svg = ev('buildSVG()');
  ok('fabrication SVG layers every fibre size separately',
    ['0.75', '1.00', '1.50', '2.00'].every(d => svg.includes('id="FO-' + d + '"')));
  ok('crystals and the figure get their own layers',
    svg.includes('id="Crystals"') && svg.includes('id="Scale-figure"'));
  ok('SVG circle count matches the model',
    (svg.match(/<circle/g) || []).length === ev('dots.length + crystals.length'));

  const csv = ev('buildCSV()').trim().split('\n');
  ok('CSV tags every row fibre or crystal',
    csv.length - 1 === ev('dots.length + crystals.length') &&
    csv.filter(l => l.includes(',crystal,')).length === 36);

  const pdf = Buffer.from(await (ev('buildPDF()')).arrayBuffer());
  ok('PDF is well formed', pdf.slice(0, 8).toString() === '%PDF-1.4' && pdf.slice(-5).toString() === '%%EOF');
  ok('PDF quotes no crystal dimension and defers to the supplier', (() => {
    const t = pdf.toString('latin1');
    const quoted = /crystal[^)]*?\d+(\.\d+)?\s*mm|\d+(\.\d+)?\s*mm[^)]*?crystal/i.test(t);
    return !quoted && /Confirm the crystal, its fixing and how it is lit/.test(t) &&
      /size by Creation Gulf/.test(t);
  })());
  ok('PDF records how the crystals were distributed', (() => {
    const t = pdf.toString('latin1');
    return /spread evenly over the panel area/.test(t) && !/do not follow the density gradient/.test(t);
  })());
  ok('PDF has three pages', /\/Count 3/.test(pdf.toString('latin1')) &&
    /\/Kids \[3 0 R 5 0 R 7 0 R\]/.test(pdf.toString('latin1')));

  /* the colour sheet is issued every time, so it must not depend on how the
     app's colour toggle happens to be set when the file is written */
  ok('a colour coded sheet is issued whatever the app toggle says', (() => {
    const shot = t => {
      const streams = [...t.matchAll(/stream\n([\s\S]*?)endstream/g)].map(x => x[1]);
      const fibreCol = /0\.310 0\.765 0\.969 rg/;      /* the 0.75mm core colour */
      return { mono: fibreCol.test(streams[0]), colour: fibreCol.test(streams[1]) };
    };
    const offState = shot(pdf.toString('latin1'));
    return offState.mono === false && offState.colour === true;
  })(), 'toggle was off for this build');

  ok('each drawing sheet names itself so prints cannot be confused', (() => {
    const s = pdf.toString('latin1');
    return /\(SETTING OUT\) Tj/.test(s) && /\(COLOUR CODED BY FIBRE CORE SIZE\) Tj/.test(s);
  })());

  /* printed in full for paper, and a link annotation for screen */
  ok('the last page carries the configuration link, printed and clickable', (() => {
    const s = pdf.toString('latin1');
    const hasAnnot = /\/Subtype \/Link[\s\S]*?\/URI \(([^)]*)\)/.exec(s);
    if (!hasAnnot) return false;
    const uri = hasAnnot[1];
    return /\/Annots \[/.test(s) && /\(VIEW THIS CONFIGURATION\) Tj/.test(s) &&
      uri.includes('#') && uri.length > 100 &&
      s.includes(uri.slice(-40).replace(/[()\\]/g, ''));   /* tail also printed as text */
  })());

  /* the first version of this ran off the bottom of the sheet: every string
     was present, so string checks passed while the text was not on the page */
  ok('every line of the link block lands inside the sheet', (() => {
    const s = pdf.toString('latin1');
    const last = [...s.matchAll(/stream\n([\s\S]*?)endstream/g)].map(x => x[1])[2];
    const ys = [...last.matchAll(/BT \/F1 2\.0 Tf [\d.-]+ (-?[\d.]+) Td/g)].map(m => parseFloat(m[1]));
    /* virtual A3 is 297 tall with a 10 bottom margin */
    return ys.length > 0 && Math.min.apply(null, ys) > 10 && Math.max.apply(null, ys) < 287;
  })(), 'lowest link line');

  /* editing panels puts the full polygons in the blob, so it grows by
     thousands of characters and the type has to shrink to suit */
  const bigFit = await (async () => {
    const n0 = ev('S.panels.length');
    ev('for(var i=0;i<10;i++){S.panels.push({name:"Z"+i,x:14000+i*1400,y:0,w:1200,h:2700,poly:rect(1200,2700)});S.crysPer.push(6)} generate()');
    const len = ev('(location.href.split("#")[0] + "#" + encodeState()).length');
    const big = Buffer.from(await (ev('buildPDF()')).arrayBuffer()).toString('latin1');
    const last = [...big.matchAll(/stream\n([\s\S]*?)endstream/g)].map(x => x[1])[2];
    const ys = [...last.matchAll(/BT \/F1 [\d.]+ Tf [\d.-]+ (-?[\d.]+) Td \(https?:/g)]
      .concat([...last.matchAll(/BT \/F1 (?:1\.\d|2\.0) Tf [\d.-]+ (-?[\d.]+) Td/g)])
      .map(m => parseFloat(m[1]));
    ev('S.panels.length=' + n0 + '; S.crysPer.length=' + n0 + '; generate()');
    return { len, low: ys.length ? Math.min.apply(null, ys) : null };
  })();
  ok('the link block still lands on the sheet with a much larger blob',
    bigFit.len > 1500 && bigFit.low !== null && bigFit.low > 10,
    bigFit.len + ' char link, lowest line at y ' + bigFit.low);
  for (const sheetSize of ['A4', 'A3', 'A2', 'A1', 'A0']) {
    ev('S.sheet="' + sheetSize + '"');
    const b = Buffer.from(await (ev('buildPDF()')).arrayBuffer());
    ok('PDF builds at ' + sheetSize, b.length > 1000);
  }
  ev('S.sheet="A1"');

  /* Helvetica is WinAnsi and the stream is written a byte per character, so
     an en dash used to truncate to 0x13 and disappear from the title block */
  ev('S.title="Setting Out \\u2013 Rev A \\u00b0C \\u2019"');
  const enc = Buffer.from(await (ev('buildPDF()')).arrayBuffer()).toString('latin1');
  ok('PDF folds punctuation into WinAnsi instead of truncating it',
    enc.includes('(Setting Out \x96 Rev A \xb0C \x92)'));
  ev('S.title="Fibre \\ud83c\\udf1f"');
  const drop = Buffer.from(await (ev('buildPDF()')).arrayBuffer()).toString('latin1');
  ok('characters with no WinAnsi form degrade rather than corrupt the stream',
    drop.includes('(Fibre ??)') && /\/Length (\d+) >>\nstream\n/.test(drop));
  ev('S.title="EAU-SD-DV-GF-EL-00-003.1 Fibre Optic Setting Out"');

  const p1 = ev('buildPreviewSVG()');
  await settle(200);
  ok('animated preview is deterministic across time', p1 === ev('buildPreviewSVG()'));
  ok('preview carries the twinkle CSS', /@keyframes fotg0/.test(p1));

  /* ---------------------------------------------------------------- */
  group('branding');
  /* the logo is embedded path data, not a linked file, because index.html has
     to stay a single self contained page */
  ok('header carries the logo, four paths and three gradients', (() => {
    const l = doc.getElementById('cgLogo');
    return l.querySelectorAll('path').length === 4 &&
      l.querySelectorAll('radialGradient').length === 3;
  })());
  ok('logo gradient ids cannot collide with the dot and crystal gradients',
    qsa('#cgLogo radialGradient').every(g => /^cgg\d$/.test(g.id)));
  ok('supplier and developer credited in the app',
    /Creation Gulf/.test(doc.querySelector('.credit').textContent) &&
    /Archie A\. Apa/.test(doc.querySelector('.credit').textContent));

  const brandPdf = Buffer.from(await (ev('buildPDF()')).arrayBuffer()).toString('latin1');
  ok('PDF title block names the supplier and credits the tool',
    /\(Creation Gulf\)/.test(brandPdf) &&
    /\(Fibre Optic Setting Out Tool by Archie Apa\)/.test(brandPdf));

  /* the disclaimer is a liability statement. It must reach the sheet itself,
     not only the notes page, and must read identically in both places and in
     the app, which is why there is one DISCLAIMER constant. */
  ok('one disclaimer wording, on the drawing, in the notes and in the app', (() => {
    const d = ev('DISCLAIMER');
    const onSheet = brandPdf.includes('(' + d + ') Tj');
    const inNotes = /\(1\.\s+This layout is produced by a setting out tool/.test(brandPdf);
    const inApp = doc.getElementById('disclaimer').textContent === d;
    return onSheet && inNotes && inApp &&
      /illustrative purposes only/.test(d) && /verified/.test(d) && /Creation Gulf/.test(d);
  })());
  ok('the drawing carries no stale second credit line under the page two logo',
    !/Supplier: Creation Gulf/.test(brandPdf));
  ok('PDF draws the logo in its brand colours, not just as text', (() => {
    const cols = ['0.263 0.580 0.804', '0.314 0.722 0.282', '0.953 0.533 0.141'];
    return cols.every(c => brandPdf.includes(c + ' rg'));
  })());
  ok('logo geometry lands inside the sheet frame', (() => {
    /* virtual A3 is 420 wide with a 10 right margin, so nothing may pass 410 */
    const xs = (brandPdf.match(/^(-?\d+\.\d{3}) -?\d+\.\d{3} [ml]$/gm) || [])
      .map(l => parseFloat(l));
    return xs.length > 50 && Math.max.apply(null, xs) < 410 && Math.min.apply(null, xs) > 0;
  })());

  ok('the client preview carries the logo', ev('buildPreviewSVG()').includes('Creation Gulf'));
  /* the fabrication file goes to a machine, so it gets credit in metadata and
     no geometry that is not a hole */
  ok('the fabrication SVG credits without drawing', (() => {
    const f = ev('buildSVG()');
    return /<desc>[^<]*Creation Gulf[^<]*<\/desc>/.test(f) && !f.includes('cgg0');
  })());

  /* ---------------------------------------------------------------- */
  group('share link');
  ev('S.seed=777; S.dTop=70; S.starColor="#9fd8ff"; S.mode="afternoon"');
  ev('S.crysAll=12; S.crysPer=[12,12,3,12,12,12]; generate()');
  const code = ev('encodeState()');
  ok('URL safe and compact', !/[+/=]/.test(code) && code.length < 1200, code.length + ' chars');
  const first = ev('JSON.stringify(dots[0])');
  const h2 = await ready(boot({ url: 'https://local.test/index.html#' + code + '&present' }));
  ok('restores the design exactly', h2.ev('JSON.stringify(dots[0])') === first);
  ok('restores the theme', h2.ev('S.mode') === 'afternoon');
  ok('restores crystal counts including per panel overrides',
    h2.ev('stats.crysPanel').join('/') === '12/12/3/12/12/12');
  ok('rebuilds the sub sliders to match',
    h2.qsa('input[data-cr]').map(i => i.value).join('/') === '12/12/3/12/12/12');
  ok('opens in presentation mode', h2.doc.body.classList.contains('present'));
  const h3 = await ready(boot({ url: 'https://local.test/index.html#notavalidblob' }));
  ok('a broken link falls back to defaults', h3.ev('S.panels.length') === 6 && h3.ev('stats.total') > 0);

  /* ---------------------------------------------------------------- */
  /* Retired 14 August 2026. The page stays up so issued links still open on
     their configuration, but nothing can be changed and no document comes off
     it. The generators are deliberately left intact, so the lock is in the DOM
     and these checks are on the DOM.

     Both builds are asserted here, each booting with the RETIRED switch forced
     rather than taken from the file, so this suite is identical on main and on
     the working branch and neither can drift unnoticed. */
  group('retirement');
  const hr = await ready(boot({ mode: 'retired' }));
  const hr2 = await ready(boot({
    mode: 'retired', url: 'https://local.test/index.html#' + code + '&present' }));
  const DATE = '14 August 2026', MAIL = 'contact@archieapa.com';
  const bar = hr.doc.getElementById('retiredBar');
  ok('banner states the date and the address',
    bar.textContent.includes(DATE) && bar.textContent.includes(MAIL));
  ok('the address is a mailto, on the banner and in the sidebar',
    hr.qsa('a[href="mailto:' + MAIL + '"]').length >= 2);
  /* the banner is hidden while presenting, so the sidebar has to carry it too */
  ok('the note survives in the sidebar', (() => {
    const t = hr.doc.getElementById('retiredNote').textContent;
    return t.includes(DATE) && t.includes(MAIL) && /retired/i.test(t);
  })());
  ok('banner hides in presentation mode',
    /body\.present #retiredBar\{display:none\}/.test(hr.doc.querySelector('style').textContent));
  ok('the sidebar says documents are no longer issued',
    /no longer issued/.test(hr.$('exportNote').textContent));

  ok('everything that changes the setting out is disabled', (() => {
    const live = FROZEN_IDS.filter(id => !hr.$(id).disabled);
    return live.length === 0 || (console.log('        live: ' + live.join(',')), false);
  })());
  ok('the panel, zone, fibre and crystal rows are disabled',
    ROW_IDS.every(id => {
      const els = [...hr.doc.getElementById(id).querySelectorAll('input,select,button')];
      return els.length > 0 && els.every(e => e.disabled);
    }));
  ok('no document can be issued and no setup moved',
    EXPORT_IDS.every(id => hr.$(id).disabled));
  /* disabled has to actually stop the thing, not merely grey it: click the
     button the way a user would and assert nothing comes off the page */
  ok('clicking a dead export issues no file', (() => {
    hr.win.__downloads = [];
    hr.$('expCsv').click();
    return hr.win.__downloads.length === 0;
  })());
  /* the curve is dragged through its own pointer handlers, so disabled does
     not reach it and it has to be blocked in CSS */
  ok('the density curve cannot be dragged',
    hr.doc.body.classList.contains('retired') &&
    /body\.retired #curve\{pointer-events:none\}/.test(hr.doc.querySelector('style').textContent));

  /* a link has to arrive readable, so anything that only changes how the
     layout draws stays live */
  ok('viewing the layout still works', (() => {
    const dead = VIEWING_IDS.filter(id => hr.$(id).disabled);
    return dead.length === 0 || (console.log('        dead: ' + dead.join(',')), false);
  })());
  ok('a shared link still lands on its configuration, and lands locked',
    hr2.ev('stats.total') > 0 && hr2.$('expPdf').disabled && !hr2.$('shareLink').disabled);

  /* ---------------------------------------------------------------- */
  /* The working branch is this same file with the RETIRED switch set to false.
     It exists so the page can be put back into service by repointing Pages at
     it, without moving the URL every issued link already carries. */
  group('working build');
  const hl = await ready(boot({ mode: 'live' }));
  ok('nothing is marked retired', !hl.doc.body.classList.contains('retired'));
  /* lock() is what fills the banner and the note, so an unlocked build would
     otherwise leave both sitting there as empty furniture */
  ok('the banner and the sidebar note are hidden, not left empty',
    /body:not\(\.retired\) #retiredBar,body:not\(\.retired\) #retiredNote\{display:none\}/
      .test(hl.doc.querySelector('style').textContent) &&
    hl.$('retiredBar').textContent === '' && hl.$('retiredNote').textContent === '');
  ok('everything that changes the setting out is live', (() => {
    const dead = FROZEN_IDS.filter(id => hl.$(id).disabled);
    return dead.length === 0 || (console.log('        dead: ' + dead.join(',')), false);
  })());
  ok('the panel, zone, fibre and crystal rows are live',
    ROW_IDS.every(id => {
      const els = [...hl.doc.getElementById(id).querySelectorAll('input,select,button')];
      return els.length > 0 && els.every(e => !e.disabled);
    }));
  ok('every export and both halves of save and load are live',
    EXPORT_IDS.every(id => !hl.$(id).disabled));
  ok('viewing the layout still works', (() => {
    const dead = VIEWING_IDS.filter(id => hl.$(id).disabled);
    return dead.length === 0 || (console.log('        dead: ' + dead.join(',')), false);
  })());
  ok('the density curve can be dragged', !hl.doc.body.classList.contains('retired'));
  ok('clicking an export issues a file', (() => {
    hl.win.__downloads = [];
    hl.$('expCsv').click();
    return hl.win.__downloads.some(n => /\.csv$/.test(n));
  })());
  ok('the sidebar carries the live wording, not the retired wording', (() => {
    const t = hl.$('exportNote').textContent;
    return !/no longer issued/.test(t) && /CNC/.test(t);
  })());
  /* The decisive one. encodeState drops the panels from the blob whenever they
     match DRAWING_PANELS, so every link already issued carries no geometry at
     all and leans on the served page for it. Serve a build whose defaults have
     drifted and those links draw a different wall, with no error to show for
     it. The same blob at defaults is what makes the swap safe. */
  ok('defaults identical to the retired build, so an issued link is unaffected',
    hl.ev('encodeState()') === hr.ev('encodeState()'));
  ok('no errors thrown booting the working build', hl.errors.length === 0, hl.errors.join(' | '));

  /* ---------------------------------------------------------------- */
  group('console');
  ok('no errors thrown during the run', h.errors.length === 0, h.errors.join(' | '));

  console.log('\n' + pass + ' passed, ' + fail + ' failed\n');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
