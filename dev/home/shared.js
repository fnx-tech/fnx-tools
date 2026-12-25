// fnx.tools homepage mockups: content, sky timing and the one shared layout.
// One page, one flat style. The sky is chosen at the bottom; each sky lives in sky-<name>.js and registers
// SKIES.<name> = { svg, init(), keyframes?, paint(state) }. The active sky is window.DIRECTION.
// Prices, weather and Fenix news are sample data for the mockup. The tools are the real built ones, read from
// /tools.json, and open inside the fnx.tools bar (/tools/open.html?<id>).

const STR = {
  en: {
    dir: 'ltr', search: 'Search the web or our tools', go: 'Search', preview: 'Preview time', now: 'Now', provider: 'Search with',
    greet: { morning: 'Good morning', afternoon: 'Good afternoon', evening: 'Good evening', night: 'Good night' },
    city: 'Baghdad', clear: 'Clear', clearNight: 'Clear night', usd: '$100', gold: 'Gold 21k', iqd: 'IQD', sample: 'Sample prices',
    groups: { ai: 'AI', social: 'Social', study: 'Study' }, all: 'All', close: 'Close',
    sky: 'Background', skies: { garden: 'Garden', astrolabe: 'Astrolabe', tigris: 'Tigris' },
    tools: 'Tools', allTools: 'All tools', news: 'From Fenix',
    newsText: 'PDF tools now run fully in your browser. Your files never leave your device.',
    toolMatch: 'Our tools', enter: 'Enter to search the web',
    cats: ['Students', 'Documents', 'Images', 'Developers', 'Security', 'Diagrams', 'Everyday', 'Device tests', 'Privacy'],
  },
  ar: {
    dir: 'rtl', search: 'ابحث في الويب أو في أدواتنا', go: 'بحث', preview: 'معاينة الوقت', now: 'الآن', provider: 'البحث عبر',
    greet: { morning: 'صباح الخير', afternoon: 'نهارك سعيد', evening: 'مساء الخير', night: 'ليلة هادئة' },
    city: 'بغداد', clear: 'صافٍ', clearNight: 'ليلة صافية', usd: '100 دولار', gold: 'ذهب عيار 21', iqd: 'د.ع', sample: 'أسعار تجريبية',
    groups: { ai: 'الذكاء الاصطناعي', social: 'التواصل', study: 'الدراسة' }, all: 'الكل', close: 'إغلاق',
    sky: 'الخلفية', skies: { garden: 'الحديقة', astrolabe: 'الأسطرلاب', tigris: 'دجلة' },
    tools: 'الأدوات', allTools: 'كل الأدوات', news: 'من فينكس',
    newsText: 'أدوات PDF تعمل الآن بالكامل داخل متصفحك، فلا تغادر ملفاتك جهازك.',
    toolMatch: 'من أدواتنا', enter: 'اضغط Enter للبحث في الويب',
    cats: ['للطلبة', 'المستندات', 'الصور', 'للمبرمجين', 'الأمان', 'المخططات', 'أدوات يومية', 'فحص الأجهزة', 'الخصوصية'],
  },
};

const PROVIDERS = [
  ['Google', 'https://www.google.com/search?q='], ['DuckDuckGo', 'https://duckduckgo.com/?q='], ['Bing', 'https://www.bing.com/search?q='],
  ['Startpage', 'https://www.startpage.com/sp/search?query='], ['Brave', 'https://search.brave.com/search?q='],
  ['Wikipedia', 'https://wikipedia.org/w/index.php?search='], ['Scholar', 'https://scholar.google.com/scholar?q='],
];
const GROUPS = {
  ai: [['ChatGPT', 'https://chatgpt.com'], ['Gemini', 'https://gemini.google.com'], ['Claude', 'https://claude.ai'], ['Perplexity', 'https://www.perplexity.ai'],
    ['Copilot', 'https://copilot.microsoft.com'], ['DeepSeek', 'https://chat.deepseek.com'], ['Grok', 'https://grok.com'], ['Le Chat', 'https://chat.mistral.ai']],
  social: [['WhatsApp', 'https://web.whatsapp.com'], ['Telegram', 'https://web.telegram.org'], ['Instagram', 'https://instagram.com'], ['Facebook', 'https://facebook.com'],
    ['YouTube', 'https://youtube.com'], ['X', 'https://x.com'], ['TikTok', 'https://tiktok.com'], ['Snapchat', 'https://snapchat.com'], ['LinkedIn', 'https://linkedin.com'], ['Discord', 'https://discord.com']],
  study: [['Classroom', 'https://classroom.google.com'], ['Scholar', 'https://scholar.google.com'], ['Wikipedia', 'https://wikipedia.org'], ['Khan Academy', 'https://khanacademy.org'],
    ['Coursera', 'https://coursera.org'], ['Edraak', 'https://edraak.org'], ['ResearchGate', 'https://researchgate.net']],
};
// the categories of tool.json, in the order of STR.cats
const CAT_KEYS = ['students', 'documents', 'images', 'developers', 'security', 'diagrams', 'everyday', 'device-tests', 'privacy'];
// [english, arabic, category index, id], filled from /tools.json on load
let TOOLS = [];
const CRYPTO = [['BTC', '67,412', '+1.8'], ['ETH', '2,604', '-0.6'], ['XRP', '0.58', '+3.1']];

