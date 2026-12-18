import { db } from './supabase.js';
import { state as S, MONTHS, MONTHS_FULL, rupiah, esc, uid, iso, today, fmtDate, initials, load, save, subscribe,
  nextMonday, monday, billableWeeks, paidCicilan, debt, lastPay, billing, toggleBilling } from './lib.js';

const $ = s => document.querySelector(s);
const D = () => S.data;
const short = n => n >= 1e6 ? +(n / 1e6).toFixed(1) + 'jt' : n >= 1e3 ? Math.round(n / 1e3) + 'rb' : String(n);
const byName = (a, b) => a.name.localeCompare(b.name);
const persist = () => save(() => toast('Gagal menyimpan. Cek koneksi lalu coba lagi.'));

const P = {
  doc: 'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6M8 13h8M8 17h8',
  home: 'M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM9 22V12h6v10',
  cal: 'M8 2v4M16 2v4M3 10h18M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z',
  qr: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h3v3h-3zM20 14v3M14 20h3M20 20h1',
  users: 'M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM23 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8',
  list: 'M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01',
  set: 'M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6'
};
const ico = k => `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${P[k]}"/></svg>`;
const NAV = [['beranda','Beranda','home'],['mingguan','Mingguan','cal'],['bayar','Bayar','qr'],['anggota','Anggota','users'],['laporan','Laporan','doc'],['transaksi','Transaksi','list']];

let view = 'beranda', admin = false, pin = '', open = null, mq = '', txf = 'all';
let lm = 'mingguan', lo = 0;
const Y = new Date().getFullYear();
let year = Y;
const W = { q: '', sort: 'az', f: 'all' };
const PAY = { m: '', j: 'mingguan', amt: '', period: today().slice(0, 7), note: '' };

/* ---------- UI kecil ---------- */
let tt;
const toast = m => { const t = $('#toast'); t.textContent = m; t.classList.add('show'); clearTimeout(tt); tt = setTimeout(() => t.classList.remove('show'), 2600); };
const modal = h => { $('#modal').innerHTML = `<div class="ov" data-act="close"><div class="sheet" role="dialog" aria-modal="true"><i class="grab"></i>${h}</div></div>`; };
const closeModal = () => { $('#modal').innerHTML = ''; };
const empty = (g, t, d = '') => `<div class="empty"><span>${g}</span><b>${t}</b><p>${d}</p></div>`;
const av = n => `<span class="av">${esc(initials(n))}</span>`;
const field = (l, inner) => `<div class="field"><label>${l}</label>${inner}</div>`;
const money = (name, v = '') => `<div class="pf"><span>Rp</span><input type="number" inputmode="numeric" name="${name}" value="${v}" placeholder="0" min="0"></div>`;
const totals = () => { let i = 0, o = 0; D().transactions.forEach(t => t.type === 'in' ? i += t.amount : o += t.amount); return { i, o, s: i - o }; };
const memberOf = id => D().members.find(m => m.id === id);

const txRow = (t, del) => {
  const m = t.memberId && memberOf(t.memberId);
  const title = m ? (t.category === 'iuran' ? 'Iuran — ' : t.category === 'cicilan' ? 'Kas mingguan — ' : '') + m.name : t.note || (t.type === 'in' ? 'Pemasukan' : 'Pengeluaran');
  return `<div class="row"><span class="ti ${t.type}">${t.type === 'in' ? '↓' : '↑'}</span>
    <div class="tx"><b>${esc(title)}</b><small>${fmtDate(t.date)}${t.period ? ' · ' + MONTHS[+t.period.slice(5) - 1] : ''}${t.note && m ? ' · ' + esc(t.note) : ''}</small></div>
    <span class="amt num ${t.type}">${t.type === 'in' ? '+' : '−'}${rupiah(t.amount)}</span>
    ${del && admin ? `<button class="lk bad" data-act="txdel" data-id="${t.id}" aria-label="Hapus">✕</button>` : ''}</div>`;
};

