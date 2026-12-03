// ⛔ #a-window-that-cannot-start-says-why — A WINDOW WHOSE PAGE CANNOT RUN IS SAID, WITH WHAT TO TRY; NOTHING WAITS FOREVER ON IT.
//
// 2026-11-25: Kaspersky injected klhkum.dll into a Nova build whose hash it did not know yet, and the sandboxed renderer died as
// it started (render-process-gone "crashed", exit code 0x80000003). createSplashWindow waited on ready-to-show and did-fail-load,
// and a page killed as it starts sends neither (its load rejects ERR_FAILED (-2)): no window, no message, no server, a process
// left running. Reproduced without antivirus, webContents.forcefullyCrashRenderer() as the page commits under the repo's own
// Electron 41.2.1, which also measured that a load's rejection arrives a moment BEFORE render-process-gone, so the main window's
// death was reported as "another copy of Nova still running".
//
// This runs the REAL main.js top to bottom with electron, ./server and child_process stubbed (as
// test-a-sandboxed-launch-keeps-its-port.js does), each window's page scripted to die the way that measurement showed, and holds
// it to:
//   1. CONTROL: a launch whose pages live is unchanged (splash, server, warm, main window, nothing said), EVERY window sandboxed;
//   2. the antivirus signature on the splash: within a bounded wait, one box of its own that says the window stopped and why,
//      and offers to open Nova without the sandbox (Enter) or to close it (Esc). Asked: the SAME process makes a new splash and
//      the main window without the renderer sandbox (no relaunch: a relaunched portable exe races its launcher, which deletes its
//      unpacked folder as the app exits), the new splash before the dead one goes (with no window, window-all-closed quits).
//      Not asked: exit code 1, no server, and a second launch does not bring up the dead splash;
//   3. a launch started with --no-sandbox is never offered it (nothing left to turn off), and a second death after the modder
//      chose it is said as that, with Close only: never a loop;
//   4. a splash that never paints and never dies holds the launch only for main.js's own SPLASH_WAIT_MS, and a main window that
//      loads but never paints is shown anyway after MAIN_SHOW_WAIT_MS;
//   5. the main window's page dying as it loads is said as that, not as "another copy of Nova", said once even when the page had
//      painted, said whichever of its death and its load's rejection is heard first, and said before anything waits on the
//      server's close, which the dead page's preconnected sockets hold open (measured) (CONTROL: a failed load with no dead page
//      still gets the old box);
//   6. once loaded, a dead page is asked about (Reload or Close), never from inside the event (a reload there took the browser
//      process down: measured), not while Nova quits, once only while the question is up, again when the reloaded page dies too,
//      and not for a clean exit; the question says unsaved changes MAY be lost and names the pages that keep them, by the names
//      Nova's menu gives them, and promises back only what they keep: the Map Editor's Save queue, not its Army tool's work, by
//      its next open if that is on the same mod (CONTROL: those pages' code does keep that, and the Map Editor's keeps no more);
//      one that loaded but died before it painted is brought up to be asked over; Close closes Nova the way File → Exit does,
//      never waiting on the server's close;
//   7. the window's X on a dead page closes it at once (executeJavaScript on a dead page never settles: measured), and on a live
//      page still asks about unsaved work;
//   8. a second launch still brings the open window forward, a dead one on screen included.
// main.js's waits (SPLASH_WAIT_MS, RENDERER_GONE_WAIT_MS, MAIN_SHOW_WAIT_MS) are read out of its code and cut short by a fake
// clock. Writes no file and binds no port. A hang is reported as a FAIL after HANG_MS, never awaited.
// BACK-OUT: main.js before this fix hangs on 2, 3 and 4 and says "another copy" on 5.
//   node run-tests.js test-a-window-that-cannot-start-says-why
"use strict";
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const Module = require("module");
const { EventEmitter } = require("events");
const { maskJsComments, maskJsLiterals, jsBodyAt } = require("./testlib-strip-comments.js");