// sky colours by hour: [hour, top, middle, bottom] as [L, C, H]
const SKY = [
  [0, [0.17, 0.035, 270], [0.21, 0.04, 268], [0.26, 0.045, 265]],
  [4.8, [0.2, 0.045, 275], [0.3, 0.06, 290], [0.42, 0.08, 330]],
  [6.1, [0.48, 0.09, 260], [0.7, 0.1, 40], [0.83, 0.11, 70]],
  [8, [0.66, 0.12, 238], [0.79, 0.08, 225], [0.88, 0.05, 210]],
  [13, [0.64, 0.13, 240], [0.78, 0.09, 230], [0.9, 0.04, 215]],
  [16.6, [0.6, 0.12, 245], [0.76, 0.1, 60], [0.86, 0.11, 75]],
  [17.7, [0.42, 0.11, 290], [0.6, 0.16, 35], [0.72, 0.15, 55]],
  [18.8, [0.24, 0.07, 280], [0.32, 0.08, 300], [0.4, 0.09, 320]],
  [20, [0.17, 0.035, 270], [0.21, 0.04, 268], [0.26, 0.045, 265]],
  [24, [0.17, 0.035, 270], [0.21, 0.04, 268], [0.26, 0.045, 265]],
];
const RISE = 6.1, SET = 17.7; // Baghdad, mid-October

const lerp = (a, b, t) => a + (b - a) * t;
const lerpHue = (a, b, t) => { let d = ((b - a + 540) % 360) - 180; return (a + d * t + 360) % 360; };
const mixLCH = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerpHue(a[2], b[2], t)];
const oklch = (c, alpha) => `oklch(${c[0].toFixed(3)} ${c[1].toFixed(3)} ${c[2].toFixed(1)}${alpha != null ? ' / ' + alpha : ''})`;

function skyAt(h, frames) {
  frames = frames || SKY;
  let i = frames.findIndex((f) => f[0] > h); if (i < 1) i = 1;
  const a = frames[i - 1], b = frames[i], t = (h - a[0]) / (b[0] - a[0] || 1);
  return [1, 2, 3].map((k) => mixLCH(a[k], b[k], Math.min(1, Math.max(0, t))));
}

function stateAt(h) {
  const day = h >= RISE && h <= SET;
  const f = day ? (h - RISE) / (SET - RISE) : (((h < RISE ? h + 24 : h) - SET) / (24 - SET + RISE));
  const phase = h < RISE - 1 || h >= SET + 1.3 ? 'night' : h < RISE + 1.5 ? 'dawn' : h < SET - 1 ? 'day' : 'dusk';
  const light = day ? Math.sin(Math.PI * f) : 0; // 0 at horizon, 1 at noon
  return { h, day, f, phase, light, sky: skyAt(h, (window.DIRECTION || {}).keyframes) };
}

// ---------- the shared layout ----------
let lang = 'en', provider = 0, previewHour = null, sky = 'astrolabe';
try { lang = localStorage.getItem('fnx-mock-lang') || 'en'; provider = +localStorage.getItem('fnx-mock-provider') || 0; sky = localStorage.getItem('fnx-mock-sky') || 'astrolabe'; } catch (e) {}
const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
// the clock uses 24-hour time with Western digits in both languages, as most Iraqi phones show it
const fmtTime = (d) => d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const nowHour = () => { const d = new Date(); return d.getHours() + d.getMinutes() / 60; };
function currentDate() {
  const d = new Date();
  if (previewHour != null) d.setHours(Math.floor(previewHour), Math.round((previewHour % 1) * 60));
  return d;
}
const hue = (name) => [...name].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 360, 7);
const mono = (name) => `<span class="mono" style="--h:${hue(name)}" aria-hidden="true">${esc(name[0])}</span>`;
const SUN = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="4" fill="currentColor"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>';
const MOON = '<svg viewBox="0 0 24 24" width="18" height="18"><path d="M15 3a9 9 0 1 0 6 13A7 7 0 1 1 15 3z" fill="currentColor"/></svg>';
const SHOW = 6; // shortcuts shown in one row before "All"