/* ---------- Beranda ---------- */
const pendLabel = p => p.jenis === 'bulanan' ? 'Iuran ' + (MONTHS_FULL[+(p.period || '').slice(5, 7) - 1] || '') : p.jenis === 'mingguan' ? 'Kas mingguan' : (p.note || 'Lainnya');
function vBeranda() {
  const d = D(), t = totals(), per = today().slice(0, 7);
  const belum = d.members.filter(m => !d.transactions.some(x => x.type === 'in' && x.memberId === m.id && x.period === per));
  const now = new Date();
  const ms = [...Array(6)].map((_, k) => {
    const x = new Date(now.getFullYear(), now.getMonth() - 5 + k, 1), p = x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0');
    const sum = ty => d.transactions.filter(z => z.type === ty && z.date.slice(0, 7) === p).reduce((s, z) => s + z.amount, 0);
    return { l: MONTHS[x.getMonth()], i: sum('in'), o: sum('out') };
  });
  const mx = Math.max(1, ...ms.map(m => Math.max(m.i, m.o)));
  const recent = [...d.transactions].sort((a, b) => (b.date + b.id).localeCompare(a.date + a.id)).slice(0, 6);
  const pend = admin ? d.pendingPayments || [] : [];
  return `
  <section class="hero"><small>Saldo kas · ${esc(d.orgName)}</small><div class="big num">${rupiah(t.s)}</div>
    <div class="split"><div><small>Masuk</small><b class="num in">${rupiah(t.i)}</b></div><div><small>Keluar</small><b class="num out">${rupiah(t.o)}</b></div></div></section>
  <div class="kpis"><div class="kpi"><b class="num">${d.members.length}</b><small>Anggota</small></div>
    <div class="kpi"><b class="num ${belum.length ? 'out' : 'in'}">${belum.length}</b><small>Belum iuran bulan ini</small></div></div>
  ${pend.length ? `<section class="card gold"><h2 class="ct">Menunggu konfirmasi <span class="chip warn">${pend.length}</span></h2>${pend.map(p => {
    const m = memberOf(p.memberId); return `<div class="row">${av(m ? m.name : '?')}<div class="tx"><b>${esc(m ? m.name : '—')}</b><small>${esc(pendLabel(p))} · ${rupiah(p.amount)}</small></div>
    <button class="lk" data-act="payok" data-id="${p.id}">✓ Terima</button><button class="lk bad" data-act="payno" data-id="${p.id}">Tolak</button></div>`; }).join('')}</section>` : ''}
  <section class="card"><h2 class="ct">Arus kas 6 bulan</h2><div class="bars">${ms.map(m => `<div><span class="pair">
    <i style="height:${Math.max(3, m.i / mx * 80)}px" title="Masuk ${rupiah(m.i)}"></i><i class="o" style="height:${Math.max(3, m.o / mx * 80)}px" title="Keluar ${rupiah(m.o)}"></i></span><small>${m.l}</small></div>`).join('')}</div></section>
  ${belum.length ? `<section class="card"><h2 class="ct">Belum iuran ${MONTHS_FULL[now.getMonth()]} <span class="chip warn">${belum.length}</span></h2>
    ${belum.slice(0, 6).map(m => `<div class="row">${av(m.name)}<div class="tx"><b>${esc(m.name)}</b></div>${admin ? `<button class="lk" data-act="quick" data-id="${m.id}">Tandai lunas</button>` : ''}</div>`).join('')}
    ${belum.length > 6 ? `<button class="lk" data-act="view" data-v="anggota">Lihat semua →</button>` : ''}</section>` : ''}
  <section class="card wide"><h2 class="ct">Transaksi terbaru <button class="lk" data-act="view" data-v="transaksi">Semua</button></h2>
    ${recent.length ? recent.map(x => txRow(x)).join('') : empty('📭', 'Belum ada transaksi')}</section>`;
}

/* ---------- Mingguan: libur penagihan + filter ---------- */
const FILTERS = {
  all: ['Semua', () => true], owe: ['Belum lunas', r => r.d > 0], paid: ['Lunas', r => r.d <= 0],
  init: ['Punya saldo awal', r => r.i > 0], never: ['Belum pernah bayar', r => !r.l],
  heavy: ['Nunggak ≥ 4 minggu', r => r.d >= 4 * D().weeklyDue]
};
const SORTS = {
  az: ['A → Z', (a, b) => a.m.name.localeCompare(b.m.name)], za: ['Z → A', (a, b) => b.m.name.localeCompare(a.m.name)],
  'debt-desc': ['Tunggakan terbanyak', (a, b) => b.d - a.d], 'debt-asc': ['Tunggakan terendah', (a, b) => a.d - b.d],
  'init-desc': ['Saldo awal terbesar', (a, b) => b.i - a.i],
  old: ['Terakhir bayar paling lama', (a, b) => a.l.localeCompare(b.l)], new: ['Terakhir bayar terbaru', (a, b) => b.l.localeCompare(a.l)]
};
const rows = () => D().members.map(m => ({ m, d: debt(m), w: billableWeeks(m).length, i: m.initialDebt || 0, l: lastPay(m.id) }));

