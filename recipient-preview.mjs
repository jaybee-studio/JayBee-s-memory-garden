/* Recipient preview: read-only presentation of the real builder form.
 * No requests, uploads, persistence, order or payment changes. */
const TTL = 2 * 60 * 60 * 1000;
const allowedPhotos = new Set(['image/jpeg', 'image/png', 'image/webp']);
const demoLetter = 'Чамтай учирсан өдрөөс хойш энгийн мөч бүр минь илүү нандин болсон. Хамтдаа бүтээсэн дурсамж бүртээ баярлалаа.';

export function elapsedDays(since, now = Date.now()) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(since ?? '')) return null;
  const d = new Date(since + 'T00:00:00+08:00');
  if (!Number.isFinite(d.getTime()) || d.getTime() > now ||
      new Date(d.getTime() + 8 * 3600000).toISOString().slice(0, 10) !== since) return null;
  return Math.floor((now - d.getTime()) / 86400000);
}

function mountPreview() {
  const section = document.getElementById('gardenBuilder');
  const form = document.getElementById('builderForm');
  if (!section || !form || !section.contains(form)) return false;
  if (section.querySelector('.rp-layout')) return true;

  const layout = document.createElement('div');
  layout.className = 'rp-layout';
  form.before(layout);
  layout.append(form);
  const aside = document.createElement('aside');
  aside.className = 'rp-preview';
  aside.setAttribute('aria-label', 'Хүлээн авагчийн утсан дээрх урьдчилсан харагдац');
  // This template is static. Every form value below is assigned using textContent.
  aside.innerHTML = `<div class="rp-head"><span class="rp-live"><span aria-hidden="true"></span> ШУУД УРЬДЧИЛСАН ХАРАГДАЦ</span><strong>Хүлээн авагчийн утсанд</strong><span class="rp-sample" data-rp="state">Жишээ мэдээлэл · өөрийн мэдээллээ оруулна уу</span></div>
  <div class="rp-device" data-rp="phone" data-tier="0">
    <div class="rp-screen">
      <span class="rp-notch" aria-hidden="true"></span>
      <div class="rp-story"><span class="rp-brand">DURSAMJ.ONLINE</span><span class="rp-tag" data-rp="tier"></span>
        <span class="rp-ornament" aria-hidden="true">✧ ━ ✧ ━ ✧</span>
        <div class="rp-names" data-rp="names">А &amp; Б</div>
        <span class="rp-dedication">Хамтдаа бүтээсэн нандин дурсамж</span>
        <div class="rp-photo" data-rp="photoFrame"><img data-rp="photo" alt="Таны сонгосон эхний зураг" hidden><div class="rp-photo-placeholder" data-rp="photoPlaceholder"><span aria-hidden="true">♡</span><span data-rp="photoText">Таны зураг энд харагдана</span></div></div>
        <span class="rp-date" data-rp="date">Танилцсан огноогоо оруулна уу</span>
        <span class="rp-days" data-rp="days" hidden></span>
        <div class="rp-letter"><button type="button" class="rp-letter-toggle" data-rp="letterToggle" aria-expanded="false" aria-controls="recipientPreviewLetter"><span class="rp-envelope" aria-hidden="true"><span>♥</span></span><span data-rp="buttonText">Захидлыг нээх</span></button>
          <div class="rp-letter-page" id="recipientPreviewLetter" data-rp="letterPage" hidden>
            <span class="rp-letter-type" data-rp="letterType">ЖИШЭЭ ЗАХИДАЛ</span><span class="rp-letter-body" data-rp="letterBody"></span>
            <div class="rp-letter-nav" data-rp="letterNav" hidden><button type="button" data-rp="prevLetter" aria-label="Өмнөх захидал">←</button><span data-rp="letterNo"></span><button type="button" data-rp="nextLetter" aria-label="Дараах захидал">→</button></div>
          </div>
        </div>
        <span class="rp-signature">Танд зориулсан нандин бэлэг ✦</span>
      </div>
      <span class="rp-home" aria-hidden="true"></span>
    </div>
  </div>
  <div class="rp-footer"><span data-rp="price"></span><span>Энэ нь утсан дээрх жишээ харагдац. Бүрэн бүтээлээ доорх урьдчилж харах товчоор бэлтгэнэ.</span></div>`;
  layout.append(aside);
  const e = key => aside.querySelector('[data-rp="' + key + '"]');
  const photo = e('photo');
  const photoInput = form.elements.photos;
  let currentFile = null, expiredFile = null, url = '', timer = null, letterIndex = 0;
  let letters = [];
  let open = false;

  function releasePhoto({expired=false}={}) {
    if (timer !== null) clearTimeout(timer);
    timer = null;
    if (url) URL.revokeObjectURL(url);
    url = '';
    if (expired) expiredFile = currentFile;
    else currentFile = null;
    photo.removeAttribute('src');
    photo.hidden = true;
    e('photoPlaceholder').hidden = false;
  }

  function setPhoto(file) {
    if (file === currentFile) return;
    releasePhoto();
    if (!file || file === expiredFile || !allowedPhotos.has(file.type) || file.size > 8 * 1024 * 1024) return;
    currentFile = file;
    try {
      url = URL.createObjectURL(file);
      photo.src = url;
      photo.hidden = false;
      e('photoPlaceholder').hidden = true;
      timer = setTimeout(() => {
        releasePhoto({expired:true});
        e('photoText').textContent = 'Зургаа дахин сонгоно уу';
      }, TTL);
    } catch {
      releasePhoto({expired:true});
    }
  }
  photo.addEventListener('error', () => {
    releasePhoto({expired:true});
    e('photoText').textContent = 'Зургийг харуулах боломжгүй байна';
  });

  function renderLetter() {
    const has = letters.length > 0;
    letterIndex = has ? Math.max(0, Math.min(letterIndex, letters.length - 1)) : 0;
    e('letterBody').textContent = has ? letters[letterIndex] : demoLetter;
    e('letterType').textContent = has ? 'НАНДИН ЗАХИДАЛ' : 'ЖИШЭЭ ЗАХИДАЛ';
    e('letterNav').hidden = letters.length < 2;
    e('letterNo').textContent = (letterIndex + 1) + ' / ' + letters.length;
    e('prevLetter').disabled = letterIndex === 0;
    e('nextLetter').disabled = !has || letterIndex === letters.length - 1;
  }

  function setOpen(value) {
    open = value;
    e('letterPage').hidden = !open;
    e('letterToggle').setAttribute('aria-expanded', String(open));
    e('buttonText').textContent = open ? 'Захидлыг хаах' : 'Захидлыг нээх';
    e('letterToggle').classList.toggle('rp-open', open);
    if (open) renderLetter();
  }
  e('letterToggle').addEventListener('click', () => setOpen(!open));
  e('prevLetter').addEventListener('click', () => { letterIndex--; renderLetter(); });
  e('nextLetter').addEventListener('click', () => { letterIndex++; renderLetter(); });

  function sync() {
    const tier = form.elements.tier;
    const option = tier.selectedOptions[0];
    const parts = (option?.textContent ?? '').split(' · ');
    e('tier').textContent = parts[0] || 'Бэлгээ сонгоно уу';
    e('price').textContent = parts.slice(1).join(' · ') || '';
    e('phone').dataset.tier = ['0','1','2'].includes(tier.value) ? tier.value : '0';
    const names = form.elements.names.value.trim();
    e('names').textContent = names || 'А & Б';
    const since = form.elements.since.value;
    const days = elapsedDays(since);
    e('date').textContent = days === null ? 'Танилцсан огноогоо оруулна уу' : since.replaceAll('-', '.');
    e('days').hidden = days === null;
    e('days').textContent = days === null ? '' : new Intl.NumberFormat('mn-MN').format(days) + ' өдөр хамтдаа';
    const files = Array.from(photoInput.files || []);
    const selected = files[0] ?? null;
    setPhoto(selected);
    if (!url) {
      e('photoText').textContent = selected && selected === expiredFile
        ? 'Зургийн харагдац дууссан · дахин сонгоно уу'
        : selected ? 'Зургийг шалгана уу' : 'Таны зураг энд харагдана';
    }
    letters = Array.from(form.querySelectorAll('#letterFields textarea'))
      .map(field => field.value.trim()).filter(Boolean);
    renderLetter();
    const allFilled = Boolean(names && days !== null && url);
    e('state').textContent = allFilled ? 'Таны мэдээллээр · зөвхөн энэ төхөөрөмжид' :
      names || since || files.length || letters.length ? 'Таны мэдээллээр · дутуу хэсэгт жишээ утга' :
        'Жишээ мэдээлэл · өөрийн мэдээллээ оруулна уу';
  }
  let queued = false;
  function schedule() {
    if (queued) return;
    queued = true;
    queueMicrotask(() => { queued = false; sync(); });
  }
  // The builder itself also modifies letter fields and tier programmatically.
  // Read changes after its own handlers. No input values are mutated here.
  form.addEventListener('input', schedule);
  form.addEventListener('change', event => {
    if (event.target === photoInput) {
      releasePhoto();
      expiredFile = null;
    }
    schedule();
  });
  form.addEventListener('click', schedule);
  form.addEventListener('reset', () => {
    releasePhoto();
    expiredFile = null;
    letterIndex = 0;
    setOpen(false);
    schedule();
  });
  const clearButton = section.querySelector('#builderClear');
  clearButton?.addEventListener('click', schedule);
  const fields = form.querySelector('#letterFields');
  const status = section.querySelector('#builderStatus');
  const observer = new MutationObserver(schedule);
  if (fields) observer.observe(fields, {childList:true});
  if (status) observer.observe(status, {childList:true,subtree:true,characterData:true});
  window.addEventListener('pagehide', () => releasePhoto({expired:true}));
  window.addEventListener('pageshow', schedule);
  sync();
  return true;
}

if (typeof document !== 'undefined' && !mountPreview()) {
  const wait = new MutationObserver(() => {
    if (mountPreview()) wait.disconnect();
  });
  wait.observe(document.documentElement, {childList:true,subtree:true});
}