function build() {
  const s = STR[lang], app = $('#app');
  document.documentElement.lang = lang; document.documentElement.dir = s.dir;
  const toolName = (t) => (lang === 'ar' ? t[1] : t[0]);

  app.innerHTML = `
  <header class="top">
    <a class="brand" href="/" aria-label="fnx.tools">fnx<span>.tools</span></a>
    <div class="controls">
      <label class="preview"><span>${s.preview}</span><input type="range" min="0" max="23.9" step="0.1" id="hour" aria-label="${s.preview}"></label>
      <button type="button" class="pill" id="nowBtn">${s.now}</button>
      <button type="button" class="pill" id="langBtn" lang="${lang === 'en' ? 'ar' : 'en'}">${lang === 'en' ? 'العربية' : 'English'}</button>
    </div>
  </header>

  <section class="glance" aria-label="Today">
    <div class="chip chip--date"><b id="dGreg"></b><small id="dHijri"></small></div>
    <div class="chip chip--wx"><span class="wxicon" id="wxIcon"></span><b>31°</b><small id="wxText"></small></div>
    <div class="chip chip--prices" title="${s.sample}">
      <span class="pr pr--lead"><small>${s.usd}</small><b>142,250</b><i>${s.iqd}</i></span>
      <span class="pr"><small>${s.gold}</small><b>612,000</b></span>
      ${CRYPTO.map(([t, p, c]) => `<span class="pr pr--coin"><small>${t}</small><b>$${p}</b><em class="${c.startsWith('-') ? 'down' : 'up'}">${c}%</em></span>`).join('')}
    </div>
  </section>

  <section class="center">
    <p class="greet"><span id="greet"></span> · <span class="clock" id="clock"></span></p>
    <form class="search" id="search" role="search">
      <label class="prov"><span class="sr">${s.provider}</span><select id="prov">${PROVIDERS.map((p, i) => `<option value="${i}" ${i === provider ? 'selected' : ''}>${p[0]}</option>`).join('')}</select></label>
      <input id="q" type="search" autocomplete="off" placeholder="${s.search}" aria-label="${s.search}">
      <button type="submit" class="go" aria-label="${s.go}"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg></button>
      <div class="matches" id="matches" hidden></div>
    </form>

    <nav class="groups" aria-label="Shortcuts">
      ${Object.keys(GROUPS).map((g) => `
      <div class="grow">
        <span class="glabel">${s.groups[g]}</span>
        <div class="gitems">${GROUPS[g].slice(0, SHOW).map(([n, u]) => `<a href="${u}" class="sc" title="${esc(n)}">${mono(n)}<span class="scn">${esc(n)}</span></a>`).join('')}</div>
        <button type="button" class="more" data-group="${g}" aria-haspopup="dialog">${s.all} <span class="count">${GROUPS[g].length}</span></button>
      </div>`).join('')}
    </nav>
  </section>

  <section class="bottom">
    <div class="toolsbar">
      <span class="glabel">${s.tools}</span>
      <div class="cats">${s.cats.map((c, i) => (TOOLS.some((t) => t[2] === i) ? `<button type="button" class="cat" data-cat="${i}" aria-haspopup="dialog">${c}</button>` : '')).join('')}</div>
      <button type="button" class="more" data-cat="all" aria-haspopup="dialog">${s.allTools} <span class="count">${TOOLS.length}</span></button>
    </div>
    <p class="news"><b>${s.news}</b> ${s.newsText}</p>
    <div class="skies" role="group" aria-label="${s.sky}"><span class="glabel">${s.sky}</span>${Object.keys(SKIES).map((k) => `<button type="button" class="pill" data-sky="${k}" aria-pressed="${k === sky}">${s.skies[k] || k}</button>`).join('')}</div>
  </section>

  <dialog class="sheet" id="sheet" aria-labelledby="sheetTitle">
    <header><h2 id="sheetTitle"></h2><button type="button" class="pill" id="sheetClose">${s.close}</button></header>
    <div class="sheet__body" id="sheetBody"></div>
  </dialog>`;

  // events
  $('#langBtn').onclick = () => { lang = lang === 'en' ? 'ar' : 'en'; try { localStorage.setItem('fnx-mock-lang', lang); } catch (e) {} build(); };
  $('#prov').onchange = (e) => { provider = +e.target.value; try { localStorage.setItem('fnx-mock-provider', provider); } catch (er) {} };
  const hour = $('#hour');
  hour.value = previewHour != null ? previewHour : nowHour();
  hour.oninput = () => { previewHour = +hour.value; tick(); };
  $('#nowBtn').onclick = () => { previewHour = null; hour.value = nowHour(); tick(); };
  $('#q').oninput = (e) => {
    const q = e.target.value.trim().toLowerCase(), m = $('#matches');
    const hits = q ? TOOLS.filter((t) => (t[0] + ' ' + t[1]).toLowerCase().includes(q)).slice(0, 4) : [];
    m.hidden = !q;
    m.innerHTML = q ? `${hits.length ? `<p class="mh">${s.toolMatch}</p>` + hits.map((t) => `<a href="/tools/open.html?${t[3]}">${esc(toolName(t))}</a>`).join('') : ''}<p class="mf">${s.enter} · ${PROVIDERS[provider][0]}</p>` : '';
  };
  $('#search').onsubmit = (e) => { e.preventDefault(); const q = $('#q').value.trim(); if (q) location.href = PROVIDERS[provider][1] + encodeURIComponent(q); };

  const sheet = $('#sheet');
  const open = (title, html) => { $('#sheetTitle').textContent = title; $('#sheetBody').innerHTML = html; sheet.showModal(); };
  document.querySelectorAll('.more[data-group]').forEach((b) => b.onclick = () => {
    const g = b.dataset.group;
    open(s.groups[g], `<div class="sheet__grid">${GROUPS[g].map(([n, u]) => `<a href="${u}" class="sc sc--big">${mono(n)}<span class="scn">${esc(n)}</span></a>`).join('')}</div>`);
  });
  const toolsHtml = (list) => `<ul class="sheet__list">${list.map((t) => `<li><a href="/tools/open.html?${t[3]}">${esc(toolName(t))}</a><small>${s.cats[t[2]]}</small></li>`).join('')}</ul>`;
  document.querySelectorAll('[data-cat]').forEach((b) => b.onclick = () => {
    const c = b.dataset.cat;
    if (c === 'all') open(s.allTools, toolsHtml(TOOLS)); else open(s.cats[+c], toolsHtml(TOOLS.filter((t) => t[2] === +c)));
  });
  document.querySelectorAll('.skies [data-sky]').forEach((b) => b.onclick = () => setSky(b.dataset.sky));
  $('#sheetClose').onclick = () => sheet.close();
  sheet.onclick = (e) => { if (e.target === sheet) sheet.close(); };
  tick();
}