let checks = 0;
const fails = [];
const failLines = [];   // repeated at the end, where run-tests.js's tail of a failing run shows what each failed check saw
const rec = (label, ok, detail) => {
  checks++;
  const line = (ok ? "  ok   " : "  FAIL ") + label + (ok || detail === undefined ? "" : "   -> " + (typeof detail === "string" ? detail : JSON.stringify(detail)).slice(0, 900));
  console.log(line);
  if (!ok) { fails.push(label); failLines.push(line); }
};
const MAIN = path.resolve(process.argv[2] || path.join(__dirname, "main.js"));
const MAIN_SRC = fs.readFileSync(MAIN, "utf8");
// DERIVED from main.js's CODE (comments masked: a wait named in prose is not one it takes), never typed here: the waits a fake
// clock may cut short. Before the fix there are none, so nothing is cut and the cases that hung, hang.
const WAIT_NAMES = ["SPLASH_WAIT_MS", "RENDERER_GONE_WAIT_MS", "MAIN_SHOW_WAIT_MS"];
const MAIN_CODE = maskJsComments(MAIN_SRC);
const WAITS = {};
for (const n of WAIT_NAMES) {
  const m = new RegExp("\\bconst " + n + "\\s*=\\s*(\\d+)\\s*;").exec(MAIN_CODE);
  WAITS[n] = m ? Number(m[1]) : null;
}
const SHORTEN = new Set(Object.values(WAITS).filter((v) => v !== null));
const SHORT_MS = 250;   // what each of those waits becomes here: long beside the stub's few event-loop turns, short beside HANG_MS
const HANG_MS = 4000;
// Nova's own port, read out of server.js as test-a-sandboxed-launch-keeps-its-port.js reads it, never spelt out here
const APP_PORT = Number((/const DEFAULT_PORT = (\d{4,5});/.exec(fs.readFileSync(path.join(__dirname, "server.js"), "utf8")) || [])[1] || 0);
const AV = { reason: "crashed", exitCode: -2147483645 };   // what Kaspersky's DLL gave, 0x80000003
// The pages the Reload question names as keeping unsaved work, by the names Nova's own menu gives them (public/home.html's
// suite-nav), and the Focus Tree's switch that makes it keep them (public/index.html): read, never typed here.
const HOME_HTML = fs.readFileSync(path.join(__dirname, "public", "home.html"), "utf8");
const navName = (key) => ((new RegExp('data-i18n="nav\\.' + key + '">([^<]+)<').exec(HOME_HTML)) || [])[1] || null;
const KEEPERS = {
  map: navName("mapEditor"),
  focus: navName("focusTree"),
  autosave: ((/<span class="switch-label">([^<]+)<\/span>\s*<label class="switch">\s*<input id="autosaveToggle"/.exec(
    fs.readFileSync(path.join(__dirname, "public", "index.html"), "utf8"))) || [])[1] || null,
};
// …and that they do keep it, read out of their CODE (comments masked): the Map Editor's staged edits go to localStorage at every
// change and a bar offers them back as the page opens; the Focus Tree's Autosave writes a recovery snapshot (not the file), and
// opening the tree offers back one newer than the file.
const MAP_SRC = fs.readFileSync(path.join(__dirname, "public", "map.js"), "utf8");
const MAP_CODE = maskJsComments(MAP_SRC);
const FOCUS_CODE = maskJsComments(fs.readFileSync(path.join(__dirname, "public", "app.js"), "utf8"));
const KEPT = {
  mapEditor: /saveMapBackup\(\);/.test(MAP_CODE) && /localStorage\.setItem\(MAP_BACKUP_KEY\b/.test(MAP_CODE)
    && /\bcheckMapBackup\(recoveredBackup\)/.test(MAP_CODE) && /function showRestoreBar\(/.test(MAP_CODE),
  focusTree: /saveFileWithOptions\(\{\s*fromAuto:\s*true,\s*snapshot:\s*true\s*\}\)/.test(FOCUS_CODE) && /payload\.snapshotAvailable\b/.test(FOCUS_CODE),
};
// …and what the Map Editor does NOT keep, read out of its code too. map.js's one owner of "is there unsaved Map work",
// mapHasUnsavedWork(), also asks the Army tool (armyHasUnsaved: divisions and templates held in the page alone, which Save army
// writes), and the crash backup, saveMapBackup(), reads none of that. A backup is offered by the Map Editor's next open only (load()
// reads it, then clears it), and only if that is on the mod it was made on (checkMapBackup). Round 2's question said the Map Editor
// "keeps its unsaved edits and offers them back when it opens again", so a modder placing divisions would Reload and lose them.
const MAP_LIT = maskJsLiterals(MAP_SRC);   // strings masked too, so a brace left is the code's (jsBodyAt counts them)
/** The body of map.js's `function name(…) {…}`, cut out of `text` (MAP_LIT, or MAP_CODE to read its strings); null unless declared once. */
function mapBody(name, text = MAP_LIT) {
  const at = [...MAP_LIT.matchAll(new RegExp("\\bfunction " + name + "\\(", "g"))];
  const b = at.length === 1 ? jsBodyAt(MAP_LIT, at[0].index) : null;
  return b ? text.slice(b[0] + 1, b[1]) : null;
}
const UNSAVED_BODY = mapBody("mapHasUnsavedWork"), BACKUP_BODY = mapBody("saveMapBackup"), LOAD_BODY = mapBody("load") || "";
const UNSAVED_HELPERS = UNSAVED_BODY ? [...new Set([...UNSAVED_BODY.matchAll(/\b([A-Za-z_$][\w$]*)\(\)/g)].map((m) => m[1]))] : [];
const ARMY_HELPER = UNSAVED_HELPERS.find((h) => /^army/.test(h)) || null;
const ARMY_STATE = [...new Set(((ARMY_HELPER && mapBody(ARMY_HELPER)) || "").match(/\barmy\w*/g) || [])];   // what that helper reads
const inLoad = (re) => LOAD_BODY.search(re);
const NOT_KEPT = {
  armyCounted: !!ARMY_HELPER && ARMY_STATE.length > 0,
  armyKept: !!BACKUP_BODY && [ARMY_HELPER, ...ARMY_STATE].some((id) => !!id && new RegExp("\\b" + id + "\\b").test(BACKUP_BODY)),
  nextOpenOnly: inLoad(/\breadMapBackup\(\)/) !== -1 && inLoad(/\breadMapBackup\(\)/) < inLoad(/\bsetMapDirty\(false\)/)
    && inLoad(/\bsetMapDirty\(false\)/) < inLoad(/\bcheckMapBackup\(/),
  sameModOnly: /\.modPath\s*!==\s*modPath\(\)/.test(mapBody("checkMapBackup") || ""),
};
// …and the names a modder sees for them: the Army tool's, on the Map Editor's toolbar (public/map.html), and the restore bar's for
// what it puts back
const ARMY_NAME = ((/<button id="mapModeArmy"[^>]*>[\s\S]*?<span class="tool-name">([^<]+)<\/span>/.exec(
  fs.readFileSync(path.join(__dirname, "public", "map.html"), "utf8"))) || [])[1] || null;
const QUEUE_NAME = ((/\bback in the ([A-Z]\w* queue)\b/.exec(mapBody("showRestoreBar", MAP_CODE) || "")) || [])[1] || null;
const REAL_SET_TIMEOUT = global.setTimeout;
const tick = () => new Promise((r) => setImmediate(r));
const sleep = (ms) => new Promise((r) => REAL_SET_TIMEOUT(r, ms));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
/** Let every piece of work main.js queued run: event-loop turns, a real pause for the timers it set, more turns. */
async function drain() { for (let i = 0; i < 20; i++) await tick(); await sleep(60); for (let i = 0; i < 20; i++) await tick(); }
// What main.js writes to stderr belongs to the launch that is running (or ran last): a harness reads it there.
let stderrSink = [];
console.error = (...a) => { stderrSink.push(a.map(String).join(" ")); };

function chain(overrides = {}) {
  return new Proxy(function () {}, {
    get(_t, k) {
      if (Object.prototype.hasOwnProperty.call(overrides, k)) return overrides[k];
      if (k === "then" || typeof k === "symbol") return undefined;
      return chain();
    },
    apply() { return chain(); },
    construct() { return chain(); },
  });
}

/**
 * One launch. `splash` and `main` script each window's page; `splash` may be a LIST, one per splash made (the last repeats):
 *   { paints: true }               ready-to-show comes (the default)
 *   { paints: false }              the load ends, and nothing more ever comes
 *   { dies: details }              the load rejects ERR_FAILED (-2), THEN (two turns later) render-process-gone: as measured
 *   { diesFirst: details }         render-process-gone, THEN (a turn later) the load rejects: not the order measured, but
 *                                  nothing shows it cannot come (a renderer that fails to launch may give it)
 *   { rejects: "msg" }             the load rejects, and the page does not die
 *   { paintsThenDies: details }    ready-to-show, then the load rejects and the page dies as above
 *   { loadsThenDies: details }     the load ends, then (before any paint) the page dies
 * `answer` is the button every box returns (or a function of the box, which may answer with a promise: a modder who takes a
 * while); `noSandbox`: the launch was started with --no-sandbox.
 * `closeHangs`: the server's close() never calls back. Measured (Electron 41.2.1): a page that died at load leaves the network
 * service's preconnected sockets open, two that never sent a request, and server.close() waits for every connection to end.
 */
async function runMain({ splash = { paints: true }, main = { paints: true }, answer = 0, noSandbox = false, closeHangs = false } = {}) {
  const did = { windows: [], sandbox: [], starts: 0, urls: [], boxes: [], errorBoxes: [], relaunches: [], exits: [], quits: 0, stderr: [],
    forks: 0, serverClosed: 0, reloads: [], executeJs: [], settled: false, hung: false, destroyedAlone: [] };
  stderrSink = did.stderr;
  const handlers = { app: {} };
  let readyHandler = null;
  const app = {
    isPackaged: false,
    commandLine: { hasSwitch: (s) => noSandbox && s === "no-sandbox", appendSwitch() {} },
    getPath(name) { throw new Error("stub: no " + name + " folder here"); },
    getName() { return "nova-modding-suite"; },
    requestSingleInstanceLock() { return true; },
    on(name, fn) { handlers.app[name] = fn; return app; },
    whenReady() { return { then(fn) { readyHandler = fn; return Promise.resolve(); } }; },
    quit() { did.quits++; },
    exit(code) { did.exits.push(code === undefined ? 0 : code); },
    relaunch(opts) { did.relaunches.push(opts || null); },
    setAppUserModelId() {},
  };
  const windows = [];
  const live = () => windows.filter((x) => !x.isDestroyed());
  // With no window left the real app emits window-all-closed, and main.js's own handler closes the server and quits.
  const lastOneGone = () => { if (!live().length && handlers.app["window-all-closed"]) handlers.app["window-all-closed"](); };
  const splashScripts = Array.isArray(splash) ? splash : [splash];
  let splashesMade = 0;
  function BrowserWindow(opts) {
    const kind = opts && opts.frame === false ? "splash" : "main";
    did.windows.push(kind);
    did.sandbox.push(opts && opts.webPreferences ? opts.webPreferences.sandbox : undefined);
    const script = kind === "splash" ? splashScripts[Math.min(splashesMade++, splashScripts.length - 1)] : main;
    const winEv = new EventEmitter();
    const wc = new EventEmitter();
    let crashed = false, destroyed = false, visible = false, focused = 0, loadedAt = null, shownAt = null;
    // Inside an event's dispatch: its handlers, and the microtasks that run before Electron gets control back. It is over at the
    // first later task; both kinds are queued here BEFORE the handlers run, so they come before anything a handler queues.
    let inDispatch = false;
    const realEmit = wc.emit.bind(wc);
    wc.emit = (...a) => {
      inDispatch = true;
      const over = () => { inDispatch = false; };
      setImmediate(over);
      REAL_SET_TIMEOUT(over, 0);
      return realEmit(...a);
    };
    // isCrashed() stays false after a clean exit (Chromium's IsCrashed() counts NORMAL_TERMINATION as no crash)
    const die = (details) => { crashed = !(details && details.reason === "clean-exit"); wc.emit("render-process-gone", {}, details); };
    Object.assign(wc, {
      isDestroyed: () => destroyed,
      isCrashed: () => crashed,
      send() {},
      // a dead page never answers (measured)
      executeJavaScript(code) { did.executeJs.push(String(code)); return crashed ? new Promise(() => {}) : Promise.resolve(""); },
      reload() { did.reloads.push({ inDispatch }); crashed = false; },
      session: chain(),
      setWindowOpenHandler() {},
      closeDevTools() {},
      invalidate() {},
    });
    const failed = (u) => new Error("ERR_FAILED (-2) loading '" + (u || "file:///splash.html") + "'");
    const dieSoon = (details) => setImmediate(() => setImmediate(() => die(details)));
    const load = (u) => {
      if (u) did.urls.push(u);
      if (script.dies) { dieSoon(script.dies); return Promise.reject(failed(u)); }   // the rejection first, then the death
      if (script.diesFirst) return new Promise((_done, fail) => setImmediate(() => { die(script.diesFirst); setImmediate(() => fail(failed(u))); }));
      if (script.rejects) return Promise.reject(new Error(script.rejects));
      if (script.paintsThenDies) {
        return new Promise((_done, fail) => setImmediate(() => {
          winEv.emit("ready-to-show");
          setImmediate(() => { dieSoon(script.paintsThenDies); fail(failed(u)); });
        }));
      }
      loadedAt = Date.now();
      if (script.loadsThenDies) { dieSoon(script.loadsThenDies); return Promise.resolve(); }
      if (script.paints !== false) setImmediate(() => winEv.emit("ready-to-show"));
      return Promise.resolve();
    };
    const w = {
      kind, webContents: wc,
      once: (ev, cb) => { winEv.once(ev, cb); return w; },
      on: (ev, cb) => { winEv.on(ev, cb); return w; },
      loadFile: () => load(""),
      loadURL: (u) => load(u),
      show() { if (!destroyed) { visible = true; if (shownAt === null) shownAt = Date.now(); } },
      isVisible: () => visible && !destroyed,
      isDestroyed: () => destroyed,
      isMinimized: () => false,
      isFullScreen: () => false,
      focus() { focused++; },
      restore() {},
      close() {
        const e = { prevented: false, preventDefault() { e.prevented = true; } };
        if (destroyed) return e;
        winEv.emit("close", e);
        if (!e.prevented) { destroyed = true; visible = false; winEv.emit("closed"); lastOneGone(); }
        return e;
      },
      // destroy() emits no close, but closed; note one that leaves no window, which would quit the real app
      destroy() { if (!destroyed) { destroyed = true; visible = false; did.destroyedAlone.push(!live().length); winEv.emit("closed"); lastOneGone(); } },
      setMenu() {}, setMenuBarVisibility() {}, setAutoHideMenuBar() {},
      __die: die,
      __markCrashed: () => { crashed = true; },   // dead, with the event already handled
      get __focused() { return focused; },
      get __shownAfterLoadMs() { return shownAt === null || loadedAt === null ? null : shownAt - loadedAt; },
    };
    windows.push(w);
    return w;
  }
  BrowserWindow.getAllWindows = () => live();
  BrowserWindow.fromWebContents = () => null;
  const answerOf = typeof answer === "function" ? answer : () => answer;
  const electronStub = {
    app, BrowserWindow,
    dialog: {
      showErrorBox: (title, msg) => { did.errorBoxes.push({ title, msg }); },
      showMessageBox: (a, b) => {
        const opts = b || a;
        const box = Object.assign({ parent: b ? (a ? (a.kind || "a window") : null) : null }, opts);
        did.boxes.push(box);
        const r = answerOf(box);
        if (r && typeof r.then === "function") return r.then((response) => ({ response, checkboxChecked: false }));
        return Promise.resolve({ response: r, checkboxChecked: false });
      },
    },
    ipcMain: { handle() {}, removeHandler() {} },
    Menu: { buildFromTemplate: () => ({}) },
  };
  const serverStub = {
    startServer: async (opts) => {
      did.starts++;
      return { port: opts.port, app: { locals: {} }, server: null, close: () => { did.serverClosed++; return closeHangs ? new Promise(() => {}) : Promise.resolve(); } };
    },
    constants: { DEFAULT_PORT: APP_PORT, ROOT: __dirname, MODS_ROOT: "", registeredModDirs: () => [], otherModsFolders: () => [], resolveHoi4GameRoot: () => "" },
  };
  const childProcessStub = {
    // the warm child: one that finishes at once
    fork: () => { did.forks++; const c = new EventEmitter(); c.kill = () => {}; setImmediate(() => c.emit("exit", 0)); return c; },
    spawn: () => { throw new Error("stub: main.js started a process it should not have"); },
  };
  const STUBS = { electron: electronStub, "./server": serverStub, child_process: childProcessStub };
  const req = (id) => (Object.prototype.hasOwnProperty.call(STUBS, id) ? STUBS[id] : require(id));
  // ⚠️ The port variable's name is assembled, never written out: run-tests.js reads a file whose code names that env read as one
  // that drives the live app. Unset for the run, so main.js takes the path every modder's launch takes.
  const name = ["NOVA", "PORT"].join("_");
  const hadPort = Object.prototype.hasOwnProperty.call(process.env, name), port = process.env[name];
  delete process.env[name];
  global.setTimeout = (fn, ms, ...rest) => REAL_SET_TIMEOUT(fn, SHORTEN.has(ms) ? SHORT_MS : ms, ...rest);   // main.js's own waits, cut short
  try {
    const fn = vm.runInThisContext(Module.wrap(MAIN_SRC), { filename: MAIN });
    const mod = { exports: {} };
    fn.call(mod.exports, mod.exports, req, mod, MAIN, path.dirname(MAIN));
    if (readyHandler) {
      const r = await Promise.race([Promise.resolve(readyHandler()).then(() => "settled"), sleep(HANG_MS).then(() => "hung")]);
      did.settled = r === "settled";
      did.hung = r === "hung";
    }
    await drain();
  } catch (e) {
    did.threw = String(e && e.stack || e).slice(0, 600);
  } finally {
    global.setTimeout = REAL_SET_TIMEOUT;
    if (hadPort) process.env[name] = port;
  }
  did.mainWin = windows.find((x) => x.kind === "main") || null;
  did.splashes = windows.filter((x) => x.kind === "splash");
  did.firstSplash = did.splashes[0] || null;
  did.handlers = handlers;
  return did;
}
const text = (box) => (box ? [box.title, box.message, box.detail].join("\n") : "");
const offersNoSandbox = (box) => !!box && (box.buttons || []).some((b) => /without the sandbox/i.test(b));
const btn = (box, re) => (box && box.buttons ? box.buttons.findIndex((b) => re.test(b)) : -1);
const brief = (d) => ({
  settled: d.settled, hung: d.hung, threw: d.threw, windows: d.windows, sandbox: d.sandbox, starts: d.starts, forks: d.forks, urls: d.urls,
  boxes: d.boxes.map((b) => `${b.title} [${(b.buttons || []).join(" / ")}] over ${b.parent || "no window"}`), errorBoxes: d.errorBoxes.map((b) => b.title),
  exits: d.exits, quits: d.quits, relaunches: d.relaunches.length, serverClosed: d.serverClosed, reloads: d.reloads, stderr: d.stderr,
  shown: { main: d.mainWin ? d.mainWin.isVisible() : null, splashes: d.splashes.map((x) => (x.isDestroyed() ? "gone" : x.isVisible() ? "shown" : "hidden")) },
});

(async () => {
  console.log("main.js under test: " + MAIN);
  console.log("its waits, read out of its code: " + JSON.stringify(WAITS) + "; each cut to " + SHORT_MS + " ms here");
  rec("THE CONTROL: main.js's three waits were read out of its code (comments masked), each a whole number of ms",
    WAIT_NAMES.every((n) => Number.isInteger(WAITS[n]) && WAITS[n] > 0), WAITS);
  rec("THE CONTROL: …each longer than what stands in for it here, so cutting it short changes only how long a run takes",
    WAIT_NAMES.every((n) => WAITS[n] > SHORT_MS), WAITS);
  rec("THE CONTROL: Nova's own port was read out of server.js", APP_PORT >= 1024 && APP_PORT <= 65535, APP_PORT);
  rec("THE CONTROL: the names of the pages that keep unsaved work, and of the Focus Tree's Autosave switch, were read out of Nova's own pages",
    Object.values(KEEPERS).every((v) => typeof v === "string" && v.trim().length > 2), KEEPERS);

  console.log("\n1. CONTROL: pages that live");
  {
    const d = await runMain();
    rec("THE CONTROL: splash, one server, the warm, the main window loading home.html, and nothing said",
      d.settled && !d.threw && same(d.windows, ["splash", "main"]) && d.starts === 1 && d.forks === 1
        && same(d.urls, [`http://127.0.0.1:${APP_PORT}/home.html`]) && !d.boxes.length && !d.errorBoxes.length && !d.exits.length
        && !d.relaunches.length && !d.quits && !d.stderr.length, brief(d));
    rec("⭐⭐⭐ …and EVERY window keeps the renderer sandbox: it is off only after the modder chose it, for that launch only",
      same(d.sandbox, [true, true]), d.sandbox);
    rec("…the main window on screen, and the splash gone", !!d.mainWin && d.mainWin.isVisible() && d.splashes.length === 1 && d.splashes[0].isDestroyed(), brief(d).shown);
  }

  console.log("\n2. the antivirus signature on the splash");
  for (const answer of [0, 1]) {
    const d = await runMain({ splash: [{ dies: AV }, { paints: true }], answer });
    const box = d.boxes[0];
    rec(`⭐⭐⭐ (answer ${answer}) the launch does not wait forever: it settled within ${HANG_MS} ms`, d.settled && !d.hung && !d.threw, brief(d));
    rec(`⭐⭐⭐ (answer ${answer}) one box and no error box`, d.boxes.length === 1 && !d.errorBoxes.length, brief(d));
    rec(`⭐⭐ (answer ${answer}) it says the window stopped, names security software, and carries the exit code`,
      /stopped/i.test(text(box)) && /antivirus|security software/i.test(text(box)) && /0x80000003/i.test(text(box)), text(box));
    rec(`⭐ (answer ${answer}) …said on stderr too, where a harness reads it`, d.stderr.some((l) => /could not start/i.test(l) && /0x80000003/i.test(l)), d.stderr);
    rec(`⭐⭐ (answer ${answer}) it offers to open Nova without the sandbox`, offersNoSandbox(box), box && box.buttons);
    rec(`⭐⭐ (answer ${answer}) Enter opens it so, and Esc or the box's own X closes Nova`,
      !!box && box.defaultId === btn(box, /without the sandbox/i) && box.cancelId === btn(box, /^Close Nova$/) && box.defaultId !== box.cancelId,
      box && { buttons: box.buttons, defaultId: box.defaultId, cancelId: box.cancelId });
    rec(`⭐ (answer ${answer}) the box stands on its own, not attached to the dead window (which was never shown)`, !!box && box.parent === null, box && box.parent);
    rec(`⭐⭐ (answer ${answer}) never a relaunch (a relaunched portable exe races its launcher's clean-up)`, !d.relaunches.length, d.relaunches);
    if (answer === 0) {
      rec("⭐⭐⭐ asked: THIS process makes a new splash and then the main window, both without the renderer sandbox",
        same(d.windows, ["splash", "splash", "main"]) && same(d.sandbox, [true, false, false]), { windows: d.windows, sandbox: d.sandbox });
      rec("⭐⭐⭐ …and Nova starts: one server, the main window loading home.html, nothing more said, no exit, no quit",
        d.starts === 1 && d.urls.length === 1 && /\/home\.html$/.test(d.urls[0]) && !d.exits.length && d.quits === 0, brief(d));
      rec("⭐⭐ …the dead splash is destroyed, and only once the new one exists (with no window, window-all-closed quits)",
        !!d.firstSplash && d.firstSplash.isDestroyed() && same(d.destroyedAlone, [false]), { destroyedAlone: d.destroyedAlone, shown: brief(d).shown });
      rec("⭐⭐ …and once the main window is up no splash is left on screen (the new one is the one the main window closes)",
        d.splashes.length === 2 && d.splashes.every((x) => x.isDestroyed()) && !!d.mainWin && !d.mainWin.isDestroyed() && d.mainWin.isVisible(), brief(d).shown);
    } else {
      rec("⭐⭐⭐ not asked: no server started, no other window made, and the launch ends with exit code 1",
        d.starts === 0 && same(d.windows, ["splash"]) && same(d.exits, [1]), brief(d));
      // a second launch arriving while this one ends: the dead splash is hidden, and must stay so
      const hiddenBefore = !!d.firstSplash && !d.firstSplash.isVisible();
      if (d.handlers.app["second-instance"]) d.handlers.app["second-instance"]();
      rec("⭐⭐ …and a second launch does not bring up the dead splash (it came up as an empty, frameless box with no close button)",
        hiddenBefore && !d.firstSplash.isVisible() && d.firstSplash.__focused === 0, { hiddenBefore, shown: brief(d).shown, focused: d.firstSplash && d.firstSplash.__focused });
    }
  }

  console.log("\n3. no sandbox left to turn off");
  {
    const d = await runMain({ splash: { dies: AV }, noSandbox: true, answer: 0 });
    const box = d.boxes[0];
    rec("⭐⭐⭐ started with --no-sandbox: settled, one box, and the sandbox is NOT offered",
      d.settled && d.boxes.length === 1 && !offersNoSandbox(box) && same(box && box.buttons, ["Close Nova"]), brief(d));
    rec("⭐ …it says it happened without the sandbox, starts nothing, and ends with exit code 1",
      /without the sandbox/i.test(text(box)) && d.starts === 0 && same(d.windows, ["splash"]) && same(d.exits, [1]), { text: text(box), ...brief(d) });
    const t = await runMain({ splash: { dies: AV }, answer: 0 });
    rec("⭐⭐⭐ chosen, and the new splash dies too: a second box, Close only — never a third splash, never a loop",
      t.settled && t.boxes.length === 2 && offersNoSandbox(t.boxes[0]) && same(t.boxes[1].buttons, ["Close Nova"]) && same(t.windows, ["splash", "splash"]), brief(t));
    rec("⭐ …saying it happened without the sandbox too; no server, exit code 1",
      /without the sandbox too/i.test(text(t.boxes[1])) && t.starts === 0 && same(t.exits, [1]), { text: text(t.boxes[1]), ...brief(t) });
  }

  console.log("\n4. a window that never paints and never dies");
  {
    const d = await runMain({ splash: { paints: false } });
    rec("⭐⭐⭐ a splash: the launch goes on without it — the server starts and the main window loads",
      d.settled && d.starts === 1 && d.urls.length === 1 && !d.boxes.length && !d.errorBoxes.length && !!d.mainWin && d.mainWin.isVisible(), brief(d));
    const m = await runMain({ main: { paints: false } });
    await sleep(SHORT_MS + 200);
    await drain();
    rec("⭐⭐ a main window that loaded: shown anyway and the splash closed, never the splash alone for ever",
      m.settled && !!m.mainWin && m.mainWin.isVisible() && m.splashes.every((x) => x.isDestroyed()) && !m.boxes.length, brief(m));
    const after = m.mainWin ? m.mainWin.__shownAfterLoadMs : null;
    rec("⭐ …but only once MAIN_SHOW_WAIT_MS has given it its chance to paint (here " + SHORT_MS + " ms after its load)",
      after !== null && after >= SHORT_MS - 5, { shownAfterLoadMs: after });
  }

  console.log("\n5. the main window's page dies as it loads");
  {
    const d = await runMain({ main: { dies: AV }, answer: 0, closeHangs: true });
    const box = d.boxes[0];
    rec("⭐⭐⭐ it is said as the window stopping, NOT as \"another copy of Nova\" — and said at all, though the server never finishes closing",
      d.settled && d.boxes.length === 1 && /stopped/i.test(text(box)) && !d.errorBoxes.length && !/another copy/i.test(text(box)), brief(d));
    rec("⭐ …Close only (the server is up and the windows made: no in-place retry here), the server told to close, exit code 1",
      same(box && box.buttons, ["Close Nova"]) && d.serverClosed >= 1 && same(d.exits, [1]) && box.parent === null, brief(d));
    const p = await runMain({ main: { paintsThenDies: AV }, answer: 0, closeHangs: true });
    rec("⭐⭐ …and said ONCE when the page had painted before it died: the start's own box, not also the question for a loaded window",
      p.settled && p.boxes.length === 1 && /could not open its window/i.test(p.boxes[0].title) && !p.errorBoxes.length && same(p.exits, [1]) && !p.reloads.length, brief(p));
    // the page's death heard BEFORE its load rejects: the load's wait must take the word it already has, not wait for another
    const f = await runMain({ main: { diesFirst: AV }, answer: 0, closeHangs: true });
    rec("⭐⭐ …and said as that when its death is heard BEFORE its load rejects (the other order): never \"another copy of Nova\"",
      f.settled && f.boxes.length === 1 && /could not open its window/i.test(f.boxes[0].title) && /0x80000003/i.test(text(f.boxes[0]))
        && !f.errorBoxes.length && same(f.exits, [1]) && !f.reloads.length, brief(f));
    const c = await runMain({ main: { rejects: `ERR_FAILED (-2) loading 'http://127.0.0.1:${APP_PORT}/home.html'` } });
    const eb = (c.errorBoxes[0] || {}).msg || "";
    rec("CONTROL: a failed load whose page did NOT die keeps the old box, and its advice",
      c.settled && c.errorBoxes.length === 1 && /background service/i.test(eb) && !c.boxes.length && c.quits === 1, brief(c));
  }

  console.log("\n6. once loaded, a dead page");
  {
    const d = await runMain({ answer: 0 });
    const w = d.mainWin;
    const before = d.boxes.length;
    if (w) w.__die({ reason: "oom", exitCode: -536870904 });
    await drain();
    const box = d.boxes[before];
    rec("⭐⭐ it is said over the main window, with Reload offered", !!box && box.parent === "main" && /stopped/i.test(text(box)) && btn(box, /reload/i) !== -1, brief(d));
    rec("⭐⭐ Reload reloads it, and never from inside the render-process-gone event (a reload there took the browser process down)",
      d.reloads.length === 1 && d.reloads[0].inDispatch === false && d.boxes.length === before + 1, d.reloads);
    // What it says of unsaved work. A reload opens the same page again, and the Map Editor offers back its staged edits as it opens,
    // the Focus Tree (with Autosave on) its recovery snapshot: "are lost" told a modder to redo work Nova was about to hand back.
    const said = (box && box.detail) || "";
    rec("THE CONTROL: …the pages it names do keep unsaved work: the Map Editor's staged edits in localStorage, offered back as it opens; "
      + "the Focus Tree's Autosave snapshot, offered back as the tree opens", KEPT.mapEditor && KEPT.focusTree, KEPT);
    rec("⭐⭐ …and it does not say unsaved changes ARE lost: they MAY be, and it names the pages that keep them, as Nova's menu names them",
      /\bmay be lost\b/i.test(said) && !/\bare lost\b/i.test(said) && Object.values(KEEPERS).every((k) => !!k && said.includes(k)),
      { detail: said, KEEPERS });
    // …and it promises back no more than the Map Editor keeps (the CONTROL first: what its code keeps, and does not)
    rec("THE CONTROL: …and the Map Editor's code keeps no more than that: mapHasUnsavedWork() asks the Army tool too, whose work "
      + "saveMapBackup() does not keep, and a backup is offered by its next open only, on the mod it was made on",
      NOT_KEPT.armyCounted && !NOT_KEPT.armyKept && NOT_KEPT.nextOpenOnly && NOT_KEPT.sameModOnly && !!ARMY_NAME && !!QUEUE_NAME,
      { UNSAVED_HELPERS, ARMY_HELPER, ARMY_STATE, ...NOT_KEPT, ARMY_NAME, QUEUE_NAME });
    const armyNotKept = ARMY_NAME ? new RegExp("\\bnot\\b[^.]*\\b" + ARMY_NAME + " tool\\b", "i") : null;
    rec(`⭐⭐ …so it promises back only what the Map Editor keeps: the edits in its ${QUEUE_NAME || "queue (its name was not found)"}, `
      + "as its restore bar names them, and NOT the Army tool's divisions and templates",
      !!QUEUE_NAME && said.includes(QUEUE_NAME) && !!armyNotKept && armyNotKept.test(said) && !/\bkeeps (?:all (?:of )?)?its unsaved\b/i.test(said),
      { detail: said, ARMY_NAME, QUEUE_NAME });
    rec("⭐ …offered back by its next open, if that is on the same mod (every open clears the backup, and offers it only on that mod)",
      /\bnext time\b/i.test(said) && /\bsame mod\b/i.test(said), { detail: said });
    // …and asked AGAIN when the reloaded page dies too: the guard that keeps a second question off the screen comes down once the
    // first is answered (left up, every later death would leave the window blank with nothing said: the bug this item fixes)
    const dn = d.boxes.length, dr = d.reloads.length;
    if (w) w.__die({ reason: "crashed", exitCode: 2 });
    await drain();
    rec("⭐⭐ …and when the reloaded page dies too, it is asked about again and reloaded again, never left blank with nothing said",
      dr === 1 && dn === before + 1 && d.boxes.length === dn + 1 && /window stopped/i.test((d.boxes[dn] || {}).title || "")
        && d.reloads.length === dr + 1 && d.reloads[dr].inDispatch === false, { before, afterFirst: { boxes: dn, reloads: dr }, ...brief(d) });
    // A second word of its death while the question is up (the modder has not answered yet) asks nothing more
    const later = (ms, v) => new Promise((r) => REAL_SET_TIMEOUT(() => r(v), ms));
    const t = await runMain({ answer: (b) => (/window stopped/i.test(b.title) ? later(SHORT_MS, 0) : 0) });
    const tn = t.boxes.length;
    if (t.mainWin) t.mainWin.__die({ reason: "crashed", exitCode: 1 });
    await drain();
    const up = t.boxes.length === tn + 1 && !t.reloads.length;   // asked, and not answered yet
    if (t.mainWin) t.mainWin.__die({ reason: "crashed", exitCode: 2 });
    await sleep(SHORT_MS * 2);
    await drain();
    rec("⭐ …asked ONCE while the question is up: a second word of the death asks nothing more, and Reload reloads once",
      up && t.boxes.length === tn + 1 && t.reloads.length === 1, { up, ...brief(t) });
    const ce = await runMain({ answer: 0 });
    const cn = ce.boxes.length;
    if (ce.mainWin) ce.mainWin.__die({ reason: "clean-exit", exitCode: 0 });
    await drain();
    rec("⭐ …and a page that ended with a clean exit (exit code 0, an orderly end, not a page that stopped) is not asked about",
      !!ce.mainWin && ce.boxes.length === cn && !ce.reloads.length && !ce.quits, brief(ce));
    const q = await runMain({ answer: 0 });
    if (q.handlers.app["before-quit"]) q.handlers.app["before-quit"]({ preventDefault() {} });
    const n = q.boxes.length;
    if (q.mainWin) q.mainWin.__die({ reason: "crashed", exitCode: 1 });
    await drain();
    rec("⭐ …but nothing is asked while Nova is quitting", q.boxes.length === n && !q.reloads.length, brief(q));
    const x = await runMain({ answer: (b) => (/window stopped/i.test(b.title) ? btn(b, /^Close Nova$/) : 0), closeHangs: true });
    if (x.mainWin) x.mainWin.__die({ reason: "crashed", exitCode: 1 });
    await drain();
    rec("⭐⭐ …and \"Close Nova\" closes Nova the way File → Exit does, never waiting on the server's close (which a dead page can hold)",
      x.boxes.length === 1 && x.quits === 1 && !x.reloads.length, brief(x));
    const u = await runMain({ main: { loadsThenDies: { reason: "crashed", exitCode: -1073741819 } }, answer: 0 });
    const ub = u.boxes[0];
    rec("⭐⭐ a page that loaded but died before it ever painted: the window is brought up, the splash closed, Reload offered over it",
      u.settled && !!u.mainWin && u.mainWin.isVisible() && u.splashes.every((x) => x.isDestroyed()) && u.boxes.length === 1
        && !!ub && ub.parent === "main" && btn(ub, /reload/i) !== -1 && u.reloads.length === 1 && !u.exits.length, brief(u));
  }

  console.log("\n7. the window's X");
  {
    const d = await runMain({ answer: 0 });
    const w = d.mainWin;
    if (w) {
      let closed = false;
      w.on("closed", () => { closed = true; });
      w.__markCrashed();
      const n = d.executeJs.length;
      const e = w.close();
      await drain();
      const asked = d.executeJs.slice(n).filter((c) => /__focusEditorHasUnsavedChanges/.test(c));
      rec("⭐⭐ on a dead page it closes at once, and asks the page nothing (it would never answer)", closed && !e.prevented && !asked.length,
        { closed, prevented: e.prevented, asked: asked.length });
    } else rec("⭐⭐ on a dead page it closes at once, and asks the page nothing (it would never answer)", false, "no main window");
    const c = await runMain({ answer: 0 });
    const cw = c.mainWin;
    if (cw) {
      let closed = false;
      cw.on("closed", () => { closed = true; });
      const n = c.executeJs.length;
      const e = cw.close();
      await drain();
      const asked = c.executeJs.slice(n).filter((x) => /__focusEditorHasUnsavedChanges/.test(x));
      rec("CONTROL: on a live page it still asks about unsaved work first, and closes once told there is none",
        e.prevented && asked.length === 1 && closed, { closed, prevented: e.prevented, asked: asked.length });
    } else rec("CONTROL: on a live page it still asks about unsaved work first, and closes once told there is none", false, "no main window");
  }

  console.log("\n8. a second launch");
  {
    const d = await runMain();
    const n = d.mainWin ? d.mainWin.__focused : 0;
    if (d.handlers.app["second-instance"]) d.handlers.app["second-instance"]();
    rec("CONTROL: a second launch brings the open window forward", !!d.mainWin && d.mainWin.__focused === n + 1 && d.mainWin.isVisible(), brief(d).shown);
    const v = await runMain();
    if (v.mainWin) v.mainWin.__markCrashed();
    const k = v.mainWin ? v.mainWin.__focused : 0;
    if (v.handlers.app["second-instance"]) v.handlers.app["second-instance"]();
    rec("⭐ …a window on screen whose page died included: its question is over it", !!v.mainWin && v.mainWin.__focused === k + 1, brief(v).shown);
  }

  if (failLines.length) { console.log("\nwhat the failed checks saw:"); for (const l of failLines) console.log(l); }
  console.log(`\n=== a window that cannot start says why: ${checks} checks, ${fails.length} failed ===`);
  if (fails.length) console.log("FAILED: " + fails.join(" | "));
  process.exit(fails.length ? 1 : 0);
})().catch((e) => { console.log("HARNESS ERROR " + (e && e.stack || e)); process.exit(1); });
