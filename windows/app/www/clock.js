// Talking Clock for Windows: chimes, alarms, timers and the spoken time. The same choices as the Talking
// Clock on Sona and Android. Settings and alarms are kept in this window's storage.
// Copyright (C) 2026 Josh. GPL-3.0-or-later.
"use strict";
const $ = id => document.getElementById(id);
const APP = window.ClockApp || { isScreenReaderOn: () => false, setStartWithWindows() {}, startsWithWindows: () => false, ring() {}, windowsMedia: () => "C:\\Windows\\Media", onSayTime() {} };
const PACKS = [["standard", "Standard (Westminster chime, the Windows alarm)", "westminster", "windows"],
  ["grandfather", "Grandfather clock", "grandfather", "grandfather"], ["church", "Church bells", "church", "church"],
  ["cuckoo", "Cuckoo clock", "cuckoo", "cuckoo"], ["farmyard", "Farmyard", "farmyard", "farmyard"],
  ["digital", "Digital", "digital", "digital"], ["calm", "Calm", "calm", "calm"]];
const CHIMES = [["westminster", "Westminster chime"], ["grandfather", "Grandfather clock"], ["church", "Church bell"],
  ["cuckoo", "Cuckoo"], ["farmyard", "Cow bell"], ["digital", "Digital watch beep"], ["calm", "Singing bowl"]];
const ALARMS = [["windows", "The Windows alarm"], ["grandfather", "Wind-up alarm clock"], ["church", "Church bells"],
  ["cuckoo", "Cuckoo clock"], ["farmyard", "Rooster"], ["digital", "Digital watch alarm"], ["calm", "Blackbird"]];
const DEF = { every: "0", style: "both", chime: "westminster", alarm: "windows", hours: "12", quiet: "22-7" };
let S = Object.assign({}, DEF, JSON.parse(localStorage.getItem("settings") || "{}"));
let alarms = JSON.parse(localStorage.getItem("alarms") || "[]");   // {id, kind: alarm|timer, name, h, m, repeat, on, at (timer/snooze ms)}
const save = () => { localStorage.setItem("settings", JSON.stringify(S)); localStorage.setItem("alarms", JSON.stringify(alarms)); };

// ---- speech and announcements ----
let flip = false;
function say(text, speak = true) {
  flip = !flip;
  $("status").textContent = text + (flip ? " " : "");
  if (speak && !APP.isScreenReaderOn()) speakNow(text);
}
function speakNow(text) {
  speechSynthesis.cancel();
  speechSynthesis.speak(new SpeechSynthesisUtterance(text));
}
function timeWords(d = new Date()) {
  let h = d.getHours(), m = d.getMinutes();
  if (S.hours === "24") return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
  const ap = h < 12 ? "AM" : "PM"; h = h % 12 || 12;
  return m === 0 ? `${h} o'clock ${ap}` : `${h}:${String(m).padStart(2, "0")} ${ap}`;
}
const sayTime = () => { const t = "It's " + timeWords() + "."; say(t, false); speakNow(t); };

