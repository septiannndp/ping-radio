// ===== Settings =====
const DB_PATH = "/ping_results";   // your data path
const INITIAL_LIMIT = 2000;        // preload latest N rows

// ---- Your Firebase config ----
const firebaseConfig = {
  apiKey: "AIzaSyBMPrm_e790QSSJaoK7OfFcAjt7OEUPlKA",
  authDomain: "ping-radio.firebaseapp.com",
  databaseURL: "https://ping-radio-default-rtdb.firebaseio.com",
  projectId: "ping-radio",
  storageBucket: "ping-radio.firebasestorage.app",
  messagingSenderId: "770229134412",
  appId: "1:770229134412:web:6f53345b0d5a169e3200e9",
  measurementId: "G-65NRCLF17X",
};

// ---- State ----
const state = {
  sortKey: "timestamp",
  sortDir: "desc",
  rows: new Map(),
  filter: "",
};

// ---- UI helpers ----
function initClock() {
  const el = document.getElementById("clock");
  function tick() {
    const now = new Date();
    const fmt = new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Jakarta",
      year: "numeric", month: "short", day: "2-digit",
      hour: "2-digit", minute: "2-digit", second: "2-digit",
    });
    el.textContent = fmt.format(now) + " (WIB)";
  }
  tick(); setInterval(tick, 1000);
}
function statusDot(s){ return `<span class="status-dot ${String(s).toUpperCase()==="UP"?"up":"down"}" aria-hidden="true"></span>`; }
function statusText(s){ const up=String(s).toUpperCase()==="UP"; return `<span class="status-text ${up?"up":"down"}">${up?"UP":"DOWN"}</span>`; }
function fmtLatency(v){ if(v===undefined||v===null||isNaN(v)) return "—"; return Number(v).toFixed(0); }
function fmtTime(ts){
  if(!ts) return "—";
  const d=new Date(Number(ts));
  const rel=new Intl.RelativeTimeFormat("en",{numeric:"auto"});
  const diffSec=Math.round((d.getTime()-Date.now())/1000);
  const abs=new Intl.DateTimeFormat("en-GB",{timeZone:"Asia/Jakarta",year:"numeric",month:"short",day:"2-digit",hour:"2-digit",minute:"2-digit",second:"2-digit"}).format(d);
  let relStr=""; const units=[["year",31536000],["month",2592000],["day",86400],["hour",3600],["minute",60],["second",1]];
  for(const [unit,sec] of units){ if(Math.abs(diffSec)>=sec || unit==="second"){ relStr = rel.format(Math.round(diffSec/sec),unit); break; } }
  return `${abs} · <span title="${d.toISOString()}">${relStr}</span>`;
}
function applyFilter(records, filter){
  if(!filter) return records;
  const f = filter.toLowerCase();
  return records.filter(r =>
    (r.ip && r.ip.toLowerCase().includes(f)) ||
    (r.status && String(r.status).toLowerCase().includes(f))
  );
}
function sortRecords(records, key, dir){
  const m = dir === "desc" ? -1 : 1;
  return records.sort((a,b)=>{
    const va=a[key], vb=b[key];
    if(key==="timestamp" || key==="latency"){
      const na=Number(va)||0, nb=Number(vb)||0; return (na<nb?-1:na>nb?1:0)*m;
    }
    const sa=(va??"").toString().toLowerCase(), sb=(vb??"").toString().toLowerCase();
    return (sa<sb?-1:sa>sb?1:0)*m;
  });
}
function render(){
  const tbody=document.getElementById("tableBody");
  const count=document.getElementById("rowCount");
  const table=document.getElementById("statusTable");
  const loading=document.getElementById("loading");
  const all=Array.from(state.rows.values());
  const filtered=applyFilter(all, state.filter);
  const sorted=sortRecords(filtered, state.sortKey, state.sortDir);
  if(loading) loading.classList.add("hidden");
  if(table) table.classList.remove("hidden");
  tbody.innerHTML = sorted.map(r=>`
    <tr data-key="${r._key}">
      <td>${r.ip ?? "—"}</td>
      <td><span class="status-cell">${statusDot(r.status)} ${statusText(r.status)}</span></td>
      <td>${fmtLatency(r.latency)}</td>
      <td>${fmtTime(r.timestamp)}</td>
    </tr>`).join("");
  count.textContent = `${sorted.length} row${sorted.length===1?"":"s"}`;
  document.querySelectorAll("thead th").forEach(th=>{
    th.removeAttribute("data-sortdir");
    if(th.dataset.key===state.sortKey) th.setAttribute("data-sortdir", state.sortDir);
  });
}

// ---- Parse your current string value ----
// e.g. "Time Stamp: 2025-07-30T08:42:05.237411Z, IP: 192.168.45.12, Status:  DOWN"
function parseLegacyString(str){
  const tsMatch = str.match(/Time\s*Stamp\s*:\s*([^,]+)/i);
  const ipMatch = str.match(/\bIP\s*:\s*([^,]+)/i);
  const stMatch = str.match(/Status\s*:\s*([A-Za-z]+)/i); // handles double spaces after colon
  const tsIso  = tsMatch ? tsMatch[1].trim() : "";
  const tsNum  = tsIso ? Date.parse(tsIso) : Date.now();
  return {
    ip: (ipMatch ? ipMatch[1] : "").trim(),
    status: ((stMatch ? stMatch[1] : "DOWN").trim().toUpperCase()),
    timestamp: tsNum,
    latency: null,
  };
}

function upsertRow(key, value){
  let rec;
  if (typeof value === "string") {
    rec = { _key:key, ...parseLegacyString(value) };
  } else if (value && typeof value === "object") {
    rec = {
      _key: key,
      ip: value.ip ?? key,
      status: (value.status || "DOWN").toUpperCase(),
      latency: value.latency ?? null,
      timestamp: value.timestamp ?? null,
    };
  } else {
    rec = { _key:key, ip:key, status:"DOWN", latency:null, timestamp:null };
  }
  state.rows.set(key, rec);
  render();
}

// ---- Boot ----
(function start() {
  try {
    firebase.initializeApp(firebaseConfig);
    try { firebase.analytics(); } catch {} // optional

    // UI
    initClock();
    document.getElementById("projectPill").textContent = "ping-radio";
    document.getElementById("dbPathBadge").textContent = DB_PATH;

    // Sorting & filter
    document.querySelectorAll("thead th").forEach(th=>{
      th.addEventListener("click", ()=>{
        const key = th.dataset.key;
        if (state.sortKey===key) state.sortDir = state.sortDir==="asc"?"desc":"asc";
        else { state.sortKey=key; state.sortDir="asc"; }
        render();
      });
    });
    document.getElementById("searchInput").addEventListener("input",(e)=>{
      state.filter = e.target.value.trim(); render();
    });

    // DB
    const db = firebase.database();
    const baseRef = db.ref(DB_PATH);

    // Preload latest N by key and stream live
    baseRef.orderByKey().limitToLast(INITIAL_LIMIT).on("child_added", s => {
      upsertRow(s.key, s.val());
    });
    baseRef.on("child_changed", s => upsertRow(s.key, s.val()));
    baseRef.on("child_removed", s => { state.rows.delete(s.key); render(); });

  } catch (e) {
    console.error(e);
    alert("Firebase failed to initialize. " + (e?.message || "See console for details."));
  }
})();
