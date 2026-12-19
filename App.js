import React, { useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, Pressable, ScrollView, TextInput, StyleSheet, Platform, AppState, useColorScheme, StatusBar } from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';

/* ---- Ayarlar: bildirim saatlerini buradan değiştirebilirsin ---- */
const MORNING = { h: 8, m: 0 };
const REMINDERS = [
  { h: 12, m: 30, title: 'Hâlâ vakit var' },
  { h: 15, m: 30, title: 'Zinciri kırma' },
  { h: 18, m: 30, title: 'Akşam oluyor' },
  { h: 21, m: 0, title: 'Gün bitmeden son şans' },
];
const MAX_SCHEDULED = 60; // iOS aynı anda en fazla 64 bildirim tutar

const KEY = 'plan-app-v1';
const DN = ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'];
const CATS = {
  okuma: { n: 'Okuma', bg: '#FFD23F', fg: '#1A1A1A' },
  kod: { n: 'Yazılım', bg: '#5B73FF', fg: '#FFFFFF' },
  spor: { n: 'Spor', bg: '#FF7A4D', fg: '#1A1A1A' },
  diger: { n: 'Diğer', bg: '#CDBBFF', fg: '#1A1A1A' },
};
const DURS = [null, 15, 30, 45, 60, 90, 120];
const DEFAULTS = [
  { id: 't1', name: 'Kitap oku', cat: 'okuma', days: [0, 1, 2, 3, 4, 5, 6], dur: 30 },
  { id: 't2', name: 'Yazılım çalış', cat: 'kod', days: [0, 1, 2, 3, 4], dur: 60 },
  { id: 't3', name: 'Yürüyüş veya koşu', cat: 'spor', days: [0, 2, 5], dur: 30 },
];
const EMPTY = { name: '', cat: 'okuma', days: [0, 1, 2, 3, 4, 5, 6], dur: null };
const LIGHT = { bg: '#F1F2F6', surface: '#FFFFFF', ink: '#16181F', muted: '#646A7B', line: '#DDE0E8', late: '#C62F2F' };
const DARK = { bg: '#13151C', surface: '#1E212B', ink: '#F1F2F6', muted: '#9AA0B2', line: '#2E3240', late: '#FF7B7B' };

Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
});

const pad = (n) => (n < 10 ? '0' : '') + n;
const keyOf = (d) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const addDays = (d, n) => { const r = new Date(d); r.setDate(r.getDate() + n); return r; };
const idxOf = (d) => (d.getDay() + 6) % 7;
const isDone = (log, id, d) => (log[keyOf(d)] || []).includes(id);
const durText = (m) => (!m ? '' : m < 60 ? m + ' dk' : m % 60 ? Math.floor(m / 60) + ' sa ' + (m % 60) + ' dk' : m / 60 + ' sa');
const label = (t) => t.name + (t.dur ? ' (' + durText(t.dur) + ')' : '');
const dayText = (days) => (days.length === 7 ? 'Her gün' : days.join() === '0,1,2,3,4' ? 'Hafta içi' : [...days].sort().map((i) => DN[i]).join(', '));

/* Önümüzdeki günlerin bildirimlerini baştan kurar. Her değişiklikte ve uygulama her açıldığında çalışır. */
async function scheduleAll(tasks, log) {
  await Notifications.cancelAllScheduledNotificationsAsync();
  const now = new Date();
  const items = [];
  for (let i = 0; i < 14; i++) {
    const day = addDays(now, i);
    const todays = tasks.filter((t) => t.days.includes(idxOf(day)));
    const pending = todays.filter((t) => !isDone(log, t.id, day));
    if (!pending.length) continue;
    const at = (c) => { const d = new Date(day); d.setHours(c.h, c.m, 0, 0); return d; };
    items.push({
      date: at(MORNING),
      title: 'Günaydın! Bugün ' + pending.length + ' görevin var',
      body: pending.map(label).join(', '),
    });
    REMINDERS.forEach((r) => items.push({
      date: at(r),
      title: r.title,
      body: pending.length + ' görev bekliyor: ' + pending.map((t) => t.name).join(', '),
    }));
  }
  const upcoming = items.filter((x) => x.date.getTime() > Date.now() + 5000).sort((a, b) => a.date - b.date).slice(0, MAX_SCHEDULED);
  for (const x of upcoming) {
    await Notifications.scheduleNotificationAsync({
      content: { title: x.title, body: x.body, sound: true },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: x.date, channelId: 'default' },
    });
  }
}

export default function App() {
  return (
    <SafeAreaProvider>
      <Main />
    </SafeAreaProvider>
  );
}