function tick() {
  const s = STR[lang], d = currentDate(), h = previewHour != null ? previewHour : nowHour(), st = stateAt(h);
  const loc = lang === 'ar' ? 'ar-IQ' : 'en-GB';
  $('#greet').textContent = s.greet[h >= 4 && h < 12 ? 'morning' : h < 17 ? 'afternoon' : h < 21 ? 'evening' : 'night'];
  $('#clock').textContent = fmtTime(d);
  $('#dGreg').textContent = d.toLocaleDateString(loc, { weekday: 'short', day: 'numeric', month: 'short' });
  $('#dHijri').textContent = d.toLocaleDateString(lang === 'ar' ? 'ar-SA-u-ca-islamic-umalqura' : 'en-u-ca-islamic-umalqura', { day: 'numeric', month: 'long' });
  $('#wxText').textContent = s.city + ' · ' + (st.day ? s.clear : s.clearNight);
  $('#wxIcon').innerHTML = st.day ? SUN : MOON;
  const root = document.documentElement;
  root.dataset.phase = st.phase;
  root.style.setProperty('--sky-top', oklch(st.sky[0]));
  root.style.setProperty('--sky-mid', oklch(st.sky[1]));
  root.style.setProperty('--sky-bot', oklch(st.sky[2]));
  root.style.setProperty('--light', st.light.toFixed(3));
  if (window.DIRECTION && window.DIRECTION.paint && document.querySelector('#sceneHost .scene')) window.DIRECTION.paint(st);
}

function setSky(name) {
  if (!SKIES[name]) name = Object.keys(SKIES)[0];
  sky = name; window.DIRECTION = SKIES[name];
  try { localStorage.setItem('fnx-mock-sky', name); } catch (e) {}
  $('#sceneHost').innerHTML = SKIES[name].svg;
  document.documentElement.dataset.sky = name;
  SKIES[name].init();
  document.querySelectorAll('.skies [data-sky]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.sky === name));
  tick();
}

document.addEventListener('DOMContentLoaded', () => {
  window.DIRECTION = SKIES[sky] || SKIES.astrolabe;
  build(); setSky(sky);
  // the real tools: rebuild once the list arrives
  fetch('/tools.json', { cache: 'no-store' })
    .then((r) => r.json())
    .then(({ tools }) => {
      TOOLS = tools.map((t) => [t.name.en, t.name.ar, CAT_KEYS.indexOf(t.category), t.id]).sort((a, b) => a[0].localeCompare(b[0]));
      build(); setSky(sky);
    })
    .catch(() => {});
  setInterval(() => { if (previewHour == null) tick(); }, 30000);
});
