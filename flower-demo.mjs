const MEMORIES = Object.freeze([
  { title: 'Анх уулзсан өдөр', time: 'ТЭР НАНДИН ӨДӨР', text: 'Анх уулзахад чинь цаг хугацаа түр зогсчихсон юм шиг санагдсан. Тэр өдрөөс хойш чамтай өнгөрүүлэх мөч бүр миний хувьд нандин болсон.', color: 'rose' },
  { title: 'Анхны аялал', time: 'ХАМТЫН АНХНЫ АЯЛАЛ', text: 'Замдаа төөрсөн ч инээлдээд л явж билээ. Хаашаа явснаас илүүтэй хамтдаа явсан нь хамгийн сайхан дурсамж байлаа.', color: 'gold' },
  { title: 'Чиний инээмсэглэл', time: 'ӨДӨР БҮР', text: 'Ядарсан өдрийн төгсгөлд чиний инээмсэглэлийг харахад сэтгэл минь амардаг. Чи энгийн өдрийг хүртэл онцгой болгож чаддаг.', color: 'cream' },
  { title: 'Жижигхэн амлалт', time: 'БИДНИЙ МӨРӨӨДӨЛ', text: 'Хэцүү байсан ч бие биенээ сонсож, баяртай байсан ч хамтдаа инээж явахаа амласан тэр мөчөө би үргэлж нандигнана.', color: 'peach' },
  { title: 'Өнөөдөр', time: 'ЧАМД ЗОРИУЛАВ', text: 'Хамтдаа бүтээсэн бүх дурсамждаа баярлалаа. Өнөөдөр, маргааш, ирээдүйд чамтай хамт шинэ түүхүүд бүтээхийг хүсэж байна. ♡', color: 'sage' },
]);
const DEMO_DATE = '2024-02-14';
const DEMO_KEY = 'dursamj:flower-demo:v1';
const formatDays = new Intl.NumberFormat('mn-MN');
const localToday = (now = new Date()) => [now.getFullYear(), String(now.getMonth() + 1).padStart(2, '0'), String(now.getDate()).padStart(2, '0')].join('-');

