import firebaseConfig from '../CP/firebase-config.js';

const $ = (id) => document.getElementById(id);
const VER = '10.14.1';
const CDN = `https://www.gstatic.com/firebasejs/${VER}`;
const configured = !!(firebaseConfig && firebaseConfig.apiKey && !String(firebaseConfig.apiKey).includes('${') && firebaseConfig.projectId);

const el = (tag, props = {}, ...kids) => {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === 'class') n.className = v;
    else if (k === 'text') n.textContent = v;
    else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
    else n.setAttribute(k, v);
  }
  kids.flat().forEach((c) => c != null && n.append(c));
  return n;
};
const safeUrl = (u) => {
  try {
    const x = new URL(u, location.href);
    return ['http:', 'https:', 'tel:', 'mailto:'].includes(x.protocol) ? x.href : null;
  } catch (_) {
    return null;
  }
};
const digits = (s) => String(s).replace(/[^0-9]/g, '');
const tgUrl = (v) => (/^https?:/i.test(v) ? v : 'https://t.me/' + String(v).replace('@', ''));

const fromValue = (v) => {
  if (!v) return null;
  if ('stringValue' in v) return v.stringValue;
  if ('booleanValue' in v) return v.booleanValue;
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return v.doubleValue;
  if ('arrayValue' in v) return (v.arrayValue.values || []).map(fromValue);
  return null;
};
const fromFields = (f = {}) => Object.fromEntries(Object.entries(f).map(([k, v]) => [k, fromValue(v)]));
const rest = async (path) => {
  const r = await fetch(`https://firestore.googleapis.com/v1/projects/${encodeURIComponent(firebaseConfig.projectId)}/databases/(default)/documents/${path}${path.includes('?') ? '&' : '?'}key=${encodeURIComponent(firebaseConfig.apiKey)}`, { cache: 'no-store' });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  return r.json();
};

const LINK_ICONS = { website: '🌐', facebook_page: '📘', facebook_group: '👥', whatsapp_channel: '📢', whatsapp_group: '💬', telegram: '✈️', youtube: '▶️', instagram: '📷', tiktok: '🎵', x: '✖️', other: '🔗' };
const LINK_LABELS = { website: 'موقع إلكتروني', facebook_page: 'صفحة فيسبوك', facebook_group: 'مجموعة فيسبوك', whatsapp_channel: 'قناة واتساب', whatsapp_group: 'مجموعة واتساب', telegram: 'تيليجرام', youtube: 'يوتيوب', instagram: 'إنستغرام', tiktok: 'تيك توك', x: 'منصة X', other: 'رابط آخر' };

const row = (icon, title, sub, href) => {
  const url = safeUrl(href);
  const inner = [el('i', { text: icon, 'aria-hidden': 'true' }), el('div', {}, el('b', { text: title }), sub ? el('span', { text: sub }) : null)];
  return url ? el('a', { class: 'crow', href: url, target: '_blank', rel: 'noopener noreferrer' }, ...inner) : el('div', { class: 'crow' }, ...inner);
};

let support = {};
async function loadPublic() {
  const rows = $('supportRows');
  if (!configured) {
    rows.replaceChildren(el('p', { class: 'cnone', text: 'بيانات التواصل غير متاحة حالياً. راسلنا من داخل التطبيق.' }));
    return;
  }
  try {
    const d = await rest('settings/support');
    support = fromFields(d.fields);
  } catch (_) {
    support = {};
  }
  const s = (k) => String(support[k] || '').trim();
  if (s('hours')) { $('supportHours').textContent = 'ساعات العمل: ' + s('hours'); $('supportHours').hidden = false; }
  if (s('note')) { $('supportNote').textContent = s('note'); $('supportNote').hidden = false; }
  const list = [];
  if (s('whatsapp')) list.push(row('💬', 'واتساب', s('whatsapp'), 'https://wa.me/' + digits(s('whatsapp'))));
  if (s('phone')) list.push(row('📞', 'اتصال هاتفي', s('phone'), 'tel:' + s('phone').replace(/\s/g, '')));
  if (s('email')) list.push(row('✉️', 'البريد الإلكتروني', s('email'), 'mailto:' + s('email')));
  if (s('telegram')) list.push(row('✈️', 'تيليجرام', s('telegram'), tgUrl(s('telegram'))));
  if (s('facebook')) list.push(row('📘', 'فيسبوك', s('facebook'), s('facebook')));
  rows.replaceChildren(...(list.length ? list : [el('p', { class: 'cnone', text: 'سيضيف المشرفون بيانات التواصل قريباً.' })]));

  try {
    const d = await rest('community_links?pageSize=100');
    const links = (d.documents || [])
      .map((x) => fromFields(x.fields))
      .filter((x) => x.active !== false && x.url)
      .sort((a, b) => (a.order || 0) - (b.order || 0));
    if (links.length) {
      $('linkRows').replaceChildren(...links.map((l) => row(LINK_ICONS[l.type] || '🔗', l.title || LINK_LABELS[l.type] || 'رابط', l.description || LINK_LABELS[l.type] || '', l.url)));
      $('linksCard').hidden = false;
    }
  } catch (_) {
  }
}

