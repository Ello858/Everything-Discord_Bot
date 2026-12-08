/** Self-contained dashboard: no build step, no external assets, no CDN. */
export const DASHBOARD_HTML = String.raw`<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="dark">
<!-- EDB-OWNER-ELLO858-2026 · Removing this marker violates the EDBL. -->
<meta name="author" content="Ello858">
<meta name="generator" content="Everything Discord Bot by Ello858">
<meta name="license" content="Everything Discord Bot License (EDBL) v1.0">
<title>Everything Discord Bot · Dashboard</title>
<style>
  :root {
    --bg: #070b14;
    --panel: rgba(16, 23, 40, 0.78);
    --panel-solid: #101728;
    --border: rgba(148, 163, 184, 0.14);
    --border-strong: rgba(148, 163, 184, 0.28);
    --text: #e8eef9;
    --muted: #8f9db5;
    --faint: #5d6b84;
    --accent: #818cf8;
    --accent-2: #22d3ee;
    --green: #34d399;
    --amber: #fbbf24;
    --red: #f87171;
    --mono: ui-monospace, SFMono-Regular, "SF Mono", Menlo, Consolas, "Liberation Mono", monospace;
    --sans: "Inter", ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
  }
  * { box-sizing: border-box; }
  html, body { margin: 0; min-height: 100%; }
  body {
    font-family: var(--sans);
    background: var(--bg);
    color: var(--text);
    -webkit-font-smoothing: antialiased;
    line-height: 1.5;
    overflow-x: hidden;
  }
  .glow {
    position: fixed; inset: 0; pointer-events: none; z-index: 0;
    background:
      radial-gradient(900px 500px at 8% -10%, rgba(99, 102, 241, 0.30), transparent 60%),
      radial-gradient(800px 500px at 100% 0%, rgba(34, 211, 238, 0.16), transparent 55%),
      radial-gradient(700px 600px at 50% 120%, rgba(52, 211, 153, 0.10), transparent 60%);
  }
  .grid-overlay {
    position: fixed; inset: 0; pointer-events: none; z-index: 0; opacity: 0.25;
    background-image:
      linear-gradient(rgba(148,163,184,.06) 1px, transparent 1px),
      linear-gradient(90deg, rgba(148,163,184,.06) 1px, transparent 1px);
    background-size: 56px 56px;
    mask-image: radial-gradient(circle at 50% 20%, black, transparent 75%);
  }
  .shell { position: relative; z-index: 1; max-width: 1200px; margin: 0 auto; padding: 28px 24px 40px; }

  header.top { display: flex; align-items: center; justify-content: space-between; gap: 18px; flex-wrap: wrap; margin-bottom: 22px; }
  .brand { display: flex; align-items: center; gap: 14px; }
  .logo {
    width: 46px; height: 46px; border-radius: 14px; display: grid; place-items: center;
    font-weight: 800; font-size: 22px; letter-spacing: -0.5px; color: #0b1020;
    background: linear-gradient(135deg, #a5b4fc, #22d3ee 55%, #34d399);
    box-shadow: 0 10px 30px rgba(99, 102, 241, 0.35), inset 0 1px 0 rgba(255,255,255,.5);
  }
  .brand h1 { margin: 0; font-size: 21px; letter-spacing: -0.3px; }
  .brand p { margin: 1px 0 0; color: var(--muted); font-size: 13px; }
  .top-right { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }

  .pill {
    display: inline-flex; align-items: center; gap: 8px; padding: 7px 13px; border-radius: 999px;
    border: 1px solid var(--border); background: rgba(15, 23, 42, 0.7); font-size: 13px; font-weight: 600;
    box-shadow: inset 0 1px 0 rgba(255,255,255,.04);
  }
  .pill i { width: 8px; height: 8px; border-radius: 999px; background: var(--muted); display: inline-block; }
  .pill.on { border-color: rgba(52, 211, 153, 0.35); color: #a7f3d0; }
  .pill.on i { background: var(--green); box-shadow: 0 0 0 4px rgba(52, 211, 153, 0.14); animation: pulse 2.4s infinite; }
  .pill.warn { border-color: rgba(251, 191, 36, 0.35); color: #fde68a; }
  .pill.warn i { background: var(--amber); box-shadow: 0 0 0 4px rgba(251, 191, 36, 0.13); }
  .pill.off { color: #cbd5e1; }
  .pill.off i { background: var(--red); box-shadow: 0 0 0 4px rgba(248, 113, 113, 0.12); }
  @keyframes pulse { 0%,100% { opacity: 1; } 50% { opacity: .45; } }

  .btn {
    appearance: none; border: 1px solid var(--border-strong); background: rgba(30, 41, 59, 0.6);
    color: var(--text); padding: 9px 15px; border-radius: 10px; font: inherit; font-size: 13.5px; font-weight: 600;
    cursor: pointer; transition: transform .12s ease, background .15s ease, border-color .15s ease, opacity .15s ease;
    display: inline-flex; align-items: center; gap: 7px;
  }
  .btn:hover { background: rgba(51, 65, 85, 0.65); border-color: rgba(148,163,184,.45); transform: translateY(-1px); }
  .btn:active { transform: translateY(0); }
  .btn:disabled { opacity: .45; cursor: not-allowed; transform: none; }
  .btn.primary {
    border: none; color: #0b1020;
    background: linear-gradient(135deg, #a5b4fc, #67e8f9 60%, #6ee7b7);
    box-shadow: 0 10px 24px rgba(99, 102, 241, .28);
  }
  .btn.primary:hover { filter: brightness(1.06); background: linear-gradient(135deg, #a5b4fc, #67e8f9 60%, #6ee7b7); }
  .btn.ghost { background: rgba(15, 23, 42, .5); }
  .btn.danger { color: #fecaca; border-color: rgba(248,113,113,.35); }
  .btn.danger:hover { background: rgba(127, 29, 29, .35); }

  .banner {
    margin-bottom: 18px; padding: 11px 16px; border-radius: 12px; font-size: 13.5px;
    border: 1px solid rgba(251,191,36,.28); background: rgba(120, 53, 15, .28); color: #fde68a;
  }
  .hidden { display: none !important; }

  .stats { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 12px; margin-bottom: 18px; }
  .stat {
    background: linear-gradient(180deg, rgba(30, 41, 59, .55), rgba(15, 23, 42, .55));
    border: 1px solid var(--border); border-radius: 15px; padding: 14px 16px;
    box-shadow: inset 0 1px 0 rgba(255,255,255,.03), 0 12px 30px rgba(0,0,0,.18);
  }
  .stat .k { display: flex; align-items: center; gap: 7px; color: var(--muted); font-size: 11.5px; font-weight: 600; letter-spacing: .09em; text-transform: uppercase; }
  .stat .k b { width: 6px; height: 6px; border-radius: 999px; background: var(--accent); display: inline-block; }
  .stat .v { margin-top: 7px; font-size: 19px; font-weight: 700; letter-spacing: -0.3px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }

  .layout { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.1fr); gap: 18px; align-items: start; }
  .card {
    background: var(--panel); border: 1px solid var(--border); border-radius: 18px;
    backdrop-filter: blur(16px); -webkit-backdrop-filter: blur(16px);
    box-shadow: 0 24px 60px rgba(0,0,0,.30), inset 0 1px 0 rgba(255,255,255,.04);
    overflow: hidden;
  }
  .card-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; padding: 18px 20px 0; }
  .card-head h2 { margin: 0; font-size: 16px; letter-spacing: -0.2px; }
  .card-head p { margin: 3px 0 0; color: var(--muted); font-size: 12.5px; }
  .card-body { padding: 18px 20px 20px; }

  fieldset { border: none; margin: 0 0 18px; padding: 0; }
  legend {
    padding: 0; margin-bottom: 10px; font-size: 11px; font-weight: 700; letter-spacing: .12em;
    text-transform: uppercase; color: var(--faint);
  }
  .field { margin-bottom: 12px; }
  .field label { display: block; font-size: 12.5px; font-weight: 600; margin-bottom: 6px; color: #cbd5e1; }
  .field .hint { display: block; margin-top: 5px; font-size: 11.5px; color: var(--faint); }
  .field .hint.good { color: #86efac; }
  .inputs { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
  .inputs .span2 { grid-column: 1 / -1; }
  input[type="text"], input[type="password"], input[type="number"], select {
    width: 100%; padding: 10px 12px; border-radius: 10px; color: var(--text);
    background: rgba(2, 6, 23, .55); border: 1px solid var(--border-strong);
    font: inherit; font-size: 13.5px; outline: none;
    transition: border-color .15s ease, box-shadow .15s ease, background .15s ease;
  }
  input::placeholder { color: #52627c; }
  input:focus, select:focus { border-color: rgba(129, 140, 248, .7); box-shadow: 0 0 0 3px rgba(99, 102, 241, .16); background: rgba(2, 6, 23, .75); }
  input:disabled, select:disabled { opacity: .55; cursor: not-allowed; }
  select { cursor: pointer; }
  .check { display: flex; align-items: center; gap: 9px; font-size: 13px; color: #cbd5e1; cursor: pointer; user-select: none; }
  .check input { appearance: none; width: 17px; height: 17px; border-radius: 5px; border: 1px solid var(--border-strong); background: rgba(2,6,23,.6); display: grid; place-items: center; cursor: pointer; }
  .check input:checked { background: linear-gradient(135deg, #818cf8, #22d3ee); border-color: transparent; }
  .check input:checked::after { content: ""; width: 8px; height: 4px; border-left: 2px solid #07101f; border-bottom: 2px solid #07101f; transform: rotate(-45deg) translateY(-1px); }
  details.advanced { border-top: 1px dashed var(--border); padding-top: 14px; margin-top: 4px; }
  details.advanced summary { cursor: pointer; color: var(--muted); font-size: 12.5px; font-weight: 600; list-style: none; display: flex; align-items: center; gap: 7px; }
  details.advanced summary::-webkit-details-marker { display: none; }
  details.advanced summary::before { content: "›"; display: inline-block; transition: transform .15s ease; color: var(--accent); font-size: 16px; }
  details.advanced[open] summary::before { transform: rotate(90deg); }
  details.advanced .inputs { margin-top: 13px; }
  .form-actions { display: flex; gap: 10px; flex-wrap: wrap; margin-top: 18px; }
  .form-actions .btn.primary { flex: 1 1 auto; justify-content: center; }
  .note { margin-top: 14px; padding-top: 13px; border-top: 1px solid var(--border); color: var(--faint); font-size: 11.5px; line-height: 1.6; }
  .note code { font-family: var(--mono); color: #a5b4fc; }

  .log-head-actions { display: flex; align-items: center; gap: 10px; }
  .live { display: inline-flex; align-items: center; gap: 6px; font-size: 11px; font-weight: 700; letter-spacing: .08em; color: var(--muted); text-transform: uppercase; }
  .live i { width: 7px; height: 7px; border-radius: 999px; background: var(--faint); }
  .live.on { color: #86efac; }
  .live.on i { background: var(--green); animation: pulse 2s infinite; }
  .toolbar { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; padding: 14px 20px; border-bottom: 1px solid var(--border); }
  .toolbar select { width: auto; padding: 6px 10px; font-size: 12px; }
  .toolbar .spacer { flex: 1; }
  .toolbar .mini { font-size: 12px; padding: 6px 10px; border-radius: 8px; }
  .logview {
    height: 520px; overflow-y: auto; padding: 8px 0 14px; background: rgba(2, 6, 23, .55);
    font-family: var(--mono); font-size: 12px; line-height: 1.55; scrollbar-width: thin; scrollbar-color: #334155 transparent;
  }
  .logview::-webkit-scrollbar { width: 9px; }
  .logview::-webkit-scrollbar-thumb { background: #263449; border-radius: 99px; border: 2px solid transparent; background-clip: padding-box; }
  .logrow { display: grid; grid-template-columns: 74px 58px 92px minmax(0, 1fr); gap: 8px; padding: 3px 16px; border-left: 2px solid transparent; }
  .logrow:hover { background: rgba(148, 163, 184, .06); }
  .logrow .ltime { color: #64748b; }
  .logrow .lvl { font-weight: 700; font-size: 10.5px; letter-spacing: .04em; align-self: center; }
  .logrow .lscope { color: #7dd3fc; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .logrow .lmsg { color: #dbe4f0; word-break: break-word; white-space: pre-wrap; }
  .logrow.info { border-left-color: rgba(129, 140, 248, .55); }
  .logrow.info .lvl { color: #a5b4fc; }
  .logrow.warn { border-left-color: rgba(251, 191, 36, .7); background: rgba(251, 191, 36, .035); }
  .logrow.warn .lvl { color: var(--amber); }
  .logrow.error, .logrow.fatal { border-left-color: rgba(248, 113, 113, .75); background: rgba(248, 113, 113, .05); }
  .logrow.error .lvl, .logrow.fatal .lvl { color: var(--red); }
  .logrow.debug, .logrow.trace { border-left-color: rgba(100, 116, 139, .4); }
  .logrow.debug .lvl, .logrow.trace .lvl { color: #94a3b8; }
  .logrow.debug .lmsg, .logrow.trace .lmsg { color: #94a3b8; }
  .empty-logs { padding: 40px 20px; text-align: center; color: var(--faint); font-family: var(--sans); font-size: 13px; }

  footer { display: flex; justify-content: space-between; gap: 12px; flex-wrap: wrap; margin-top: 18px; color: var(--faint); font-size: 11.5px; }
  footer code { font-family: var(--mono); color: #7c8db0; }

  .toast {
    position: fixed; right: 22px; bottom: 22px; z-index: 50; max-width: min(420px, calc(100vw - 44px));
    padding: 12px 16px; border-radius: 12px; font-size: 13.5px; font-weight: 600;
    background: #0f172a; border: 1px solid var(--border-strong); color: var(--text);
    box-shadow: 0 18px 50px rgba(0,0,0,.45); opacity: 0; transform: translateY(10px);
    transition: opacity .2s ease, transform .2s ease; pointer-events: none;
  }
  .toast.show { opacity: 1; transform: translateY(0); }
  .toast.ok { border-color: rgba(52, 211, 153, .4); }
  .toast.err { border-color: rgba(248, 113, 113, .5); color: #fecaca; }

  @media (max-width: 1000px) {
    .layout { grid-template-columns: 1fr; }
    .stats { grid-template-columns: repeat(3, minmax(0, 1fr)); }
    .logview { height: 420px; }
  }
  @media (max-width: 640px) {
    .shell { padding: 20px 14px 32px; }
    .stats { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    .inputs { grid-template-columns: 1fr; }
    .top-right { width: 100%; }
    .logrow { grid-template-columns: 62px 50px minmax(0, 1fr); }
    .logrow .lscope { display: none; }
  }
</style>
</head>
<body>
<div class="glow"></div>
<div class="grid-overlay"></div>
<div class="shell">
  <header class="top">
    <div class="brand">
      <div class="logo">S</div>
      <div>
        <h1>Everything Discord Bot</h1>
        <p>Discord control room · setup, status and live logs</p>
      </div>
    </div>
    <div class="top-right">
      <span class="pill off" id="pill"><i></i><span id="pillText">Starting…</span></span>
      <button class="btn ghost" id="btnTest" data-action="test">Test bot</button>
      <button class="btn ghost" id="btnRestart" data-action="restart">Restart bot</button>
      <button class="btn ghost danger" id="btnStop" data-action="stop">Stop</button>
    </div>
  </header>

  <div class="banner hidden" id="readonlyBanner">Preview mode — configuration and bot controls are read-only.</div>

  <section class="stats">
    <div class="stat"><div class="k"><b></b>Bot status</div><div class="v" id="statStatus">Starting…</div></div>
    <div class="stat"><div class="k"><b style="background:#22d3ee"></b>Servers</div><div class="v" id="statGuilds">—</div></div>
    <div class="stat"><div class="k"><b style="background:#34d399"></b>Gateway ping</div><div class="v" id="statPing">—</div></div>
    <div class="stat"><div class="k"><b style="background:#fbbf24"></b>Uptime</div><div class="v" id="statUptime">—</div></div>
    <div class="stat"><div class="k"><b style="background:#f472b6"></b>AI engine</div><div class="v" id="statAi">—</div></div>
  </section>

  <main class="layout">
    <section class="card">
      <div class="card-head">
        <div>
          <h2>Connect your bot</h2>
          <p>Paste your Discord details once. They are saved locally and the bot connects immediately.</p>
        </div>
      </div>
      <div class="card-body">
        <form id="setupForm" autocomplete="off">
          <fieldset>
            <legend>Discord application</legend>
            <div class="field">
              <label for="discordToken">Bot token</label>
              <input id="discordToken" name="discordToken" type="password" placeholder="Paste your bot token" spellcheck="false">
              <span class="hint" id="tokenHint">Required before the bot can connect.</span>
            </div>
            <div class="inputs">
              <div class="field">
                <label for="discordClientId">Application (client) ID</label>
                <input id="discordClientId" name="discordClientId" type="text" inputmode="numeric" placeholder="123456789012345678" spellcheck="false">
              </div>
              <div class="field">
                <label for="discordGuildId">Test server ID <span style="color:var(--faint);font-weight:400">(optional)</span></label>
                <input id="discordGuildId" name="discordGuildId" type="text" inputmode="numeric" placeholder="Instant slash commands in one server" spellcheck="false">
              </div>
            </div>
          </fieldset>

          <fieldset>
            <legend>Bot identity</legend>
            <div class="field">
              <label for="botName">Bot username</label>
              <input id="botName" name="botName" type="text" placeholder="Leave blank to keep the current name" spellcheck="false" maxlength="32">
              <span class="hint">2–32 letters, numbers, dots or underscores. Discord rate-limits renames, so a change can take a moment.</span>
            </div>
            <div class="inputs">
              <div class="field">
                <label for="botStatus">Online status</label>
                <select id="botStatus">
                  <option value="online">Online</option>
                  <option value="idle">Idle</option>
                  <option value="dnd">Do not disturb</option>
                  <option value="invisible">Invisible</option>
                </select>
              </div>
              <div class="field">
                <label for="botActivityType">Activity type</label>
                <select id="botActivityType">
                  <option value="Watching">Watching</option>
                  <option value="Playing">Playing</option>
                  <option value="Listening">Listening</option>
                  <option value="Competing">Competing</option>
                </select>
              </div>
            </div>
            <div class="field">
              <label for="botActivityText">Activity text</label>
              <input id="botActivityText" name="botActivityText" type="text" placeholder="/help · /settings" spellcheck="false" maxlength="128">
              <span class="hint">Shown after the activity, for example “Watching over the server”.</span>
            </div>
          </fieldset>

          <fieldset>
            <legend>Google Gemini <span style="color:var(--faint);font-weight:400;text-transform:none;letter-spacing:0">· optional</span></legend>
            <div class="field">
              <label for="geminiKey">API key</label>
              <input id="geminiKey" name="geminiKey" type="password" placeholder="Optional: AI features" spellcheck="false">
              <span class="hint" id="geminiHint">Without a key, AI moderation, chat and discovery stay off.</span>
            </div>
            <div class="field">
              <label for="geminiModel">Model</label>
              <input id="geminiModel" name="geminiModel" type="text" placeholder="gemini-3.5-flash-lite" spellcheck="false">
            </div>
          </fieldset>

          <details class="advanced">
            <summary>Advanced settings</summary>
            <div class="inputs">
              <div class="field span2">
                <label for="databaseUrl">Database file</label>
                <input id="databaseUrl" name="databaseUrl" type="text" placeholder="./data/everything-discord-bot.db" spellcheck="false">
              </div>
              <div class="field">
                <label for="ytdlpPath">yt-dlp path</label>
                <input id="ytdlpPath" name="ytdlpPath" type="text" placeholder="yt-dlp" spellcheck="false">
              </div>
              <div class="field">
                <label for="ffmpegPath">ffmpeg path</label>
                <input id="ffmpegPath" name="ffmpegPath" type="text" placeholder="ffmpeg" spellcheck="false">
              </div>
              <label class="check span2"><input id="autoRegister" type="checkbox"> Register slash commands every time the bot starts</label>
            </div>
          </details>

          <div class="form-actions">
            <button class="btn primary" id="saveBtn" type="submit">Save &amp; connect</button>
            <button class="btn ghost" id="btnStart" type="button" data-action="start">Start bot</button>
          </div>
        </form>
        <div class="note">
          <span id="toolsLine">Music tools: checking…</span><br>
          Credentials stay on this machine in <code>.env</code> with owner-only permissions. The dashboard never sends them back to the browser.
        </div>
      </div>
    </section>

    <section class="card">
      <div class="card-head">
        <div>
          <h2>Live logs</h2>
          <p>Everything the bot logs, streamed as it happens.</p>
        </div>
        <div class="log-head-actions">
          <span class="live" id="liveBadge"><i></i><span id="liveText">Connecting</span></span>
        </div>
      </div>
      <div class="toolbar">
        <select id="levelFilter" aria-label="Filter logs">
          <option value="all">All levels</option>
          <option value="info">Info</option>
          <option value="warn">Warnings</option>
          <option value="error">Errors</option>
          <option value="debug">Debug</option>
        </select>
        <label class="check" style="font-size:12px"><input id="autoScroll" type="checkbox" checked> Auto-scroll</label>
        <span class="spacer"></span>
        <button class="btn ghost mini" id="clearLogs" type="button">Clear view</button>
      </div>
      <div class="logview" id="logs" role="log" aria-live="polite"><div class="empty-logs" id="emptyLogs">Waiting for log entries…</div></div>
    </section>
  </main>

  <footer>
    <span>Everything Discord Bot · <strong>Made by Ello858</strong> · local dashboard at <code id="dashUrl"></code></span>
    <span>Bound to localhost by default. Set <code>DASHBOARD_PASSWORD</code> before exposing it.</span>
  </footer>
</div>

<div class="toast" id="toast" role="status"></div>

<script>
(function () {
  "use strict";

  var state = { logs: [], filter: "all", filled: false, dirty: false, readonly: false, hasToken: false, hasGemini: false };
  var byId = function (id) { return document.getElementById(id); };
  var toastTimer = null;

  function setText(el, value) { if (el) el.textContent = value === null || value === undefined ? "—" : String(value); }

  function toast(message, kind) {
    var el = byId("toast");
    el.textContent = message;
    el.className = "toast show " + (kind || "");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.className = "toast"; }, 4200);
  }

  function fmtUptime(ms) {
    if (!ms || ms < 0) return "—";
    var s = Math.floor(ms / 1000);
    var d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60);
    if (d > 0) return d + "d " + h + "h";
    if (h > 0) return h + "h " + m + "m";
    return m + "m " + (s % 60) + "s";
  }

  function levelName(level) {
    if (level >= 60) return "fatal";
    if (level >= 50) return "error";
    if (level >= 40) return "warn";
    if (level >= 30) return "info";
    if (level >= 20) return "debug";
    return "trace";
  }

  function levelTag(level) {
    var name = levelName(level);
    return name === "fatal" ? "FATAL" : name.toUpperCase();
  }

  function matches(entry) {
    if (state.filter === "all") return true;
    if (state.filter === "info") return entry.level >= 30 && entry.level < 40;
    if (state.filter === "warn") return entry.level >= 40 && entry.level < 50;
    if (state.filter === "error") return entry.level >= 50;
    if (state.filter === "debug") return entry.level < 30;
    return true;
  }

  function logRow(entry) {
    var row = document.createElement("div");
    row.className = "logrow " + levelName(entry.level);

    var time = document.createElement("span");
    time.className = "ltime";
    time.textContent = new Date(entry.time).toLocaleTimeString([], { hour12: false });

    var lvl = document.createElement("span");
    lvl.className = "lvl";
    lvl.textContent = levelTag(entry.level);

    var scope = document.createElement("span");
    scope.className = "lscope";
    scope.textContent = entry.scope || "bot";

    var msg = document.createElement("span");
    msg.className = "lmsg";
    var line = entry.msg || "";
    if (entry.err && entry.err.message) line += " — " + entry.err.message;
    msg.textContent = line;

    row.appendChild(time);
    row.appendChild(lvl);
    row.appendChild(scope);
    row.appendChild(msg);
    return row;
  }

  function renderLogs() {
    var view = byId("logs");
    view.textContent = "";
    var visible = state.logs.filter(matches);
    if (visible.length === 0) {
      var empty = document.createElement("div");
      empty.className = "empty-logs";
      empty.textContent = state.logs.length === 0 ? "Waiting for log entries…" : "No entries match this filter.";
      view.appendChild(empty);
      return;
    }
    var fragment = document.createDocumentFragment();
    visible.slice(-500).forEach(function (entry) { fragment.appendChild(logRow(entry)); });
    view.appendChild(fragment);
    if (byId("autoScroll").checked) view.scrollTop = view.scrollHeight;
  }

  function addLog(entry, skipRender) {
    state.logs.push(entry);
    if (state.logs.length > 800) state.logs.splice(0, state.logs.length - 800);
    if (!skipRender) {
      if (!byId("autoScroll").checked) {
        var view = byId("logs");
        if (matches(entry)) {
          var empty = view.querySelector(".empty-logs");
          if (empty) empty.remove();
          view.appendChild(logRow(entry));
          while (view.children.length > 500) view.removeChild(view.firstChild);
        }
      } else {
        renderLogs();
      }
    }
  }

  function setLive(ok) {
    byId("liveBadge").className = "live" + (ok ? " on" : "");
    setText(byId("liveText"), ok ? "Live" : "Reconnecting");
  }

  function fillForm(config, runtime) {
    if (!state.filled) {
      byId("discordClientId").value = config.clientId || "";
      byId("discordGuildId").value = config.guildId || "";
      byId("botName").value = config.botName || (runtime && runtime.username) || "";
      byId("botStatus").value = config.botStatus || "online";
      byId("botActivityType").value = config.botActivityType || "Watching";
      byId("botActivityText").value = config.botActivityText || "";
      byId("geminiModel").value = config.geminiModel || "";
      byId("databaseUrl").value = config.databaseUrl || "";
      byId("ytdlpPath").value = config.ytdlpPath || "";
      byId("ffmpegPath").value = config.ffmpegPath || "";
      byId("autoRegister").checked = Boolean(config.autoRegister);
      state.filled = true;
    }
    byId("discordToken").placeholder = config.hasToken ? "Saved — leave blank to keep it" : "Paste your bot token";
    byId("geminiKey").placeholder = config.hasGemini ? "Saved — leave blank to keep it" : "Optional: AI features";
    var tokenHint = byId("tokenHint");
    tokenHint.textContent = config.hasToken ? "A token is saved on this machine." : "Required before the bot can connect.";
    tokenHint.className = "hint" + (config.hasToken ? " good" : "");
    var geminiHint = byId("geminiHint");
    geminiHint.textContent = config.hasGemini ? "A Gemini key is saved." : "Without a key, AI moderation, chat and discovery stay off.";
    geminiHint.className = "hint" + (config.hasGemini ? " good" : "");
    state.hasToken = Boolean(config.hasToken);
    state.hasGemini = Boolean(config.hasGemini);
  }

  function applyReadonly(readonly) {
    if (readonly === state.readonly) return;
    state.readonly = readonly;
    byId("readonlyBanner").classList.toggle("hidden", !readonly);
    var controls = document.querySelectorAll("#setupForm input, #setupForm select, #setupForm button, [data-action]");
    for (var i = 0; i < controls.length; i++) controls[i].disabled = readonly;
  }

  function applyState(data) {
    var config = data.config || {};
    var runtime = data.runtime || {};
    var tools = data.tools || {};
    var online = Boolean(runtime.ready);
    var setup = !data.configured;

    var pill = byId("pill");
    pill.className = "pill " + (online ? "on" : setup ? "warn" : runtime.running ? "warn" : "off");
    setText(byId("pillText"), online ? "Online" : setup ? "Setup needed" : runtime.running ? "Connecting…" : "Offline");

    setText(byId("statStatus"), online ? "Online" : setup ? "Setup needed" : runtime.running ? "Connecting" : "Offline");
    setText(byId("statGuilds"), runtime.ready ? runtime.guilds : "—");
    setText(byId("statPing"), runtime.ready ? runtime.ping + " ms" : "—");
    setText(byId("statUptime"), runtime.ready ? fmtUptime(runtime.uptimeMs) : "—");
    setText(byId("statAi"), config.hasGemini ? (config.geminiModel || "Configured") : "Not configured");

    var toolsLine = byId("toolsLine");
    if (tools.ok) toolsLine.textContent = "Music tools detected: yt-dlp and ffmpeg are ready.";
    else if (tools.missing && tools.missing.length && tools.missing[0] !== "bot offline") toolsLine.textContent = "Music tools: " + tools.missing.join(", ") + " missing.";
    else toolsLine.textContent = "Music tools: checked once the bot is online.";

    fillForm(config, runtime);
    applyReadonly(Boolean(data.readonly));

    if (data.logs && !state.loadedLogs) {
      state.logs = data.logs.slice(-500);
      state.loadedLogs = true;
      renderLogs();
    }
    setText(byId("dashUrl"), location.origin);
  }

  async function getState() {
    var response = await fetch("/api/state", { headers: { "accept": "application/json" } });
    if (!response.ok) throw new Error("Dashboard is not responding (" + response.status + ")");
    return response.json();
  }

  async function refresh() {
    try { applyState(await getState()); }
    catch (error) { setLive(false); }
  }

  async function post(path, body) {
    var response = await fetch(path, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: body ? JSON.stringify(body) : undefined
    });
    var data = {};
    try { data = await response.json(); } catch (e) { data = {}; }
    if (!response.ok) throw new Error(data.error || ("Request failed (" + response.status + ")"));
    return data;
  }

  function val(id) { return byId(id).value.trim(); }

  byId("setupForm").addEventListener("submit", async function (event) {
    event.preventDefault();
    if (state.readonly) return;
    var button = byId("saveBtn");
    button.disabled = true;
    var original = button.textContent;
    button.textContent = "Saving…";
    var payload = {
      token: val("discordToken") || undefined,
      clientId: val("discordClientId") || undefined,
      guildId: val("discordGuildId"),
      botName: val("botName") || undefined,
      botStatus: byId("botStatus").value,
      botActivityType: byId("botActivityType").value,
      botActivityText: val("botActivityText") || undefined,
      geminiKey: val("geminiKey") || undefined,
      geminiModel: val("geminiModel") || undefined,
      databaseUrl: val("databaseUrl") || undefined,
      ytdlpPath: val("ytdlpPath") || undefined,
      ffmpegPath: val("ffmpegPath") || undefined,
      autoRegister: byId("autoRegister").checked
    };
    try {
      await post("/api/config", payload);
      byId("discordToken").value = "";
      byId("geminiKey").value = "";
      state.dirty = false;
      state.filled = false;
      toast("Saved. Everything Discord Bot is connecting…", "ok");
      await new Promise(function (resolve) { setTimeout(resolve, 900); });
      await refresh();
    } catch (error) {
      toast(error.message, "err");
    } finally {
      button.disabled = false;
      button.textContent = original;
      setTimeout(refresh, 1400);
    }
  });

  document.querySelectorAll("[data-action]").forEach(function (button) {
    button.addEventListener("click", async function () {
      var name = button.getAttribute("data-action");
      if (name === "start" && !state.hasToken) {
        toast("Add your bot token first.", "err");
        return;
      }
      if (name === "test") {
        button.disabled = true;
        toast("Testing every command…", "");
        try {
          var result = await post("/api/self-test");
          toast(result.message || "Test finished.", result.ok ? "ok" : "err");
          await refresh();
        } catch (error) {
          toast(error.message, "err");
        } finally {
          button.disabled = false;
        }
        return;
      }
      try {
        toast(name === "stop" ? "Stopping…" : name === "restart" ? "Restarting…" : "Starting…", "");
        await post("/api/bot/" + name);
        await new Promise(function (resolve) { setTimeout(resolve, 800); });
        await refresh();
        toast("Done.", "ok");
      } catch (error) {
        toast(error.message, "err");
      }
    });
  });

  var form = byId("setupForm");
  form.addEventListener("input", function () { state.dirty = true; });

  byId("levelFilter").addEventListener("change", function (event) {
    state.filter = event.target.value;
    renderLogs();
  });
  byId("autoScroll").addEventListener("change", function () {
    if (byId("autoScroll").checked) {
      var view = byId("logs");
      view.scrollTop = view.scrollHeight;
    }
  });
  byId("clearLogs").addEventListener("click", function () {
    state.logs = [];
    renderLogs();
    toast("Log view cleared (server logs are untouched).", "");
  });

  function connectLogs() {
    if (!window.EventSource) return;
    var source = new EventSource("/api/logs/stream");
    source.addEventListener("log", function (event) {
      try { addLog(JSON.parse(event.data)); } catch (e) { /* ignore malformed frame */ }
    });
    source.onopen = function () { setLive(true); };
    source.onerror = function () { setLive(false); };
  }

  refresh();
  connectLogs();
  setInterval(refresh, 8000);
})();
</script>
</body>
</html>`;
