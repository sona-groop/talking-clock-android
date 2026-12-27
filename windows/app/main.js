// Talking Clock for Windows: the same clock as on Sona and Android. It keeps running in the notification
// area (by the clock on the taskbar) after its window is closed, so chimes, alarms and timers go on.
// Control+Alt+K says the time from anywhere. When an alarm or timer rings, the window comes to the front.
// Copyright (C) 2026 Josh. GPL-3.0-or-later.
"use strict";
const { app, BrowserWindow, Menu, Tray, ipcMain, globalShortcut, nativeImage, shell, Notification } = require("electron");
const path = require("path");
app.commandLine.appendSwitch("autoplay-policy", "no-user-gesture-required");
// Timers and chimes must keep time while the window is hidden.
app.commandLine.appendSwitch("disable-background-timer-throttling");
app.commandLine.appendSwitch("disable-renderer-backgrounding");
if (!app.requestSingleInstanceLock()) app.quit();
app.setAppUserModelId("org.sona.TalkingClock");
let win = null, tray = null, quitting = false;
function show() { if (!win) return; win.show(); if (win.isMinimized()) win.restore(); win.focus(); }
app.on("second-instance", show);
ipcMain.on("reader", e => { e.returnValue = app.accessibilitySupportEnabled; });
ipcMain.on("login-item", (_e, on) => app.setLoginItemSettings({ openAtLogin: !!on, args: ["--hidden"] }));
ipcMain.on("login-item-get", e => { e.returnValue = app.getLoginItemSettings().openAtLogin; });
ipcMain.on("ring", (_e, on, text) => {
  if (!win) return;
  win.setAlwaysOnTop(!!on, "screen-saver");
  if (on) {
    show(); win.flashFrame(true);
    if (Notification.isSupported()) new Notification({ title: "Talking Clock", body: text || "Alarm" }).show();
  } else win.flashFrame(false);
});
ipcMain.on("windows-media", e => { e.returnValue = path.join(process.env.SystemRoot || "C:\\Windows", "Media"); });
app.whenReady().then(() => {
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    { label: "&File", submenu: [
      { label: "&Hide the window (the clock keeps running)", accelerator: "Escape", click: () => win.hide() },
      { label: "E&xit Talking Clock", click: () => { quitting = true; app.quit(); } }] },
    { label: "&View", submenu: [{ role: "zoomIn" }, { role: "zoomOut" }, { role: "resetZoom" }] }
  ]));
  win = new BrowserWindow({ width: 900, height: 820, title: "Talking Clock", icon: path.join(__dirname, "icon.ico"), show: false,
    webPreferences: { preload: path.join(__dirname, "preload.js"), sandbox: true, contextIsolation: true, nodeIntegration: false, backgroundThrottling: false } });
  win.on("close", e => { if (!quitting) { e.preventDefault(); win.hide(); } });
  win.webContents.setWindowOpenHandler(d => { if (/^https?:/i.test(d.url)) shell.openExternal(d.url); return { action: "deny" }; });
  win.webContents.on("will-navigate", e => e.preventDefault());
  win.loadFile(path.join(__dirname, "www", "index.html"));
  if (!process.argv.includes("--hidden")) win.once("ready-to-show", show);
  tray = new Tray(nativeImage.createFromPath(path.join(__dirname, "icon.ico")));
  tray.setToolTip("Talking Clock");
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: "Say the time", click: () => win.webContents.send("say-time") },
    { label: "Open Talking Clock", click: show },
    { type: "separator" },
    { label: "Exit Talking Clock", click: () => { quitting = true; app.quit(); } }]));
  tray.on("click", show);
  globalShortcut.register("Control+Alt+K", () => win.webContents.send("say-time"));
});
app.on("before-quit", () => { quitting = true; });
app.on("will-quit", () => globalShortcut.unregisterAll());
