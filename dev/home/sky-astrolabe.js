// astrolabe sky: drawing and timing. Registered in SKIES; the page swaps skies without reloading.
window.SKIES = window.SKIES || {};
SKIES.astrolabe = {
  svg: "<svg class=\"scene\" viewBox=\"0 0 1600 1000\" preserveAspectRatio=\"xMidYMax slice\" aria-hidden=\"true\">\n  <defs>\n    <linearGradient id=\"sky\" x1=\"0\" y1=\"0\" x2=\"0\" y2=\"1\">\n      <stop offset=\"0\" style=\"stop-color: var(--sky-top)\"/><stop offset=\".6\" style=\"stop-color: var(--sky-mid)\"/><stop offset=\"1\" style=\"stop-color: var(--sky-bot)\"/>\n    </linearGradient>\n    <radialGradient id=\"halo\"><stop offset=\"0\" stop-color=\"oklch(0.98 0.06 85)\" stop-opacity=\".9\"/><stop offset=\"1\" stop-color=\"oklch(0.98 0.06 85)\" stop-opacity=\"0\"/></radialGradient>\n  </defs>\n  <rect width=\"1600\" height=\"1000\" fill=\"url(#sky)\"/>\n  <!-- stars and constellations (night) -->\n  <g id=\"stars\" opacity=\"0\">\n    <g fill=\"oklch(0.97 0.02 85)\">\n      <circle class=\"twinkle\" cx=\"180\" cy=\"140\" r=\"2\"/><circle class=\"twinkle\" cx=\"240\" cy=\"190\" r=\"1.5\"/><circle class=\"twinkle\" cx=\"300\" cy=\"170\" r=\"1.8\"/><circle class=\"twinkle\" cx=\"360\" cy=\"230\" r=\"1.6\"/>\n      <circle class=\"twinkle\" cx=\"1180\" cy=\"120\" r=\"2\"/><circle class=\"twinkle\" cx=\"1240\" cy=\"160\" r=\"1.6\"/><circle class=\"twinkle\" cx=\"1310\" cy=\"140\" r=\"1.8\"/><circle class=\"twinkle\" cx=\"1360\" cy=\"200\" r=\"1.5\"/><circle class=\"twinkle\" cx=\"1300\" cy=\"230\" r=\"1.4\"/>\n      <circle class=\"twinkle\" cx=\"640\" cy=\"90\" r=\"1.4\"/><circle class=\"twinkle\" cx=\"820\" cy=\"60\" r=\"1.8\"/><circle class=\"twinkle\" cx=\"980\" cy=\"110\" r=\"1.3\"/><circle class=\"twinkle\" cx=\"520\" cy=\"300\" r=\"1.2\"/><circle class=\"twinkle\" cx=\"1480\" cy=\"300\" r=\"1.3\"/><circle class=\"twinkle\" cx=\"90\" cy=\"320\" r=\"1.2\"/>\n    </g>\n    <g stroke=\"oklch(0.97 0.02 85 / .35)\" stroke-width=\"1\" fill=\"none\">\n      <path d=\"M180 140L240 190L300 170L360 230\"/><path d=\"M1180 120L1240 160L1310 140L1360 200L1300 230L1240 160\"/>\n    </g>\n  </g>\n  <!-- the astrolabe ring -->\n  <g id=\"ring\" transform=\"translate(800 900)\">\n    <circle r=\"760\" class=\"line\" stroke-width=\"1.2\" opacity=\".55\"/>\n    <circle r=\"728\" class=\"line\" stroke-width=\".7\" opacity=\".35\"/>\n    <g id=\"ticks\" class=\"line\" stroke-width=\"1\" opacity=\".6\"></g>\n    <g id=\"hours\" font-family=\"Instrument Serif, serif\" font-size=\"22\" text-anchor=\"middle\" opacity=\".7\"></g>\n    <path d=\"M-700 0 A 700 330 0 0 1 700 0\" class=\"line\" stroke-width=\".7\" opacity=\".28\"/>\n    <path d=\"M-640 0 A 640 520 0 0 1 640 0\" class=\"line\" stroke-width=\".7\" opacity=\".22\"/>\n  </g>\n  <!-- sun and moon riding the ring -->\n  <g id=\"sun\"><circle r=\"110\" fill=\"url(#halo)\"/><circle r=\"26\" fill=\"oklch(0.95 0.1 85)\"/><circle r=\"36\" class=\"line\" stroke-width=\"1\"/><g class=\"line\" stroke-width=\"1.2\"><path d=\"M0 -48v-14M0 48v14M-48 0h-14M48 0h14M34 34l10 10M-34 -34l-10 -10M34 -34l10 -10M-34 34l-10 10\"/></g></g>\n  <g id=\"moon\" opacity=\"0\"><circle r=\"70\" fill=\"url(#halo)\" opacity=\".35\"/><path d=\"M8 -26a27 27 0 1 0 18 46 23 23 0 1 1 -18 -46z\" fill=\"oklch(0.96 0.03 90)\"/><circle r=\"36\" class=\"line\" stroke-width=\".8\" opacity=\".6\"/></g>\n  <!-- horizon and palms, line drawn -->\n  <g id=\"land\">\n    <path d=\"M0 902H1600\" class=\"line\" stroke-width=\"1.2\"/>\n    <path d=\"M0 930C300 918 600 940 900 926S1400 920 1600 932\" class=\"line\" stroke-width=\".8\" opacity=\".5\"/>\n    <g class=\"line\" stroke-width=\"1.4\">\n      <path d=\"M1388 902c-4-80 4-170 22-238\"/><path d=\"M1393 860l10-4M1392 820l12-4M1394 780l12-4M1398 740l12-4M1402 700l11-4\"/>\n      <path d=\"M1410 664c-40-18-86-10-120 20M1410 664c-30-34-80-44-118-32M1410 664c4-44-18-80-46-98M1410 664c34-30 84-30 118-6M1410 664c40-6 82 14 104 46M1410 664c22 6 40 28 46 56\"/>\n      <path d=\"M1290 684l-6-12M1312 676l-6-12M1334 670l-4-12M1300 634l-10-6M1326 634l-8-8M1352 640l-6-8M1388 590l-12-2M1396 614l-12-4M1460 650l6-12M1490 656l8-10M1512 680l10-6M1470 690l12 0M1490 708l12 4\"/>\n      <path d=\"M1212 902c2-46-2-92-12-132\"/><path d=\"M1200 770c-26-8-54 0-74 18M1200 770c-16-22-46-30-70-22M1200 770c6-26-4-50-22-62M1200 770c22-16 52-14 72 2M1200 770c24 0 48 12 60 32\"/>\n    </g>\n  </g>\n  <!-- birds in flight (day) -->\n  <g id=\"flock\" class=\"flock line\" stroke-width=\"1.6\">\n    <path d=\"M200 300q10-9 20 0q10-9 20 0\"/><path d=\"M250 276q8-7 16 0q8-7 16 0\"/><path d=\"M168 270q7-6 14 0q7-6 14 0\"/>\n  </g>\n  <!-- birds on the palm (day) -->\n  <g id=\"perched\" class=\"line\" stroke-width=\"1.4\">\n    <path d=\"M1300 676q8-10 18-6q6 2 6 8l8-1-8 4q-4 8-16 6q-6-2-8-11z\"/><circle cx=\"1320\" cy=\"672\" r=\"1\" fill=\"currentColor\"/>\n  </g>\n  <!-- owl (night) -->\n  <g id=\"owl\" opacity=\"0\" transform=\"translate(1214 742)\">\n    <g class=\"line\" stroke-width=\"1.4\"><path d=\"M-16 -18l4 8M16 -18l-4 8\"/><path d=\"M-14 -10c-6 10-6 30 0 40h28c6-10 6-30 0-40z\"/><path d=\"M-8 30v6M8 30v6\"/><path d=\"M-3 0l3 5 3-5\"/></g>\n    <g class=\"owl-eyes\"><circle cx=\"-6\" cy=\"-4\" r=\"5\" fill=\"oklch(0.9 0.14 90)\"/><circle cx=\"6\" cy=\"-4\" r=\"5\" fill=\"oklch(0.9 0.14 90)\"/><circle cx=\"-6\" cy=\"-4\" r=\"2\" fill=\"oklch(0.15 0.02 60)\"/><circle cx=\"6\" cy=\"-4\" r=\"2\" fill=\"oklch(0.15 0.02 60)\"/></g>\n  </g>\n</svg>\n",
  init() {
    // ring ticks: 24 hours from left horizon (sunrise side) over the top
    (function () {
      const ticks = document.getElementById('ticks'), hours = document.getElementById('hours'), R = 760;
      let d = '', labels = '';
      for (let i = 0; i <= 48; i++) {
        const a = Math.PI - (i / 48) * Math.PI, long = i % 4 === 0, r1 = R, r2 = R - (long ? 22 : 10);
        d += `M${(Math.cos(a) * r1).toFixed(1)} ${(-Math.sin(a) * r1).toFixed(1)}L${(Math.cos(a) * r2).toFixed(1)} ${(-Math.sin(a) * r2).toFixed(1)}`;
      }
      ticks.innerHTML = `<path d="${d}"/>`;
      const marks = [[0, '6'], [.25, '9'], [.5, '12'], [.75, '15'], [1, '18']];
      marks.forEach(([f, t]) => { const a = Math.PI - f * Math.PI, r = R - 48; labels += `<text x="${(Math.cos(a) * r).toFixed(1)}" y="${(-Math.sin(a) * r + 7).toFixed(1)}" fill="currentColor">${t}</text>`; });
      hours.innerHTML = labels;
    })();
  },
  keyframes: [
    [0, [0.2, 0.03, 265], [0.24, 0.035, 262], [0.29, 0.035, 258]],
    [4.8, [0.24, 0.04, 270], [0.34, 0.05, 300], [0.48, 0.06, 40]],
    [6.1, [0.58, 0.06, 245], [0.78, 0.06, 60], [0.9, 0.05, 80]],
    [8, [0.78, 0.06, 235], [0.88, 0.035, 220], [0.94, 0.025, 85]],
    [13, [0.8, 0.06, 235], [0.9, 0.03, 220], [0.95, 0.02, 85]],
    [16.6, [0.74, 0.06, 240], [0.86, 0.05, 70], [0.92, 0.05, 80]],
    [17.7, [0.46, 0.07, 285], [0.64, 0.1, 40], [0.78, 0.09, 60]],
    [18.8, [0.27, 0.05, 275], [0.34, 0.05, 295], [0.4, 0.05, 320]],
    [20, [0.2, 0.03, 265], [0.24, 0.035, 262], [0.29, 0.035, 258]],
    [24, [0.2, 0.03, 265], [0.24, 0.035, 262], [0.29, 0.035, 258]],
  ],
    paint(st) {
    const a = Math.PI - st.f * Math.PI, R = 760, x = 800 + Math.cos(a) * R, y = 900 - Math.sin(a) * R;
    const sun = document.getElementById('sun'), moon = document.getElementById('moon');
    sun.setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)})`); moon.setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)})`);
    sun.style.opacity = st.day ? 1 : 0; moon.style.opacity = st.day ? 0 : 1;
    const night = st.phase === 'night', dark = night || st.phase === 'dusk';
    document.getElementById('stars').setAttribute('opacity', night ? 1 : st.phase === 'dusk' ? .45 : 0);
    document.getElementById('owl').setAttribute('opacity', night ? 1 : 0);
    document.getElementById('perched').setAttribute('opacity', st.day ? 1 : 0);
    document.getElementById('flock').style.display = st.day && st.phase !== 'dusk' ? '' : 'none';
    document.querySelector('.scene').style.color = dark ? 'oklch(0.94 0.02 85)' : 'oklch(0.26 0.03 255)';
  },
};