let fb = null; 
async function sdk() {
  if (fb) return fb;
  const [app, authMod, fsMod] = await Promise.all([import(`${CDN}/firebase-app.js`), import(`${CDN}/firebase-auth.js`), import(`${CDN}/firebase-firestore.js`)]);
  const a = app.initializeApp(firebaseConfig, 'site');
  fb = {
    ...authMod,
    ...fsMod,
    app: a,
    auth: authMod.getAuth(a),
    db: fsMod.initializeFirestore(a, { experimentalAutoDetectLongPolling: true }),
  };
  return fb;
}

const panel = () => $('chatPanel');
let unsub = null;
const closePanel = () => {
  if (unsub) { unsub(); unsub = null; }
  panel().hidden = true;
  panel().replaceChildren();
};
const head = (title) => el('div', { class: 'chathead' }, el('span', { text: title }), el('button', { type: 'button', 'aria-label': 'إغلاق', text: '✕', onclick: closePanel }));

const authMsg = (e) =>
  ({
    'auth/invalid-credential': 'البريد الإلكتروني أو كلمة المرور غير صحيحة',
    'auth/wrong-password': 'كلمة المرور غير صحيحة',
    'auth/user-not-found': 'لا يوجد حساب بهذا البريد',
    'auth/invalid-email': 'صيغة البريد الإلكتروني غير صحيحة',
    'auth/too-many-requests': 'محاولات كثيرة، حاول لاحقاً',
    'auth/popup-blocked': 'المتصفح حجب نافذة Google. اسمح بالنوافذ المنبثقة ثم أعد المحاولة',
    'auth/unauthorized-domain': 'هذا النطاق غير مصرّح به لتسجيل الدخول. تواصل معنا عبر القنوات الأخرى',
    'auth/network-request-failed': 'تعذّر الاتصال بالإنترنت',
  })[e && e.code] || 'تعذّر تسجيل الدخول، حاول مرة أخرى';

function showLogin(f) {
  const err = el('p', { class: 'err', role: 'alert', hidden: '' });
  const email = el('input', { type: 'email', placeholder: 'البريد الإلكتروني', autocomplete: 'username', dir: 'ltr', required: '' });
  const pass = el('input', { type: 'password', placeholder: 'كلمة المرور', autocomplete: 'current-password', dir: 'ltr', required: '' });
  const fail = (e) => {
    if (e && ['auth/popup-closed-by-user', 'auth/cancelled-popup-request'].includes(e.code)) return;
    err.textContent = authMsg(e);
    err.hidden = false;
  };
  const google = el('button', { type: 'button', class: 'btn ghost', onclick: async () => {
    err.hidden = true;
    try {
      const p = new f.GoogleAuthProvider();
      p.setCustomParameters({ prompt: 'select_account' });
      await f.signInWithPopup(f.auth, p);
    } catch (e) { fail(e); }
  } }, '🔐 المتابعة باستخدام Google');
  const form = el('form', { class: 'chatauth', onsubmit: async (ev) => {
    ev.preventDefault();
    err.hidden = true;
    try { await f.signInWithEmailAndPassword(f.auth, email.value.trim(), pass.value); } catch (e) { fail(e); }
  } },
  el('p', { text: 'سجّل الدخول بحسابك في الزويج السوداني لنتابع معك. محادثتك تظهر أيضاً في التطبيق.' }),
  err, google, el('small', { text: 'أو بالبريد الإلكتروني' }), email, pass, el('button', { class: 'btn gold', text: 'تسجيل الدخول' }));
  panel().replaceChildren(head('الدعم الفني'), form);
}

