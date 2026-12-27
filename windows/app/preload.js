// Talking Clock for Windows: what the window may ask of the app.
const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("ClockApp", {
  isScreenReaderOn: () => ipcRenderer.sendSync("reader"),
  setStartWithWindows: on => ipcRenderer.send("login-item", !!on),
  startsWithWindows: () => ipcRenderer.sendSync("login-item-get"),
  ring: (on, text) => ipcRenderer.send("ring", !!on, String(text || "")),
  windowsMedia: () => ipcRenderer.sendSync("windows-media"),
  onSayTime: f => ipcRenderer.on("say-time", () => f()),
});