function billCard() {
  const s = billing(), due = rupiah(D().weeklyDue);
  const t = !s.paused ? 'Penagihan mingguan aktif' : s.scheduled ? `Libur mulai ${fmtDate(s.from)}` : `Libur sejak ${fmtDate(s.from)}`;
  const d = !s.paused ? `Tiap Senin tagihan ${due} bertambah otomatis.` : s.scheduled ? 'Minggu ini masih ditagih, mulai minggu depan tidak.' : 'Tagihan tidak bertambah. Begitu diaktifkan, minggu itu langsung ditagih.';
  return `<section class="bill ${s.paused ? 'off' : ''}"><i class="dot"></i><div><b>${t}</b><small>${d}</small></div>
    ${admin ? `<button class="btn ${s.paused ? 'gold' : 'line'} sm" data-act="billing">${!s.paused ? 'Liburkan' : s.scheduled ? 'Batalkan libur' : 'Aktifkan lagi'}</button>` : ''}</section>`;
}
function grid(m) {
  const n = billableWeeks(m).length, due = D().weeklyDue || 1, p = paidCicilan(m.id), full = Math.floor(p / due), rem = p - full * due;
  if (!n) return '<p class="muted pad">Belum ada minggu yang ditagih.</p>';
  let h = '';
  for (let i = Math.max(1, n - 15); i <= n; i++) {
    const st = i <= full ? 'paid' : i === full + 1 && rem > 0 ? 'partial' : 'late';
    h += `<div class="wk ${st}"><b>M${i}</b><span class="num">${st === 'paid' ? short(due) : st === 'partial' ? short(rem) : 'Rp0'}</span></div>`;
  }
  return `<div class="wks">${h}</div>${n > 16 ? `<p class="muted pad">16 minggu terakhir dari ${n} minggu ditagih</p>` : ''}`;
}
function wCard(r) {
  const { m, d, w, i } = r, o = open === 'w' + m.id;
  return `<article class="mem ${o ? 'open' : ''}"><button class="mh" data-act="tgl" data-id="w${m.id}" aria-expanded="${o}">${av(m.name)}
    <span class="mm"><b>${esc(m.name)}</b><small>${w} minggu ditagih${i ? ' · saldo awal ' + rupiah(i) : ''}</small></span>
    <span class="chip ${d > 0 ? 'owe' : 'ok'} num">${d > 0 ? rupiah(d) : 'Lunas'}</span></button>
    ${o ? `<div class="mb">${grid(m)}<div class="acts">${admin ? `${d > 0 ? `<button class="lk" data-act="lunas" data-id="${m.id}">✓ Tandai lunas</button>` : ''}
      <button class="lk" data-act="cicil" data-id="${m.id}">+ Catat bayar</button><button class="lk bad" data-act="undo" data-id="${m.id}">↺ Batalkan terakhir</button>
      <button class="lk" data-act="editm" data-id="${m.id}">Ubah data</button>` : `<button class="lk" data-act="payfor" data-id="${m.id}">💳 Bayar online</button>`}</div></div>` : ''}</article>`;
}
function vMingguan() {
  const all = rows(), q = W.q.toLowerCase();
  const list = all.filter(FILTERS[W.f][1]).filter(r => r.m.name.toLowerCase().includes(q)).sort((a, b) => SORTS[W.sort][1](a, b) || a.m.name.localeCompare(b.m.name));
  const tot = all.reduce((s, r) => s + r.d, 0), dirty = W.f !== 'all' || W.q || W.sort !== 'az';
  return `<h1 class="vt">Kas mingguan</h1><p class="sub">${rupiah(D().weeklyDue)}/minggu, dihitung sejak tanggal mulai tiap anggota</p>
  ${billCard()}
  <div class="kpis"><div class="kpi"><b class="num ${tot ? 'out' : 'in'}">${rupiah(tot)}</b><small>Belum terbayar</small></div><div class="kpi"><b class="num">${all.filter(r => r.d > 0).length}</b><small>Orang belum lunas</small></div></div>
  <div class="tools"><div class="srch"><input type="search" data-in="wq" value="${esc(W.q)}" placeholder="Cari nama…" aria-label="Cari nama">
    <select data-chg="sort" aria-label="Urutkan">${Object.entries(SORTS).map(([k, v]) => `<option value="${k}" ${W.sort === k ? 'selected' : ''}>${v[0]}</option>`).join('')}</select></div>
    <div class="chips">${Object.entries(FILTERS).map(([k, v]) => `<button class="fchip ${W.f === k ? 'on' : ''}" data-act="wf" data-v="${k}">${v[0]}${k !== 'all' ? ` <em>${all.filter(v[1]).length}</em>` : ''}</button>`).join('')}</div>
    <div class="info"><span>${list.length} dari ${all.length} anggota</span>${dirty ? '<button class="lk" data-act="wreset">Reset</button>' : ''}</div></div>
  <div class="mlist">${list.length ? list.map(wCard).join('') : empty('🔍', 'Tidak ada yang cocok', 'Coba ganti filter atau kata kunci')}</div>`;
}

/* ---------- Anggota (iuran bulanan) ---------- */
function vAnggota() {
  const list = D().members.filter(m => m.name.toLowerCase().includes(mq.toLowerCase())).sort(byName), cur = today().slice(0, 7);
  return `<h1 class="vt">Anggota</h1><p class="sub">Iuran bulanan ${rupiah(D().defaultDue)} · ketuk bulan untuk tandai lunas/batal</p>
  <div class="srch"><input type="search" data-in="mq" value="${esc(mq)}" placeholder="Cari anggota…" aria-label="Cari anggota">
    <div class="yr"><button data-act="yr" data-v="-1" aria-label="Tahun lalu">‹</button><b>${year}</b><button data-act="yr" data-v="1" aria-label="Tahun depan">›</button></div></div>
  ${admin ? '<button class="btn line" data-act="addm">+ Tambah anggota</button>' : ''}
  <div class="mlist">${list.length ? list.map(m => {
    const paid = new Set(D().transactions.filter(t => t.type === 'in' && t.category === 'iuran' && t.memberId === m.id).map(t => t.period)), o = open === m.id;
    const total = D().transactions.filter(t => t.type === 'in' && t.memberId === m.id).reduce((s, t) => s + t.amount, 0);
    return `<article class="mem ${o ? 'open' : ''}"><button class="mh" data-act="tgl" data-id="${m.id}" aria-expanded="${o}">${av(m.name)}<span class="mm"><b>${esc(m.name)}</b><small>Total dibayar ${rupiah(total)}</small></span><span class="chev">⌄</span></button>
      ${o ? `<div class="mb"><div class="wks">${MONTHS.map((n, i) => { const p = year + '-' + String(i + 1).padStart(2, '0'), ok = paid.has(p);
        return `<button class="wk mo ${ok ? 'paid' : ''} ${p > cur && !ok ? 'fut' : ''}" ${admin ? `data-act="month" data-id="${m.id}" data-v="${p}"` : 'disabled'}><b>${n}</b><span>${ok ? '✓' : '·'}</span></button>`; }).join('')}</div>
        ${admin ? `<div class="acts"><button class="lk" data-act="editm" data-id="${m.id}">Ubah data</button></div>` : ''}</div>` : ''}</article>`;
  }).join('') : empty('👥', 'Belum ada anggota', mq ? 'Tidak ada hasil' : 'Tambahkan anggota untuk mulai')}</div>`;
}