// ---- sounds ----
let ac = null;
const ctx = () => { ac = ac || new AudioContext(); ac.resume(); return ac; };
function bell(out, start, freq, secs, rand, rate) {
  const n = Math.min(Math.floor(secs * rate), out.length - start), period = Math.max(2, Math.round(rate / freq));
  const buf = new Float32Array(period);
  for (let i = 0; i < period; i++) buf[i] = rand() * 2 - 1;
  for (let i = 1; i < period; i++) buf[i] = (buf[i] + buf[i - 1]) / 2;
  const fade = Math.floor(n / 10); let k = 0;
  for (let i = 0; i < n; i++) {
    const v = buf[k], next = (k + 1) % period;
    buf[k] = 0.9985 * 0.5 * (buf[k] + buf[next]); k = next;
    out[start + i] += v * (i < fade ? 1 : 1 - (i - fade) / (n - fade)) * 0.6;
  }
  return n;
}
// The Westminster Quarters (as on Sona and Android), then the hour's strikes on the hour.
function westminster(minute, hour) {
  const GS4 = 415.305, FS4 = 369.994, E4 = 329.628, B3 = 246.942, E3 = 164.814;
  const PH = [[GS4, FS4, E4, B3], [E4, GS4, FS4, B3], [E4, FS4, GS4, E4], [GS4, E4, FS4, B3], [B3, FS4, GS4, E4]];
  const qs = { 15: [0], 30: [1, 2], 45: [3, 4, 0], 0: [1, 2, 3, 4] }[minute] || [0];
  const strikes = minute === 0 ? (hour % 12 || 12) : 0;
  const rate = 22050, a = ctx(), out = new Float32Array(Math.ceil((qs.length * 3.5 + strikes * 1.8) * rate) + 1);
  let seed = 7; const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  let pos = 0;
  for (const q of qs) for (let j = 0; j < 4; j++) pos += bell(out, pos, PH[q][j], j === 3 ? 1.4 : 0.7, rand, rate);
  for (let i = 0; i < strikes; i++) pos += bell(out, pos, E3, 1.8, rand, rate);
  const b = a.createBuffer(1, pos, rate); b.copyToChannel(out.subarray(0, pos), 0);
  return new Promise(res => { const s = a.createBufferSource(); s.buffer = b; s.connect(a.destination); s.onended = res; s.start(); });
}
function playFile(src, loop = false) {
  const au = new Audio(src); au.loop = loop; au.play().catch(() => {}); return au;
}
// A pack's chime strikes the hour on the hour (three times at three o'clock), once at other times;
// the singing bowl rings once at any time.
async function chime(minute, hour) {
  if (S.chime === "westminster") return westminster(minute, hour);
  const times = S.chime === "calm" || minute !== 0 ? 1 : (hour % 12 || 12);
  for (let i = 0; i < times; i++) {
    await new Promise(res => { const au = playFile(`sounds/chime_${S.chime}.wav`); au.onended = res; au.onerror = res; });
  }
}
let ringing = null, alarmAudio = null, ringTimeout = null;
function alarmSound() {
  if (S.alarm === "windows") {
    const m = APP.windowsMedia().replace(/\\/g, "/");
    const au = playFile(`file:///${m}/Alarm01.wav`, true);
    au.onerror = () => { alarmAudio = playFile("sounds/alarm_digital.ogg", true); };
    return au;
  }
  return playFile(`sounds/alarm_${S.alarm}.ogg`, true);
}

// ---- times typed by people: 7:30 am, 7:30 pm, 19:30, 7 am, 730 ----
function parseTime(t) {
  t = t.trim().toLowerCase().replace(/\./g, "").replace(/\s+/g, " ");
  const m = t.match(/^(\d{1,2})(?::?(\d{2}))?\s*(am|pm|a|p)?$/);
  if (!m) return null;
  let h = +m[1], min = m[2] ? +m[2] : 0;
  if (!m[2] && m[1].length >= 3) return null;
  if (m[3]) { if (h < 1 || h > 12) return null; h = (h % 12) + (m[3][0] === "p" ? 12 : 0); }
  if (h > 23 || min > 59) return null;
  return [h, min];
}
function parseCompact(t) { const m = t.trim().match(/^(\d{1,2})(\d{2})$/); return m ? parseTime(`${m[1]}:${m[2]}`) : null; }
const REPEAT = { once: "once", daily: "every day", weekdays: "on weekdays", weekends: "on weekends" };
const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const repeatWords = r => REPEAT[r] || "every " + DAYS[+r];
function due(a, d) {
  const w = d.getDay();
  if (a.repeat === "weekdays" && (w === 0 || w === 6)) return false;
  if (a.repeat === "weekends" && w > 0 && w < 6) return false;
  if (/^\d$/.test(a.repeat) && +a.repeat !== w) return false;
  return a.h === d.getHours() && a.m === d.getMinutes();
}
function describe(a) {
  if (a.kind === "timer") {
    const left = Math.max(0, Math.round((a.at - Date.now()) / 1000));
    return `Timer${a.name ? " " + a.name : ""}: ${Math.floor(left / 60)} minutes ${left % 60} seconds left`;
  }
  const t = new Date(); t.setHours(a.h, a.m, 0, 0);
  return `Alarm${a.name ? " " + a.name : ""} at ${timeWords(t)}, ${repeatWords(a.repeat)}, ${a.on ? "on" : "off"}` + (a.at ? ", snoozed" : "");
}