function utcDay(iso) {
  if (typeof iso !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return NaN;
  const [y, m, d] = iso.split('-').map(Number);
  const date = new Date(0);
  date.setUTCFullYear(y, m - 1, d);
  date.setUTCHours(0, 0, 0, 0);
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d ? date.getTime() : NaN;
}
export function calendarDays(from, to = localToday()) {
  const start = utcDay(from), end = utcDay(to);
  if (!Number.isFinite(start) || !Number.isFinite(end) || start > end) return null;
  return Math.round((end - start) / 86400000);
}
function safeSessionRead() {
  try {
    const raw = JSON.parse(sessionStorage.getItem(DEMO_KEY) || '{}');
    const opened = new Set((Array.isArray(raw.opened) ? raw.opened : []).filter(n => Number.isInteger(n) && n >= 0 && n < MEMORIES.length));
    return { opened, active: opened.has(raw.active) ? raw.active : null };
  } catch { return { opened: new Set(), active: null }; }
}
function safeSessionWrite(state) {
  try { sessionStorage.setItem(DEMO_KEY, JSON.stringify({ opened: [...state.opened], active: state.active })); } catch {}
}
const flowerSvg = '<svg viewBox="0 0 64 64" fill="none" aria-hidden="true" focusable="false"><g fill="currentColor"><ellipse cx="32" cy="13.5" rx="8.1" ry="12.5"/><ellipse cx="32" cy="13.5" rx="8.1" ry="12.5" transform="rotate(60 32 32)"/><ellipse cx="32" cy="13.5" rx="8.1" ry="12.5" transform="rotate(120 32 32)"/><ellipse cx="32" cy="13.5" rx="8.1" ry="12.5" transform="rotate(180 32 32)"/><ellipse cx="32" cy="13.5" rx="8.1" ry="12.5" transform="rotate(240 32 32)"/><ellipse cx="32" cy="13.5" rx="8.1" ry="12.5" transform="rotate(300 32 32)"/></g><circle cx="32" cy="32" r="9.5" fill="#d8ad66" stroke="#ffe8ae" stroke-width="2"/><circle cx="32" cy="32" r="3.5" fill="#8b6c36"/></svg>';

function mountFlowerDemo() {
  if (document.getElementById('dg-flower-demo')) return;
  const packages = document.getElementById('packages');
  const quick = document.getElementById('quick-gifts');
  if (!packages) return;
  const section = document.createElement('section');
  section.id = 'dg-flower-demo';
  section.className = 'dg-fd';
  section.setAttribute('aria-labelledby', 'dg-fd-heading');
  section.innerHTML = `
  <header class="dg-fd-intro">
    <div class="dg-fd-eyebrow"><span aria-hidden="true">✧</span> БЭЛГИЙН НАНДИН МӨЧ · ҮНЭГҮЙ ЖИШЭЭ</div>
    <h2 id="dg-fd-heading">Эхлээд өөрөө <em>нээж үзээрэй.</em></h2>
    <p>Цэцэг бүрийн цаана нэг нандин дурсамж бий. Аль нэгийг нь дарж нээгээд хайртай хүндээ бэлэглэх мөчөө төсөөлөөрэй.</p>
  </header>
  <div class="dg-fd-grid">
    <div class="dg-fd-garden">
      <div class="dg-fd-garden-top">
        <div><span class="dg-fd-kicker">ТАНЫ НЭЭХ БЭЛЭГ</span><p>Таван нандин дурсамж</p></div>
        <div class="dg-fd-counter" role="status" aria-live="polite">Нээсэн цэцэг: <strong id="dg-fd-opened">0</strong><span> / 5</span></div>
      </div>
      <div id="dg-fd-flowers" class="dg-fd-flowers" role="group" aria-label="Жишээ дурсамжийн таван цэцэг">
        ${MEMORIES.map((m, i) => `<button type="button" class="dg-fd-flower dg-fd-flower-${m.color}" data-memory="${i}" aria-label="${m.title} — дурсамжийг нээх" aria-controls="dg-fd-story" aria-pressed="false"><span class="dg-fd-flower-ring" aria-hidden="true">${flowerSvg}<span class="dg-fd-check">✓</span></span><span class="dg-fd-stem" aria-hidden="true"></span><span class="dg-fd-flower-caption">${m.title}</span></button>`).join('')}
      </div>
      <footer class="dg-fd-garden-bottom">
        <span>Цэцэг дээр дарж дурсамжаа нээгээрэй.</span>
        <button type="button" id="dg-fd-reset" class="dg-fd-reset" disabled>Дахин эхлэх ↻</button>
      </footer>
    </div>
    <div class="dg-fd-detail">
      <article class="dg-fd-story" id="dg-fd-story" aria-live="polite" aria-atomic="true">
        <div class="dg-fd-kicker" id="dg-fd-story-time"><span aria-hidden="true">✧</span> ТАНЫ ДУРСАМЖ</div>
        <h3 id="dg-fd-story-title">Нандигнах түүх бүр цэцэглэнэ.</h3>
        <p id="dg-fd-story-text">Таван цэцгийн аль нэгийг сонгоорой. Нээгдэх богинохон захидлууд нь жишээ бөгөөд та өөрийн бэлэгтээ зураг, үгээ оруулж болно.</p>
        <div class="dg-fd-progress" aria-hidden="true">${MEMORIES.map(() => '<span></span>').join('')}</div><button type="button" class="dg-fd-next" id="dg-fd-next" hidden>Дараагийн цэцгийг нээх →</button>
      </article>
      <div class="dg-fd-date">
        <p class="dg-fd-date-label">Хамтдаа өнгөрүүлсэн хугацаа</p>
        <p class="dg-fd-days" aria-live="polite" aria-atomic="true"><strong id="dg-fd-days">—</strong> <span>өдөр</span></p>
        <label for="dg-fd-date-input">Анх танилцсан өдөр</label>
        <input id="dg-fd-date-input" type="date" min="1900-01-01" max="${localToday()}" value="${DEMO_DATE}" aria-describedby="dg-fd-date-help">
        <p id="dg-fd-date-help">Жишээ огноог өөрчлөн тоолуураа туршаарай. Огноо зөвхөн энэ хуудсан дээр тооцогдоно.</p>
      </div>
      <a class="dg-fd-cta" href="#packages"><span>Өөрийн бэлгийг бүтээх</span><span aria-hidden="true">→</span></a>
    </div>
  </div>`;
  if (quick && quick.parentNode === packages.parentNode && quick.nextElementSibling === packages) quick.after(section);
  else packages.before(section);
  const q = (s) => section.querySelector(s);
  const buttons = [...section.querySelectorAll('[data-memory]')];
  const state = safeSessionRead();
  const progress = [...section.querySelectorAll('.dg-fd-progress span')];
  const date = q('#dg-fd-date-input');
  function render() {
    const item = state.active === null ? null : MEMORIES[state.active];
    q('#dg-fd-opened').textContent = String(state.opened.size);
    q('#dg-fd-reset').disabled = state.opened.size === 0;
    q('#dg-fd-next').hidden = state.opened.size === 0 || state.opened.size === MEMORIES.length;
    buttons.forEach((button, i) => {
      const visited = state.opened.has(i);
      button.dataset.opened = visited ? 'true' : 'false';
      button.setAttribute('aria-pressed', String(state.active === i));
      button.setAttribute('aria-label', `${MEMORIES[i].title} — ${visited ? 'нээсэн дурсамж, дахин унших' : 'дурсамжийг нээх'}`);
    });
    progress.forEach((segment, i) => { segment.dataset.opened = String(state.opened.has(i)); });
    q('#dg-fd-story-time').textContent = item ? item.time : '✧ ТАНЫ ДУРСАМЖ';
    q('#dg-fd-story-title').textContent = item ? item.title : 'Нандигнах түүх бүр цэцэглэнэ.';
    q('#dg-fd-story-text').textContent = item ? item.text : 'Таван цэцгийн аль нэгийг сонгоорой. Нээгдэх богинохон захидлууд нь жишээ бөгөөд та өөрийн бэлэгтээ зураг, үгээ оруулж болно.';
  }
  const openMemory = (i, reveal) => {
    state.active = i; state.opened.add(i); safeSessionWrite(state); render();
    if(reveal && window.matchMedia('(max-width:600px)').matches){const story=q('#dg-fd-story');const area=story.getBoundingClientRect();if(area.bottom>window.innerHeight || area.top<0)story.scrollIntoView({block:'nearest',behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});}
  };
  buttons.forEach((button, i) => button.addEventListener('click', () => openMemory(i,true)));
  q('#dg-fd-next').addEventListener('click', () => {const next=MEMORIES.findIndex((_,i)=>!state.opened.has(i));if(next>=0)openMemory(next,false);});
  q('#dg-fd-reset').addEventListener('click', () => {
    state.opened.clear();
    state.active = null;
    safeSessionWrite(state);
    render();
    buttons[0].focus({ preventScroll: true });
  });
  function updateDate() {
    const today = localToday();
    date.max = today;
    const count = calendarDays(date.value, today);
    q('#dg-fd-days').textContent = count === null ? '—' : formatDays.format(count);
    q('#dg-fd-date-help').textContent = count === null
      ? 'Өнөөдрөөс өмнөх хүчинтэй огноо сонгоорой.'
      : 'Жишээ огноог өөрчлөн тоолуураа туршаарай. Огноо зөвхөн энэ хуудсан дээр тооцогдоно.';
  }
  date.addEventListener('input', updateDate);
  date.addEventListener('change', updateDate);
  updateDate();
  setInterval(updateDate, 60000);
  render();
}
if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mountFlowerDemo, { once: true });
  else mountFlowerDemo();
}
