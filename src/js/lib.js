import { db, ROW_ID } from './supabase.js';

export const MONTHS = ['Jan','Feb','Mar','Apr','Mei','Jun','Jul','Agu','Sep','Okt','Nov','Des'];
export const MONTHS_FULL = ['Januari','Februari','Maret','April','Mei','Juni','Juli','Agustus','September','Oktober','November','Desember'];
export const state = { data: null };

/* ---------- helper umum ---------- */
export const rupiah = n => 'Rp' + (Number(n) || 0).toLocaleString('id-ID');
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]));
export const uid = () => crypto.randomUUID ? crypto.randomUUID() : 'id-' + Date.now() + Math.random().toString(16).slice(2);
export const iso = d => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
export const today = () => iso(new Date()); // tanggal LOKAL (bukan UTC)
export const fmtDate = s => { const d = new Date(s + 'T00:00:00'); return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`; };
export const initials = n => n.trim().split(/\s+/).slice(0, 2).map(w => w[0]).join('').toUpperCase();

/* ---------- data + Supabase ---------- */
const defaults = () => ({
  orgName: 'Kas Bersama', defaultDue: 20000, weeklyDue: 5000,
  pin: import.meta.env.VITE_DEFAULT_PIN || '0000',
  qrisImage: '', members: [], transactions: [], pendingPayments: [],
  weeklyBilling: { pauses: [] }
});

export async function load() {
  const { data, error } = await db.from('kas_store').select('payload').eq('id', ROW_ID).single();
  if (error && error.code === 'PGRST116') {
    state.data = defaults();
    await db.from('kas_store').insert({ id: ROW_ID, payload: state.data });
  } else if (error) throw error;
  else state.data = { ...defaults(), ...data.payload };
}

let timer;
export function save(onError) {
  clearTimeout(timer);
  timer = setTimeout(async () => {
    const { error } = await db.from('kas_store').upsert({ id: ROW_ID, payload: state.data, updated_at: new Date().toISOString() });
    if (error) { console.error(error); onError?.(); }
  }, 250);
}

export function subscribe(cb) {
  db.channel('kas_store_sync')
    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'kas_store', filter: `id=eq.${ROW_ID}` },
      p => { state.data = { ...defaults(), ...p.new.payload }; cb(); })
    .subscribe();
}

/* ---------- kas mingguan + libur penagihan ---------- */
// Tiap Senin = 1 minggu tertagih. Minggu yang masuk rentang "pause" TIDAK dihitung.
// pause = { from: Senin pertama yang dilewati, to: Senin minggu diaktifkan lagi (null = masih libur) }
export const monday = d => { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; };
export const nextMonday = () => { const n = monday(new Date()); n.setDate(n.getDate() + 7); return iso(n); };
const pauses = () => state.data.weeklyBilling?.pauses || [];

export function billableWeeks(m) {
  const out = [], end = monday(new Date());
  for (const d = monday(new Date((m.startDate || m.addedAt) + 'T00:00:00')); d <= end; d.setDate(d.getDate() + 7)) {
    const k = iso(d);
    if (!pauses().some(p => k >= p.from && (!p.to || k < p.to))) out.push(k);
  }
  return out;
}
export const paidCicilan = id => state.data.transactions
  .filter(t => t.type === 'in' && t.category === 'cicilan' && t.memberId === id).reduce((s, t) => s + t.amount, 0);
export const debt = m => Math.max(0, billableWeeks(m).length * state.data.weeklyDue + (m.initialDebt || 0) - paidCicilan(m.id));
export const lastPay = id => state.data.transactions
  .filter(t => t.type === 'in' && t.category === 'cicilan' && t.memberId === id).map(t => t.date).sort().at(-1) || '';

export function billing() {
  const l = pauses().at(-1);
  if (!l || l.to) return { paused: false };
  return { paused: true, from: l.from, scheduled: l.from > iso(monday(new Date())) };
}
// Aktif -> libur mulai Senin depan (minggu ini tetap ditagih).
// Libur -> aktif: minggu ini langsung ditagih lagi. Kalau libur belum mulai, tinggal dibatalkan.
export function toggleBilling() {
  const d = state.data; d.weeklyBilling ??= { pauses: [] };
  const p = d.weeklyBilling.pauses, s = billing();
  if (s.paused) { if (s.scheduled) p.pop(); else p.at(-1).to = iso(monday(new Date())); }
  else p.push({ from: nextMonday(), to: null });
}