// ---- the list of alarms and timers ----
function render() {
  $("none").hidden = alarms.length > 0;
  const ul = $("alarms"); ul.textContent = "";
  for (const a of alarms) {
    const li = document.createElement("li");
    const t = document.createElement("span"); t.textContent = describe(a) + ". "; t.dataset.id = a.id; li.append(t);
    if (a.kind === "alarm") {
      const b = document.createElement("button"); b.textContent = a.on ? `Switch off: ${a.name || "alarm"}` : `Switch on: ${a.name || "alarm"}`;
      b.onclick = () => { a.on = !a.on; a.at = 0; save(); render(); say(describe(a) + "."); }; li.append(b);
    }
    const d = document.createElement("button"); d.textContent = `Delete: ${a.name || a.kind}`;
    d.onclick = () => { alarms = alarms.filter(x => x !== a); save(); render(); say("Deleted."); }; li.append(d);
    ul.append(li);
  }
}
function fill(sel, items, value) {
  sel.textContent = "";
  for (const [v, t] of items) { const o = document.createElement("option"); o.value = v; o.textContent = t; sel.append(o); }
  sel.value = value;
}
function packOf() { const p = PACKS.find(p => p[2] === S.chime && p[3] === S.alarm); return p ? p[0] : "mix"; }
function showSettings() {
  for (const k of ["every", "style", "hours", "quiet"]) $(k).value = S[k];
  fill($("pack"), PACKS.map(p => [p[0], p[1]]).concat(packOf() === "mix" ? [["mix", "Your own mix"]] : []), packOf());
  fill($("chime"), CHIMES, S.chime);
  fill($("alarm"), ALARMS, S.alarm);
  $("login").checked = APP.startsWithWindows();
}

// ---- ringing ----
function ring(a) {
  if (ringing) return;
  ringing = a;
  const text = `${a.kind === "timer" ? "Timer" : "Alarm"}${a.name ? ": " + a.name : ""}. It's ${timeWords()}.`;
  $("ring-text").textContent = text;
  $("ring").hidden = false; $("main").hidden = true;
  APP.ring(true, text);
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.onend = () => { if (ringing) alarmAudio = alarmSound(); };
  speechSynthesis.speak(u);
  setTimeout(() => { if (ringing && !alarmAudio) alarmAudio = alarmSound(); }, 6000);
  $("ring-stop").focus();
  ringTimeout = setTimeout(() => stopRing(false), 10 * 60 * 1000);
}
function stopRing(snooze) {
  if (!ringing) return;
  const a = ringing; ringing = null;
  if (alarmAudio) { alarmAudio.pause(); alarmAudio = null; }
  clearTimeout(ringTimeout);
  speechSynthesis.cancel();
  $("ring").hidden = true; $("main").hidden = false;
  APP.ring(false);
  if (snooze) {
    if (a.kind === "timer") { a.at = Date.now() + 600000; } else { a.at = Date.now() + 600000; }
    if (!alarms.includes(a)) alarms.push(a);
    say("Snoozed for 10 minutes.");
  } else {
    if (a.kind === "timer") alarms = alarms.filter(x => x !== a);
    else { a.at = 0; if (a.repeat === "once") a.on = false; }
    say("Stopped.");
  }
  save(); render();
}
document.addEventListener("keydown", e => {
  if (!ringing || e.ctrlKey || e.altKey) return;
  if (e.key.toLowerCase() === "s") { e.preventDefault(); stopRing(false); }
  if (e.key.toLowerCase() === "z") { e.preventDefault(); stopRing(true); }
});