/* ---------- Bayar (QRIS) ---------- */
function payDefaults() {
  const m = memberOf(PAY.m);
  PAY.amt = !m ? '' : PAY.j === 'mingguan' ? (debt(m) || '') : PAY.j === 'bulanan' ? D().defaultDue : '';
}
function vBayar() {
  const d = D(), ms = [...d.members].sort(byName), m = memberOf(PAY.m);
  let f = '';
  if (m) {
    if (PAY.j === 'bulanan') f += field('Bulan', `<select data-chg="period">${MONTHS_FULL.map((n, i) => { const v = Y + '-' + String(i + 1).padStart(2, '0'); return `<option value="${v}" ${v === PAY.period ? 'selected' : ''}>${n} ${Y}</option>`; }).join('')}</select>`);
    if (PAY.j === 'lain') f += field('Catatan', `<input data-in="note" value="${esc(PAY.note)}" placeholder="Contoh: ganti konsumsi">`);
    if (PAY.j === 'mingguan') f += `<p class="hint">Sisa tagihan: <b class="num">${rupiah(debt(m))}</b>${billing().paused && !billing().scheduled ? ' · penagihan sedang libur' : ''}. Boleh bayar lebih untuk minggu berikutnya.</p>`;
    f += field('Jumlah', `<div class="pf"><span>Rp</span><input type="number" inputmode="numeric" data-in="amt" value="${PAY.amt}" placeholder="0"></div>`);
    f += d.qrisImage ? `<figure class="qris"><img src="${d.qrisImage}" alt="QRIS pembayaran"><figcaption>Scan dengan e-wallet atau m-banking, lalu tekan tombol di bawah.</figcaption></figure>` : empty('📵', 'QRIS belum tersedia', 'Bendahara belum upload QRIS');
    f += '<button class="btn gold" data-act="submitpay">✓ Saya sudah bayar</button>';
  }
  return `<h1 class="vt">Bayar kas</h1><p class="sub">Scan QRIS, transfer, lalu konfirmasi di sini</p>
  ${ms.length ? `<section class="card narrow">${field('Nama kamu', `<select data-chg="paym"><option value="">Pilih nama…</option>${ms.map(x => `<option value="${x.id}" ${x.id === PAY.m ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select>`)}
    <div class="seg">${[['mingguan', 'Kas mingguan'], ['bulanan', 'Iuran bulanan'], ['lain', 'Lainnya']].map(([k, l]) => `<button class="${PAY.j === k ? 'on' : ''}" data-act="payj" data-v="${k}">${l}</button>`).join('')}</div>${f}</section>` : empty('👥', 'Belum ada anggota')}`;
}

/* ---------- Transaksi & Pengaturan ---------- */
function vTransaksi() {
  const l = [...D().transactions].sort((a, b) => (b.date + b.id).localeCompare(a.date + a.id)).filter(t => txf === 'all' || t.type === txf);
  return `<h1 class="vt">Transaksi</h1><p class="sub">Semua catatan pemasukan dan pengeluaran</p>
  <div class="seg">${[['all', 'Semua'], ['in', 'Masuk'], ['out', 'Keluar']].map(([k, n]) => `<button class="${txf === k ? 'on' : ''}" data-act="txf" data-v="${k}">${n}</button>`).join('')}</div>
  ${admin ? '<button class="btn line" data-act="addtx">+ Catat transaksi</button>' : ''}
  <section class="card">${l.length ? l.map(t => txRow(t, true)).join('') : empty('📭', 'Belum ada transaksi')}</section>`;
}
function vPengaturan() {
  const d = D();
  return `<h1 class="vt">Pengaturan</h1><p class="sub">Semua perubahan tersimpan otomatis ke database</p>
  <form class="card narrow" data-form="settings">
    ${field('Nama kas', `<input name="orgName" value="${esc(d.orgName)}" required>`)}
    ${field('Iuran bulanan', money('due', d.defaultDue))}
    ${field('Kas per minggu', money('wdue', d.weeklyDue))}
    <p class="hint">Mengubah nominal mingguan menghitung ulang seluruh tagihan, termasuk minggu lalu.</p>
    ${field('PIN bendahara (4–6 digit)', `<input name="pin" inputmode="numeric" maxlength="6" pattern="[0-9]{4,6}" value="${esc(d.pin)}">`)}
    <button class="btn primary">Simpan pengaturan</button></form>
  <section class="card narrow"><h2 class="ct">QRIS pembayaran</h2>
    ${d.qrisImage ? `<img class="qr-s" src="${d.qrisImage}" alt="QRIS">` : '<p class="muted">Belum ada QRIS. Upload gambar QR dari e-wallet kamu (maks 800 KB).</p>'}
    <input type="file" accept="image/*" data-chg="qris"></section>`;
}
/* ---------- Laporan ---------- */
const range = (m, o) => {
  const n = new Date(); let s, e;
  if (m === 'mingguan') { s = monday(n); s.setDate(s.getDate() + o * 7); e = new Date(s); e.setDate(s.getDate() + 6); }
  else if (m === 'bulanan') { s = new Date(n.getFullYear(), n.getMonth() + o, 1); e = new Date(n.getFullYear(), n.getMonth() + o + 1, 0); }
  else { s = new Date(n.getFullYear() + o, 0, 1); e = new Date(n.getFullYear() + o, 11, 31); }
  const lab = m === 'mingguan' ? `${s.getDate()} ${MONTHS[s.getMonth()]} – ${e.getDate()} ${MONTHS[e.getMonth()]} ${e.getFullYear()}` : m === 'bulanan' ? `${MONTHS_FULL[s.getMonth()]} ${s.getFullYear()}` : String(s.getFullYear());
  return { s: iso(s), e: iso(e), lab, y: s.getFullYear() };
};
const iuranOf = (id, pf) => D().transactions.filter(t => t.type === 'in' && t.category === 'iuran' && t.memberId === id && t.period && t.period.startsWith(pf)).reduce((a, t) => a + t.amount, 0);
function status(m, r) {
  if (lm === 'mingguan') { const d = debt(m); return d <= 0 ? { t: 'Lunas', ok: 1 } : { t: '-' + rupiah(d), ok: 0 }; }
  if (lm === 'bulanan') { const p = iuranOf(m.id, r.s.slice(0, 7)); return p > 0 ? { t: rupiah(p), ok: 1 } : { t: 'Belum bayar', ok: 0 }; }
  const p = iuranOf(m.id, String(r.y)); return { t: rupiah(p), ok: p > 0 };
}
function rep() {
  const r = range(lm, lo), tx = D().transactions.filter(t => t.date >= r.s && t.date <= r.e);
  const exp = tx.filter(t => t.type === 'out').sort((a, b) => a.date.localeCompare(b.date));
  return { r, inn: tx.filter(t => t.type === 'in').reduce((a, t) => a + t.amount, 0), exp, tout: exp.reduce((a, t) => a + t.amount, 0),
    saldo: D().transactions.filter(t => t.date <= r.e).reduce((a, t) => a + (t.type === 'in' ? t.amount : -t.amount), 0) };
}
const LTITLE = { mingguan: 'Laporan Kas Mingguan', bulanan: 'Laporan Kas Bulanan', tahunan: 'Laporan Kas Tahunan' };
function vLaporan() {
  const { r, inn, exp, tout } = rep(), ms = [...D().members].sort(byName);
  const unit = { mingguan: 'minggu', bulanan: 'bulan', tahunan: 'tahun' }[lm];
  return `<h1 class="vt">Laporan kas</h1><p class="sub">Ringkasan periode dan unduhan PDF</p>
  <div class="seg">${Object.keys(LTITLE).map(k => `<button class="${lm === k ? 'on' : ''}" data-act="lm" data-v="${k}">${k[0].toUpperCase() + k.slice(1)}</button>`).join('')}</div>
  ${new Date().getDay() === 0 && lm === 'mingguan' && lo === 0 ? '<section class="bill off"><i class="dot"></i><div><b>Hari ini Minggu</b><small>Saatnya download laporan minggu ini.</small></div></section>' : ''}
  <div class="srch"><div class="yr"><button data-act="lo" data-v="-1" aria-label="Periode sebelumnya">‹</button><b>${r.lab}</b><button data-act="lo" data-v="1" aria-label="Periode berikutnya" ${lo >= 0 ? 'disabled' : ''}>›</button></div></div>
  <button class="btn gold" data-act="pdf">⬇ Download laporan (PDF)</button>
  <div class="kpis"><div class="kpi"><b class="num in">${rupiah(inn)}</b><small>Pemasukan ${unit} ini</small></div><div class="kpi"><b class="num out">${rupiah(tout)}</b><small>Pengeluaran ${unit} ini</small></div></div>
  <section class="card"><h2 class="ct">${lm === 'mingguan' ? 'Status kas mingguan' : lm === 'bulanan' ? 'Status iuran bulanan' : 'Iuran tahun ini'} <span class="chip">${ms.length} orang</span></h2>
    ${ms.length ? ms.map(m => { const s = status(m, r); return `<div class="row">${av(m.name)}<div class="tx"><b>${esc(m.name)}</b></div><span class="chip ${s.ok ? 'ok' : 'owe'} num">${s.t}</span></div>`; }).join('') : empty('👥', 'Belum ada anggota')}</section>
  <section class="card"><h2 class="ct">Pengeluaran ${unit} ini <span class="chip warn">${exp.length} item</span></h2>${exp.length ? exp.map(t => txRow(t)).join('') : empty('📭', 'Tidak ada pengeluaran')}</section>`;
}
async function pdf() {
  const { jsPDF } = await import('jspdf');
  const { r, inn, exp, tout, saldo } = rep(), doc = new jsPDF({ unit: 'mm', format: 'a4' }), PW = 210, X = 16;
  let y = 20;
  const head = t => { doc.setFont('helvetica', 'bold'); doc.setFontSize(16); doc.setTextColor(0); doc.text(D().orgName, X, y); y += 7; doc.setFontSize(12); doc.text(t, X, y); y += 6;
    doc.setFont('helvetica', 'normal'); doc.setFontSize(10); doc.setTextColor(120); doc.text('Periode: ' + r.lab, X, y); y += 4; doc.line(X, y, PW - X, y); y += 8; doc.setTextColor(0); };
  const ms = [...D().members].sort(byName), half = Math.ceil(ms.length / 2);
  const col = (list, x) => { let yy = y; list.forEach(m => { const s = status(m, r);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(10); doc.setTextColor(0); doc.text(m.name.length > 26 ? m.name.slice(0, 25) + '...' : m.name, x, yy);
    doc.setFont('helvetica', 'bold'); doc.setTextColor(...(s.ok ? [45, 106, 79] : [175, 68, 56])); doc.text(s.t, x + 62, yy); yy += 7; }); };
  head(LTITLE[lm]); col(ms.slice(0, half), X); col(ms.slice(half), PW / 2 + 6);
  doc.addPage(); y = 20; head('Laporan Pemasukan & Pengeluaran');
  doc.setFont('helvetica', 'bold'); doc.setFontSize(11); doc.text('Pemasukan dari kas: ' + rupiah(inn), X, y); y += 10; doc.text('Pengeluaran:', X, y); y += 7;
  doc.setFont('helvetica', 'normal'); doc.setFontSize(10);
  if (!exp.length) { doc.text('- Tidak ada pengeluaran periode ini', X + 4, y); y += 6; }
  else exp.forEach(t => { doc.text(`- ${fmtDate(t.date)}  ${t.note || 'Pengeluaran'}  (${rupiah(t.amount)})`, X + 4, y); y += 6; if (y > 270) { doc.addPage(); y = 20; } });
  y += 4; doc.setFont('helvetica', 'bold'); doc.text('Total Pengeluaran: ' + rupiah(tout), X, y); y += 8; doc.text('Sisa Saldo Kas: ' + rupiah(saldo), X, y);
  doc.save(`${LTITLE[lm].replace(/\s+/g, '-').toLowerCase()}-${r.s}.pdf`);
}
const V = { laporan: vLaporan, beranda: vBeranda, mingguan: vMingguan, anggota: vAnggota, bayar: vBayar, transaksi: vTransaksi, pengaturan: vPengaturan };

/* ---------- render ---------- */
function render() {
  if (!$('#view')) return;
  if (view === 'pengaturan' && !admin) view = 'beranda';
  const a = document.activeElement, k = a?.dataset?.in, pos = a?.selectionStart;
  $('#view').innerHTML = V[view]();
  const nav = (id, l, i, c = '') => `<button class="nb ${view === id ? 'on' : ''} ${c}" data-act="view" data-v="${id}" ${view === id ? 'aria-current="page"' : ''}>${ico(i)}<span>${l}</span></button>`;
  $('#tabs').innerHTML = NAV.map(([id, l, i]) => nav(id, l, i, id === 'bayar' ? 'main' : '')).join('');
  $('#side').innerHTML = NAV.map(([id, l, i]) => nav(id, l, i)).join('') + (admin ? nav('pengaturan', 'Pengaturan', 'set') : '');
  $('#setBtn').hidden = !admin;
  $('#fab').hidden = !(admin && ['beranda', 'anggota', 'transaksi'].includes(view));
  $('#orgN').textContent = D().orgName; $('#orgI').textContent = D().orgName[0]?.toUpperCase() || 'K';
  if (k) { const n = $(`[data-in="${k}"]`); if (n) { n.focus(); try { n.setSelectionRange(pos, pos); } catch { /* input number */ } } }
}
const go = v => { view = v; open = null; render(); scrollTo({ top: 0 }); };

function shell() {
  $('#root').innerHTML = `<header class="top"><div class="brand"><i id="orgI" class="serif">K</i><div><b id="orgN"></b><small>Kas kelas</small></div></div>
    <button class="ico" id="setBtn" data-act="view" data-v="pengaturan" aria-label="Pengaturan">${ico('set')}</button></header>
    <div class="shell"><nav class="side" id="side" aria-label="Menu"></nav><main id="view"></main></div>
    <nav class="tabs" id="tabs" aria-label="Menu utama"></nav><button class="fab" id="fab" data-act="fab" aria-label="Tambah">+</button>`;
}

/* ---------- lock screen ---------- */
function lock(step = 'role') {
  $('#root').innerHTML = `<div class="lock"><b class="serif lt">📒 Kas XII SIJA</b>${step === 'role' ? `<p>Masuk sebagai siapa?</p>
    <div class="stack"><button class="btn gold" data-act="role" data-v="siswa">Masuk sebagai siswa</button><button class="btn ghost" data-act="role" data-v="admin">Masuk sebagai bendahara</button></div>` :
    `<p>Masukkan PIN bendahara</p><div class="dots">${[...D().pin].map((_, i) => `<i class="${i < pin.length ? 'f' : ''}"></i>`).join('')}</div>
    <div class="pad4">${['1','2','3','4','5','6','7','8','9','','0','⌫'].map(k => k ? `<button data-act="key" data-v="${k}">${k}</button>` : '<span></span>').join('')}</div>
    <p class="err" id="err"></p><button class="lk lt2" data-act="lock">‹ Kembali</button>`}</div>`;
}
function enter(isAdmin) { admin = isAdmin; shell(); render(); }
function pinKey(k) {
  if (k === '⌫' || k === 'Backspace') pin = pin.slice(0, -1);
  else if (/^\d$/.test(k) && pin.length < D().pin.length) pin += k; else return;
  if (pin === D().pin) { pin = ''; return enter(true); }
  if (pin.length === D().pin.length) { pin = ''; lock('pin'); $('#err').textContent = 'PIN salah, coba lagi'; return; }
  lock('pin');
}

/* ---------- aksi ---------- */
const addTx = t => D().transactions.push({ id: uid(), date: today(), ...t });
const done = (msg, e) => { persist(); closeModal(); if (msg) toast(msg); render(); };
const memberForm = m => `<h2 class="mt">${m ? 'Ubah data anggota' : 'Tambah anggota'}</h2><form data-form="member" data-id="${m?.id || ''}">
  ${field('Nama lengkap', `<input name="name" value="${esc(m?.name)}" required autofocus>`)}
  ${field('Mulai ditagih sejak', `<input type="date" name="start" value="${m ? (m.startDate || m.addedAt) : today()}" required>`)}
  ${field('Saldo awal / tunggakan lama', money('init', m?.initialDebt || 0))}
  <button class="btn primary">${m ? 'Simpan' : 'Tambah'}</button></form>`;
const confirmBox = (t, d, act, id = '', label = 'Ya') => modal(`<h2 class="mt">${t}</h2><p class="sub">${d}</p><div class="two"><button class="btn line" data-act="close">Batal</button><button class="btn primary" data-act="${act}" data-id="${id}">${label}</button></div>`);

const ACT = {
  close: () => closeModal(), view: (_, v) => go(v), lock: () => lock('role'),
  role: (_, v) => v === 'siswa' ? enter(false) : lock('pin'), key: (_, v) => pinKey(v),
  tgl: id => { open = open === id ? null : id; render(); },
  yr: (_, v) => { year += +v; render(); },
  wf: (_, v) => { W.f = v; render(); }, wreset: () => { Object.assign(W, { q: '', sort: 'az', f: 'all' }); render(); },
  txf: (_, v) => { txf = v; render(); },
  lm: (_, v) => { lm = v; lo = 0; render(); }, lo: (_, v) => { lo = Math.min(0, lo + +v); render(); }, pdf: () => pdf(),
  fab: () => view === 'anggota' ? ACT.addm() : ACT.addtx(),
  addm: () => modal(memberForm()), editm: id => modal(memberForm(memberOf(id))),
  month: (id, p) => {
    const d = D(), ex = d.transactions.find(t => t.type === 'in' && t.category === 'iuran' && t.memberId === id && t.period === p);
    if (ex) d.transactions = d.transactions.filter(t => t !== ex); else addTx({ type: 'in', amount: d.defaultDue, note: 'Iuran bulanan', memberId: id, period: p, category: 'iuran' });
    done(ex ? 'Ditandai belum bayar' : 'Lunas, tercatat ✓');
  },
  quick: id => { addTx({ type: 'in', amount: D().defaultDue, note: 'Iuran bulanan', memberId: id, period: today().slice(0, 7), category: 'iuran' }); done('Lunas, tercatat ✓'); },
  lunas: id => { const m = memberOf(id), s = debt(m); if (s <= 0) return toast('Sudah lunas'); addTx({ type: 'in', amount: s, note: 'Pelunasan', memberId: id, category: 'cicilan' }); done('Lunas! ' + rupiah(s) + ' ✓'); },
  cicil: id => { const m = memberOf(id); modal(`<h2 class="mt">Catat pembayaran</h2><p class="sub">${esc(m.name)} · sisa ${rupiah(debt(m))}</p><form data-form="cicil" data-id="${id}">
    ${field('Jumlah dibayar', money('amt', debt(m) || ''))}${field('Catatan (opsional)', '<input name="note" placeholder="Contoh: bayar 2 minggu">')}${field('Tanggal', `<input type="date" name="date" value="${today()}">`)}<button class="btn primary">Simpan</button></form>`); },
  undo: id => { const l = D().transactions.filter(t => t.memberId === id && t.category === 'cicilan').sort((a, b) => (b.date + b.id).localeCompare(a.date + a.id))[0];
    if (!l) return toast('Belum ada pembayaran untuk dibatalkan'); confirmBox('Batalkan pembayaran?', `${esc(memberOf(id).name)} · ${rupiah(l.amount)} pada ${fmtDate(l.date)}`, 'undook', l.id, 'Ya, hapus'); },
  undook: id => { D().transactions = D().transactions.filter(t => t.id !== id); done('Pembayaran dibatalkan'); },
  billing: () => { const s = billing();
    confirmBox(s.paused ? (s.scheduled ? 'Batalkan libur?' : 'Aktifkan penagihan lagi?') : 'Liburkan penagihan mingguan?',
      s.paused ? (s.scheduled ? 'Penagihan jalan terus, tidak ada minggu yang dilewati.' : `Minggu ini (mulai Senin ${fmtDate(iso(monday(new Date())))}) langsung ditagih ${rupiah(D().weeklyDue)}, lalu lanjut tiap minggu.`)
        : `Minggu ini tetap ditagih. Mulai Senin ${fmtDate(nextMonday())} tagihan tidak bertambah sampai kamu aktifkan lagi.`, 'billingok', '', s.paused ? 'Aktifkan' : 'Liburkan'); },
  billingok: () => { toggleBilling(); done(billing().paused ? 'Penagihan dilibur ✓' : 'Penagihan aktif ✓'); },
  addtx: () => modal(`<h2 class="mt">Catat transaksi</h2><form data-form="tx">${field('Jenis', '<select name="type"><option value="in">Pemasukan</option><option value="out">Pengeluaran</option></select>')}
    ${field('Jumlah', money('amt'))}${field('Keterangan', '<input name="note" placeholder="Contoh: beli konsumsi">')}${field('Tanggal', `<input type="date" name="date" value="${today()}">`)}<button class="btn primary">Simpan</button></form>`),
  txdel: id => confirmBox('Hapus transaksi?', 'Tindakan ini tidak bisa dibatalkan.', 'txdelok', id, 'Hapus'),
  txdelok: id => { D().transactions = D().transactions.filter(t => t.id !== id); done('Transaksi dihapus'); },
  payj: (_, v) => { PAY.j = v; payDefaults(); render(); },
  payfor: id => { PAY.m = id; PAY.j = 'mingguan'; payDefaults(); go('bayar'); },
  submitpay: () => {
    const amt = parseInt(PAY.amt, 10); if (!amt || amt <= 0) return toast('Masukkan jumlah yang valid');
    const e = { id: uid(), memberId: PAY.m, jenis: PAY.j, amount: amt, date: today() };
    if (PAY.j === 'bulanan') e.period = PAY.period; if (PAY.j === 'lain') e.note = PAY.note.trim();
    (D().pendingPayments ??= []).push(e); persist(); toast('Terkirim! Menunggu konfirmasi bendahara ✓'); PAY.m = ''; PAY.amt = ''; render();
  },
  payok: id => {
    const p = D().pendingPayments.find(x => x.id === id); if (!p) return;
    const c = p.jenis === 'bulanan' ? { category: 'iuran', period: p.period, note: 'Iuran bulanan (QRIS)' } : p.jenis === 'mingguan' ? { category: 'cicilan', note: 'Kas mingguan (QRIS)' } : { category: 'lain', note: p.note || 'Pembayaran (QRIS)' };
    addTx({ type: 'in', amount: p.amount, memberId: p.memberId, ...c }); D().pendingPayments = D().pendingPayments.filter(x => x.id !== id); done('Pembayaran dikonfirmasi ✓');
  },
  payno: id => { D().pendingPayments = D().pendingPayments.filter(x => x.id !== id); done('Pembayaran ditolak'); }
};
const FORM = {
  member: (f, id) => {
    const name = f.name.trim(); if (!name) return;
    if (id) Object.assign(memberOf(id), { name, startDate: f.start, initialDebt: +f.init || 0 });
    else D().members.push({ id: uid(), name, addedAt: today(), startDate: f.start, initialDebt: +f.init || 0 });
    done(id ? 'Data diperbarui' : 'Anggota ditambahkan');
  },
  cicil: (f, id) => { const amt = parseInt(f.amt, 10); if (!amt || amt <= 0) return toast('Masukkan jumlah yang valid');
    addTx({ type: 'in', amount: amt, date: f.date || today(), note: f.note.trim() || 'Pembayaran kas', memberId: id, category: 'cicilan' }); done('Pembayaran dicatat ✓'); },
  tx: f => { const amt = parseInt(f.amt, 10); if (!amt || amt <= 0) return toast('Masukkan jumlah yang valid');
    addTx({ type: f.type, amount: amt, date: f.date || today(), note: f.note.trim() || (f.type === 'in' ? 'Pemasukan lain' : 'Pengeluaran'), category: 'lain' }); done('Transaksi dicatat ✓'); },
  settings: f => { const d = D(); d.orgName = f.orgName.trim() || d.orgName; if (+f.due > 0) d.defaultDue = +f.due; if (+f.wdue > 0) d.weeklyDue = +f.wdue; if (/^\d{4,6}$/.test(f.pin)) d.pin = f.pin; done('Pengaturan disimpan ✓'); }
};
const INP = { wq: v => { W.q = v; render(); }, mq: v => { mq = v; render(); }, amt: v => { PAY.amt = v; }, note: v => { PAY.note = v; } };
const CHG = {
  sort: v => { W.sort = v; render(); }, period: v => { PAY.period = v; },
  paym: v => { PAY.m = v; payDefaults(); render(); },
  qris: (v, el) => { const f = el.files[0]; if (!f) return; if (f.size > 800000) return toast('Gambar terlalu besar (maks 800 KB)');
    const r = new FileReader(); r.onload = e => { D().qrisImage = e.target.result; done('QRIS tersimpan ✓'); }; r.readAsDataURL(f); }
};

document.addEventListener('click', e => {
  const el = e.target.closest('[data-act]'); if (!el) return;
  if (el.classList.contains('ov') && e.target !== el) return;
  const fn = ACT[el.dataset.act]; if (fn && (admin || ['close', 'view', 'tgl', 'yr', 'wf', 'wreset', 'txf', 'role', 'key', 'lock', 'payj', 'payfor', 'submitpay', 'lm', 'lo', 'pdf'].includes(el.dataset.act) || !S.data)) fn(el.dataset.id, el.dataset.v, el);
});
document.addEventListener('input', e => { const n = e.target.dataset?.in; if (n) INP[n]?.(e.target.value); });
document.addEventListener('change', e => { const n = e.target.dataset?.chg; if (n && (admin || ['sort', 'period', 'paym'].includes(n))) CHG[n]?.(e.target.value, e.target); });
document.addEventListener('submit', e => { const n = e.target.dataset?.form; if (!n) return; e.preventDefault(); if (admin) FORM[n](Object.fromEntries(new FormData(e.target)), e.target.dataset.id); });
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeModal(); if ($('.pad4') && !e.metaKey && !e.ctrlKey) pinKey(e.key); });

(async function init() {
  if (!db) { $('#root').innerHTML = '<div class="lock"><b class="serif lt">Konfigurasi belum diisi</b><p>Salin <code>.env.example</code> jadi <code>.env</code>, isi URL & anon key Supabase, lalu jalankan ulang.</p></div>'; return; }
  try { await load(); } catch (err) { console.error(err); $('#root').innerHTML = '<div class="lock"><b class="serif lt">Gagal terhubung ke database</b><p>Cek URL/key Supabase dan tabel kas_store.</p></div>'; return; }
  lock(); subscribe(() => render());
})();