async function showChat(f, user) {
  const ref = f.doc(f.db, 'support_chats', user.uid);
  const body = el('div', { class: 'chatbody', role: 'log', 'aria-live': 'polite' });
  const input = el('input', { type: 'text', placeholder: 'اكتب رسالتك…', maxlength: '1000', 'aria-label': 'رسالتك' });
  const send = el('button', { class: 'btn gold', text: 'إرسال' });
  const file = el('input', { type: 'file', accept: 'image/*,video/*', hidden: '', onchange: () => { clip.textContent = file.files[0] ? '✅' : '📎'; } });
  const clip = el('button', { type: 'button', class: 'btn ghost', 'aria-label': 'إرفاق صورة أو فيديو', text: '📎', onclick: () => file.click() });
  const form = el('form', { class: 'chatform', onsubmit: async (ev) => {
    ev.preventDefault();
    const text = input.value.trim();
    const picked = file.files[0];
    if (!text && !picked) return;
    send.disabled = true;
    try {
      let media = {};
      if (picked) {
        const { uploadMedia } = await import('./media.js?v=20270101');
        media = await uploadMedia(f.app, picked, user.uid, user.uid);
      }
      const preview = text || (media.video ? '🎥 فيديو' : '📷 صورة');
      let name = user.displayName || (user.email || '').split('@')[0] || 'زائر الموقع';
      try { const u = await f.getDoc(f.doc(f.db, 'users', user.uid)); if (u.exists() && u.data().displayName) name = u.data().displayName; } catch (_) {}
      const b = f.writeBatch(f.db);
      b.set(ref, { uid: user.uid, userName: name, lastMessage: preview, lastFrom: 'user', lastMessageAt: f.serverTimestamp(), status: 'open', unreadAdmin: f.increment(1) }, { merge: true });
      b.set(f.doc(f.collection(ref, 'messages')), { senderId: user.uid, fromAdmin: false, text, ...media, createdAt: f.serverTimestamp() });
      await b.commit();
      input.value = '';
      file.value = '';
      clip.textContent = '📎';
    } catch (e) {
      body.prepend(el('div', { class: 'msg them', text: 'تعذّر الإرسال، تحقق من اتصالك أو من حالة حسابك ثم أعد المحاولة.' }));
    } finally { send.disabled = false; input.focus(); }
  } }, file, clip, input, send);
  const out = el('button', { type: 'button', 'aria-label': 'تسجيل الخروج', title: 'تسجيل الخروج', text: '⎋', onclick: () => f.signOut(f.auth) });
  const h = head('محادثة الدعم الفني');
  h.insertBefore(out, h.lastChild);
  panel().replaceChildren(h, body, form);
  input.focus();

  const q = f.query(f.collection(ref, 'messages'), f.orderBy('createdAt', 'desc'), f.limit(200));
  unsub = f.onSnapshot(q, (snap) => {
    const items = snap.docs.map((d) => d.data());
    body.replaceChildren(...(items.length ? items.map((m) => {
      const t = m.createdAt && m.createdAt.toDate ? m.createdAt.toDate().toLocaleString('ar', { hour: '2-digit', minute: '2-digit', day: 'numeric', month: 'short' }) : '';
      return el('div', { class: 'msg ' + (m.fromAdmin ? 'them' : 'me') }, m.fromAdmin && m.adminName ? el('small', { text: m.adminName }) : null, /^data:image\/jpeg;base64,/.test(m.image || '') ? el('img', { src: m.image, alt: 'صورة', style: 'max-width:100%;border-radius:8px;display:block' }) : null, String(m.video || '').startsWith('https://firebasestorage.googleapis.com/') ? el('video', { src: m.video, controls: '', preload: 'metadata', style: 'max-width:100%;display:block' }) : null, String(m.text || ''), t ? el('small', { text: t }) : null);
    }) : [el('p', { class: 'cnone', text: 'اكتب رسالتك وسيرد عليك فريق الدعم في أقرب وقت.' })]));
    f.updateDoc(ref, { unreadUser: 0 }).catch(() => {});
  }, () => body.replaceChildren(el('p', { class: 'cnone', text: 'تعذّر تحميل المحادثة. تأكد أن حسابك غير موقوف.' })));
}

async function openHuman() {
  const p = panel();
  p.hidden = false;
  p.replaceChildren(head('الدعم الفني'), el('p', { class: 'cnone', text: 'جارٍ التحميل…' }));
  try {
    const f = await sdk();
    if (!f._bound) {
      f._bound = true;
      f.onAuthStateChanged(f.auth, (u) => {
        if (p.hidden) return;
        if (unsub) { unsub(); unsub = null; }
        u ? showChat(f, u) : showLogin(f);
      });
    } else {
      f.auth.currentUser ? showChat(f, f.auth.currentUser) : showLogin(f);
    }
  } catch (_) {
    p.replaceChildren(head('الدعم الفني'), el('p', { class: 'cnone', text: 'تعذّر الاتصال بالخادم. تحقق من الإنترنت أو استخدم قنوات التواصل الأخرى.' }));
  }
}