// ---- the clock: every second ----
let lastMinute = -1;
function quietNow(d) {
  if (S.quiet === "off") return false;
  const [a, b] = S.quiet.split("-").map(Number), h = d.getHours();
  return a < b ? h >= a && h < b : h >= a || h < b;
}
function tick() {
  const d = new Date();
  $("now").textContent = "The time is " + timeWords(d) + ".";
  for (const a of alarms) {
    if (a.kind === "timer" && Date.now() >= a.at) { ring(a); break; }
    if (a.kind === "alarm" && a.at && Date.now() >= a.at) { ring(a); break; }
  }
  const minute = d.getHours() * 60 + d.getMinutes();
  if (minute === lastMinute) return;
  lastMinute = minute;
  for (const a of alarms) if (a.kind === "alarm" && a.on && !a.at && due(a, d)) { ring(a); break; }
  const every = +S.every;
  if (every && !ringing && d.getMinutes() % every === 0 && !quietNow(d)) {
    const t = "It's " + timeWords(d) + ".";
    if (S.style === "time") speakNow(t);
    else if (S.style === "chime") chime(d.getMinutes(), d.getHours());
    else chime(d.getMinutes(), d.getHours()).then(() => speakNow(t));
  }
  // Timers count down in their own line only, so the list is not rebuilt under the screen reader.
  for (const a of alarms) if (a.kind === "timer") {
    const sp = document.querySelector(`#alarms span[data-id="${a.id}"]`);
    if (sp) sp.textContent = describe(a) + ". ";
  }
}

// ---- the controls ----
for (const k of ["every", "style", "hours", "quiet"]) $(k).onchange = () => { S[k] = $(k).value; save(); render(); };
$("pack").onchange = () => { const p = PACKS.find(p => p[0] === $("pack").value); if (p) { S.chime = p[2]; S.alarm = p[3]; save(); showSettings(); } };
$("chime").onchange = () => { S.chime = $("chime").value; save(); showSettings(); };
$("alarm").onchange = () => { S.alarm = $("alarm").value; save(); showSettings(); };
$("login").onchange = () => { APP.setStartWithWindows($("login").checked); say($("login").checked ? "Talking Clock starts with Windows." : "Talking Clock does not start with Windows."); };
$("try-chime").onclick = () => { const d = new Date(); chime(0, d.getHours()); };
$("try-alarm").onclick = () => { const au = alarmSound(); setTimeout(() => au.pause(), 5000); };
$("say").onclick = sayTime;
APP.onSayTime(sayTime);
$("add-alarm").onclick = () => {
  const hm = parseTime($("a-time").value) || parseCompact($("a-time").value);
  if (!hm) { say("Type the time like 7:30 am, 7:30 pm, 19:30, 7 am or 730."); $("a-time").focus(); return; }
  const a = { id: Date.now(), kind: "alarm", name: $("a-name").value.trim(), h: hm[0], m: hm[1], repeat: $("a-repeat").value, on: true, at: 0 };
  alarms.push(a); save(); render();
  $("a-name").value = ""; $("a-time").value = "";
  say("Added: " + describe(a) + ".");
};
$("add-timer").onclick = () => {
  const min = parseFloat($("t-min").value.replace(",", "."));
  if (!(min > 0) || min > 24 * 60) { say("Type the minutes, like 20 or 1.5."); $("t-min").focus(); return; }
  const a = { id: Date.now(), kind: "timer", name: $("t-name").value.trim(), at: Date.now() + Math.round(min * 60000) };
  alarms.push(a); save(); render();
  $("t-min").value = ""; $("t-name").value = "";
  say(`Timer started: ${min} minutes.`);
};
$("ring-stop").onclick = () => stopRing(false);
$("ring-snooze").onclick = () => stopRing(true);
showSettings(); render(); tick();
setInterval(tick, 1000);
