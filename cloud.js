// Λογαριασμοί και συγχρονισμός προόδου με το Firebase.
// Η πρόοδος μένει πάντα και στη συσκευή, οπότε το παιχνίδι παίζει και χωρίς ίντερνετ.
// Όταν υπάρχει σύνδεση, η πρόοδος του συνδεδεμένου παίκτη ενώνεται με αυτή του λογαριασμού.
import config from './firebase-config.js?v=17';

const V = './vendor/firebase/';
const box = { el: null, msg: '', err: '' };
let fb = null, user = null, timer = null, ready = false;

const E = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const ERR = {
  'auth/invalid-credential': 'Λάθος email ή κωδικός.',
  'auth/wrong-password': 'Λάθος κωδικός.',
  'auth/user-not-found': 'Δεν υπάρχει λογαριασμός με αυτό το email.',
  'auth/email-already-in-use': 'Υπάρχει ήδη λογαριασμός με αυτό το email. Πάτα «Σύνδεση».',
  'auth/weak-password': 'Ο κωδικός θέλει τουλάχιστον 6 χαρακτήρες.',
  'auth/invalid-email': 'Το email δεν είναι σωστό.',
  'auth/missing-password': 'Γράψε κωδικό.',
  'auth/popup-closed-by-user': 'Το παράθυρο σύνδεσης έκλεισε.',
  'auth/network-request-failed': 'Δεν υπάρχει ίντερνετ. Δοκίμασε ξανά όταν συνδεθείς.',
  'auth/unauthorized-domain': 'Η διεύθυνση του παιχνιδιού δεν έχει εγκριθεί στο Firebase.',
  'auth/too-many-requests': 'Πολλές προσπάθειες. Περίμενε λίγο και δοκίμασε ξανά.'
};
const say = (e) => { box.err = ERR[e?.code] || ('Κάτι πήγε στραβά. Δοκίμασε ξανά. (' + (e?.code || e?.message || 'άγνωστο') + ')'); box.msg = ''; draw(); };

// Ενώνει δύο προόδους: για κάθε υπόθεση κρατάει την πιο προχωρημένη.
function score(g) { if (!g) return -1; return g.acc ? 3 : g.solved ? 2 : (g.pos || []).some(c => c >= 0) ? 1 : 0; }
function merge(a, b) {
  if (!b || !b.lv) return a;
  if (!a || !a.lv) return b;
  const out = JSON.parse(JSON.stringify(a));
  out.cases = out.cases || {}; out.lv = out.lv || {}; out.wins = out.wins || {};
  for (const [k, g] of Object.entries(b.cases || {})) {
    const m = out.cases[k];
    if (score(g) > score(m) || (score(g) === score(m) && (g.t || 0) > (m?.t || 0))) out.cases[k] = g;
  }
  for (const l of ['e', 'm', 'h']) {
    const solved = Object.entries(out.cases).filter(([k, g]) => k[0] === l && g && g.acc).length;
    out.wins[l] = Math.max(a.wins?.[l] || 0, b.wins?.[l] || 0, solved);
    out.lv[l] = out.lv[l] || {};
    out.lv[l].num = Math.max(a.lv?.[l]?.num || 1, b.lv?.[l]?.num || 1);
  }
  return out;
}

async function boot() {
  if (!config || !config.apiKey) { draw(); return; }
  const [app, auth, fs] = await Promise.all([
    import(V + 'firebase-app.js'), import(V + 'firebase-auth.js'), import(V + 'firebase-firestore.js')
  ]);
  const a = app.initializeApp(config);
  const au = auth.getAuth(a);
  au.languageCode = 'el';
  let db;
  try { db = fs.initializeFirestore(a, { localCache: fs.persistentLocalCache() }); } catch (e) { db = fs.getFirestore(a); }
  fb = { auth, fs, au, db };
  ready = true;
  auth.onAuthStateChanged(au, async u => {
    user = u;
    if (u) {
      const p = window.ENOCHOS.bind(u.uid, u.displayName, u.email);
      try {
        const snap = await fs.getDoc(fs.doc(db, 'players', u.uid));
        const remote = snap.exists() ? JSON.parse(snap.data().store || 'null') : null;
        if (window.ENOCHOS.current()?.uid === u.uid) {
          window.ENOCHOS.apply(merge(window.ENOCHOS.store(), remote));
          await push(true);
        }
        box.msg = 'Η πρόοδος συγχρονίστηκε.'; box.err = '';
      } catch (e) { console.error(e); box.err = 'Δεν έγινε συγχρονισμός τώρα. Θα γίνει όταν υπάρξει ίντερνετ.'; }
      void p;
    }
    draw(); window.ENOCHOS.refresh();
  });
}