let kb = null;
async function openBot() {
  const p = panel();
  if (unsub) { unsub(); unsub = null; }
  p.hidden = false;
  const body = el('div', { class: 'chatbody', role: 'log', 'aria-live': 'polite' });
  const input = el('input', { type: 'text', placeholder: 'اكتب سؤالك…', maxlength: '200', 'aria-label': 'سؤالك' });
  const say = (cls, ...kids) => {
    body.prepend(el('div', { class: 'msg ' + cls }, ...kids));
  };
  const ask = async (q) => {
    if (!q) return;
    say('me', q);
    input.value = '';
    try {
      kb = kb || await loadKb();
    } catch (_) {
      say('them', 'تعذّر تحميل الإجابات، حاول مرة أخرى.');
      return;
    }
    const found = search(kb, q);
    if (!found.length) {
      say('them', 'لم أجد إجابة مناسبة. أعد صياغة السؤال أو تحدث مع مشرف.');
      return;
    }
    say('them', el('b', { text: found[0].q }), el('br'), found[0].a, ...found.slice(1).map((e) => el('button', { type: 'button', class: 'btn ghost', text: e.q, onclick: () => ask(e.q) })));
  };
  const form = el('form', { class: 'chatform', onsubmit: (ev) => { ev.preventDefault(); ask(input.value.trim()); } }, input, el('button', { class: 'btn gold', text: 'إرسال' }));
  const human = support.chatEnabled !== false && configured ? el('button', { type: 'button', class: 'btn ghost', text: '💬 الدردشة مع مشرف', onclick: openHuman }) : null;
  p.replaceChildren(...[head('المساعد الآلي'), body, human, form].filter(Boolean));
  say('them', 'مرحباً بك 👋 اكتب سؤالك وسأجيبك من الأسئلة الشائعة وسياسة الخصوصية.');
  input.focus();
}

const page = async (name) => {
  const res = await fetch(new URL('../' + name, import.meta.url), { cache: 'no-cache' });
  if (!res.ok) throw new Error(name);
  return new DOMParser().parseFromString(await res.text(), 'text/html');
};
const clean = (node) => (node?.textContent || '').replace(/\s+/g, ' ').trim();
const loadKb = async () => {
  const [home, policy] = await Promise.all([page('index.html'), page('privacy.html')]);
  const list = [];
  home.querySelectorAll('details').forEach((d) => {
    const feat = d.closest('article.feat');
    if (feat) {
      const title = feat.querySelector('.t').cloneNode(true);
      title.querySelector('i')?.remove();
      list.push({ q: clean(title), a: clean(feat.querySelector('.s')) + ' ' + [...d.children].filter((c) => c.tagName !== 'SUMMARY').map(clean).join(' ') });
    } else {
      list.push({ q: clean(d.querySelector('summary')), a: [...d.childNodes].filter((c) => c.nodeName !== 'SUMMARY').map(clean).join(' ').trim() });
    }
  });
  policy.querySelectorAll('h2, h3').forEach((h) => {
    let a = '';
    for (let n = h.nextElementSibling; n && !/^(H2|H3|FOOTER|SCRIPT)$/.test(n.tagName); n = n.nextElementSibling) a += ' ' + clean(n);
    a = a.trim();
    if (a.length > 40) list.push({ q: clean(h), a: a.length > 900 ? a.slice(0, 900) + '… (التفاصيل في صفحة الشروط والخصوصية)' : a });
  });
  return list;
};

const STOP = new Set(['في', 'من', 'على', 'عن', 'الى', 'ما', 'ماذا', 'هل', 'كيف', 'انا', 'هو', 'هي', 'او', 'ان', 'لا', 'يا', 'مع', 'كم', 'متى', 'اين', 'لماذا', 'اريد', 'يمكن', 'يمكنني', 'تطبيق']);
const stem = (w) => (w.length > 3 ? w.replace(/^[اتين]/, '').replace(/(?!^)[اي]/g, '') : w);
const words = (s) => String(s).toLowerCase().replace(/[\u064B-\u0652\u0640]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي')
  .split(/[^a-z0-9\u0621-\u064A]+/).map((w) => w.replace(/^(وال|بال|لل|ال)(?=..)/, '')).filter((w) => w.length > 1 && !STOP.has(w)).map(stem);
const near = (a, b) => a === b || (a.length > 2 && b.length > 2 && (a.startsWith(b) || b.startsWith(a)));
const search = (list, query) => {
  const q = words(query);
  if (!q.length) return [];
  return list.map((e) => {
    const t = words(e.q), b = words(e.a);
    return { e, score: q.reduce((n, w) => n + (t.some((x) => near(x, w)) ? 3 : b.some((x) => near(x, w)) ? 1 : 0), 0) / (q.length * 3), size: t.length };
  }).filter((x) => x.score >= 0.34).sort((x, y) => y.score - x.score || x.size - y.size).slice(0, 3).map((x) => x.e);
};

$('chatOpen')?.addEventListener('click', openBot);
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !panel().hidden) closePanel(); });
loadPublic().finally(() => { $('chatOpen').hidden = false; });