function Main() {
  const dark = useColorScheme() === 'dark';
  const C = dark ? DARK : LIGHT;
  const s = useMemo(() => makeStyles(C), [dark]);
  const insets = useSafeAreaInsets();
  const [tasks, setTasks] = useState(DEFAULTS);
  const [log, setLog] = useState({});
  const [tab, setTab] = useState('today');
  const [form, setForm] = useState(EMPTY);
  const [editing, setEditing] = useState(null);
  const [sure, setSure] = useState(null);
  const [perm, setPerm] = useState(true);
  const [, setTick] = useState(0);
  const latest = useRef({ tasks, log });
  latest.current = { tasks, log };

  useEffect(() => {
    (async () => {
      let t = DEFAULTS, l = {};
      try {
        const raw = await AsyncStorage.getItem(KEY);
        if (raw) { const p = JSON.parse(raw); t = p.tasks || DEFAULTS; l = p.log || {}; }
      } catch (e) {}
      setTasks(t); setLog(l);
      try {
        if (Platform.OS === 'android') {
          await Notifications.setNotificationChannelAsync('default', { name: 'Hatırlatmalar', importance: Notifications.AndroidImportance.MAX });
        }
        let { status } = await Notifications.getPermissionsAsync();
        if (status !== 'granted') ({ status } = await Notifications.requestPermissionsAsync());
        setPerm(status === 'granted');
        if (status === 'granted') await scheduleAll(t, l);
      } catch (e) {}
    })();
    const sub = AppState.addEventListener('change', (st) => {
      if (st === 'active') {
        setTick((x) => x + 1);
        scheduleAll(latest.current.tasks, latest.current.log).catch(() => {});
      }
    });
    return () => sub.remove();
  }, []);

  function commit(t, l) {
    setTasks(t); setLog(l);
    AsyncStorage.setItem(KEY, JSON.stringify({ tasks: t, log: l })).catch(() => {});
    if (perm) scheduleAll(t, l).catch(() => {});
  }
  function toggle(id) {
    const k = keyOf(new Date());
    const a = log[k] || [];
    commit(tasks, { ...log, [k]: a.includes(id) ? a.filter((x) => x !== id) : [...a, id] });
  }
  function saveTask() {
    const name = form.name.trim();
    if (!name || !form.days.length) return;
    const t = editing
      ? tasks.map((x) => (x.id === editing ? { ...x, ...form, name } : x))
      : [...tasks, { id: 't' + Date.now(), ...form, name }];
    commit(t, log);
    setEditing(null); setForm(EMPTY);
  }
  function removeTask(id) {
    if (sure !== id) { setSure(id); setTimeout(() => setSure(null), 3000); return; }
    commit(tasks.filter((x) => x.id !== id), log);
    setSure(null);
  }

  const now = new Date();
  const todays = tasks.filter((t) => t.days.includes(idxOf(now)));
  const doneN = todays.filter((t) => isDone(log, t.id, now)).length;

  const Today = (
    <View>
      <Text style={s.date}>{now.toLocaleDateString('tr-TR', { weekday: 'long', day: 'numeric', month: 'long' })}</Text>
      <Text style={s.big}>{doneN}<Text style={s.bigSmall}>/{todays.length}</Text></Text>
      <Text style={s.lead}>
        {!todays.length ? 'Bugün görev yok. Dinlen ya da bir görev ekle.' : doneN === todays.length ? 'Bugünün hepsi tamam.' : (todays.length - doneN) + ' görev kaldı.'}
      </Text>
      {!perm && <Text style={s.warn}>Bildirim izni kapalı. Hatırlatma alabilmek için telefon ayarlarından bu uygulamaya bildirim izni ver.</Text>}
      <View style={{ marginTop: 18, gap: 12 }}>
        {todays.map((t) => {
          const d = isDone(log, t.id, now);
          const c = CATS[t.cat] || CATS.diger;
          return (
            <Pressable key={t.id} onPress={() => toggle(t.id)} accessibilityRole="button" accessibilityState={{ checked: d }}
              style={[s.card, { backgroundColor: c.bg, opacity: d ? 0.55 : 1 }]}>
              <View style={{ flex: 1 }}>
                <Text style={[s.cardT, { color: c.fg }, d && { textDecorationLine: 'line-through' }]}>{t.name}</Text>
                <Text style={[s.cardM, { color: c.fg }]}>{[durText(t.dur), c.n].filter(Boolean).join(' · ')}</Text>
              </View>
              <View style={[s.tick, { borderColor: c.fg }, d && { backgroundColor: c.fg }]}>
                {d && <Text style={{ color: c.bg, fontSize: 26, fontWeight: '900' }}>✓</Text>}
              </View>
            </Pressable>
          );
        })}
      </View>
    </View>
  );

  const mon = addDays(now, -idxOf(now));
  let tot = 0, ok = 0;
  const weekRows = tasks.map((t) => {
    const c = CATS[t.cat] || CATS.diger;
    const cells = DN.map((_, j) => {
      const dd = addDays(mon, j);
      const isT = keyOf(dd) === keyOf(now);
      const past = dd < now && !isT;
      let st = 'off';
      if (t.days.includes(j)) {
        if (isDone(log, t.id, dd)) { st = 'ok'; if (dd <= now) { tot++; ok++; } }
        else if (past) { st = 'miss'; tot++; }
        else if (isT) { st = 'now'; tot++; }
        else st = 'todo';
      }
      return { j, st };
    });
    return { t, c, cells };
  });
  const Week = (
    <View>
      <Text style={s.h2}>Bu hafta</Text>
      <Text style={s.sum}>{ok} / {tot} tamamlandı (%{tot ? Math.round((ok / tot) * 100) : 0})</Text>
      {weekRows.map(({ t, c, cells }) => (
        <View key={t.id} style={s.wk}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8 }}>
            <View style={{ width: 14, height: 14, borderRadius: 4, backgroundColor: c.bg }} />
            <Text style={s.wkT}>{t.name}</Text>
          </View>
          <View style={{ flexDirection: 'row', gap: 6 }}>
            {cells.map(({ j, st }) => (
              <View key={j} style={{ flex: 1, alignItems: 'center' }}>
                <Text style={s.dn}>{DN[j]}</Text>
                <View style={[s.cell, st === 'ok' && { backgroundColor: c.bg }, st === 'miss' && { borderWidth: 2, borderColor: C.late }, st === 'todo' && { borderWidth: 2, borderColor: C.muted, borderStyle: 'dashed' }, st === 'now' && { borderWidth: 2, borderColor: C.ink }]}>
                  <Text style={{ fontWeight: '900', color: st === 'ok' ? c.fg : st === 'miss' ? C.late : C.muted }}>
                    {st === 'ok' ? '✓' : st === 'miss' ? '×' : st === 'now' ? '•' : st === 'off' ? '·' : ''}
                  </Text>
                </View>
              </View>
            ))}
          </View>
        </View>
      ))}
    </View>
  );

  const Tasks = (
    <View>
      <Text style={s.h2}>{editing ? 'Görevi düzenle' : 'Yeni görev'}</Text>
      <View style={s.form}>
        <Text style={s.lbl}>Ne yapacaksın?</Text>
        <TextInput style={s.input} value={form.name} onChangeText={(v) => setForm({ ...form, name: v })} placeholder="Örn. 20 sayfa kitap" placeholderTextColor={C.muted} maxLength={60} />
        <Text style={s.lbl}>Tür</Text>
        <View style={s.chips}>
          {Object.keys(CATS).map((k) => {
            const on = form.cat === k;
            return (
              <Pressable key={k} onPress={() => setForm({ ...form, cat: k })} style={[s.chip, on && { backgroundColor: CATS[k].bg, borderColor: CATS[k].bg }]}>
                <Text style={[s.chipT, on && { color: CATS[k].fg }]}>{CATS[k].n}</Text>
              </Pressable>
            );
          })}
        </View>
        <Text style={s.lbl}>Hangi günler?</Text>
        <View style={s.chips}>
          {DN.map((n, i) => {
            const on = form.days.includes(i);
            return (
              <Pressable key={n} onPress={() => setForm({ ...form, days: on ? form.days.filter((x) => x !== i) : [...form.days, i] })} style={[s.chip, on && s.chipOn]}>
                <Text style={[s.chipT, on && { color: C.bg }]}>{n}</Text>
              </Pressable>
            );
          })}
        </View>
        <Text style={s.lbl}>Süre (isteğe bağlı)</Text>
        <View style={s.chips}>
          {DURS.map((m) => {
            const on = form.dur === m;
            return (
              <Pressable key={String(m)} onPress={() => setForm({ ...form, dur: m })} style={[s.chip, on && s.chipOn]}>
                <Text style={[s.chipT, on && { color: C.bg }]}>{m ? durText(m) : 'Belirtme'}</Text>
              </Pressable>
            );
          })}
        </View>
        <View style={{ flexDirection: 'row', gap: 10, marginTop: 4 }}>
          <Pressable onPress={saveTask} style={s.save}><Text style={s.saveT}>{editing ? 'Değişikliği kaydet' : 'Görevi ekle'}</Text></Pressable>
          {editing && <Pressable onPress={() => { setEditing(null); setForm(EMPTY); }} style={s.ghost}><Text style={s.chipT}>Vazgeç</Text></Pressable>}
        </View>
      </View>
      <Text style={s.h2}>Görevlerim</Text>
      {tasks.map((t) => (
        <View key={t.id} style={s.item}>
          <View style={{ width: 14, height: 14, borderRadius: 4, backgroundColor: (CATS[t.cat] || CATS.diger).bg }} />
          <View style={{ flex: 1 }}>
            <Text style={s.itemT}>{t.name}</Text>
            <Text style={s.itemM}>{[dayText(t.days), durText(t.dur)].filter(Boolean).join(' · ')}</Text>
          </View>
          <Pressable onPress={() => { setEditing(t.id); setForm({ name: t.name, cat: t.cat, days: t.days, dur: t.dur }); }}><Text style={s.act}>Düzenle</Text></Pressable>
          <Pressable onPress={() => removeTask(t.id)}><Text style={[s.act, sure === t.id && { color: C.late }]}>{sure === t.id ? 'Emin misin?' : 'Sil'}</Text></Pressable>
        </View>
      ))}
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: C.bg, paddingTop: insets.top }}>
      <StatusBar barStyle={dark ? 'light-content' : 'dark-content'} />
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 120 }} keyboardShouldPersistTaps="handled">
        {tab === 'today' ? Today : tab === 'week' ? Week : Tasks}
      </ScrollView>
      <View style={[s.nav, { paddingBottom: 8 + insets.bottom }]}>
        {[['today', 'Bugün'], ['week', 'Hafta'], ['tasks', 'Görevler']].map(([k, n]) => (
          <Pressable key={k} onPress={() => setTab(k)} style={[s.navB, tab === k && { backgroundColor: C.ink }]}>
            <Text style={[s.navT, tab === k && { color: C.bg }]}>{n}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

const makeStyles = (C) => StyleSheet.create({
  date: { color: C.muted, fontWeight: '600', fontSize: 15, textTransform: 'capitalize' },
  big: { color: C.ink, fontSize: 96, fontWeight: '900', letterSpacing: -4, lineHeight: 100 },
  bigSmall: { color: C.muted, fontSize: 40, letterSpacing: -1 },
  lead: { color: C.ink, fontWeight: '600', fontSize: 17, marginTop: 4 },
  warn: { color: C.late, fontWeight: '600', marginTop: 12 },
  card: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 18, minHeight: 92, borderTopLeftRadius: 26, borderTopRightRadius: 26, borderBottomRightRadius: 26, borderBottomLeftRadius: 8 },
  cardT: { fontSize: 20, fontWeight: '800' },
  cardM: { fontSize: 14, fontWeight: '600', opacity: 0.85, marginTop: 2 },
  tick: { width: 54, height: 54, borderRadius: 27, borderWidth: 3, alignItems: 'center', justifyContent: 'center' },
  h2: { color: C.ink, fontSize: 22, fontWeight: '800', marginBottom: 12, marginTop: 6 },
  sum: { color: C.ink, fontSize: 26, fontWeight: '900', marginBottom: 14 },
  wk: { backgroundColor: C.surface, borderRadius: 20, padding: 14, marginBottom: 12 },
  wkT: { color: C.ink, fontSize: 16, fontWeight: '700' },
  dn: { color: C.muted, fontSize: 11, fontWeight: '700' },
  cell: { height: 36, width: '100%', borderRadius: 10, marginTop: 4, alignItems: 'center', justifyContent: 'center' },
  form: { backgroundColor: C.surface, borderRadius: 22, padding: 16, gap: 10, marginBottom: 22 },
  lbl: { color: C.muted, fontSize: 13, fontWeight: '700', marginTop: 4 },
  input: { backgroundColor: C.bg, color: C.ink, borderRadius: 12, borderWidth: 2, borderColor: C.line, padding: 13, fontSize: 16 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { borderWidth: 2, borderColor: C.line, borderRadius: 99, paddingVertical: 9, paddingHorizontal: 14 },
  chipOn: { backgroundColor: C.ink, borderColor: C.ink },
  chipT: { color: C.ink, fontWeight: '700' },
  save: { flex: 1, backgroundColor: C.ink, borderRadius: 14, padding: 15, alignItems: 'center' },
  saveT: { color: C.bg, fontWeight: '800', fontSize: 16 },
  ghost: { borderWidth: 2, borderColor: C.line, borderRadius: 14, paddingHorizontal: 18, justifyContent: 'center' },
  item: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: C.surface, borderRadius: 16, padding: 14, marginBottom: 8 },
  itemT: { color: C.ink, fontWeight: '700', fontSize: 16 },
  itemM: { color: C.muted, fontSize: 13, marginTop: 2 },
  act: { color: C.ink, fontWeight: '700', textDecorationLine: 'underline', padding: 4 },
  nav: { position: 'absolute', left: 0, right: 0, bottom: 0, flexDirection: 'row', gap: 6, paddingTop: 8, paddingHorizontal: 12, backgroundColor: C.surface, borderTopWidth: 1, borderTopColor: C.line },
  navB: { flex: 1, borderRadius: 14, paddingVertical: 12, alignItems: 'center' },
  navT: { color: C.muted, fontWeight: '800', fontSize: 15 },
});