async function push(now) {
  if (!fb || !user) return;
  const p = window.ENOCHOS.current();
  if (!p || p.uid !== user.uid) return;
  const write = () => fb.fs.setDoc(fb.fs.doc(fb.db, 'players', user.uid), {
    store: JSON.stringify(window.ENOCHOS.store()), name: p.name, updated: fb.fs.serverTimestamp()
  }).catch(() => {});
  clearTimeout(timer);
  if (now) return write();
  timer = setTimeout(write, 1500);
}

function draw() {
  const el = box.el;
  if (!el || !el.isConnected) return;
  let h = '<h3>Λογαριασμός</h3>';
  if (!config || !config.apiKey) {
    h += '<p class="tip">Η σύνδεση με λογαριασμό δεν έχει ρυθμιστεί ακόμα.</p>';
  } else if (!ready) {
    h += '<p class="tip">Φόρτωση…</p>';
  } else if (user) {
    const p = window.ENOCHOS.current();
    h += `<p>Συνδεδεμένος ως <b>${E(user.email || user.displayName)}</b>.</p>
      <p class="tip">${p && p.uid === user.uid ? `Η πρόοδος του παίκτη «${E(p.name)}» αποθηκεύεται στον λογαριασμό και φαίνεται σε κάθε συσκευή όπου συνδέεσαι.` : 'Ο τωρινός παίκτης δεν είναι αυτός του λογαριασμού, οπότε η πρόοδός του μένει μόνο σε αυτή τη συσκευή.'}</p>
      <div class="row"><button type="button" id="c-out">Αποσύνδεση</button></div>`;
  } else {
    h += `<p class="tip">Συνδέσου για να έχεις την ίδια πρόοδο σε κινητό, υπολογιστή και tablet. Ο λογαριασμός δένεται με τον παίκτη που είναι επιλεγμένος τώρα.</p>
      <div class="row"><button type="button" id="c-google" class="gbtn">Σύνδεση με Google</button></div>
      <form id="c-form" class="padd"><label for="c-email">Ή με email</label>
        <div class="row"><input id="c-email" type="email" autocomplete="email" placeholder="email"></div>
        <div class="row"><input id="c-pass" type="password" autocomplete="current-password" placeholder="κωδικός (6+ χαρακτήρες)"></div>
        <div class="row"><button type="submit" id="c-in">Σύνδεση</button><button type="button" id="c-new">Νέος λογαριασμός</button><button type="button" id="c-reset">Ξέχασα τον κωδικό</button></div>
      </form>`;
  }
  if (box.err) h += `<p class="err">${E(box.err)}</p>`; else if (box.msg) h += `<p class="ok">${E(box.msg)}</p>`;
  el.innerHTML = h;
  const $ = id => el.querySelector('#' + id);
  const em = () => $('c-email')?.value.trim(), pw = () => $('c-pass')?.value;
  $('c-google')?.addEventListener('click', async () => {
    const pr = new fb.auth.GoogleAuthProvider();
    try { await fb.auth.signInWithPopup(fb.au, pr); }
    catch (e) { if (e.code === 'auth/popup-blocked' || e.code === 'auth/operation-not-supported-in-this-environment') fb.auth.signInWithRedirect(fb.au, pr); else say(e); }
  });
  $('c-form')?.addEventListener('submit', async e => { e.preventDefault(); try { await fb.auth.signInWithEmailAndPassword(fb.au, em(), pw()); } catch (x) { say(x); } });
  $('c-new')?.addEventListener('click', async () => { try { await fb.auth.createUserWithEmailAndPassword(fb.au, em(), pw()); } catch (x) { say(x); } });
  $('c-reset')?.addEventListener('click', async () => {
    if (!em()) { box.err = 'Γράψε πρώτα το email σου.'; draw(); return; }
    try { await fb.auth.sendPasswordResetEmail(fb.au, em()); box.msg = 'Σου στείλαμε email για νέο κωδικό.'; box.err = ''; draw(); } catch (x) { say(x); }
  });
  $('c-out')?.addEventListener('click', async () => { await push(true); await fb.auth.signOut(fb.au); box.msg = 'Αποσυνδέθηκες. Η πρόοδος μένει και σε αυτή τη συσκευή.'; box.err = ''; draw(); });
}

window.ENOCHOS_CLOUD = {
  render(el) { box.el = el; draw(); },
  onSave() { push(false); }
};
boot().catch(() => { ready = false; box.err = 'Η σύνδεση με λογαριασμό δεν φόρτωσε. Δοκίμασε ξανά αργότερα.'; draw(); });
