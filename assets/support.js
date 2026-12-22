/* تواصل معنا والدعم الفني في الموقع — نفس بيانات التطبيق:
 *   settings/support        بيانات التواصل (قراءة عامة)         — يديرها المشرفون من لوحة التحكم
 *   community_links         روابط «تواصل معنا وانضم إلينا» (قراءة عامة)
 *   support_chats/{uid}     محادثة الدعم المباشرة (تتطلب تسجيل الدخول، وهي نفسها محادثة التطبيق)
 * القراءة العامة تتم عبر REST بلا تحميل مكتبة Firebase؛ والمكتبة لا تُحمَّل إلا عند فتح المحادثة.
 */
import firebaseConfig from '../CP/firebase-config.js';

const $ = (id) => document.getElementById(id);
const VER = '10.14.1';
const CDN = `https://www.gstatic.com/firebasejs/${VER}`;
const configured = !!(firebaseConfig && firebaseConfig.apiKey && !String(firebaseConfig.apiKey).includes('${') && firebaseConfig.projectId);

/* ---------------- أدوات ---------------- */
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
/* روابط من بيانات المشرفين: نسمح فقط بـ http/https/tel/mailto */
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

/* قراءة مستند/مجموعة عامة عبر REST وتحويل قيم Firestore إلى JS */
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

/* ---------------- بيانات التواصل والروابط ---------------- */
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
  if (support.chatEnabled !== false) $('chatOpen').hidden = false;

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
    /* بلا روابط */
  }
}

/* ---------------- المحادثة المباشرة ---------------- */
let fb = null; // {auth, db, m...}
async function sdk() {
  if (fb) return fb;
  const [app, authMod, fsMod] = await Promise.all([import(`${CDN}/firebase-app.js`), import(`${CDN}/firebase-auth.js`), import(`${CDN}/firebase-firestore.js`)]);
  const a = app.initializeApp(firebaseConfig, 'site');
  fb = {
    ...authMod,
    ...fsMod,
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
  const form = el('form', { class: 'chatform', onsubmit: async (ev) => {
    ev.preventDefault();
    const text = input.value.trim();
    if (!text) return;
    send.disabled = true;
    try {
      let name = user.displayName || (user.email || '').split('@')[0] || 'زائر الموقع';
      try { const u = await f.getDoc(f.doc(f.db, 'users', user.uid)); if (u.exists() && u.data().displayName) name = u.data().displayName; } catch (_) {}
      const b = f.writeBatch(f.db);
      b.set(ref, { uid: user.uid, userName: name, lastMessage: text, lastFrom: 'user', lastMessageAt: f.serverTimestamp(), status: 'open', unreadAdmin: f.increment(1) }, { merge: true });
      b.set(f.doc(f.collection(ref, 'messages')), { senderId: user.uid, fromAdmin: false, text, createdAt: f.serverTimestamp() });
      await b.commit();
      input.value = '';
    } catch (e) {
      body.prepend(el('div', { class: 'msg them', text: 'تعذّر الإرسال، تحقق من اتصالك أو من حالة حسابك ثم أعد المحاولة.' }));
    } finally { send.disabled = false; input.focus(); }
  } }, input, send);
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
      return el('div', { class: 'msg ' + (m.fromAdmin ? 'them' : 'me') }, m.fromAdmin && m.adminName ? el('small', { text: m.adminName }) : null, String(m.text || ''), t ? el('small', { text: t }) : null);
    }) : [el('p', { class: 'cnone', text: 'اكتب رسالتك وسيرد عليك فريق الدعم في أقرب وقت.' })]));
    f.updateDoc(ref, { unreadUser: 0 }).catch(() => {});
  }, () => body.replaceChildren(el('p', { class: 'cnone', text: 'تعذّر تحميل المحادثة. تأكد أن حسابك غير موقوف.' })));
}

async function openChat() {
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

$('chatOpen')?.addEventListener('click', openChat);
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !panel().hidden) closePanel(); });
loadPublic();
