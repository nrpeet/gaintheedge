
(function () {
  "use strict";
  var MIN = "−";
  var state = { data: null, scores: null, index: null, weekId: null, view: "week", sport: "cfb", stars: 0, market: "all", status: "all", q: "", unit: null, mode: "sheet", canEdit: false, load: "loading", ratings: null, prevRatings: null, tsort: "net", tconf: "all", tq: "", tplays: false, topen: null, game: null, nsort: "time", nview: "cards" };

  // ---------- helpers ----------
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function starsHtml(n) { n = Math.max(0, Math.min(5, n | 0)); return '<span class="stars" role="img" aria-label="' + n + ' stars">' + "★".repeat(n) + '<span class="off">' + "★".repeat(5 - n) + "</span></span>"; }
  function u(x) { return (Math.round(x * 100) / 100).toString(); }
  function signed(x, d) { d = d == null ? 2 : d; var r = +Math.abs(x).toFixed(d); return (x > 0 && r ? "+" : x < 0 && r ? MIN : "") + r.toFixed(d); }
  function money(x) { var r = Math.round(Math.abs(x)); return (x < 0 && r ? MIN : "") + "$" + r.toLocaleString("en-US"); }
  function smoney(x) { var r = Math.round(Math.abs(x)); return (x > 0 && r ? "+" : x < 0 && r ? MIN : "") + "$" + r.toLocaleString("en-US"); }
  function pct(x, d) { return (x * 100).toFixed(d == null ? 1 : d) + "%"; }
  function pretty(s) { return String(s || "").replace(/ -(\d)/g, " " + MIN + "$1").replace(/^-(\d)/, MIN + "$1"); }
  function price(p) { if (p == null || isNaN(p)) return MIN + "110"; p = Math.round(p); return p > 0 ? "+" + p : MIN + Math.abs(p); }
  function unitDollars() { return (typeof bankUnit === "function" && bankUnit()) || state.unit || (state.data && state.data.unit_dollars) || 125; }
  function rec(w, l, p) { return w + "–" + l + (p ? "–" + p : ""); }
  function storeGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function storeSet(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* private window */ } }
  function settled(r) { return r === "W" || r === "L" || r === "P"; }

  // team monogram: initials of multi-word names, else first three letters; color hashed from the name
  var HUES = ["#c8102e", "#0b5cad", "#1f7a3a", "#7a2fb3", "#c75b00", "#0e7c86", "#a3122f", "#2a3fa6", "#5b6b00", "#b0006b", "#00698a", "#8a4b0f"];
  function abbr(n) {
    n = String(n || "").replace(/\(.*?\)/g, "").trim();
    var w = n.split(/\s+/).filter(function (x) { return x && !/^(of|the)$/i.test(x); });
    if (/^[A-Z]{2,5}$/.test(n)) return n;
    if (w.length > 1) return w.map(function (x) { return /^[A-Z]{2,4}$/.test(x) ? x : x[0]; }).join("").toUpperCase().slice(0, 4);
    return n.slice(0, 3).toUpperCase();
  }
  function hue(n) { var h = 0; for (var i = 0; i < n.length; i++) h = (h * 31 + n.charCodeAt(i)) >>> 0; return HUES[h % HUES.length]; }

  // ---------- time ----------
  function parseET(iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(iso || "");
    if (!m) return null;
    var y = +m[1], mo = +m[2], d = +m[3], h = +m[4], mi = +m[5];
    var dstEnd = new Date(Date.UTC(y, 10, 1)); dstEnd.setUTCDate(1 + (7 - dstEnd.getUTCDay()) % 7);
    var dstStart = new Date(Date.UTC(y, 2, 1)); dstStart.setUTCDate(1 + (7 - dstStart.getUTCDay()) % 7 + 7);
    var local = Date.UTC(y, mo - 1, d, h, mi);
    var off = (local >= dstStart.getTime() && local < dstEnd.getTime()) ? 4 : 5;
    return { y: y, mo: mo, d: d, tba: h === 0 && mi === 0, utc: local + off * 3600000 };
  }
  function kickText(iso) {
    var k = parseET(iso); if (!k) return "";
    if (k.tba) return new Date(Date.UTC(k.y, k.mo - 1, k.d, 12)).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" }) + " · time TBA";
    return new Date(k.utc).toLocaleString("en-US", { weekday: "short", hour: "numeric", minute: "2-digit" });
  }
  function sportLbl() { return state.sport === "nfl" ? "NFL" : state.sport === "nba" ? "NBA" : state.sport === "cbb" ? "College basketball" : "College football"; }   // Dec 24 2026: NBA was missing
  function bookNm(b) { return String(b || "").replace(/draft\s*kings/i, "DraftKings"); }
  function cbbNew() { return state.sport === "cbb" && !!(state.data && state.data.bets); }
  function perLbl(p) { return state.sport === "cbb" ? (p > 2 ? "OT" : "H" + p) : (p > 4 ? "OT" : "Q" + p); }
  function dayShort(id) { var d = new Date(String(id) + "T12:00:00Z"); return isNaN(d) ? String(id) : d.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" }); }
  function wkName(w) { return state.sport === "cbb" ? nbaDay(w) : "Week " + w; }
  function wkShort(w) { return state.sport === "cbb" ? dayShort(w) : "Wk " + w; }
  function wkCard() { return state.sport === "cbb" ? "On today\u2019s card" : "On this week\u2019s card"; }
  function started(iso) { var k = parseET(iso); return !!(k && Date.now() > (k.tba ? k.utc + 12 * 3600000 : k.utc)); }

  // ---------- proven ratings ----------
  // A setup is rated by the win rate its backtest has almost certainly cleared: the low end of a 90% Wilson
  // interval. Small samples get a wide interval and a low floor, so they have to earn their stars.
  var MIN_SAMPLE = 100;
  var TIERS = [[5, .57], [4, .545], [3, .535], [2, .53], [1, .524]];
  var STAKE = { 5: 1.5, 4: 1.25, 3: 1, 2: 0.75, 1: 0.5, 0: 0 };   // the same stakes the models use (stars.py)
  // setups under MIN_SAMPLE still play when their raw record is strong, flagged low trust and capped
  var LOW_MIN_RATE = .58, LOW_STAKE = 0.5;
  function wilson(w, n, z) { if (!n) return [0, 0]; var p = w / n, z2 = z * z, den = 1 + z2 / n, c = p + z2 / (2 * n), m = z * Math.sqrt(p * (1 - p) / n + z2 / (4 * n * n)); return [(c - m) / den, (c + m) / den]; }
  function parseRecord(s) { var m = /(\d+)\s*-\s*(\d+)/.exec(s || ""); return m ? { w: +m[1], l: +m[2] } : null; }
  var rateCache = null, rateFor = null;
  function ratings() {
    if (rateCache && rateFor === state.data) return rateCache;
    var out = {};
    function add(name, recStr, extra) {
      if (out[name]) return; var r = parseRecord(recStr); if (!r) return;
      var n = r.w + r.l, ci = wilson(r.w, n, 1.645), stars = 0, low = n < MIN_SAMPLE, leg = /per leg/i.test(recStr || "") || /teaser/i.test(name);
      // teasers: a 2-team ticket at -120 wins only if both legs do; turn the per-leg floor into the -110 win rate with the same return
      if (leg) { var eq = function (p) { return p * p * (1 + 100 / 120) / (1 + 100 / 110); }; ci = [eq(ci[0]), eq(ci[1])]; }
      for (var i = 0; i < TIERS.length; i++) if (ci[0] >= TIERS[i][1]) { stars = TIERS[i][0]; break; }
      if (low) stars = r.w / n >= LOW_MIN_RATE ? Math.max(1, stars) : 0;
      if (extra && extra.paper) stars = 0;
      var stake = low ? Math.min(STAKE[stars], LOW_STAKE) : STAKE[stars];
      out[name] = { name: name, leg: leg, w: r.w, l: r.l, n: n, rate: r.w / n, lo: ci[0], hi: ci[1], stars: stars, stake: stake, low: low, old: extra.stars, why: extra.why, where: extra.where };
    }
    ((state.data && state.data.setups) || []).forEach(function (s) { add(s.name, s.record, s); });
    ((state.data && state.data.bets) || []).forEach(function (b) { b.setups.forEach(function (s) { add(s.name, s.backtest, s); }); });
    rateCache = out; rateFor = state.data; return out;
  }
  // a bet takes the stars of its best proven setup
  // Opposite sides of one game: play only the side whose best setup has the higher proven floor.
  // Floors within a point of each other are too close to call, so both sides sit out.
  var CONFLICT_MARGIN = .01;
  function rated(x) {
    if (state.mode === "sheet") return { stars: x.stars, stake: x.stake, low: false };
    var b = baseRated(x);
    if (!b.stake) return b;
    var c = conflictOf(x); if (!c) return b;
    var cb = baseRated(c); if (!cb.stake) return b;
    if (Math.abs(b.lo - cb.lo) < CONFLICT_MARGIN) return { stars: 0, stake: 0, low: false, benched: "tie", vs: c, was: b };
    if (b.lo < cb.lo) return { stars: 0, stake: 0, low: false, benched: "lost", vs: c, was: b };
    b.beat = c; return b;
  }
  function baseRated(x) {
    var R = ratings(), best = null;
    // a bet plays at its strongest setup; a proven setup beats a low-sample one at the same stake
    x.setups.forEach(function (s) {
      var r = R[s.name]; if (!r) return;
      if (!best || r.stake > best.stake || (r.stake === best.stake && (r.stars > best.stars || (r.stars === best.stars && best.low && !r.low)))) best = r;
    });
    if (!best || !best.stars) return { stars: 0, stake: 0, low: false };
    return { stars: best.stars, stake: best.stake, low: best.low, n: best.n, by: best.name, lo: best.lo };
  }
  // two picks on opposite sides of the same game and market cancel each other out
  function conflictOf(x) {
    if (!state.data) return null;
    var fam = x.market, mine = x.market.indexOf("Total") >= 0 && x.market !== "Team Total" ? ouOf(x) : sideOf(x);
    if (!mine) return null;
    var hit = null;
    state.data.bets.forEach(function (y) {
      if (hit || y === x || y.game !== x.game || y.market !== fam) return;
      var theirs = y.market.indexOf("Total") >= 0 && y.market !== "Team Total" ? ouOf(y) : sideOf(y);
      if (y.market === "Team Total" && sideOf(y) !== sideOf(x)) return;
      if (y.market === "Team Total") { if (ouOf(y) !== ouOf(x)) hit = y; return; }
      if (theirs && theirs !== mine) hit = y;
    });
    return hit;
  }

  // ---------- grading ----------
  function sideOf(x) {
    var id = x.id || "";
    if (/-home(-|$)/.test(id)) return "home";
    if (/-away(-|$)/.test(id)) return "away";
    var p = (x.pick || "").replace(/^1H\s+/, "");
    if (x.home && p.indexOf(x.home) === 0) return "home";
    if (x.away && p.indexOf(x.away) === 0) return "away";
    return null;
  }
  function ouOf(x) {
    if (/-over$/.test(x.id || "") || /\bover\b/i.test(x.pick || "")) return "over";
    if (/-under$/.test(x.id || "") || /\bunder\b/i.test(x.pick || "")) return "under";
    return null;
  }
  function lineOf(x) {
    var m = /([+\-−])?\s*(\d+(?:\.\d+)?)\s*$/.exec(x.pick || "");
    var mag = x.line != null && !isNaN(x.line) ? Math.abs(+x.line) : (m ? +m[2] : NaN);
    if (x.market.indexOf("Spread") >= 0) {
      if (m && m[1]) return (m[1] === "+" ? 1 : -1) * mag;
      return x.line != null ? +x.line : NaN;
    }
    return mag;
  }
  function winUnits(stake, pr) { pr = pr == null || isNaN(pr) ? -110 : +pr; return pr < 0 ? stake * 100 / -pr : stake * pr / 100; }
  function teaserLegs(x) {
    var games = legGames(x);
    return String(x.pick || "").split(/\s*&\s*/).map(function (t) {
      var m = /^(.*?)\s*([+\-−])\s*(\d+(?:\.\d+)?)\s*$/.exec(t.trim()); if (!m) return null;
      var team = m[1].trim(), line = (m[2] === "+" ? 1 : -1) * +m[3], lt = team.toLowerCase(), gm = null, side = null;
      games.forEach(function (g) { if (gm) return; if (String(g.home || "").toLowerCase() === lt) { gm = g; side = "home"; } else if (String(g.away || "").toLowerCase() === lt) { gm = g; side = "away"; } });
      return { text: t.trim(), team: team, line: line, game: gm, side: side };
    }).filter(Boolean);
  }
  function gradeTeaser(x) {
    var legs = teaserLegs(x), res = [], live = null, ready = legs.length > 0;
    legs.forEach(function (l) {
      var g = l.game && state.scores && state.scores.games && state.scores.games[l.game.game];
      l.g = g || null;
      if (!g || g.status !== "final") { ready = false; if (g && g.status === "live") live = g; l.r = null; return; }
      var d = (l.side === "home" ? g.home - g.away : g.away - g.home) + l.line;
      l.r = d > 0 ? "W" : d < 0 ? "L" : "P"; res.push(l.r);
    });
    var lost = res.indexOf("L") >= 0;
    if (!lost && !ready) return live ? { r: "live", g: live, legs: legs } : { r: started(x.kickoff) ? "wait" : "open", legs: legs };
    var r = lost ? "L" : res.indexOf("P") >= 0 ? "P" : "W", stake = rated(x).stake;
    return { r: r, perUnit: r === "W" ? winUnits(1, x.price) : r === "L" ? -1 : 0, units: r === "W" ? winUnits(stake, x.price) : r === "L" ? -stake : 0, legs: legs, stake: stake, teaser: true };
  }
  function finalTxt(g) {
    if (g.pp && g.voided) return g.pp.player + " didn\u2019t play (void)";
    if (g.pp && g.pv != null) return g.pp.player + " " + u(g.pv) + " " + ({ rushing: "rush", receiving: "rec", passing: "pass" }[g.pp.stat]) + " yds";
    if (g.teaser) return g.legs.map(function (l) { return l.g ? l.team + " " + (l.side === "home" ? l.g.home + "–" + l.g.away : l.g.away + "–" + l.g.home) : l.team; }).join(", ");
    return g.A + "–" + g.H + (g.half ? " 1H" : "");
  }
  // player props: "Tony Pollard Under 69.5 rush yds" -> the player's yards in ESPN's box score (never the game score)
  var BOX = {};
  function propParts(x) {
    var m = /^(.*?)\s+(Over|Under)\s+(\d+(?:\.\d+)?)\s*(.*)$/i.exec(String(x.pick || "").trim()); if (!m) return null;
    var t = m[4].toLowerCase(), stat = /rec/.test(t) ? "receiving" : /pass/.test(t) ? "passing" : /rush/.test(t) ? "rushing" : null;
    return { player: m[1].trim(), ou: m[2].toLowerCase(), line: +m[3], stat: stat, unit: /yd|yard/.test(t) ? "yds" : "" };
  }
  function boxLookup(bx, name, stat) {
    var P = bx.p, k = norm(name);
    if (P[k] && P[k][stat] != null) return P[k][stat];
    var parts = String(name).toLowerCase().replace(/\b(jr|sr|ii|iii|iv|v)\b\.?/g, "").trim().split(/\s+/), last = norm(parts[parts.length - 1] || ""), first = (parts[0] || "")[0];
    var hits = Object.keys(P).filter(function (q) { return P[q][stat] != null && P[q].last === last && P[q].first === first; });
    return hits.length === 1 ? P[hits[0]][stat] : null;
  }
  function boxHas(bx, name) {
    var P = bx.p, k = norm(name); if (P[k]) return true;
    var parts = String(name).toLowerCase().replace(/\b(jr|sr|ii|iii|iv|v)\b\.?/g, "").trim().split(/\s+/), last = norm(parts[parts.length - 1] || ""), first = (parts[0] || "")[0];
    return Object.keys(P).filter(function (q) { return P[q].last === last && P[q].first === first; }).length === 1;
  }
  function gradeProp(x) {
    var g = state.scores && state.scores.games && state.scores.games[x.game], pp = propParts(x);
    if (!g) return { r: started(x.kickoff) ? "wait" : "open" };
    if (g.status === "pre") return { r: started(x.kickoff) ? "wait" : "open", g: g };
    var bx = g.eid && BOX[g.eid];
    if (!pp || !pp.stat || !bx) return g.status === "live" ? { r: "live", g: g } : { r: "wait", g: g };
    var v = boxLookup(bx, pp.player, pp.stat);
    if (g.status !== "final" || !bx.final) return { r: "live", g: g, pv: v == null ? 0 : v, pp: pp };
    var stake = rated(x).stake;
    if (v == null && boxHas(bx, pp.player)) v = 0;          // in the box score but no line for this stat: they played, it's 0
    if (v == null) return { r: "wait", g: g, pp: pp };       // not found at all: wait for the official grade (a DNP is voided there)
    var diff = pp.ou === "over" ? v - pp.line : pp.line - v, r = diff > 0 ? "W" : diff < 0 ? "L" : "P";
    return { r: r, perUnit: r === "W" ? winUnits(1, x.price) : r === "L" ? -1 : 0, units: r === "W" ? winUnits(stake, x.price) : r === "L" ? -stake : 0, A: +g.away, H: +g.home, g: g, stake: stake, pv: v, pp: pp };
  }
  function fetchBoxes(sc) {
    var d = state.data; if (isNBA() || !d || !d.bets || !sc) return Promise.resolve(false);
    var path = state.sport === "nfl" ? "nfl" : "college-football", want = {};
    d.bets.forEach(function (x) { if (x.market !== "Prop") return; var g = sc.games[x.game]; if (g && g.eid && g.status !== "pre" && !(BOX[g.eid] && BOX[g.eid].final)) want[g.eid] = g.status === "final"; });
    var ids = Object.keys(want); if (!ids.length) return Promise.resolve(false);
    return Promise.all(ids.map(function (id) {
      return espnGet("/apis/site/v2/sports/football/" + path + "/summary?event=" + id).then(function (j) {
        var P = {};
        ((j.boxscore && j.boxscore.players) || []).forEach(function (tm) {
          (tm.statistics || []).forEach(function (st) {
            var nm = String(st.name || "").toLowerCase(); if (["rushing", "receiving", "passing"].indexOf(nm) < 0) return;
            var keys = st.keys || [], labels = st.labels || [], ix = keys.indexOf(nm + "Yards"); if (ix < 0) ix = labels.indexOf("YDS");
            if (ix < 0) return;
            (st.athletes || []).forEach(function (a) {
              var name = a.athlete && (a.athlete.displayName || a.athlete.fullName); if (!name) return;
              var val = parseFloat(String((a.stats || [])[ix]).replace(/[^0-9.\-]/g, "")); if (isNaN(val)) return;
              var k = norm(name), parts = name.toLowerCase().replace(/\b(jr|sr|ii|iii|iv|v)\b\.?/g, "").trim().split(/\s+/);
              var o = P[k] || (P[k] = { last: norm(parts[parts.length - 1] || ""), first: (parts[0] || "")[0] }); o[nm] = val;
            });
          });
        });
        if (Object.keys(P).length) BOX[id] = { p: P, final: want[id] };
      }).catch(function () { /* box score not reachable: the prop stays pending */ });
    })).then(function () { return true; });
  }
  function grade(x) {
    if (x.market === "Teaser") return gradeTeaser(x);
    if (x.market === "Prop") return gradeProp(x);
    var g = state.scores && state.scores.games && (state.scores.games[x.game] || (x.gid && state.scores.games[x.gid]));
    var half = x.market.indexOf("1H") === 0;
    if (!g) return { r: started(x.kickoff) ? "wait" : "open" };
    var ready = half ? (g.h1_away != null && g.h1_home != null && (g.status === "final" || (g.period || 0) >= 3 || g.half_done)) : g.status === "final";
    if (!ready) return g.status === "live" ? { r: "live", g: g } : { r: started(x.kickoff) ? "wait" : "open", g: g };
    var A = half ? +g.h1_away : +g.away, H = half ? +g.h1_home : +g.home, L = lineOf(x), diff;
    if (x.market === "Moneyline") { var ms = sideOf(x); if (!ms) return { r: "wait", g: g }; var md = ms === "home" ? H - A : A - H, mr = md > 0 ? "W" : md < 0 ? "L" : "P", mst = rated(x).stake;
      return { r: mr, perUnit: mr === "W" ? winUnits(1, x.price) : mr === "L" ? -1 : 0, units: mr === "W" ? winUnits(mst, x.price) : mr === "L" ? -mst : 0, A: A, H: H, half: false, g: g, stake: mst, diff: md }; }
    if (isNaN(L)) return { r: "wait", g: g };
    if (x.market.indexOf("Spread") >= 0) { var s = sideOf(x); if (!s) return { r: "wait", g: g }; diff = (s === "home" ? H - A : A - H) + L; }
    else if (x.market === "Team Total") { var t = sideOf(x), ou = ouOf(x); if (!t || !ou) return { r: "wait", g: g }; diff = ou === "over" ? (t === "home" ? H : A) - L : L - (t === "home" ? H : A); }
    else { var o = ouOf(x); if (!o) return { r: "wait", g: g }; diff = o === "over" ? (A + H) - L : L - (A + H); }
    var r = diff > 0 ? "W" : diff < 0 ? "L" : "P", stake = rated(x).stake;
    return { r: r, perUnit: r === "W" ? winUnits(1, x.price) : r === "L" ? -1 : 0, units: r === "W" ? winUnits(stake, x.price) : r === "L" ? -stake : 0, A: A, H: H, half: half, g: g, stake: stake, diff: diff };
  }
  function weekTotals() {
    var t = { w: 0, l: 0, p: 0, units: 0, risked: 0, open: 0, openU: 0, pw: 0, pl: 0, plays: 0, watch: 0 };
    if (!state.data) return t;
    state.data.bets.forEach(function (x) {
      var rt = rated(x), g = grade(x);
      if (!rt.stake) { t.watch++; if (g.r === "W") t.pw++; if (g.r === "L") t.pl++; return; }
      t.plays++;
      if (settled(g.r)) { t[g.r.toLowerCase()]++; t.units += g.units; if (g.r !== "P") t.risked += rt.stake; }
      else { t.open++; t.openU += rt.stake; }
    });
    return t;
  }
  // ---------- the number: how far a pick can move and still be worth it, and where it closed ----------
  // A pick is worth it while its proven floor (the win rate its backtest almost certainly clears) beats the break-even
  // of the price. Each half point the line moves costs roughly the share of games landing on that number
  // (football's 3 and 7 cost the most), so the line can slip until the floor no longer clears break-even.
  var HALF = { nfl: .011, cfb: .010, nba: .014, cbb: .015 }, HALF_T = { nfl: .012, cfb: .010, nba: .011, cbb: .011 };
  var KEYS = { nfl: { 3: .045, 7: .03, 10: .015, 6: .012, 4: .012, 14: .012 }, cfb: { 3: .022, 7: .02, 10: .01, 14: .01 }, nba: {}, cbb: {} };
  function sportKey() { return state.sport === "nfl" ? "nfl" : state.sport === "nba" ? "nba" : state.sport === "cbb" ? "cbb" : "cfb"; }
  function beProb(pr) { pr = pr == null || isNaN(pr) ? -110 : +pr; return pr < 0 ? -pr / (-pr + 100) : 100 / (pr + 100); }
  function amerOf(p) { var v = p >= .5 ? -100 * p / (1 - p) : 100 * (1 - p) / p; v = v < 0 ? Math.ceil(v / 5) * 5 : Math.floor(v / 5) * 5; return v; }
  function amerTxt(v) { return v < 0 ? MIN + Math.abs(v) : "+" + v; }
  function lineTxt(v) { return Math.abs(v) < .01 ? "PK" : (v > 0 ? "+" : MIN) + u(Math.abs(v)); }
  // kind: "spread" (line in the picked team's terms), "over", "under", or "price" (price only)
  function pickKind(x) {
    if (x.market === "Spread") return "spread";
    if (x.market === "Total") return ouOf(x);
    if (x.market === "Teaser") return null;
    return "price";
  }
  function limitOf(p, kind, line, pr) {
    if (!p || !kind) return null;
    var be = beProb(pr), out = { worst: amerOf(p), ok: p > be };
    if (!out.ok || kind === "price" || line == null || isNaN(line)) return out;
    var sk = sportKey(), left = p - be, a = line, steps = 0;
    while (steps < 8) {
      var nxt = kind === "over" ? a + .5 : a - .5, cost;
      if (kind === "spread") { var lo = Math.min(a, nxt), hi = Math.max(a, nxt), k = null; for (var i = Math.ceil(lo); i <= Math.floor(hi); i++) k = Math.abs(i); cost = (k != null && KEYS[sk][k]) || HALF[sk]; }
      else cost = HALF_T[sk];
      if (left - cost < 0) break;
      left -= cost; a = nxt; steps++;
    }
    out.line = a; out.steps = steps; return out;
  }
  function floorOf(x) { var b = baseRated(x); return b && b.lo ? b.lo : null; }
  // ESPN's line for a bet's game, in the bet's own terms (spread: the picked team's number; total: the total)
  function espnFor(x) {
    var g = state.scores && state.scores.games && state.scores.games[x.game]; if (!g || !g.ln) return null;
    var kind = pickKind(x), v = null;
    if (kind === "spread") { var s = sideOf(x); if (!s || g.ln.sp == null) return null; v = s === "home" ? g.ln.sp : -g.ln.sp; }
    else if ((kind === "over" || kind === "under") && g.ln.tot != null) v = g.ln.tot;
    if (v == null) return null;
    return { v: v, closed: g.status !== "pre", by: g.ln.by };
  }
  function clvOf(kind, mine, close) { if (mine == null || close == null || isNaN(mine) || isNaN(close)) return null; var d = kind === "over" ? close - mine : mine - close; return Math.round(d * 100) / 100; }
  function clvTxt(c) { return c == null ? "" : (c > 0 ? "+" : c < 0 ? MIN : "") + u(Math.abs(c)); }
  function propBox(x) {
    var gr = grade(x), pp = gr.pp || propParts(x); if (!pp) return "";
    if (gr.voided) return '<div class="numline"><span><i>' + esc(pp.player) + "</i> <b>didn\u2019t play \u00b7 void</b></span></div>";
    if (gr.pv == null) return gr.r === "live" || gr.r === "wait" ? '<div class="numline"><span><i>' + esc(pp.player) + "</i> <b>" + (gr.r === "live" ? "box score loading" : "waiting for the box score") + "</b></span></div>" : "";
    var fin = settled(gr.r), need = pp.line - gr.pv;
    return '<div class="numline"><span><i>' + esc(pp.player) + '</i> <b class="' + (fin ? (gr.r === "W" ? "up" : gr.r === "L" ? "down" : "") : "") + '">' + u(gr.pv) + " " + ({ rushing: "rush", receiving: "rec", passing: "pass" }[pp.stat]) + " yds</b> <small>vs " + u(pp.line) + (fin ? " \u00b7 final" : pp.ou === "under" ? (need > 0 ? " \u00b7 " + u(Math.round(need * 10) / 10) + " to spare" : " \u00b7 over the line") : (need > 0 ? " \u00b7 needs " + u(Math.round(need * 10) / 10) + " more" : " \u00b7 cleared")) + "</small></span></div>";
  }
  // "Good to US −14.5 · or −125 at −13.5": the worst number a pick is still a bet at (shown inside the PICK bar)
  function goodTo(x, paper) {
    if (paper || x.market === "Prop") return "";
    var kind = pickKind(x); if (!kind) return "";
    var gr = grade(x); if (settled(gr.r) || gr.r === "live") return "";
    var L = lineOf(x), lim = limitOf(floorOf(x), kind, L, x.price); if (!lim) return "";
    if (!lim.ok) return '<span class="gtn">Good to <b>this number only</b></span>';
    var spot = kind === "spread" ? function (v) { return (sideOf(x) === "home" ? abbr(x.home) : abbr(x.away)) + " " + lineTxt(v); } : kind === "price" ? null : function (v) { return (kind === "over" ? "Over " : "Under ") + u(v); };
    if (!spot) return '<span class="gtn">Good to <b>' + esc(amerTxt(lim.worst)) + " or better</b></span>";
    var moves = lim.line != null && lim.steps;
    var alt = moves ? "Or " + amerTxt(lim.worst) + " at " + (kind === "spread" ? lineTxt(L) : u(L)) : amerTxt(lim.worst) + " or better";
    return '<span class="gtn" title="' + esc(alt) + '">Good to <b>' + esc(moves ? spot(lim.line) : spot(L) + " only") + "</b></span>";
  }
  function numberBox(x, paper, slim) {
    if (x.market === "Prop") { var gp = grade(x); if (gp.g && gp.g.status !== "pre") return propBox(x); }
    var kind = pickKind(x); if (!kind) return "";
    var L = lineOf(x), es = espnFor(x), gr = grade(x), fin = settled(gr.r) || gr.r === "live" || (es && es.closed);
    var spot = kind === "spread" ? function (v) { return (sideOf(x) === "home" ? abbr(x.home) : abbr(x.away)) + " " + lineTxt(v); } : kind === "price" ? null : function (v) { return (kind === "over" ? "Over " : "Under ") + u(v); };
    if (fin) {
      if (!es || kind === "price") return "";
      var c = clvOf(kind, L, es.v);
      return '<div class="numline"><span><i>Closed</i> <b>' + esc(spot(es.v)) + "</b></span>" + (c == null ? "" : '<span class="' + (c > 0 ? "up" : c < 0 ? "down" : "") + '"><b>' + (c === 0 ? "Same number as the close" : clvTxt(c) + " pts " + (c > 0 ? "better" : "worse") + " than the close") + "</b></span>") + "</div>";
    }
    if (paper) return "";
    var lim = limitOf(floorOf(x), kind, L, x.price);
    if (!lim) return "";
    if (slim) {                          // the card's PICK bar already shows the number; only the live check goes here
      if (!lim.ok || !es || !spot || lim.line == null) return "";
      var ok2 = kind === "over" ? es.v <= lim.line : es.v >= lim.line;
      return '<div class="numline"><span class="' + (ok2 ? "up" : "down") + '" title="' + esc((es.by || "ESPN") + " line right now") + '"><i>Line now</i> <b>' + esc(spot(es.v)) + (ok2 ? " \u2713 still good" : " \u2717 past it, pass") + "</b></span></div>";
    }
    if (!lim.ok) return '<div class="numline"><span><i>Good to</i> <b>this number only</b></span></div>';
    var moves = spot && lim.line != null && lim.steps;
    var html = '<div class="numline"><span><i>Good to</i> <b>' + (moves ? esc(spot(lim.line)) : spot ? esc(spot(L)) + " only" : esc(amerTxt(lim.worst)) + " or better") + "</b>" +
      (spot ? " <small>" + (moves ? esc(price(x.price)) + " \u00b7 " : "") + esc(amerTxt(lim.worst)) + (moves ? " at " + esc(kind === "spread" ? lineTxt(L) : u(L)) : " or better") + "</small>" : "") + "</span>";
    if (es && spot) {
      var good = kind === "over" ? es.v <= lim.line : es.v >= lim.line;
      html += '<span class="' + (good ? "up" : "down") + '" title="' + esc((es.by || "ESPN") + " line right now") + '"><i>Now</i> <b>' + esc(kind === "spread" ? lineTxt(es.v) : u(es.v)) + (good ? " \u2713" : " \u2717 past it") + "</b></span>";
    }
    return html + "</div>";
  }
  function seasonRecord() {
    var d = state.data, r = (d && d.record) || {}, wk = weekTotals();
    var counted = (r.by_week || []).some(function (w) { return String(w.week) === String(d && d.week); });
    var s = { w: r.w || 0, l: r.l || 0, p: r.p || 0, units: r.units || 0, risked: r.risked || 0 };
    if (!counted) { s.w += wk.w; s.l += wk.l; s.p += wk.p; s.units += wk.units; s.risked += wk.risked; }
    return s;
  }

  // ---------- hero ----------
  function renderHero() {
    if (isNBA()) return nbaHero();
    if (isCBB() && !cbbNew()) return cbbHero();
    var d = state.data, board = document.getElementById("board"), sub = document.getElementById("sub"), tick = document.getElementById("ticker");
    if (!d) { document.getElementById("eyebrow").textContent = state.sport === "nfl" ? "NFL" : "College football"; board.innerHTML = ""; sub.textContent = ""; tick.innerHTML = ""; document.getElementById("wk").innerHTML = "Week <span>&mdash;</span>"; document.getElementById("cnt").textContent = ""; return; }
    document.getElementById("eyebrow").textContent = d.season + " · " + sportLbl();
    if (isCBB()) { var dt0 = new Date(d.date + "T12:00:00Z"); document.getElementById("wk").innerHTML = esc(dt0.toLocaleDateString("en-US", { month: "short", timeZone: "UTC" })) + " <span>" + dt0.getUTCDate() + "</span>"; }
    else document.getElementById("wk").innerHTML = "Week <span>" + esc(d.week) + "</span>";
    var wk = weekTotals(), ss = seasonRecord(), ud = unitDollars(), graded = wk.w + wk.l + wk.p;
    var su = state.scores && state.scores.updated ? new Date(state.scores.updated) : null;
    var tz = d.members_only && d.teaser ? d.teaser : null;
    document.getElementById("cnt").textContent = tz ? tz.bets : wk.plays;
    sub.innerHTML = "<span>" + (tz ? tz.bets + " pick" + (tz.bets === 1 ? "" : "s") + (isCBB() ? " today" : " this week") + " \u00b7 members only" : wk.plays + " plays" + (wk.watch ? " · " + wk.watch + " on the watch list" : "")) + "</span>" +
      '<span class="pulse' + (wk.open ? "" : " idle") + '">' + (state.scoreErr ? "Live scores unavailable right now \u2014 retrying" : su ? "Results updated " + esc(su.toLocaleString("en-US", { weekday: "short", hour: "numeric", minute: "2-digit" })) : "Results post as games finish") + "</span>";
    var roi = ss.risked ? ss.units / ss.risked : 0;
    board.innerHTML = tz ?
      '<div><div class="k">' + (isCBB() ? "Today" : "This week") + '</div><div class="v">' + tz.bets + '</div><div class="s">picks \u00b7 members</div></div>' +
      '<div><div class="k">On the card</div><div class="v">' + u(tz.units) + 'u</div><div class="s">' + ((tz.stars || {})[5] || 0) + " five-star</div></div>" +
      '<div><div class="k">Season</div><div class="v">' + rec(ss.w, ss.l, ss.p) + '</div><div class="s ' + (ss.units > 0 ? "h-up" : ss.units < 0 ? "h-down" : "") + '">' + signed(ss.units) + "u · ROI " + signed(roi * 100, 1) + "%</div></div>" :
      (!graded && firstKick() ? '<div><div class="k">First game</div><div class="v hv-t">' + esc(firstKick().t) + '</div><div class="s">' + esc(firstKick().d) + "</div></div>" :
      '<div><div class="k">' + (isCBB() ? "Today" : "This week") + '</div><div class="v">' + (graded ? rec(wk.w, wk.l, wk.p) : "0–0") + '</div><div class="s ' + (wk.units > 0 ? "h-up" : wk.units < 0 ? "h-down" : "") + '">' + signed(wk.units) + "u · " + smoney(wk.units * ud) + "</div></div>") +
      '<div><div class="k">Open</div><div class="v">' + wk.open + '</div><div class="s">' + (wk.open ? u(wk.openU) + "u at risk" : "all settled") + "</div></div>" +
      '<div><div class="k">Season</div><div class="v">' + rec(ss.w, ss.l, ss.p) + '</div><div class="s ' + (ss.units > 0 ? "h-up" : ss.units < 0 ? "h-down" : "") + '">' + signed(ss.units) + "u · ROI " + signed(roi * 100, 1) + "%</div>" +
      (function () { var sp = splitRecord(); return sp ? '<div class="s h-split">Setups we bet now: ' + rec(sp.now.w, sp.now.l, sp.now.p) + " \u00b7 " + signed(sp.now.units) + "u</div>" : ""; })() + "</div>";
    // ticker: each finished game once
    var seen = {}, items = [];
    d.bets.forEach(function (x) {
      if (seen[x.game]) return; var g = state.scores && state.scores.games && state.scores.games[x.game]; if (!g || (g.status !== "final" && g.status !== "live")) return;
      seen[x.game] = 1; items.push({ x: x, g: g });
    });
    items.sort(function (a, b) { return (a.g.status === "live" ? 0 : 1) - (b.g.status === "live" ? 0 : 1); });
    tick.innerHTML = items.map(function (it) {
      var a = +it.g.away, h = +it.g.home, fin = it.g.status === "final";
      return '<div class="tk"><span class="t' + (fin && a < h ? " lose" : "") + '">' + esc(abbr(it.x.away)) + '</span><span class="sc' + (fin && a < h ? " lose" : "") + '">' + a + "</span>" +
        '<span class="t' + (fin && h < a ? " lose" : "") + '">' + esc(abbr(it.x.home)) + '</span><span class="sc' + (fin && h < a ? " lose" : "") + '">' + h + "</span>" +
        '<span class="fin">' + (fin ? "Final" : it.g.period ? perLbl(it.g.period) : "Live") + "</span></div>";
    }).join("");
  }

  // ---------- picks ----------
  var MARKETS_ALL = [["all", "All"], ["Spread", "Spreads"], ["Total", "Totals"], ["1H", "1st half"], ["Team Total", "Team totals"], ["Teaser", "Teasers"]];
  function marketsOnCard() {
    var have = {}; (state.data ? state.data.bets : []).forEach(function (x) { have[x.market.indexOf("1H") === 0 ? "1H" : x.market] = 1; });
    return MARKETS_ALL.filter(function (m) { return m[0] === "all" || have[m[0]]; });
  }
  var STATUSF = [["all", "All"], ["open", "Open"], ["settled", "Final"]];
  var STARF = [[0, "All ★"], [4, "4★+"], [5, "5★"]];
  var TIERNAME = { 5: "Five-star", 4: "Four-star", 3: "Three-star", 2: "Two-star", 1: "One-star" };
  function filtered() {
    var q = state.q.trim().toLowerCase();
    return state.data.bets.filter(function (x) {
      if (state.stars && rated(x).stars < state.stars) return false;
      if (state.market === "1H" ? x.market.indexOf("1H") !== 0 : (state.market !== "all" && x.market !== state.market)) return false;
      if (state.status !== "all" && (state.status === "settled") !== settled(grade(x).r)) return false;
      if (q && (x.game + " " + x.pick + " " + x.setups.map(function (s) { return s.name; }).join(" ")).toLowerCase().indexOf(q) < 0) return false;
      return true;
    });
  }
  // ---------- members: log-in (Supabase) ----------
  // The picks / NBA board live in private storage that only active members can read; everyone else gets the public
  // preview (record, rankings, a count of this week's picks). Settings are filled in by the notebook's publisher.
  var SB_SRC = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.117.3/dist/umd/supabase.js";
  var SB = null, AUTH = { on: false, ready: false, user: null, member: null }, dataAs = "public", lastUid;
  var FREE = { choice: null, busy: false };          // today's free pick, as chosen by the site owner
  // ---------- visitor counts (owner-only Stats page): a random id kept in this browser, no cookies, no IP, no name or email.
  // Skipped for anyone with "Do Not Track" on. Events go straight to Supabase's site_events table (insert-only for the public).
  var TRK = { last: "" };
  function trkIds() {
    var now = Date.now(), vid = storeGet("gte.vid"), sid = storeGet("gte.sid"), st = +storeGet("gte.sidT") || 0;
    if (!vid) { vid = (Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2)).slice(0, 20); storeSet("gte.vid", vid); }
    if (!sid || now - st > 30 * 60000) { sid = (Math.random().toString(36).slice(2) + now.toString(36)).slice(0, 20); storeSet("gte.sid", sid); }
    storeSet("gte.sidT", String(now));
    var src = storeGet("gte.src");
    if (!src) {                                                 // where this visitor first came from: ?utm_source=..., else the referring site
      var m = /[?&]utm_source=([^&#]+)/.exec(location.search), r = "";
      try { r = document.referrer ? new URL(document.referrer).hostname.replace(/^www\./, "") : ""; } catch (e) {}
      src = m ? decodeURIComponent(m[1]).slice(0, 40) : r && r !== location.hostname ? r : "direct";
      storeSet("gte.src", src);
    }
    return { vid: vid, sid: sid, src: src };
  }
  function trk(ev, page) {
    try {
      if (!cfgOk() || navigator.doNotTrack === "1" || window.doNotTrack === "1" || /^(localhost|127\.)/.test(location.hostname)) return;
      var c = window.GTE_CFG, id = trkIds();
      fetch(c.url + "/rest/v1/site_events", { method: "POST", keepalive: true, headers: { apikey: c.key, Authorization: "Bearer " + c.key, "Content-Type": "application/json", Prefer: "return=minimal" },
        body: JSON.stringify({ vid: id.vid, sid: id.sid, ev: ev, page: String(page || "").slice(0, 24) || null, sport: (state && state.sport) || null, src: id.src, member: !!(typeof isMember === "function" && isMember()) }) }).catch(function () {});
    } catch (e) { /* counting must never break the page */ }
  }
  function trkView() {
    var pg = state.home ? "home" : state.view, k = pg + "|" + (state.home ? "" : state.sport);
    if (k === TRK.last) return; TRK.last = k; trk("view", pg);
  }
  function cfgOk() { var c = window.GTE_CFG || {}; return !!(c.url && c.key && c.url.indexOf("__GTE") < 0 && c.key.indexOf("__GTE") < 0 && /^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(c.url)); }
  function isMember() { var m = AUTH.member; return !!(m && m.active && (!m.active_until || new Date(m.active_until) > new Date())); }
  // ---------- membership checkout (Stripe payment link; the webhook turns the membership on) ----------
  var PLAN = { price: "$29.99", per: "month", trial: 7 };
  function payOn() { var c = window.GTE_CFG || {}; return !!(AUTH.on && c.pay && /^https:\/\/(buy|checkout)\.stripe\.com\/[A-Za-z0-9_\/-]+$/.test(c.pay)); }
  function portalOn() { var c = window.GTE_CFG || {}; return !!(c.portal && /^https:\/\/billing\.stripe\.com\/[A-Za-z0-9_\/-]+$/.test(c.portal)); }
  function wantTrial() { var t = +storeGet("gte.wantTrial") || 0; return t && Date.now() - t < 2 * 86400000; }
  function trialBtn(cls) { return '<button type="button" class="btn' + (cls ? " " + cls : "") + '" data-pay>Start your ' + PLAN.trial + "-day free trial</button>"; }
  function priceLine() { return PLAN.price + "/" + PLAN.per + " after your " + PLAN.trial + "-day free trial. Cancel anytime."; }
  function goCheckout() {
    if (!payOn()) return;
    trk("checkout", state.home ? "home" : state.view);
    if (!AUTH.user) { storeSet("gte.wantTrial", String(Date.now())); openAuth("signup"); return; }
    var c = window.GTE_CFG;
    location.href = c.pay + "?client_reference_id=" + encodeURIComponent(AUTH.user.id) + (AUTH.user.email ? "&prefilled_email=" + encodeURIComponent(AUTH.user.email) : "");
  }
  function portalUrl() { var c = window.GTE_CFG || {}; return c.portal + (AUTH.user && AUTH.user.email ? "?prefilled_email=" + encodeURIComponent(AUTH.user.email) : ""); }
  // back from checkout (?joined=1): the webhook needs a few seconds to switch the membership on, so keep checking
  function afterCheckout() {
    if (!/[?&]joined=1/.test(location.search)) return;
    try { history.replaceState(null, "", location.pathname + location.hash); } catch (e) {}
    var n = 0, t = document.createElement("div"); t.className = "joinmsg"; t.setAttribute("role", "status");
    t.innerHTML = "<b>Welcome to GainTheEdge!</b><span>Turning on your membership…</span>"; document.body.appendChild(t);
    (function check() {
      if (isMember()) { t.innerHTML = "<b>You’re in.</b><span>Your " + PLAN.trial + "-day free trial has started. Every pick is unlocked.</span>"; storeSet("gte.member", "1"); if (state.home) showHome(false); setTimeout(function () { t.remove(); }, 6000); return; }
      if (++n > 20 || !SB) { t.innerHTML = "<b>Payment received.</b><span>Your membership can take a minute to switch on. Refresh the page shortly; if it’s still locked, contact us.</span>"; setTimeout(function () { t.remove(); }, 12000); return; }
      if (AUTH.user) { lastUid = null; onSession({ user: AUTH.user }); }
      setTimeout(check, 3000);
    })();
  }
  function initAuth() {
    if (!cfgOk()) { AUTH.ready = true; return; }
    AUTH.on = true; document.getElementById("acctWrap").hidden = false; renderAcct();
    var sc = document.createElement("script"); sc.src = SB_SRC; sc.async = true;
    sc.onload = function () {
      try { SB = window.supabase.createClient(window.GTE_CFG.url, window.GTE_CFG.key); } catch (e) { AUTH.ready = true; AUTH.err = true; renderAcct(); render(); return; }
      SB.auth.onAuthStateChange(function (ev, session) {
        setTimeout(function () { if (ev === "PASSWORD_RECOVERY") openAuth("reset"); onSession(session); }, 0);
      });
      SB.auth.getSession().then(function (r) { onSession(r.data && r.data.session); }, function () { onSession(null); });
    };
    sc.onerror = function () { AUTH.ready = true; AUTH.err = true; renderAcct(); render(); };
    document.head.appendChild(sc);
  }
  function onSession(session) {
    var u = session && session.user, uid = u ? u.id : null;
    AUTH.user = u || null;
    if (!uid) {
      var was = lastUid;
      AUTH.admin = false; FREE.choice = null; AUTH.member = null; AUTH.ready = true; lastUid = null; MB.list = null; MB.set = null;
      storeSet("gte.member", "");
      if (was) {                                   // a real log-out: wipe the member picks from memory and the page NOW, then load the free view
        state.data = null; state.scores = null;
        var mn = document.querySelector("main"); if (mn) mn.innerHTML = '<p class="note" style="padding:24px 0">Logged out. Loading the free view\u2026</p>';
        try { location.reload(); } catch (e) {}      // a clean page: nothing from the member session is left in memory
        return;
      }
      renderAcct(); syncData(); return;
    }
    if (uid === lastUid && AUTH.member) { AUTH.ready = true; renderAcct(); return; }
    lastUid = uid;
    freeLoad(uid);
    SB.from("members").select("*").eq("user_id", uid).maybeSingle().then(function (r) {   // "*": works before and after the Stripe columns exist
      if (r && r.error) console.warn("members lookup:", r.error.message);
      AUTH.member = (r && r.data) || { active: false }; AUTH.ready = true; storeSet("gte.member", isMember() ? "1" : ""); renderAcct(); if (isMember() && state.home && state.homeAuto) showHome(false); syncData(); loadBets();
      if (!isMember() && payOn() && wantTrial()) { storeSet("gte.wantTrial", ""); goCheckout(); }
    }, function () { AUTH.member = { active: false }; AUTH.ready = true; renderAcct(); syncData(); });
  }
  // reload the open week / day when what this visitor may see changed (logged in as a member, or logged out)
  function syncData() {
    var want = isMember() ? "member" : "public";
    if (state.weekId && want !== dataAs) watchWeek(state.weekId);
    else render();
  }
  function getData(path) {
    if (SB && isMember()) {
      return SB.from("member_files").select("body").eq("path", path).maybeSingle().then(function (r) {
        if (r.error || !r.data || !r.data.body) throw r.error || new Error("no data");
        dataAs = "member"; return r.data.body;
      }).catch(function () { dataAs = "public"; return getJSON(path); });
    }
    dataAs = "public"; return getJSON(path);
  }
  function acctName() { var m = AUTH.member, u = AUTH.user; return (m && m.username) || (u && u.user_metadata && u.user_metadata.username) || (u && u.email ? u.email.split("@")[0] : ""); }
  function renderAcct() {
    var b = document.getElementById("acctBtn"), pop = document.getElementById("acctPop"); if (!b) return;
    var mt = document.getElementById("tab-mybets"); if (mt) mt.hidden = !AUTH.user;
    if (AUTH.ready && !AUTH.user && state.view === "mybets") { state.view = "week"; }
    if (!AUTH.user) {
      b.classList.remove("in"); b.innerHTML = AUTH.err ? "Log in ⚠" : "Log in"; b.setAttribute("aria-label", "Log in or create an account");
      pop.hidden = true; return;
    }
    var nm = acctName();
    b.classList.add("in"); b.innerHTML = '<span class="acct-av" aria-hidden="true">' + esc((nm || "?")[0]) + '</span><span class="gl"> ' + esc(nm) + "</span>";
    b.setAttribute("aria-label", "Account: " + nm);
    pop.innerHTML = '<div class="who"><b>' + esc(nm) + "</b><small>" + esc(AUTH.user.email || "") + "</small></div>" +
      (isMember() ? '<span class="stchip on">✓ Member' + (AUTH.member.sub_status === "trialing" ? " · free trial" : "") + "</span>" : '<span class="stchip">Membership not active yet</span>') +
      (!isMember() && payOn() ? trialBtn() : "") +
      (AUTH.member && AUTH.member.plan === "stripe" && !AUTH.member.comp && portalOn() ? '<a class="btn ghost" href="' + esc(portalUrl()) + '" target="_blank" rel="noopener">Manage subscription</a>' : "") +
      '<button type="button" class="btn ghost" id="myBetsBtn">My bets</button>' + (AUTH.admin ? '<button type="button" class="btn ghost" id="statsBtn">Site stats</button><button type="button" class="btn ghost" id="psBtn">Post splits</button>' : "") + '<button type="button" class="btn" id="logoutBtn">Log out</button>';
    pop.querySelectorAll("[data-pay]").forEach(function (x) { x.addEventListener("click", goCheckout); });
    document.getElementById("myBetsBtn").addEventListener("click", function () { pop.hidden = true; state.view = "mybets"; state.game = null; storeSet("gte.view", "mybets"); render(); window.scrollTo(0, 0); });
    var sb_ = document.getElementById("statsBtn"); if (sb_) sb_.addEventListener("click", function () { pop.hidden = true; state.home = false; state.view = "stats"; state.game = null; render(); window.scrollTo(0, 0); });
    var ps_ = document.getElementById("psBtn"); if (ps_) ps_.addEventListener("click", function () { pop.hidden = true; state.home = false; state.view = "postsplits"; state.game = null; render(); window.scrollTo(0, 0); });
    document.getElementById("logoutBtn").addEventListener("click", function () { pop.hidden = true; SB.auth.signOut().then(function () { onSession(null); }); });
  }
  var LOCK_ICO = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="10" width="16" height="11" rx="2.5"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/></svg>';
  function lockPanel() {
    var d = state.data || {}, t = d.teaser || {}, tz = "", nba = isNBA(), cbb = isCBB();
    if (nba) tz = (t.games ? "<span>" + t.games + " games · 10,000 sims each</span>" : t.games === 0 ? "<span>No games today</span>" : "") + (t.angles ? '<span><b class="st">★</b> ' + t.angles + " tracked pick" + (t.angles === 1 ? "" : "s") + "</span>" : "") + (t.combos ? "<span>\u25ce " + t.combos + " combo watch</span>" : "") + (t.big_gaps ? "<span>" + t.big_gaps + " big gap" + (t.big_gaps === 1 ? "" : "s") + " vs the market</span>" : "");
    else {
      var st = t.stars || {};
      tz = (t.bets != null ? "<span>" + t.bets + " pick" + (t.bets === 1 ? "" : "s") + (cbb ? " today" : " this week") + "</span>" : "") +
        [5, 4, 3].map(function (n) { return st[n] ? '<span><b class="st">' + "★".repeat(n) + "</b> " + st[n] + "</span>" : ""; }).join("") +
        (t.slate ? "<span>Our numbers on all " + t.slate + " games</span>" : "");
    }
    var acts, line;
    if (AUTH.on && !AUTH.ready) { line = "Checking your membership…"; acts = ""; }
    else if (AUTH.user && !isMember() && payOn()) { line = "You’re signed in as <b>" + esc(acctName()) + "</b>. Start your free trial to unlock " + (nba ? "the board" : "every pick") + " now."; acts = '<div class="acts">' + trialBtn() + "</div><small>" + priceLine() + "</small>"; }
    else if (AUTH.user && !isMember()) { line = "You’re signed in as <b>" + esc(acctName()) + "</b>. Your membership isn’t active yet; " + (nba ? "the board" : "the picks") + " unlock as soon as it is."; acts = ""; }
    else if (payOn()) { line = nba ? "Our line for every game, the tracked picks, and each game’s 10,000-sim breakdown are for members." : "Every pick, its star rating, the number it’s good down to, and live results are for members.";
      acts = '<div class="acts">' + trialBtn() + '<button type="button" class="btn ghost" data-auth="login">Log in</button></div><small>' + priceLine() + "</small>"; }
    else { line = nba ? "Our line for every game, the tracked picks, and each game’s 10,000-sim breakdown are for members." : "Every pick, its star rating, the number it’s good down to, and live results are for members.";
      acts = AUTH.on ? '<div class="acts"><button type="button" class="btn" data-auth="signup">Create account</button><button type="button" class="btn ghost" data-auth="login">Log in</button></div>' : ""; }
    var past = pastFree()[0], pastA = past ? '<p class="lock-past"><button type="button" class="lnk" data-pastcard="' + esc(past) + '">See ' + esc(pastName(past)) + "’s full card free ›</button><small>Every past card is open to everyone once its games are done.</small></p>" : "";
    return '<div class="lock"><div class="lock-in"><div class="ico">' + LOCK_ICO + "</div><h2>" + (nba ? "Today’s board is for members" : cbb ? "Today’s picks are for members" : "This week’s picks are for members") + "</h2>" +
      (tz ? '<div class="tz">' + tz + "</div>" : "") + "<p>" + line + "</p>" + acts + pastA +
      "<small>The record, rankings" + (nba ? " and tracking" : cbb ? "" : " and how stars work") + " are free for everyone.</small></div></div>";
  }
  function bindLock(el) {
    el.querySelectorAll("[data-pay]").forEach(function (b) { b.addEventListener("click", goCheckout); });
    el.querySelectorAll("[data-auth]").forEach(function (b) { b.addEventListener("click", function () { openAuth(b.getAttribute("data-auth")); }); });
    el.querySelectorAll("[data-pastcard]").forEach(function (b) { b.addEventListener("click", function () { watchWeek(b.getAttribute("data-pastcard")); renderWeekPick(); window.scrollTo(0, 0); }); });
  }
  // past cards (older than the newest) are public in full once their games are done
  function pastFree() { var ix = state.index || {}; return (ix.unlocked || []).slice().sort().reverse(); }
  function pastName(id) { return /^\d{4}-\d{2}-\d{2}$/.test(id) ? nbaDay(id) : "Week " + (+(/w(\d+)$/.exec(id) || [0, id])[1]); }
  function pastBanner() {
    var d = state.data; if (!d || !d.unlocked || isMember()) return "";
    return '<div class="pastb"><b>Past card \u00b7 free for everyone</b><span>Every pick we posted for ' + esc(pastName(state.weekId || "")) + ", graded as the games finished. " +
      (state.index && state.index.current ? '<button type="button" class="lnk" data-pastcard="' + esc(state.index.current) + '">Back to the current card ›</button>' : "") + "</span></div>";
  }
  var AUTH_ERR = [[/invalid login credentials/i, "That email and password don’t match."], [/email not confirmed/i, "Confirm your email first: check your inbox for the link."],
    [/already registered|already been registered/i, "That email already has an account. Log in instead."], [/database error saving new user/i, "That username was just taken. Try another."],
    [/password should be at least|weak password/i, "Use a longer password (at least 8 characters)."], [/rate limit|too many/i, "Too many tries. Wait a minute and try again."],
    [/unable to validate email|invalid email/i, "That email address doesn’t look right."]];
  function authMsg(e) { var m = String((e && (e.message || e.error_description)) || e || ""); for (var i = 0; i < AUTH_ERR.length; i++) if (AUTH_ERR[i][0].test(m)) return AUTH_ERR[i][1]; return m || "Something went wrong. Try again."; }

  // ---------------------------------------------------------------- Terms, Privacy, Billing & refunds, Contact (Nov 12 2026 review)
  // CONTACT_EMAIL: set this to the business inbox members should write to (it is shown on the Contact page). While it's empty,
  // the page points members to the Stripe billing portal and their Stripe receipt instead.
  var CONTACT_EMAIL = "";
  var LEGAL_UPDATED = "November 12, 2026";
  function legalLinks() {
    return '<span class="legal-links"><a href="#terms" data-legal="terms">Terms</a><a href="#privacy" data-legal="privacy">Privacy</a><a href="#refunds" data-legal="refunds">Billing &amp; refunds</a><a href="#contact" data-legal="contact">Contact</a></span>';
  }
  function legalBody(which) {
    var mail = CONTACT_EMAIL ? '<a href="mailto:' + CONTACT_EMAIL + '">' + CONTACT_EMAIL + "</a>" : "the email address on your Stripe receipt";
    if (which === "privacy") return "<h2>Privacy policy</h2><p>Last updated " + LEGAL_UPDATED + "</p>" +
      "<h3>What we collect</h3><ul><li><b>Your account:</b> your email address, username and password (the password is stored by our login provider, Supabase, and we never see it).</li>" +
      "<li><b>Payments:</b> handled by Stripe. We see whether your membership is active and when it renews. We never see or store your card number.</li>" +
      "<li><b>Bets you log:</b> if you use My bets, the bets you enter are saved to your account.</li>" +
      "<li><b>How the site is used:</b> pages viewed, buttons such as Join or Share, and the link you arrived from. This is tied to a random ID kept in your browser (and to your account if you are logged in). We use it only to improve the site.</li>" +
      "<li><b>Your browser's storage:</b> we keep settings such as the sport you last viewed and your table or card view in your browser. We don't use advertising cookies or ad trackers.</li></ul>" +
      "<h3>What we do with it</h3><p>We use it to run your account and membership, show your bets, and understand which parts of the site help members. We don't sell or rent your information, and we don't share it except with the services that run the site: Supabase (accounts and data), Stripe (payments) and GitHub Pages (hosting).</p>" +
      "<h3>Your choices</h3><p>You can cancel your membership at any time from Account, Manage subscription. To see, correct or delete your account information, contact us at " + mail + " and we'll handle it within 30 days. California residents have these rights under California law; we honor them for everyone.</p>" +
      "<h3>Age</h3><p>The site is for adults 21 and older. We don't knowingly collect information from anyone younger.</p>" +
      "<h3>Changes</h3><p>If we change this policy we'll update the date above, and tell members by email if the change is significant.</p>";
    if (which === "refunds") return "<h2>Billing &amp; refunds</h2><p>Last updated " + LEGAL_UPDATED + "</p>" +
      "<h3>Price and trial</h3><p>Membership is $29.99 a month after a 7-day free trial. Your card is charged when the trial ends unless you cancel before then, and then every month on the same date until you cancel.</p>" +
      "<h3>Cancel any time</h3><p>Go to Account, Manage subscription. Canceling stops future charges; you keep member access until the end of the period you've paid for. Cancel during the trial and you won't be charged.</p>" +
      "<h3>Refunds</h3><p>Monthly charges aren't refunded for partly used months. If you were charged by mistake (for example, twice, or after you canceled), contact us at " + mail + " within 30 days and we'll refund it.</p>" +
      "<h3>Results</h3><p>Picks win and lose. A losing week or month is not a reason for a refund: we publish every result, including the losses, so you can judge the record before you join.</p>";
    if (which === "contact") return "<h2>Contact</h2>" +
      "<p>Questions about your membership, a charge, your account or the picks: write to " + mail + ".</p>" +
      "<p>To cancel or change your card, go to Account, Manage subscription. It works any time and doesn't need us.</p>" +
      "<p>If gambling stops being fun, call 1-800-GAMBLER (free and confidential, 24/7).</p>";
    return "<h2>Terms of use</h2><p>Last updated " + LEGAL_UPDATED + "</p>" +
      "<h3>What GainTheEdge is</h3><p>GainTheEdge publishes sports betting research: model lines, picks and their records. It is information and entertainment, not financial, legal or betting advice, and not a sportsbook: we don't take bets or hold money for betting.</p>" +
      "<h3>No guarantees</h3><p>Past results, including backtests, don't promise future results. Any bet can lose. Lines move, so the number you get may differ from ours. You are responsible for your own bets and for following the laws where you are.</p>" +
      "<h3>Who can use it</h3><p>You must be 21 or older. Bet only where it's legal for you.</p>" +
      "<h3>Your account</h3><p>Keep your login to yourself. Memberships are for one person; sharing or reselling member content isn't allowed and can end your membership without a refund.</p>" +
      "<h3>Membership</h3><p>Billing, trials, cancellations and refunds work as described on the Billing &amp; refunds page.</p>" +
      "<h3>Our content</h3><p>The site's picks, lines, write-ups and images belong to GainTheEdge. You may share the free pick and links to the site; please don't copy member content elsewhere.</p>" +
      "<h3>Limits</h3><p>The site is provided as is. We aren't liable for betting losses or for errors, delays or outages, and our total liability to you is limited to what you paid us in the last 3 months.</p>" +
      "<h3>Changes</h3><p>We may update these terms; the date above shows the latest version. Using the site after a change means you accept it.</p>";
  }
  function openLegal(which) {
    var old = document.querySelector(".legalm"); if (old) old.remove();
    var m = document.createElement("div"); m.className = "authm legalm"; m.setAttribute("role", "dialog"); m.setAttribute("aria-modal", "true"); m.setAttribute("aria-label", "Site policies");
    function draw(w) {
      which = w;
      var tabs = [["terms", "Terms"], ["privacy", "Privacy"], ["refunds", "Billing & refunds"], ["contact", "Contact"]].map(function (t) {
        return '<button type="button" data-lg="' + t[0] + '" aria-pressed="' + (t[0] === w) + '">' + t[1].replace("&", "&amp;") + "</button>"; }).join("");
      m.innerHTML = '<div class="lg" tabindex="-1"><div class="lg-tabs" role="group" aria-label="Policies">' + tabs + "</div>" + legalBody(w) + '<button type="button" class="lg-close" data-close>Close</button></div>';
      var b = m.querySelector(".lg"); b.scrollTop = 0; b.focus();
    }
    function close() { m.remove(); document.removeEventListener("keydown", onKey); if (/^#(terms|privacy|refunds|contact)$/.test(location.hash)) try { history.replaceState(null, "", location.pathname + location.search); } catch (e) {} }
    function onKey(e) { if (e.key === "Escape") close(); }
    m.addEventListener("click", function (e) {
      if (e.target === m || e.target.hasAttribute("data-close")) return close();
      var t = e.target.closest("[data-lg]"); if (t) draw(t.getAttribute("data-lg"));
    });
    document.addEventListener("keydown", onKey);
    document.body.appendChild(m); draw(which || "terms");
  }
  document.addEventListener("click", function (e) {
    var a = e.target.closest && e.target.closest("[data-legal]"); if (!a) return;
    e.preventDefault(); e.stopPropagation(); openLegal(a.getAttribute("data-legal"));
  }, true);
  function openAuth(mode) {
    if (mode === "signup" && !openAuth.n) { openAuth.n = 1; trk("signup_open", state.home ? "home" : state.view); }
    if (!SB) { if (AUTH.on && !AUTH.err) setTimeout(function () { openAuth(mode); }, 400); return; }
    var old = document.querySelector(".authm"); if (old) old.remove();
    var m = document.createElement("div"); m.className = "authm"; m.setAttribute("role", "dialog"); m.setAttribute("aria-modal", "true"); m.setAttribute("aria-label", "Account");
    function draw(md) {
      mode = md;
      var tabs = md === "reset" || md === "forgot" ? "" : '<div class="tabs2" role="group" aria-label="Log in or create an account"><button type="button" data-md="login" aria-pressed="' + (md === "login") + '">Log in</button><button type="button" data-md="signup" aria-pressed="' + (md === "signup") + '">Create account</button></div>';
      var f = md === "signup" ? '<label>Username<input name="username" autocomplete="username" required minlength="3" maxlength="20" pattern="[A-Za-z0-9_]{3,20}" title="3–20 letters, numbers or _"></label><label>Email<input name="email" type="email" autocomplete="email" required></label><label>Password<input name="password" type="password" autocomplete="new-password" required minlength="8"></label>'
        : md === "login" ? '<label>Email<input name="email" type="email" autocomplete="email" required></label><label>Password<input name="password" type="password" autocomplete="current-password" required></label><button type="button" class="lnk" data-md="forgot">Forgot password?</button>'
        : md === "forgot" ? '<p class="fine" style="font-size:14px;color:var(--ink-2)">Enter your account’s email and we’ll send a link to set a new password.</p><label>Email<input name="email" type="email" autocomplete="email" required></label><button type="button" class="lnk" data-md="login">‹ Back to log in</button>'
        : '<label>New password<input name="password" type="password" autocomplete="new-password" required minlength="8"></label>';
      var go = { signup: "Create account", login: "Log in", forgot: "Send reset link", reset: "Save new password" }[md];
      var ttl = { signup: "Create your account", login: "Welcome back", forgot: "Reset your password", reset: "Set a new password" }[md];
      m.innerHTML = '<form novalidate><h2>' + ttl + "</h2>" + tabs + f + '<div class="msg" hidden></div><button type="submit" class="btn">' + go + "</button>" +
        (md === "signup" ? '<p class="fine">You sign in with your email; your username is how you show up on the site. 21+ only. Please bet responsibly. By creating an account you agree to our <a href="#terms" data-legal="terms">Terms</a> and <a href="#privacy" data-legal="privacy">Privacy Policy</a>.</p>' : "") +
        '<button type="button" class="lnk" data-close style="justify-self:center;color:var(--ink-3)">Close</button></form>';
      var first = m.querySelector("input"); if (first) setTimeout(function () { first.focus(); }, 30);
    }
    function say(t, ok) { var e = m.querySelector(".msg"); e.hidden = false; e.className = "msg " + (ok ? "ok" : "err"); e.textContent = t; }
    function close() { m.remove(); document.removeEventListener("keydown", onKey); }
    function onKey(e) { if (e.key === "Escape") close(); }
    m.addEventListener("click", function (e) {
      if (e.target === m || e.target.hasAttribute("data-close")) return close();
      var t = e.target.closest("[data-md]"); if (t) { e.preventDefault(); draw(t.getAttribute("data-md")); }
    });
    m.addEventListener("submit", function (e) {
      e.preventDefault();
      var fm = e.target, v = function (n) { var i = fm.querySelector('[name="' + n + '"]'); return i ? i.value.trim() : ""; }, btn = fm.querySelector('[type="submit"]');
      var bad = Array.prototype.filter.call(fm.querySelectorAll("input"), function (i) { return !i.checkValidity(); })[0];
      if (bad) { say(bad.name === "username" ? "Usernames are 3–20 letters, numbers or _." : bad.name === "password" ? "Use at least 8 characters." : "Enter a valid email."); bad.focus(); return; }
      btn.disabled = true; var done = function () { btn.disabled = false; };
      var here = location.origin + location.pathname;
      if (mode === "login") SB.auth.signInWithPassword({ email: v("email"), password: fm.querySelector('[name="password"]').value }).then(function (r) {
        done(); if (r.error) return say(authMsg(r.error)); trk("login"); close(); onSession(r.data.session);
      });
      else if (mode === "signup") {
        var un = v("username");
        SB.rpc("username_available", { u: un }).then(function (r) {
          if (r.error) { done(); return say(authMsg(r.error)); }
          if (r.data === false) { done(); return say("That username is taken. Try another."); }
          return SB.auth.signUp({ email: v("email"), password: fm.querySelector('[name="password"]').value, options: { data: { username: un }, emailRedirectTo: here } }).then(function (r2) {
            done(); if (r2.error) return say(authMsg(r2.error)); trk("signup");
            if (!r2.data.session) return say("Almost done: check your email and click the link to confirm your account." + (payOn() && wantTrial() ? " Then you’ll go straight to checkout for your free trial." : ""), true);
            say(payOn() && wantTrial() ? "Account created. Taking you to checkout for your free trial…" : "Account created. Your membership isn’t active yet; picks unlock as soon as it is.", true); onSession(r2.data.session);
          });
        });
      } else if (mode === "forgot") SB.auth.resetPasswordForEmail(v("email"), { redirectTo: here }).then(function (r) {
        done(); if (r.error) return say(authMsg(r.error)); say("If that email has an account, a reset link is on its way.", true);
      });
      else SB.auth.updateUser({ password: fm.querySelector('[name="password"]').value }).then(function (r) {
        done(); if (r.error) return say(authMsg(r.error)); say("Password saved. You’re logged in.", true); setTimeout(close, 1200);
      });
    });
    document.addEventListener("keydown", onKey); document.body.appendChild(m); draw(mode || "login");
  }
  // ---------- share a pick as an image ----------
  var SHARE_ICO = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v12"/><path d="M7 8l5-5 5 5"/><path d="M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6"/></svg>';
  var SH_D = '"Big Shoulders Display", "Arial Narrow", Impact, sans-serif', SH_B = '"Archivo", -apple-system, "Segoe UI", Roboto, sans-serif';
  function fitFont(ctx, text, style, max, size, min) { do { ctx.font = style + " " + size + "px " + (style.indexOf("900") >= 0 || style.indexOf("800") >= 0 && style.indexOf("italic") >= 0 ? SH_D : SH_B); if (ctx.measureText(text).width <= max) break; size -= 4; } while (size > min); return size; }
  function drawShare(sp) {
    var W = 1080, H = 1350, c = document.createElement("canvas"); c.width = W; c.height = H;
    var x = c.getContext("2d"), L = 84, R = W - 84;
    x.fillStyle = "#0d1324"; x.fillRect(0, 0, W, H);
    x.save(); x.strokeStyle = "rgba(255,255,255,.05)"; x.lineWidth = 5;
    for (var i = -H; i < W + H; i += 46) { x.beginPath(); x.moveTo(i, H); x.lineTo(i + H * 0.47, 0); x.stroke(); }
    x.restore();
    var gr = x.createLinearGradient(0, 0, W, 0); gr.addColorStop(0, "#0d1324"); gr.addColorStop(.42, "#0d1324"); gr.addColorStop(.85, "rgba(13,19,36,0)");
    x.fillStyle = gr; x.fillRect(0, 0, W, H);
    // wordmark
    x.textBaseline = "alphabetic"; x.font = "italic 900 64px " + SH_D; var wx = L;
    function word(t, col) { x.fillStyle = col; x.fillText(t, wx, 132); wx += x.measureText(t).width; }
    word("GAIN", "#f2f4fa"); x.save(); x.fillStyle = "#ff6b2c"; x.transform(1, 0, -0.32, 1, 0, 0); x.fillRect(wx + 16 + 132 * 0.32, 84, 13, 52); x.restore(); wx += 58;
    word("THE ", "#f2f4fa"); word("EDGE", "#ff6b2c");
    x.font = "700 28px " + SH_B; x.fillStyle = "#ff6b2c"; x.fillText(sp.eyebrow.toUpperCase(), L, 214);
    // matchup
    var y = 300;
    (sp.teams || []).forEach(function (t, k) {
      var sz = fitFont(x, t.toUpperCase(), "italic 800", R - L, 78, 40); x.fillStyle = k ? "#f2f4fa" : "#c9d0e0";
      x.fillText(t.toUpperCase(), L, y); y += sz + 8;
    });
    if (sp.when) { x.font = "500 30px " + SH_B; x.fillStyle = "#98a3bd"; x.fillText(sp.when, L, y + 10); y += 40; }
    // the pick
    y = Math.max(y + 70, 560);
    x.font = "800 30px " + SH_B; x.fillStyle = "#ff6b2c"; x.fillText(sp.label.toUpperCase(), L, y);
    var psz = fitFont(x, sp.pick.toUpperCase(), "italic 900", R - L, 150, 70); x.fillStyle = "#f2f4fa";
    x.fillText(sp.pick.toUpperCase(), L, y + psz * 0.92); y += psz + 34;
    if (sp.stars) { x.font = "700 52px " + SH_B; x.fillStyle = "#ffc53d"; var st = ""; for (var k = 0; k < 5; k++) st += k < sp.stars ? "\u2605" : "\u2606"; x.fillText(st, L, y + 40);
      var sw = x.measureText(st).width;
      if (sp.setup) { x.font = "600 32px " + SH_B; x.fillStyle = "#c9d0e0"; x.fillText(sp.setup, L + sw + 24, y + 34); } y += 80; }
    // detail box
    if ((sp.lines || []).length) {
      var bh = 40 + sp.lines.length * 54; x.fillStyle = "rgba(255,255,255,.06)"; roundRect(x, L, y, R - L, bh, 22); x.fill();
      sp.lines.forEach(function (ln, k) { x.font = (k ? "500 " : "700 ") + "32px " + SH_B; x.fillStyle = k ? "#98a3bd" : "#f2f4fa"; x.fillText(ln, L + 30, y + 64 + k * 54); });
      y += bh + 30;
    }
    if (sp.result) {
      var col = sp.result.cls === "W" ? "#2fd27a" : sp.result.cls === "L" ? "#ff4d5e" : "#98a3bd";
      x.font = "italic 900 64px " + SH_D; var tw = x.measureText(sp.result.t).width + 64;
      x.fillStyle = col; x.save(); x.translate(R - tw, 520); x.beginPath(); x.moveTo(14, 0); x.lineTo(tw, 0); x.lineTo(tw - 14, 86); x.lineTo(0, 86); x.closePath(); x.fill(); x.restore();
      x.fillStyle = sp.result.cls === "W" ? "#04170c" : "#fff"; x.fillText(sp.result.t, R - tw + 32, 520 + 66);
    }
    // footer, right under the content: the card is cropped between square and 4:5
    var Hf = Math.max(1080, Math.min(H, Math.round(y + 200))), c2 = document.createElement("canvas"); c2.width = W; c2.height = Hf;
    var z = c2.getContext("2d"); z.drawImage(c, 0, 0, W, Hf, 0, 0, W, Hf);
    z.font = "600 28px " + SH_B; z.fillStyle = "#98a3bd"; z.fillText("gaintheedge.io", L, Hf - 92);
    z.font = "500 22px " + SH_B; z.fillStyle = "#5b6782"; z.fillText("For entertainment and research, not financial advice.", L, Hf - 56);
    z.fillStyle = "#ff6b2c"; z.fillRect(0, Hf - 14, W * 0.22, 14); z.fillRect(W * 0.23, Hf - 14, W * 0.01, 14);
    return c2;
  }
  // Dec 22 2026 (owner: the share button should match the new look): the share image as a ticket, the picked team's colour on
  // top with the pick, logo (when ESPN lets the page draw it) or its letters, then price check and Pinnacle / DraftKings open -> now.
  function drawShare3(sp, logo) {
    var W = 1080, H = 1350, c = document.createElement("canvas"); c.width = W; c.height = H;
    var x = c.getContext("2d"), L = 76, R = W - 76, tc = sp.tc || "#2a2420", ink = sp.light ? "#13110f" : "#ffffff", ink2 = sp.light ? "rgba(19,17,15,.72)" : "rgba(255,255,255,.78)";
    var BG = "#141110", CARD = "#1d1916", LINE = "rgba(255,255,255,.10)", TX = "#f4efe9", TX2 = "#a59c92", ACC = "#ff6b2c";
    x.fillStyle = BG; x.fillRect(0, 0, W, H);
    // ---- the team-colour band
    var bandH = sp.result ? 680 : 590;          // Dec 24 2026: one compact band for every card (share and Free Play); room for the result pill
    x.fillStyle = tc; x.fillRect(0, 0, W, bandH);
    x.save(); x.beginPath(); x.rect(0, 0, W, bandH); x.clip();
    if (logo) { x.globalAlpha = 0.20; x.drawImage(logo, W - 520, bandH - 470, 560, 560); x.globalAlpha = 1; }
    else if (sp.wm) { x.globalAlpha = 0.16; x.fillStyle = sp.c2 || ink; x.font = "900 380px " + SH_D; x.textAlign = "right"; x.fillText(sp.wm, W + 20, bandH + 60); x.textAlign = "left"; x.globalAlpha = 1; }
    x.restore();
    x.textBaseline = "alphabetic";
    // wordmark
    x.font = "italic 900 54px " + SH_D; var wx = L;
    function word(t, col) { x.fillStyle = col; x.fillText(t, wx, 108); wx += x.measureText(t).width; }
    word("GAIN", ink); x.save(); x.fillStyle = sp.light ? "#13110f" : ACC; x.transform(1, 0, -0.32, 1, 0, 0); x.fillRect(wx + 14 + 108 * 0.32, 68, 11, 44); x.restore(); wx += 50;
    word("THE ", ink); word("EDGE", sp.light ? "#13110f" : ACC);
    x.font = "700 26px " + SH_B; x.fillStyle = ink2; x.fillText(sp.eyebrow.toUpperCase(), L, 168);
    var y = 236;
    if (sp.stars || sp.setup) {
      x.font = "700 40px " + SH_B; var st = ""; for (var k = 0; k < 5; k++) st += k < (sp.stars || 0) ? "\u2605" : "\u2606";
      x.fillStyle = sp.light ? "#13110f" : "#ffd35a"; if (sp.stars) x.fillText(st, L, y); var sw = sp.stars ? x.measureText(st).width + 18 : 0;
      x.font = "700 32px " + SH_B; x.fillStyle = ink; x.fillText(sp.setup || "", L + sw, y - 4); y += 30;
    }
    var psz = fitFont(x, sp.pick.toUpperCase(), "900", R - L, 196, 90); x.font = "900 " + psz + "px " + SH_D; x.fillStyle = ink;
    x.fillText(sp.pick.toUpperCase(), L - 4, y + psz * 0.86); y += psz * 0.86 + 58;
    x.font = "600 36px " + SH_B; x.fillStyle = ink; x.fillText(sp.matchup || "", L, y); var yM = y; y += 52;
    if (sp.when) { x.font = "500 30px " + SH_B; x.fillStyle = ink2; x.fillText(sp.when, L, y); y += 46; }
    if (sp.stake) { x.font = "900 72px " + SH_D; x.fillStyle = ink; x.textAlign = "right"; x.fillText(sp.stake, R, yM + 46); x.textAlign = "left"; }
    if (sp.result) {                     // Dec 24 2026 (owner): minimal but loud: a dark pill, a thin neon ring, neon text
      var rW = sp.result.cls === "W", rL = sp.result.cls === "L", rt = (rW ? "\u2713 " : rL ? "\u2717 " : "") + sp.result.t;
      x.font = "800 38px " + SH_B; var pw = x.measureText(rt).width + 60, py = Math.min(y - 6, bandH - 86);
      x.fillStyle = "rgba(0,0,0,.42)"; roundRect(x, L, py, pw, 68, 34); x.fill();
      x.strokeStyle = rW ? "#39ff14" : rL ? "rgba(255,255,255,.55)" : "rgba(255,255,255,.35)"; x.lineWidth = 3; roundRect(x, L + 1.5, py + 1.5, pw - 3, 65, 32.5); x.stroke();
      x.fillStyle = rW ? "#39ff14" : "#ffffff"; x.fillText(rt, L + 30, py + 47);
    }
    // ---- the dark half: price check + line movement
    y = bandH + 70;
    function label(t) { x.font = "800 24px " + SH_B; x.fillStyle = ACC; x.fillText(t.toUpperCase(), L, y); y += 22; }
    if (sp.price) {                       // Dec 24 2026 (owner): the market's probability next to ours, with room to breathe
      label("Win probability");
      var half = (R - L) / 2, GRN = "#43d17a";
      x.font = "600 24px " + SH_B; x.fillStyle = TX2; x.fillText("Market implies", L, y + 30); x.fillText(sp.price.basis === "setup" ? "We say (setup\u2019s honest rate)" : "We say", L + half, y + 30);
      x.font = "900 44px " + SH_D; x.fillStyle = TX; x.fillText(sp.price.need, L, y + 82); x.fillStyle = GRN; x.fillText(sp.price.p, L + half, y + 82);
      y += 122;
      if (sp.price.nv != null && sp.price.pv != null) {     // one bar, 40% to 70%: where the market is and where we are
        var lo = 0.40, hi = 0.70, bw = R - L, X = function (v) { return L + bw * Math.max(0, Math.min(1, (v - lo) / (hi - lo))); };
        x.fillStyle = "rgba(255,255,255,.10)"; roundRect(x, L, y, bw, 16, 8); x.fill();
        var a0 = X(Math.min(sp.price.nv, sp.price.pv)), a1 = X(Math.max(sp.price.nv, sp.price.pv));
        x.fillStyle = sp.price.pv >= sp.price.nv ? GRN : "#ff4d5e"; roundRect(x, a0, y, Math.max(16, a1 - a0), 16, 8); x.fill();
        x.fillStyle = TX; x.fillRect(X(sp.price.nv) - 2, y - 10, 4, 36);
        x.font = "700 26px " + SH_B; x.fillStyle = sp.price.pv >= sp.price.nv ? GRN : "#ff4d5e"; x.textAlign = "right";
        x.fillText(sp.price.edge + " edge", R, y + 64); x.textAlign = "left";
        x.font = "500 22px " + SH_B; x.fillStyle = TX2; x.fillText("White line: what the " + (sp.priceTxt || "price") + " needs to break even", L, y + 62);
        y += 128;
      } else y += 10;
    }
    (sp.moves || []).forEach(function (mv, k) {
      if (!k) {
        if (mv.say) { x.textAlign = "right"; x.font = "700 24px " + SH_B; x.fillStyle = TX2; x.fillText(mv.book + " " + mv.say, R, y); x.textAlign = "left"; }
        label("Line movement \u00b7 open \u2192 now");
      }
      x.fillStyle = CARD; roundRect(x, L, y + 6, R - L, 92, 18); x.fill();
      x.font = "800 30px " + SH_B; x.fillStyle = TX; x.fillText(mv.book, L + 26, y + 62);
      x.font = "500 22px " + SH_B; x.fillStyle = TX2; x.fillText(mv.team, L + 26 + Math.max(220, x.measureText(mv.book).width + 30) - 0, y + 61);
      function seg(o, n, right) {
        x.textAlign = "right"; var same = o === n || o == null;
        x.font = "900 44px " + SH_D; x.fillStyle = TX; x.fillText(n == null ? "\u2014" : n, right, y + 66);
        if (!same) { var nw = x.measureText(n).width; x.font = "600 30px " + SH_B; x.fillStyle = TX2; x.fillText(o + "  \u2192", right - nw - 14, y + 64); }
        x.textAlign = "left";
      }
      seg(mv.sp[0], mv.sp[1], R - 300); seg(mv.ml[0], mv.ml[1], R - 26);
      y += 108;
    });
    var tail = [sp.goodTo, sp.rec].filter(Boolean).join("   \u00b7   "), tailDone = false;
    if (sp.result && tail) { x.font = "600 28px " + SH_B; x.fillStyle = sp.result.cls === "W" ? "#39ff14" : TX2; x.fillText(tail, L, y + 30); y += 76; tailDone = true; }
    if (sp.why && ((!sp.price && !(sp.moves || []).length) || (sp.result && sp.fullH))) {     // no numbers, or a Free Play result: the reason, not empty space
      label(sp.result ? "Why we picked it" : "Why this pick"); y += 10;
      x.font = (sp.result ? "500 30px " : "500 34px ") + SH_B; x.fillStyle = TX;
      var words = String(sp.why).split(/\s+/), line = "", n = 0;
      for (var wi = 0; wi < words.length && n < 5; wi++) {
        var t = line ? line + " " + words[wi] : words[wi];
        if (x.measureText(t).width > R - L && line) { y += 48; x.fillText(n === 4 ? line + "\u2026" : line, L, y); line = words[wi]; n++; }
        else line = t;
      }
      if (line && n < 5) { y += 48; x.fillText(line, L, y); }
      y += 20;
    }
    if (tail && !tailDone) { x.font = "500 26px " + SH_B; x.fillStyle = TX2; x.fillText(tail, L, y + 30); y += 50; }
    var Hf = sp.fullH ? H : Math.max(1080, Math.min(H, Math.round(y + 190))), c2 = document.createElement("canvas"); c2.width = W; c2.height = Hf;
    var z = c2.getContext("2d"); z.drawImage(c, 0, 0, W, Hf, 0, 0, W, Hf);
    z.font = "700 28px " + SH_B; z.fillStyle = TX; z.fillText("gaintheedge.io", L, Hf - 84);
    z.font = "500 22px " + SH_B; z.fillStyle = "#6f665d"; z.fillText("For entertainment and research, not financial advice. 21+.", L, Hf - 50);
    z.fillStyle = ACC; z.fillRect(0, Hf - 14, W * 0.22, 14); z.fillRect(W * 0.23, Hf - 14, W * 0.01, 14);
    return c2;
  }
  function roundRect(x, a, b, w, h, r) { x.beginPath(); x.moveTo(a + r, b); x.arcTo(a + w, b, a + w, b + h, r); x.arcTo(a + w, b + h, a, b + h, r); x.arcTo(a, b + h, a, b, r); x.arcTo(a, b, a + w, b, r); x.closePath(); }
  function betSpec(x) {
    var gr = grade(x), rt = rated(x), kind = pickKind(x), L = lineOf(x), lim = kind ? limitOf(floorOf(x), kind, L, x.price) : null, lines = [];
    lines.push("Price " + price(x.price) + (rt.stake ? " \u00b7 " + u(rt.stake) + " unit" + (rt.stake === 1 ? "" : "s") : " \u00b7 watch list"));
    if (lim && lim.ok && kind && kind !== "price" && lim.steps) lines.push("Good down to " + (kind === "spread" ? abbr(sideOf(x) === "home" ? x.home : x.away) + " " + lineTxt(lim.line) : (kind === "over" ? "Over " : "Under ") + u(lim.line)) + " at " + price(x.price) + ", or " + amerTxt(lim.worst) + " at this number");
    var teams = x.market === "Teaser" ? String(x.game || "").split(/\s*\/\s*/) : [x.away, "at " + x.home];
    return { eyebrow: sportLbl() + " \u00b7 " + (isCBB() ? nbaDay(state.data.date) : "Week " + state.data.week) + " \u00b7 " + x.market, teams: teams,
      when: settled(gr.r) ? "Final " + (gr.A != null ? x.away + " " + gr.A + ", " + x.home + " " + gr.H : "") : kickText(x.kickoff), label: "Pick",
      pick: pretty(x.pick), stars: rt.stars, setup: (x.setups[0] || {}).name || "", lines: lines,
      result: settled(gr.r) ? { t: gr.r === "W" ? "WON" : gr.r === "L" ? "LOST" : "PUSH", cls: gr.r } : null, v3: v3Spec(x, rt, lim, kind, L, gr) };
  }
  function v3Spec(x, rt, lim, kind, Ln, gr) {
    try {
      var tot = x.market.indexOf("Total") >= 0 && x.market !== "Team Total", side = tot ? null : sideOf(x), team = side ? x[side] : null;
      var th = team && x.market !== "Teaser" ? teamHex(team) : null, ti = team && x.market !== "Teaser" ? teamInfo(team) : null;
      var ab = team ? abbr(team) : x.market === "Teaser" ? "TSR" : (/^under/i.test(x.pick) ? "UNDER" : "OVER"), kl = kickLbl(x);
      var o = x.odds || {}, pc = null;
      var pp = o.p != null ? +o.p : null, pbasis = "model";
      if (pp == null) { var hh = honestOf(sheetSetup((x.setups[0] || {}).name)); if (hh != null && hh > 0 && hh < 1) { pp = hh; pbasis = "setup"; } }
      if (pp != null && x.price != null && !isNaN(+x.price) && !settled(gr.r)) {      // same numbers as the ticket's price check
        var px = +x.price, need = px > 0 ? 100 / (px + 100) : -px / (-px + 100), ed = 100 * (pp - need);
        pc = { need: pct(need), p: pct(pp), edge: (ed >= 0 ? "+" : MIN) + Math.abs(ed).toFixed(1) + "%", nv: need, pv: pp, basis: pbasis };
      }
      var moves = [], m = x.market === "Teaser" ? null : mvFor(x), i = side === "home" ? 1 : 0;
      function sp(v) { return v == null ? null : Math.abs(v) < .05 ? "PK" : (v > 0 ? "+" : MIN) + u(Math.abs(v)); }
      function row(book, mm) { if (!mm || !(mm.sp || mm.ml) || !side) return;
        var to = moveTo(mm), say = to < 0 ? "hasn\u2019t moved" : to === i ? "\u25b2 moved our way" : "\u25bc moved against us";
        moves.push({ book: book, team: ab, say: say, sp: mm.sp ? [sp(mm.sp[i][0]), sp(mm.sp[i][1])] : [null, null], ml: mm.ml ? [mm.ml[i][0] == null ? null : price(mm.ml[i][0]), mm.ml[i][1] == null ? null : price(mm.ml[i][1])] : [null, null] }); }
      if (m) { row("Pinnacle", m.pin); row(m.espn ? bookNm(m.book || "DraftKings") : "US books", m); }
      var good = lim && lim.ok && kind && kind !== "price" && lim.steps ? "Good to " + (kind === "spread" ? ab + " " + lineTxt(lim.line) : (kind === "over" ? "Over " : "Under ") + u(lim.line)) + " at " + price(x.price) : "";
      return { tc: th ? th.c : null, c2: th ? th.c2 : null, light: th ? th.light : false, logo: ti && ti.l ? ti.l : null, wm: ab,
        eyebrow: [sportLbl(), isCBB() || isNBA() ? nbaDay(state.data.date) : "Week " + state.data.week, x.market, price(x.price)].filter(Boolean).join(" \u00b7 "),   // no "tips off in 57m": an image outlives it
        pick: team ? pretty(x.pick).replace(team, ab) : pretty(x.pick), matchup: x.market === "Teaser" ? String(x.game || "") : (shortName(x.away) || x.away) + (isNeutral(x) ? " vs " : " @ ") + (shortName(x.home) || x.home),
        stake: rt.stake ? u(rt.stake) + "u" : "Watch list", price: pc, priceTxt: price(x.price), moves: moves, goodTo: good,
        why: (x.setups[0] || {}).why || x.plain || "",
        rec: (function () { var r = ratings()[(x.setups[0] || {}).name]; return r && r.n ? "Setup backtest " + r.w + "\u2013" + r.l + " (" + pct(r.rate) + ")" : ""; })() };
    } catch (e) { return null; }
  }
  function nbaSpec(g) {
    var a = g.angle, s = nbaScore(g), lines = [];
    lines.push("Market " + (g.mkt_spread == null ? "\u2014" : favTxt(g, g.mkt_spread)) + " \u00b7 total " + (g.mkt_total == null ? "\u2014" : g.mkt_total));
    lines.push("Our total " + (g.our_total == null ? "\u2014" : g.our_total.toFixed(1)) + " \u00b7 " + g.home_abbr + " wins " + Math.round((g.our_home_win || 0) * 100) + "% of 10,000 sims");
    return { eyebrow: "NBA \u00b7 " + nbaDay(state.data.date) + (a ? " \u00b7 tracked pick" : " \u00b7 our line"), teams: [g.away, "at " + g.home],
      when: s && s.status === "final" ? "Final " + g.away_abbr + " " + s.away + ", " + g.home_abbr + " " + s.home : nbaTip(g.tip), label: a ? a.name : "Our line",
      pick: a ? "Bet " + a.pick : favTxt(g, g.our_spread), stars: a ? a.stars : 0, setup: "", lines: lines, result: null };
  }
  function openShare(sp, fname) {
    var logoImg = null;
    var go = function () {
      var c = LOOK3 && sp.v3 ? drawShare3(Object.assign({}, sp, sp.v3, { when: sp.when, stars: sp.stars, setup: sp.setup, result: sp.result }), logoImg) : drawShare(sp);
      try { c.toDataURL("image/png").length; } catch (e) {   // the logo came from a site that doesn't allow it in an image: draw without it
        c = drawShare3(Object.assign({}, sp, sp.v3, { when: sp.when, stars: sp.stars, setup: sp.setup, result: sp.result }), null);
      }
      c.toBlob(function (blob) {
        if (!blob) return;
        var url = URL.createObjectURL(blob), file = null;
        try { file = new File([blob], fname, { type: "image/png" }); } catch (e) { /* older browsers: download only */ }
        var canShare = file && navigator.canShare && navigator.canShare({ files: [file] });
        var m = document.createElement("div"); m.className = "shm"; m.setAttribute("role", "dialog"); m.setAttribute("aria-modal", "true"); m.setAttribute("aria-label", "Share image");
        m.innerHTML = '<div class="shm-in"><img alt="Share image preview" src="' + url + '"><div class="shm-b">' + (canShare ? '<button type="button" class="btn" data-a="share">Share image</button>' : "") +
          '<a class="btn ghost" data-a="save" download="' + esc(fname) + '" href="' + url + '">Save image</a><button type="button" class="btn ghost" data-a="close">Close</button></div></div>';
        function close() { m.remove(); URL.revokeObjectURL(url); document.removeEventListener("keydown", esc_); }
        function esc_(e) { if (e.key === "Escape") close(); }
        m.addEventListener("click", function (e) {
          var a = e.target.closest("[data-a]");
          if (e.target === m || (a && a.getAttribute("data-a") === "close")) return close();
          if (a && a.getAttribute("data-a") === "share") navigator.share({ files: [file], title: "GainTheEdge" }).catch(function () {});
        });
        document.addEventListener("keydown", esc_); document.body.appendChild(m); var f = m.querySelector("[data-a]"); if (f) f.focus();
      }, "image/png");
    };
    var fl = document.fonts && document.fonts.load ? Promise.all([document.fonts.load('900 100px "Big Shoulders Display"'), document.fonts.load('700 30px "Archivo"'), document.fonts.load('500 30px "Archivo"')]).catch(function () {}) : Promise.resolve();
    var lg = LOOK3 && sp.v3 && sp.v3.logo ? new Promise(function (res) {
      var im = new Image(), t = setTimeout(res, 2500); im.crossOrigin = "anonymous";
      im.onload = function () { clearTimeout(t); logoImg = im; res(); }; im.onerror = function () { clearTimeout(t); res(); };
      im.src = sp.v3.logo;
    }) : Promise.resolve();
    Promise.all([fl, lg]).then(go, go);
  }
  // ---------- team logos (ESPN's public team list; the letter badge stays if a logo can't load) ----------
  var TEAMREG = { cfb: null, nfl: null, nba: null, cbb: null }, TEAMREQ = {};
  var LG_PATH = { cfb: ["football/college-football", ["80", "81"]], nfl: ["football/nfl", [""]], nba: ["basketball/nba", [""]], cbb: ["basketball/mens-college-basketball", ["50"]] };
  var LG_DIR = { nfl: "nfl", nba: "nba" };
  function loadTeams(sp) {
    if (TEAMREG[sp] || TEAMREQ[sp]) return;
    try { var c = JSON.parse(storeGet("gte.teams4." + sp) || "null"); if (c && Date.now() - c.t < 7 * 864e5 && c.r) { TEAMREG[sp] = c.r; return; } } catch (e) { /* no cache */ }
    TEAMREQ[sp] = 1;
    var p = LG_PATH[sp];
    Promise.all(p[1].map(function (g) { return espnGet("/apis/site/v2/sports/" + p[0] + "/teams?limit=1000" + (g ? "&groups=" + g : "")).catch(function () { return null; }); })).then(function (all) {
      var r = {};
      all.forEach(function (j) {
        var lg = j && j.sports && j.sports[0] && j.sports[0].leagues && j.sports[0].leagues[0];
        ((lg && lg.teams) || []).forEach(function (w) {
          var t = w.team || w, logos = t.logos || [], full = logos[0], dark = logos.filter(function (l) { return (l.rel || []).indexOf("dark") >= 0; })[0];
          var rec = { l: full && full.href, d: dark && dark.href, c: t.color || "", c2: t.alternateColor || "", id: t.id ? String(t.id) : "", n: t.shortDisplayName || t.name || "", a: t.abbreviation || "" };
          var keys = sp === "cfb" || sp === "cbb" ? [t.location, t.displayName, t.shortDisplayName] : [t.abbreviation, t.location, t.displayName, t.shortDisplayName, t.name];
          keys.forEach(function (k) { if (k) { var kk = norm(k); if (!r[kk]) r[kk] = rec; } });
        });
      });
      if (Object.keys(r).length) { TEAMREG[sp] = r; try { storeSet("gte.teams4." + sp, JSON.stringify({ t: Date.now(), r: r })); } catch (e) { /* too big to keep */ } if (state.sport === sp || (sp === "nba") === isNBA()) render(); }
      else setTimeout(function () { TEAMREQ[sp] = 0; }, 30000);   // ESPN didn't answer: let the next view try again
    }).catch(function () { setTimeout(function () { TEAMREQ[sp] = 0; }, 30000); });
  }
  // college basketball: our ratings file carries each team's ESPN id (and, from Nov 19 2026, its colors), so logos show even
  // when ESPN's team list doesn't load in the browser
  var CBB_IX = { src: null, byName: {}, byId: {} };
  function cbbIx() {
    var R = state.ratings, sp = sportKey(); if (!R || (sp !== "cbb" && sp !== "cfb") || (sp === "cbb" && R.sport !== "cbb") || (sp === "cfb" && R.sport)) return { byName: {}, byId: {} };
    if (CBB_IX.src !== R) {
      CBB_IX = { src: R, byName: {}, byId: {} };
      (R.teams || []).forEach(function (t) { if (t.id) { CBB_IX.byName[norm(t.team)] = t; CBB_IX.byId[String(t.id)] = t; } });
      var L = R.logos || {};                            // college football: every FBS/FCS team's id and colors (Nov 19 2026)
      Object.keys(L).forEach(function (n) { var x = L[n], k = norm(n); var row = CBB_IX.byName[k] || { team: n }; row.id = row.id || x[0]; row.c = row.c || x[1]; row.c2 = row.c2 || x[2]; CBB_IX.byName[k] = row; });
    }
    return CBB_IX;
  }
  function cbbRowByName(n) { return cbbIx().byName[norm(n)] || null; }
  function cbbRowById(id) { return cbbIx().byId[String(id)] || null; }
  var NFL_COL = { ARI: ["97233f", "000000"], ATL: ["a71930", "000000"], BAL: ["241773", "9e7c0c"], BUF: ["00338d", "c60c30"], CAR: ["0085ca", "101820"],
    CHI: ["0b162a", "c83803"], CIN: ["fb4f14", "000000"], CLE: ["311d00", "ff3c00"], DAL: ["003594", "041e42"], DEN: ["fb4f14", "002244"], DET: ["0076b6", "b0b7bc"],
    GB: ["203731", "ffb612"], HOU: ["03202f", "a71930"], IND: ["002c5f", "a2aaad"], JAX: ["101820", "d7a22a"], KC: ["e31837", "ffb81c"], LA: ["003594", "ffa300"],
    LAR: ["003594", "ffa300"], LAC: ["0080c6", "ffc20e"], LV: ["000000", "a5acaf"], MIA: ["008e97", "fc4c02"], MIN: ["4f2683", "ffc62f"], NE: ["002244", "c60c30"],
    NO: ["d3bc8d", "101820"], NYG: ["0b2265", "a71930"], NYJ: ["125740", "000000"], PHI: ["004c54", "a5acaf"], PIT: ["ffb612", "101820"], SF: ["aa0000", "b3995d"],
    SEA: ["002244", "69be28"], TB: ["d50a0a", "ff7900"], TEN: ["0c2340", "4b92db"], WAS: ["5a1414", "ffb612"], WSH: ["5a1414", "ffb612"] };
  function teamInfo(name) {
    var sp = sportKey(), reg = TEAMREG[sp]; if (!name) return null;
    var k = sp === "nfl" ? ourKey(name) : norm(name);
    if (reg && reg[k]) return reg[k];
    if (sp === "cbb" || sp === "cfb") { var rr = cbbRowByName(name); if (rr && rr.id) return { l: "https://a.espncdn.com/i/teamlogos/ncaa/500/" + rr.id + ".png", c: rr.c || "", c2: rr.c2 || "", id: String(rr.id), n: name, a: "" }; }
    if (LG_DIR[sp] && /^[A-Za-z]{2,4}$/.test(name)) {        // NFL / NBA: ESPN's logo path is the team abbreviation
      var a = (sp === "nfl" && NFL_ALIAS[name.toUpperCase()] ? NFL_ALIAS[name.toUpperCase()] : name).toLowerCase();
      var nc = sp === "nfl" ? NFL_COL[name.toUpperCase()] : sp === "nba" && NBA_COL && NBA_COL[name.toUpperCase()] ? [NBA_COL[name.toUpperCase()], ""] : null;   // team colors even when ESPN's team list doesn't load (Nov 19 2026)
      return { l: "https://a.espncdn.com/i/teamlogos/" + LG_DIR[sp] + "/500/" + a + ".png", c: nc ? nc[0] : "", c2: nc ? nc[1] : "" };
    }
    return null;
  }
  // a small logo: ESPN's image resizer first, the full-size file if that fails, the letter badge if both fail
  function smallLogo(src) { var m = /^https:\/\/a\.espncdn\.com(\/i\/teamlogos\/.+\.png)$/.exec(src || ""); return m ? "https://a.espncdn.com/combiner/i?img=" + m[1] + "&w=80&h=80" : src; }
  window.gteLogoErr = function (img) {
    var full = img.getAttribute("data-full");
    if (full && img.src !== full) { img.src = full; return; }
    if (img.parentNode) img.parentNode.classList.remove("lg");
    img.remove();
  };
  function badge(name, ab, cls, bg) {
    var t = teamInfo(name) || (ab && ab !== name ? teamInfo(ab) : null), src = t && t.l;
    var col = bg || (t && t.c ? "#" + t.c : hue(name || ab || ""));
    var lm = lumOf(String(col).replace("#", "")), fg = lm != null && 1.05 / (lm + .05) < 4.5 && (lm + .05) / .057 > 1.05 / (lm + .05) ? ";color:#0b1222" : "";   // letters stay readable on light team colours
    return '<span class="mono' + (cls ? " " + cls : "") + (src ? " lg" : "") + '" style="background:' + esc(col) + fg + '" aria-hidden="true">' +
      (src ? '<img src="' + esc(smallLogo(src)) + '" data-full="' + esc(src) + '" alt="" loading="lazy" decoding="async" onerror="gteLogoErr(this)">' : "") +
      "<span>" + esc(ab || abbr(name)) + "</span></span>";
  }
  function lumOf(h) { if (!/^[0-9a-f]{6}$/i.test(h || "")) return null; var v = [0, 2, 4].map(function (i) { var c = parseInt(h.substr(i, 2), 16) / 255; return c <= .04045 ? c / 12.92 : Math.pow((c + .055) / 1.055, 2.4); }); return .2126 * v[0] + .7152 * v[1] + .0722 * v[2]; }
  function teamColors(name) {
    var t = teamInfo(name); if (!t || !t.c) return null;
    var c = t.c, c2 = t.c2, L = lumOf(c), L2 = lumOf(c2);
    if (L == null) return null;
    var light = L > .7 && L2 != null && L2 < L ? c2 : c;          // a near-white color doesn't show on a white card
    var dark = L < .035 && L2 != null && L2 > L ? c2 : c;          // a near-black one doesn't show on a navy card
    if (lumOf(dark) < .02) dark = "8b96ad";                        // still too dark: a neutral steel
    return { l: "#" + light, d: "#" + dark };
  }
  function tcStyle(name) { var c = teamColors(name); return c ? ' style="--tcl:' + c.l + ";--tcd:" + c.d + '"' : ""; }
  function shortName(name) { var t = teamInfo(name); return (t && t.n) || name; }
  // ---------- team ratings ----------
  var teamIdx = null, teamIdxFor = null, prevIdx = null, prevIdxFor = null;
  function teamOf(name) {
    if (!state.ratings) return null;
    if (teamIdxFor !== state.ratings) { teamIdx = {}; (state.ratings.teams || []).forEach(function (t) { teamIdx[t.team] = t; }); teamIdxFor = state.ratings; }
    return teamIdx[name] || null;
  }
  function prevOf(name) {
    if (!state.prevRatings) return null;
    if (prevIdxFor !== state.prevRatings) { prevIdx = {}; (state.prevRatings.teams || []).forEach(function (t) { prevIdx[t.team] = t; }); prevIdxFor = state.prevRatings; }
    return prevIdx[name] || null;
  }
  // finished games: whose spread landed closer to the final margin (spreads from the home side: negative = home favored)
  function closerOf(m, ours, mkt) {
    if (m == null || isNaN(m) || ours == null || isNaN(ours) || mkt == null || isNaN(mkt)) return null;
    var eo = Math.abs(+ours + m), em = Math.abs(+mkt + m);
    return { eo: eo, em: em, who: Math.abs(eo - em) < .05 ? "even" : eo < em ? "us" : "vegas" };
  }
  function closerTag(c) {
    if (!c) return "";
    return '<span class="cl-tag ' + c.who + '" title="How far each spread was from the final margin">' + (c.who === "us" ? "\u2713 Ours closer" : c.who === "vegas" ? "Vegas closer" : "Even") +
      " <small>" + c.eo.toFixed(1) + " vs " + c.em.toFixed(1) + " off</small></span>";
  }
  function tallyHtml(cs, what) {
    var n = cs.length; if (!n) return "";
    var us = cs.filter(function (c) { return c.who === "us"; }).length, vg = cs.filter(function (c) { return c.who === "vegas"; }).length;
    var ao = cs.reduce(function (a, c) { return a + c.eo; }, 0) / n, am = cs.reduce(function (a, c) { return a + c.em; }, 0) / n;
    return '<div class="cl-tally"><b>' + n + " final" + (what ? " " + what : "") + "</b><span class=\"" + (us > vg ? "up" : "") + '">Ours closer in <b>' + us + "</b></span><span" + (vg > us ? ' class="down"' : "") + ">Vegas closer in <b>" + vg + "</b></span>" +
      (n - us - vg ? "<span>Even " + (n - us - vg) + "</span>" : "") + "<span>Average miss: ours " + ao.toFixed(1) + " \u00b7 Vegas " + am.toFixed(1) + "</span></div>";
  }
  function fmtSpread(home, away, v) { if (v == null || isNaN(v)) return "\u2014"; if (Math.abs(v) < .05) return "Pick\u2019em"; return v < 0 ? home + " " + MIN + u(Math.abs(v)) : away + " " + MIN + u(Math.abs(v)); }
  // the model's number next to the market's, so the edge behind every full-game pick is visible
  function modelStrip(x) {
    var g = isCBB() ? slateOf(x.game) : state.ratings && state.ratings.games && state.ratings.games[x.game];
    if (!g) return "";
    if (x.market === "Spread" && g.model_spread != null) {
      var line = lineOf(x), s = sideOf(x), mkt = s === "home" ? line : s === "away" ? -line : g.line_spread;
      var gap = Math.abs(g.model_spread - (mkt != null && !isNaN(mkt) ? mkt : g.line_spread));
      return '<div class="mstrip"><div><i>' + (state.sport === "cfb" ? "Stats only" : "Model") + '</i><b>' + esc(fmtSpread(abbr(x.home), abbr(x.away), g.model_spread)) + "</b></div><div><i>Line</i><b>" + esc(fmtSpread(abbr(x.home), abbr(x.away), mkt)) + '</b></div><div class="gap"><i>Gap</i><b>' + gap.toFixed(1) + " pts</b></div></div>";
    }
    if (x.market === "Total" && g.model_total != null) {
      var L = lineOf(x), d = g.model_total - L;
      return '<div class="mstrip"><div><i>' + (state.sport === "cfb" ? "Stats only" : "Model") + '</i><b>' + g.model_total.toFixed(1) + "</b></div><div><i>Line</i><b>" + u(L) + '</b></div><div class="gap"><i>Gap</i><b>' + Math.abs(d).toFixed(1) + " " + (d < 0 ? "under" : "over") + "</b></div></div>";
    }
    return "";
  }
  // Nov 25 2026: a neutral-site game has no home team (tournaments, Feast Week events): say so instead of "home"
  function isNeutral(x) { if (!x) return false; if (x.neutral != null) return !!x.neutral; var g = isCBB() ? slateOf(x.game) : null; return !!(g && g.neutral); }
  function slateOf(key) { var hit = null; ((state.data && state.data.slate) || []).forEach(function (g) { if (!hit && g.away + " @ " + g.home === key) hit = g; }); return hit; }
  function teamRow(name, side, x, gr, pickedSide) {
    var g = gr.g, fin = settled(gr.r) || gr.r === "live" || (g && g.status === "final");
    var sc = g && (g.status === "final" || g.status === "live") ? +(side === "away" ? g.away : g.home) : null;
    var other = g && sc != null ? +(side === "away" ? g.home : g.away) : null;
    var h1 = g && g.h1_away != null && x.market.indexOf("1H") === 0 ? (side === "away" ? g.h1_away : g.h1_home) : null;
    return '<div class="team' + (pickedSide === side ? " picked" : "") + '">' + badge(name, null, "") +
      '<span class="tname">' + (teamOf(name) ? '<i class="rk">' + teamOf(name).rank + "</i>" : "") + esc(name) + (side === "home" ? (isNeutral(x) ? "<small>neutral site</small>" : "<small>home</small>") : "") + "</span>" +
      '<span class="tsc' + (sc == null || (g.status === "final" && sc < other) ? " dim" : "") + (FLASH[x.game] && Date.now() - FLASH[x.game] < 4000 ? " flash" : "") + '">' + (sc == null ? "" : sc) + (h1 != null ? "<small>1H " + h1 + "</small>" : "") + "</span></div>";
  }
  function teaserRows(x, gr) {
    return (gr.legs || teaserLegs(x)).map(function (l) {
      var g = l.g, opp = l.game ? (l.side === "home" ? l.game.away : l.game.home) : "";
      var sc = g && (g.status === "final" || g.status === "live") ? (l.side === "home" ? g.home + "–" + g.away : g.away + "–" + g.home) : "";
      return '<div class="leg team picked">' + badge(l.team, null, "") +
        '<span class="tname">' + esc(pretty(l.text)) + "<small>" + (l.side === "home" ? "vs " : "at ") + esc(opp) + (l.r ? " · " + (l.r === "W" ? "covered" : l.r === "L" ? "missed" : "push") : "") + "</small></span>" +
        '<span class="tsc' + (l.r === "L" ? " dim" : "") + '" style="font-size:19px">' + esc(sc) + "</span></div>";
    }).join("");
  }
  function freshCls(x, gr) {
    if (!settled(gr.r)) return "";
    var k = String(x.id || x.game + x.pick), f = seenReady && !SEEN[k]; SEEN[k] = 1; return f ? " fresh" : "";
  }
  function resultChip(x, gr, paper) {
    var fr = freshCls(x, gr);
    if (fr) return resultChip0(x, gr, paper).replace('class="res ', 'class="res' + fr + " ");
    return resultChip0(x, gr, paper);
  }
  function resultChip0(x, gr, paper) {
    if (gr.r === "W") return '<span class="res ' + (paper ? "paperW" : "W") + '">' + (paper ? "Hit" : "Won " + signed(gr.units) + "u") + "</span>";
    if (gr.r === "L") return '<span class="res ' + (paper ? "paperL" : "L") + '">' + (paper ? "Miss" : "Lost " + signed(gr.units) + "u") + "</span>";
    if (gr.r === "P") return '<span class="res P">Push</span>';
    if (gr.r === "live") return '<span class="res live">' + (gr.g.period ? perLbl(gr.g.period) : "Live") + "</span>";
    if (gr.r === "wait") return '<span class="res">Pending</span>';
    return '<span class="res">' + (x.market === "Teaser" ? esc((kickText(x.kickoff) || "").replace(" · time TBA", "")) : "Open") + "</span>";
  }
  function firstKick() {                                   // the earliest bet still to start, for the hero before the first result (Nov 16 2026)
    var t = null; ((state.data || {}).bets || []).forEach(function (x) { if (x.market === "Teaser" || !rated(x).stake) return; var k = parseET(x.kickoff); if (k && !k.tba && k.utc > Date.now() && (t == null || k.utc < t)) t = k.utc; });
    if (t == null) return null; var d = new Date(t);
    return { t: d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }), d: (isCBB() || isNBA() ? "" : d.toLocaleDateString("en-US", { weekday: "short" }) + " \u00b7 ") + "nothing graded yet" };
  }
  function kickLbl(x) {                                    // "Kicks off in 18m" inside 90 minutes, the day and time otherwise
    var t = startTxt(x); if (!t) return null;
    var k = parseET(x.kickoff), g = grade(x), m = k && !k.tba ? Math.round((k.utc - Date.now()) / 60000) : null;
    if (m != null && m > 0 && m <= 90 && !settled(g.r) && g.r !== "live") return { t: (isFootball() ? "Kicks off in " : "Tips off in ") + (m >= 60 ? Math.floor(m / 60) + "h " : "") + (m % 60) + "m", soon: true };
    return { t: t };
  }
  function startTxt(x) {
    var k = parseET(x.kickoff); if (!k || x.market === "Teaser") return "";
    if (k.tba) return "Time TBA";
    var t = new Date(k.utc);
    return isCBB() || isNBA() ? t.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }) : t.toLocaleString("en-US", { weekday: "short", hour: "numeric", minute: "2-digit" });
  }
  // ---------- V2: the pick in one plain sentence ----------
  function gameNums(x) { return isCBB() ? slateOf(x.game) : state.ratings && state.ratings.games && state.ratings.games[x.game]; }
  function valueOf(x) {               // points between our number and the line, on the side we picked (null when it isn't a full-game spread or total)
    var g = gameNums(x); if (!g) return null;
    if (x.market === "Spread" && g.model_spread != null) {
      var s = sideOf(x), L = lineOf(x); if (!s || isNaN(L)) return null;
      var ours = s === "home" ? g.model_spread : -g.model_spread;
      return { kind: "spread", side: s, ours: ours, line: L, v: Math.round((L - ours) * 10) / 10 };
    }
    if (x.market === "Total" && g.model_total != null) {
      var T = lineOf(x), o = ouOf(x); if (!o || isNaN(T)) return null;
      return { kind: "total", ou: o, ours: g.model_total, line: T, v: Math.round((o === "over" ? g.model_total - T : T - g.model_total) * 10) / 10 };
    }
    return null;
  }
  function plainOf(x) {
    if (x.plain) return esc(pretty(x.plain));
    var e = valueOf(x), V = function (v) { return '<span class="v">' + u(v) + " point" + (v === 1 ? "" : "s") + " of value</span>"; };
    if (e && e.v >= .5) {
      if (e.kind === "total") return "Our model has this game at " + u(Math.round(e.ours * 10) / 10) + " points. The total is " + u(e.line) + ", so the " + (e.ou === "over" ? "Over" : "Under") + " has " + V(e.v) + ".";
      var tm = esc(shortName(e.side === "home" ? x.home : x.away) || (e.side === "home" ? x.home : x.away)), ln = (e.line > 0 ? "+" : e.line < 0 ? MIN : "") + u(Math.abs(e.line));
      var o = Math.round(Math.abs(e.ours) * 10) / 10;
      return (e.ours < -.05 ? "Our model makes " + tm + " a " + u(o) + "-point favorite." : e.ours > .05 ? "Our model has " + tm + " losing by only " + u(o) + "." : "Our model has this game as a pick’em.") +
        " At " + ln + ", that’s " + V(e.v) + ".";
    }
    var R = ratings(), lead = (x.setups || []).filter(function (s) { return (R[s.name] || {}).n; })[0], r = lead ? R[lead.name] : null;
    if (r) { var hn = r.leg ? null : honestOf(sheetSetup(lead.name));      // Nov 16 2026: the cautious estimate sits beside the backtest, not only under "Why this pick"
      return esc(lead.name) + " has gone " + r.w + "–" + r.l + " (" + pct(r.rate) + ") over " + r.n + (r.leg ? " legs" : " games") + " in our backtest" + (hn && hn < r.rate - .005 ? '<span class="hn">; we expect about ' + pct(hn) + " going forward.</span>" : "."); }
    return "";
  }
  function plainHtml(x) { var t = plainOf(x); return t ? '<p class="plain">' + t + "</p>" : ""; }

  // ---------- V2: visitors see what each setup did in the backtest (the picks themselves stay locked) ----------
  function simSetups() {
    var R = ratings(), D = state.data || {};
    return (D.setups || []).filter(function (s) { var r = R[s.name]; return r && r.n && !r.leg && !s.paper && (+s.stars || 0) > 0; })
      .map(function (s) { return { s: s, r: R[s.name], st: +s.stars }; })
      .sort(function (a, b) { return (histRate(b.s) || 0) - (histRate(a.s) || 0); });
  }
  function simOut(o, amt) {
    var r = o.r, s = o.s, win = 100 / 110, prof = (r.w * win - r.l) * amt, roi = (r.w * win - r.l) / r.n;
    function dol(v) { return (v >= 0 ? "+" : MIN) + "$" + Math.round(Math.abs(v)).toLocaleString("en-US"); }
    var ex = s.exam ? parseRecord(s.exam) : null, exHtml = "";
    if (ex) { var en = ex.w + ex.l, ep = (ex.w * win - ex.l) * amt;
      exHtml = '<div class="vs-row"><span>Held-out seasons ' + esc(s.exam_years || "") + " (never used to build the model):</span><b>" + ex.w + "–" + ex.l + "</b><span>" + pct(ex.w / en) + "</span><b>" + dol(ep) + "</b></div>"; }
    var small = r.n < 150 ? '<div class="smallw"><b>Small sample: only ' + r.n + (r.leg ? " legs" : " games") + "</b><span>A record this short can be luck. " +
      (honestOf(s) ? "Our honest estimate for this setup is " + pct(honestOf(s)) + "." : "The lowest win rate it supports (90% confidence) is " + pct(r.lo) + ".") + "</span></div>" : "";
    return '<div class="vs-num"><div><i>Bets</i><b>' + r.n.toLocaleString("en-US") + "</b></div><div><i>Record</i><b>" + r.w + "–" + r.l + "</b></div><div><i>Win rate</i><b>" + pct(r.rate) + '</b></div><div><i>Profit</i><b class="' + (prof >= 0 ? "up" : "down") + '">' + dol(prof) + "</b></div></div>" +
      exHtml + small + '<p class="note">' + (honestOf(s) && r.n >= 150 ? "Our honest estimate going forward is " + pct(honestOf(s)) + ", lower than the backtest. " : "") +
      "Return per bet: " + signed(roi * 100, 1) + "% at −11" + "0. Every bet at the same size; past results don’t promise future ones.</p>";
  }
  function visitorSim() {
    var L = simSetups(); if (!L.length) return "";
    var i = Math.min(state.vsI || 0, L.length - 1), amt = state.vsAmt || 100;
    return '<section class="vsim" aria-labelledby="vsh"><h2 id="vsh">What our setups did</h2><p class="note">Pick a setup and a bet size to see what betting every one of its backtested picks would have made. The picks themselves are for members.</p>' +
      '<div class="vs-ctl"><label>Setup<select id="vsSet">' + L.map(function (o, j) { return "<option value=\"" + j + '"' + (j === i ? " selected" : "") + ">" + esc(o.s.name) + " · " + "★".repeat(o.st) + "</option>"; }).join("") +
      '</select></label><label>Per bet ($)<input id="vsAmt" type="number" inputmode="decimal" min="1" step="5" value="' + amt + '"></label></div><div id="vsOut">' + simOut(L[i], amt) + "</div></section>";
  }
  function bindSim(el) {
    var sel = el.querySelector("#vsSet"), inp = el.querySelector("#vsAmt"), out = el.querySelector("#vsOut"); if (!sel) return;
    function go() { var L = simSetups(); state.vsI = +sel.value; var a = parseFloat(inp.value); state.vsAmt = a > 0 ? a : 100; out.innerHTML = simOut(L[state.vsI], state.vsAmt); }
    sel.addEventListener("change", go); inp.addEventListener("input", go);
  }
  // ---------- the sheet's own numbers for a setup (honest rate = "win"; historical win rate = "rate", or the record's %)
  function sheetSetup(name) { var hit = null; ((state.data && state.data.setups) || []).forEach(function (s) { if (!hit && s.name === name) hit = s; }); return hit; }
  function pctNum(v) { if (v == null || v === "") return null; if (typeof v === "number") return v > 1 ? v / 100 : v; var m = /(\d+(?:\.\d+)?)\s*%/.exec(String(v)); return m ? +m[1] / 100 : null; }
  function honestOf(s) { return s ? (s.honest != null ? +s.honest : pctNum(s.win)) : null; }
  function histRate(s) {
    if (!s) return null; if (s.rate != null) return +s.rate;
    var r = parseRecord(s.record); if (!r || !(r.w + r.l)) return null; var p = r.w / (r.w + r.l);
    if (/teaser/i.test(s.name) || /per leg/i.test(s.record || "")) p = p * p * (1 + 100 / 120) / (1 + 100 / 110);
    return p;
  }
  // Dec 22 2026 (owner: "show how the line and ML moved on every pick and game"): open -> now, spread + moneyline, each team.
  // mv = {sp: [[away open, away now], [home open, home now]], ml: [[..], [..]], at: [first seen, latest], src}. The team the
  // market moved toward is green (its number got worse for bettors = money came in on it). side: our pick's "away"/"home".
  // Dec 23 2026 (owner: "I need the model to reflect who is playing and who is not"): who's out for each team and how
  // much it moved our number (college football, avail.py: portal entrants, opt-outs, injuries, each player's value
  // against his replacement from this season's play-by-play).
  function availBox(x) {
    var a = x && x.avail; if (!a || !(a.home || a.away)) return "";
    var hn = shortName(x.home) || x.home, an = shortName(x.away) || x.away, bits = [];
    var m = +a.margin || 0, t = +a.total || 0;
    if (Math.abs(m) >= 0.25) bits.push("spread " + u(Math.abs(m)) + " toward " + (m > 0 ? hn : an));
    if (Math.abs(t) >= 0.25) bits.push("total " + (t > 0 ? "+" : MIN) + u(Math.abs(t)));
    function row(nm, txt) { return txt ? '<div class="avl-r"><b>' + esc(nm) + "</b><span>" + esc(txt) + "</span></div>" : ""; }
    return '<div class="avl"><div class="avl-h">Who\u2019s out <small>' + (bits.length ? "our number moved: " + esc(bits.join(", ")) : "no change to our number") + "</small></div>" +
      row(an, a.away) + row(hn, a.home) + '<div class="avl-f">Each player\u2019s points are what he\u2019s worth over his replacement, times the chance he misses, minus games he already missed. Portal players may still play.</div></div>';
  }
  function moveTo(mv) {
    if (!mv.sp && !mv.ml && mv.pin) mv = mv.pin;
    var s = mv.sp, m = mv.ml;
    if (s && s[1][0] != null && s[1][1] != null && Math.abs(s[1][1] - s[1][0]) >= .5) return s[1][1] < s[1][0] ? 1 : 0;
    function q(p) { return p == null ? null : p > 0 ? 100 / (p + 100) : -p / (-p + 100); }
    if (m && m[1][0] != null && m[1][1] != null) { var d = q(m[1][1]) - q(m[1][0]); if (Math.abs(d) >= .01) return d > 0 ? 1 : 0; }
    return -1;
  }
  // Dec 22 2026 (owner: "I want the open to be open regardless of when we ran the model"): the box reads the sportsbook's own
  // opening line and its line now from ESPN's scoreboard (spread + moneyline, both teams), the same feed as our live scores.
  // Our saved US-book lines are only the fallback, when ESPN has no opener for a game.
  function espnMv(c, flip) {
    var o = (c && c.odds || [])[0]; if (!o) return null;
    function num(v) { if (v == null) return null; var t = String(v).replace("\u2212", "-").trim(); if (/^(pk|pick)/i.test(t)) return 0; if (/^even/i.test(t)) return 100; var m = /[-+]?\d+(?:\.\d+)?/.exec(t); return m ? +m[0] : null; }
    function spv(x) { var v = x ? num(x.line) : null; return v != null && Math.abs(v) < 70 && Math.abs(v * 2 - Math.round(v * 2)) < 1e-6 ? v : null; }
    function mlv(x) { var v = x ? num(x.odds) : null; return v != null && Math.abs(v) >= 100 ? v : null; }
    function two(g, f) {
      if (!g) return null;
      var r = ["away", "home"].map(function (t) { var y = g[t] || {}; return [f(y.open), f(y.close || y.current)]; });
      if (r[0][0] == null && r[1][0] == null) return null;
      return flip ? [r[1], r[0]] : r;
    }
    var sp = two(o.pointSpread, spv), ml = two(o.moneyline, mlv), tot = null;
    try { var ov = (o.total || {}).over || {}, t0 = num((ov.open || {}).line), t1 = num((ov.close || ov.current || {}).line);
      if (t0 != null && t0 > 20) tot = [t0, t1 != null && t1 > 20 ? t1 : t0]; } catch (e) { tot = null; }
    if (!sp && !ml) return null;
    var by = (o.provider && o.provider.name) || "the book";
    return { sp: sp, ml: ml, tot: tot, at: null, book: by, espn: 1 };
  }
  var EMV = {}, emvT = null;
  function emvDay(o) {
    var k = o && o.kickoff ? parseET(o.kickoff) : null;
    if (k && !k.tba && k.utc) return etYmd(new Date(k.utc).toISOString());
    var d = state.data && state.data.date; return d ? String(d).replace(/-/g, "") : null;
  }
  // Dec 22 2026 (owner: "when the line changes from Pinnacle I need it reflected on our website as it happens"): the live
  // Pinnacle watch (Supabase function pin-watch: hourly 8 AM-8 PM PT + 45/30/15/5 min before our tips) saves Pinnacle's line
  // to pin_lines (members only). The page reads it, refreshes every 5 minutes, and puts the newest line in the Pinnacle row.
  var PINL = {}, pinT = null;
  function etFmt(t) { try { return new Date(t).toLocaleString("en-US", { timeZone: "America/New_York", weekday: "short", hour: "numeric", minute: "2-digit" }).replace(",", ""); } catch (e) { return ""; } }
  function pinLoad(sp, day, force) {
    var key = sp + day, cur = PINL[key];
    if (!SB || !(sp === "cbb" || sp === "nba") || (cur && !force && (cur.loading || Date.now() - cur.at < 290000))) return;
    var y = +day.slice(0, 4), m = +day.slice(4, 6) - 1, d = +day.slice(6, 8);
    var from = new Date(Date.UTC(y, m, d, 4)).toISOString(), to = new Date(Date.UTC(y, m, d + 1, 12)).toISOString();
    PINL[key] = { loading: true, at: Date.now(), by: cur ? cur.by : {}, checked: cur ? cur.checked : null, n: cur ? cur.n : 0 };
    Promise.all([
      SB.from("pin_lines").select("event_id,commence,home,away,snap,spread_home,ml_home,ml_away").eq("sport", sp).gte("commence", from).lt("commence", to).order("snap", { ascending: true }).limit(5000),
      SB.from("pin_status").select("checked_at").eq("sport", sp).maybeSingle()
    ]).then(function (r) {
      var rows = (r[0] && r[0].data) || [], by = {};
      rows.forEach(function (x) { (by[x.event_id] = by[x.event_id] || []).push(x); });
      var was = cur ? cur.n : -1;
      PINL[key] = { loading: false, at: Date.now(), by: by, n: rows.length, checked: r[1] && r[1].data ? r[1].data.checked_at : null };
      if (rows.length !== was) { clearTimeout(pinT); pinT = setTimeout(function () { try { render(); } catch (e) {} }, 60); }
    }, function () { PINL[key] = { loading: false, at: Date.now(), by: {}, n: 0 }; });
  }
  setInterval(function () {                                       // keep it live while the page is open
    if (document.hidden) return;
    Object.keys(PINL).forEach(function (k) { pinLoad(k.slice(0, 3), k.slice(3), true); });
  }, 300000);
  function nameScore(a, b) {
    function toks(x) { return String(x || "").toLowerCase().replace(/\bst\b\.?/g, "state").replace(/[^a-z0-9 ]/g, " ").split(/\s+/).filter(function (w) { return w.length > 1; }); }
    var A = toks(a), B = toks(b); return A.filter(function (w) { return B.indexOf(w) >= 0; }).length;
  }
  function withLivePin(o, m, home, away) {
    var oid = m && m.oid || (o && o.mv && o.mv.oid), sp = sportKey(), day = emvDay(o);
    if (!oid || !day || !SB) return m;
    pinLoad(sp, day, false);
    var P = PINL[sp + day], rows = P && P.by && P.by[oid];
    if (!rows || !rows.length) return m;
    var f = rows[rows.length - 1], h = (o && o.home) || home, a = (o && o.away) || away;
    var flip = nameScore(f.home, a) > nameScore(f.home, h);     // the Odds API lists some neutral-site games the other way round
    function sp2(x) { var v = x.spread_home == null ? null : +x.spread_home; return v == null ? [null, null] : flip ? [v, -v] : [-v, v]; }
    function ml2(x) { return flip ? [x.ml_home, x.ml_away] : [x.ml_away, x.ml_home]; }
    var base = m.pin && (m.pin.sp || m.pin.ml) ? m.pin : null, first = rows[0];
    if (base && base.t0 && +new Date(first.snap) < +new Date(base.t0)) base = null;   // the live watch saw Pinnacle first
    var o0 = base ? { sp: base.sp ? [base.sp[0][0], base.sp[1][0]] : sp2(first), ml: base.ml ? [base.ml[0][0], base.ml[1][0]] : ml2(first), at: (base.at || [])[0] } :
      { sp: sp2(first), ml: ml2(first), at: etFmt(first.snap) };
    var n = { sp: sp2(f), ml: ml2(f) }, started = Date.now() > +new Date(f.commence);
    var pin = { sp: [[o0.sp[0], n.sp[0]], [o0.sp[1], n.sp[1]]], ml: [[o0.ml[0], n.ml[0]], [o0.ml[1], n.ml[1]]], at: [o0.at, etFmt(f.snap)], closed: started, live: 1, checked: P.checked, tot: m.pin && m.pin.tot ? m.pin.tot : null };
    if (pin.sp[0][0] == null && pin.sp[0][1] == null) pin.sp = null;
    if (pin.ml[0][0] == null && pin.ml[0][1] == null) pin.ml = null;
    var out = {}; for (var k in m) out[k] = m[k]; out.pin = pin;
    return out;
  }
  function mvFor(o, home, away) {
    var r = mvFor0(o, home, away);
    return r ? withLivePin(o, r, home, away) : r;
  }
  function mvFor0(o, home, away) {
    if (!o) return null;
    var sp = sportKey(), day = emvDay(o), h = o.home || home, a = o.away || away;
    if (!day || !h || !a) return o.mv;
    var key = sp + day, j = EMV[key];
    if (j === undefined) {
      EMV[key] = "loading";
      sbDay(sp, day).then(function (r) { EMV[key] = r || null; if (r) { clearTimeout(emvT); emvT = setTimeout(function () { try { render(); } catch (e) {} }, 60); } }, function () { EMV[key] = null; });
      return o.mv;
    }
    if (!j || j === "loading") return o.mv;
    var e = null; try { e = evFor(j, { sport: sp, home: h, away: a }); } catch (er) { e = null; }
    var m = e && e.c ? espnMv(e.c, e.flip) : null;
    if (m && o.mv && o.mv.pin) m.pin = o.mv.pin;          // Pinnacle (from our pulls) stays on top
    return m || o.mv;
  }
  function moveBox(mv, awayName, homeName, side) {
    if (!mv) return "";
    var names = [awayName, homeName], pin = mv.pin && (mv.pin.sp || mv.pin.ml) ? mv.pin : null, main = mv.sp || mv.ml ? mv : null;
    if (!pin && !main) return "";
    function sp(v) { return v == null ? "\u2014" : Math.abs(v) < .05 ? "PK" : (v > 0 ? "+" : MIN) + u(Math.abs(v)); }
    function pair(a, f, i) {
      if (!a || a[i][0] == null) return '<span class="mvb-c">\u2014</span>';
      var o = a[i][0], n = a[i][1], same = n == null || f(o) === f(n);
      return '<span class="mvb-c">' + (same ? "" : '<span class="mvb-o">' + esc(f(o)) + '</span><span class="mvb-a" aria-label="to">\u2192</span>') + '<b>' + esc(f(same ? o : n)) + "</b></span>";
    }
    function wiggle(m) { return [m.sp, m.ml].some(function (a) { return a && a.some(function (r) { return r[0] != null && r[1] != null && r[0] !== r[1]; }); }); }
    // one block: a header (whose line, open -> now/close), both teams, then which way it went and when
    var ou = side === "over" || side === "under";
    function block(m, head, sub, firstLbl) {
      var to = moveTo(m), at = m.at || [], cap, cls;
      if (to < 0) cap = wiggle(m) ? "Barely moved since the open" : "No move since the open";
      else cap = "Moved toward " + names[to] + (side === "away" || side === "home" ? ((side === "home") === (to === 1) ? " (the team we picked)" : " (the other team)") : "");
      cls = to < 0 ? "" : (side === "away" || side === "home") && ((side === "home") === (to === 1)) ? "up" : (side === "away" || side === "home") ? "down" : "";
      var T = m.tot && m.tot[0] != null ? m.tot : null;
      if (ou) {                                   // an over/under pick: what the TOTAL did is the story
        if (!T) { cap = "Total: no open \u2192 now from this source"; cls = ""; }
        else {
          var d = (T[1] != null ? T[1] : T[0]) - T[0];
          if (Math.abs(d) < .01) { cap = "The total hasn\u2019t moved since the open"; cls = ""; }
          else { var ours = (d < 0) === (side === "under");
            cap = "Total moved " + (d < 0 ? "down " : "up ") + u(Math.abs(d)) + " (toward the " + (d < 0 ? "Under" : "Over") + (ours ? ", our side)" : ", the other side)"); cls = ours ? "up" : "down"; }
        }
      }
      var rows = [0, 1].map(function (i) { return '<div class="mvb-r' + (!ou && to === i ? " to" : "") + '"><span class="mvb-t">' + esc(names[i] || "") + "</span>" + pair(m.sp, sp, i) + pair(m.ml, price, i) + "</div>"; }).join("");
      if (T) rows += '<div class="mvb-r mvb-tr' + (ou ? " to" : "") + '"><span class="mvb-t">Total</span>' + pair([[T[0], T[1]]], function (v) { return u(v); }, 0) + '<span class="mvb-c"></span></div>';
      return '<div class="mvb-r mvb-h"><span><b class="mvb-k">' + esc(head) + "</b> " + esc(sub) + '</span><span class="mvb-c">Spread</span><span class="mvb-c">Moneyline</span></div>' + rows +
        '<div class="mvb-f"><b class="' + cls + '">' + esc(cap) + "</b>" + (firstLbl ? "<small>" + esc(firstLbl) + "</small>" : "") + "</div>";
    }
    var out = "";
    if (pin) {
      var pa = pin.at || [];
      var ago = pin.checked ? Math.max(0, Math.round((Date.now() - +new Date(pin.checked)) / 60000)) : null;
      out += block(pin, "Pinnacle", pin.closed ? "open \u2192 close" : "open \u2192 now",
        "The sharp book \u00b7 " + (pa[0] ? "open " + pa[0] + " (first Pinnacle line we have)" : "") +
        (pin.closed ? " \u00b7 close " + (pin.live && pa[1] ? pa[1] + " (last check before tip)" : "at tip") : pa[1] && pa[1] !== pa[0] ? " \u00b7 " + (pin.live ? "last move " : "now ") + pa[1] : "") +
        (pin.live && !pin.closed && ago != null ? " \u00b7 checked " + (ago < 1 ? "just now" : ago < 60 ? ago + " min ago" : Math.round(ago / 60) + " h ago") : ""));
    }
    if (main) {
      var at = main.at || [], book = main.espn ? bookNm(main.book || "DraftKings") : "US books";
      var lbl = (pin ? "Where you\u2019d bet \u00b7 " : "") + (main.espn ? "Open = " + book + (/s$/i.test(book) ? "\u2019" : "\u2019s") + " opening line \u00b7 now = its line now" :
        (at[0] && at[1] && at[0] !== at[1] ? "Open " + at[0] + " \u00b7 now " + at[1] : at[1] ? "As of " + at[1] : "") + " \u00b7 middle of the US books");
      out += (pin ? '<div class="mvb-sep"></div>' : "") + block(main, main.espn ? book : "US books", "open \u2192 now", lbl);
    }
    return '<div class="mvb">' + out + "</div>";
  }
  // Dec 22 2026 (owner: "we want the best model that exists"): the price check on every pick. What the bet needs to win at its
  // price (break-even), what we say, the edge and the expected profit per $100. College basketball sends a game-specific model
  // chance (x.odds, calibrated in the Dec 22 audit); everywhere else it's the setup's honest win rate (backtest, shrunk).
  function priceCheck(x, paper) {
    if (x.market === "Teaser" || x.market === "Prop" || x.price == null || isNaN(+x.price)) return "";
    var gr = grade(x); if (settled(gr.r)) return "";
    var px = +x.price, need = px > 0 ? 100 / (px + 100) : -px / (-px + 100), pay = px > 0 ? px / 100 : 100 / -px;
    var o = x.odds, p = null, basis = "";
    if (o && o.p != null) { p = +o.p; basis = "Our model\u2019s chance at this number (checked against 2016\u20132027 results)"; }
    else { var lead = (x.setups[0] || {}).name, h = honestOf(sheetSetup(lead)); if (h != null && h > 0 && h < 1) { p = h; basis = "The setup\u2019s honest win rate (backtest, shrunk toward break-even)"; } }
    if (p == null) return "";
    var ev = 100 * (p * pay - (1 - p)), edge = 100 * (p - need);
    var alt = "";
    if (o && o.ml && o.ml.price != null) {
      var dog = x.line != null && +x.line > 0;
      alt = "<small>Moneyline " + esc(price(o.ml.price)) + ": needs " + pct(o.ml.need) + ", we say " + pct(o.ml.p) + ", " + (o.ml.ev >= 0 ? "+$" : "\u2212$") + Math.abs(o.ml.ev).toFixed(2) + " per $100" +
        (dog ? ". On small dogs the moneyline has done a little better than the spread (2021\u201326: +24% vs +21% return on our picks)." : ".") + "</small>";
    }
    return '<div class="pcx' + (ev < 0 ? " neg" : "") + '"><div class="pcx-r"><span><i>Needs</i><b>' + pct(need) + "</b></span><span><i>We say</i><b class=\"" + (p > need ? "up" : "down") + "\">" + pct(p) + "</b></span>" +
      "<span><i>Edge</i><b>" + (edge >= 0 ? "+" : MIN) + Math.abs(edge).toFixed(1) + "%</b></span><span><i>Per $100</i><b class=\"" + (ev >= 0 ? "up" : "down") + "\">" + (ev >= 0 ? "+$" : MIN + "$") + Math.abs(ev).toFixed(2) + "</b></span></div>" +
      "<small>" + esc(basis) + (ev < 0 ? ". At this price the bet no longer pays: don\u2019t chase it." : ".") + "</small>" + alt + "</div>";
  }
  // ===== Dec 22 2026: the NEW LOOK ("v3"), opt-in beside the classic site. Same data, same features, new layout. =====
  // Off by default. ?look=new / ?look=classic or Settings > Look switch it; the choice is remembered on this device.
  var LOOK3 = (function () {
    var m = /[?&]look=(new|classic)\b/.exec(location.search || "");
    if (m) { try { localStorage.setItem("gte.look", m[1]); } catch (e) {} }
    var v = m ? m[1] : (function () { try { return localStorage.getItem("gte.look"); } catch (e) { return null; } })();
    return v !== "classic";          // Dec 22 2026: the new look is the default; classic is a choice in Settings
  })();
  document.documentElement.classList.toggle("v3", LOOK3);
  state.t3compact = storeGet("gte.t3compact") === "1";
  function setLook(v) { try { localStorage.setItem("gte.look", v); } catch (e) {} location.replace(location.pathname + location.hash); }
  function teamHex(name) {
    var t = teamInfo(name), c = t && t.c ? "#" + String(t.c).replace("#", "") : null, c2 = t && t.c2 ? "#" + String(t.c2).replace("#", "") : null;
    if (!c || lumOf(c.slice(1)) == null) return null;
    if (!c2 || lumOf(c2.slice(1)) == null || Math.abs(lumOf(c2.slice(1)) - lumOf(c.slice(1))) < .08) c2 = lumOf(c.slice(1)) > .35 ? "#13110f" : "#ffffff";
    return { c: c, c2: c2, light: lumOf(c.slice(1)) > .45 };
  }
  function ticket(x) {
    var rt = rated(x), gr = grade(x), paper = !rt.stake, conflict = state.mode === "sheet" ? conflictOf(x) : null;
    var tot = x.market.indexOf("Total") >= 0 && x.market !== "Team Total", picked = tot ? null : sideOf(x);
    var team = picked ? x[picked] : null, th = team && x.market !== "Teaser" ? teamHex(team) : null;
    var ab = team ? abbr(team) : x.market === "Teaser" ? "TSR" : (/^under/i.test(x.pick) ? "UNDER" : "OVER");
    var pickTxt = pretty(x.pick.replace(/^1H\s+/, "")), short = team ? pickTxt.replace(team, ab) : pickTxt;
    var mk = x.market.indexOf("1H") === 0 ? "1H " + x.market.replace(/^1H\s*/, "") : x.market;
    var kl = kickLbl(x), lead = (x.setups[0] || {}).name || "";
    var st = '--tc:' + (th ? th.c : "var(--card-2)") + ";--t2:" + (th ? th.c2 : "var(--accent)") + (th && th.light ? ";--tink:#13110f" : "");
    var why = x.setups.map(function (s) {
      var r = ratings()[s.name] || {};
      return '<div class="su"><div class="nm">' + esc(s.name) + " " + starsHtml(state.mode === "sheet" ? s.stars : (r.stars || 0)) + "</div>" + (s.why ? "<p>" + esc(s.why) + "</p>" : "") +
        (r.n ? '<div class="fl">Backtest ' + r.w + "–" + r.l + " (" + pct(r.rate) + ") over " + r.n + (r.leg ? " legs" : " games") + (honestOf(sheetSetup(s.name)) ? " · honest rate " + pct(honestOf(sheetSetup(s.name))) : "") + "</div>" : s.backtest ? '<div class="fl">Backtest ' + esc(s.backtest) + "</div>" : "") +
        (s.note ? '<div class="fl">' + esc(s.note) + "</div>" : "") + "</div>";
    }).join("");
    var splits = (function () { var ps = pickSide(x), S = x.away && x.home ? splitsOf(x.away, x.home) : null; var c = ps && S ? splitChip(S, ps.mkt, ps.side) + holdChip(S, mvFor(x), ps.mkt, shortName(x.away) || x.away, shortName(x.home) || x.home) : ""; return c ? '<div class="spl-pick">' + c + "<small>" + esc(splitBooks(S).map(function (y) { return (BOOK[y[0]] || { n: y[0] }).n; }).join(" + ") + " splits" + (S.taken ? " · " + S.taken : "")) + "</small></div>" : ""; })();
    var alerts = (rt.low ? '<div class="alert"><b>⚠ Low sample · Low trust</b><span>' + rt.n + " backtested games · capped at " + u(LOW_STAKE) + "u</span></div>" : "") +
      (conflict ? '<div class="alert warn"><b>⇄ Opposite side also listed</b><span>' + esc(pretty(conflict.pick)) + " · bet one side only</span></div>" : "") +
      (rt.benched === "lost" ? '<div class="alert warn"><b>⇄ Benched: other side is stronger</b><span>Playing ' + esc(pretty(rt.vs.pick)) + "</span></div>" : "") +
      (rt.benched === "tie" ? '<div class="alert warn"><b>⇄ Too close to call: passing both sides</b><span>' + esc(pretty(rt.vs.pick)) + " is on the other side</span></div>" : "") +
      (rt.beat ? '<div class="alert warn" style="opacity:.85"><b>⇄ Chosen over the other side</b><span>' + esc(pretty(rt.beat.pick)) + " is benched</span></div>" : "");
    var sig = x.signal && x.signal.read ? '<div class="t3-sig ' + esc(x.signal.read) + '"><i></i>' + esc(x.signal.label) + (x.signal.reason ? " · " + esc(x.signal.reason) : "") + "</div>" : "";
    var sigRows = x.signal && (x.signal.rows || []).length ? '<details class="t3-more"><summary>Signal check: every data point</summary><dl class="sig-rows">' + x.signal.rows.map(function (r) { return "<div><dt>" + esc(r[0]) + "</dt><dd>" + esc(pretty(r[1])) + "</dd></div>"; }).join("") + "</dl></details>" : "";
    var mv = x.market === "Teaser" ? "" : moveBox(mvFor(x), shortName(x.away) || x.away, shortName(x.home) || x.home, tot ? (x.market === "Team Total" ? null : /^under/i.test(x.pick) ? "under" : /^over/i.test(x.pick) ? "over" : null) : picked);
    var pinb = x.signal ? pinLine(x) : sharpLine(x) + pinLine(x);
    var gt = goodTo(x, paper);
    return '<article class="mc t3' + (paper ? " watch" : "") + '" style="' + st + '">' +
      '<div class="t3-band"><div class="t3-wm" aria-hidden="true">' + esc(ab) + "</div>" +
        (function () { var ti = team && x.market !== "Teaser" ? teamInfo(team) : null; return ti && ti.l ? '<img class="t3-lg" src="' + esc(ti.l) + '" alt="" aria-hidden="true" loading="lazy" decoding="async" onload="this.parentNode.classList.add(\'haslg\')" onerror="this.remove()">' : ""; })() +
        '<div class="t3-hd"><span>' + esc([kl ? kl.t : "", mk, price(x.price)].filter(Boolean).join(" · ")) + '</span><span>' + esc(lead) + " " + starsHtml(rt.stars) + "</span></div>" +
        '<h3 class="t3-pk">' + esc(short) + "</h3>" +
        '<div class="t3-sub"><span>' + (x.market === "Teaser" ? "2-team teaser" : esc((shortName(x.away) || x.away || "") + (isNeutral(x) ? " vs " : " @ ") + (shortName(x.home) || x.home || ""))) + "</span>" + gt +
        '<span class="t3-stk">' + (paper ? "0u <small>watch only</small>" : u(rt.stake) + "u <small>" + money(rt.stake * unitDollars()) + "</small>") + "</span>" + (settled(gr.r) || gr.r === "live" ? resultChip(x, gr, paper) : "") + "</div>" + sig + "</div>" +
      '<div class="t3-body">' + alerts + '<div class="t3-cols"><div class="t3-ca">' +
        '<div class="t3-sec"><div class="teams">' + (x.market === "Teaser" ? teaserRows(x, gr) : teamRow(x.away, "away", x, gr, picked) + teamRow(x.home, "home", x, gr, picked)) + "</div>" + modelStrip(x) + "</div>" +
        (function () { var pc = priceCheck(x, paper); return pc ? '<div class="t3-sec"><h4>Price check</h4>' + pc + "</div>" : ""; })() +
        (mv || pinb ? '<div class="t3-sec"><h4>Line movement</h4>' + mv + pinb + "</div>" : "") + '</div><div class="t3-cb">' +
        '<div class="t3-sec"><h4>Why this pick</h4>' + plainHtml(x) + anglesLine(x) + splits + histLine(x) + numberBox(x, paper, true) + (x.qb ? '<div class="flag">QB check: ' + esc(x.qb) + "</div>" : "") + availBox(x) + "</div>" +
        (trackHtml(x) ? '<div class="t3-sec">' + trackHtml(x) + "</div>" : "") +
        (sigRows ? '<div class="t3-sec">' + sigRows + "</div>" : "") +
        '<div class="t3-sec"><details class="t3-more"><summary>The setup' + (x.setups.length > 1 ? "s" : "") + " and record</summary>" + fbPreview(x) + why + (isFootball() ? historyHtml(historyFor(x.away, x.home)) : "") + (x.edge && !x.plain ? '<div class="edge">' + esc(pretty(x.edge)) + "</div>" : "") + "</details></div>" +
        '</div></div><div class="mc-foot t3-foot">' + trackBtn(sportKey() + ":" + x.id) + (x.market !== "Teaser" && x.away && x.home && !isNBA() ? '<button type="button" class="sharebtn" data-mu-a="' + esc(x.away) + '" data-mu-h="' + esc(x.home) + '" data-mu-k="' + esc(x.game || "") + '" data-mu-t="' + esc(x.kickoff || "") + '" data-mu-n="' + (x.neutral ? 1 : 0) + '">Matchup</button>' : "") + '<button type="button" class="sharebtn" data-share="' + esc(x.id || "") + '" aria-label="Share this pick as an image">' + SHARE_ICO + "Share</button></div>" +
        (function () { var fb = freeBtn(x, rt); return fb ? '<div class="mc-adm"><span>Owner only</span>' + fb + "</div>" : ""; })() +
      "</div></article>";
  }
  // compact row for big nights: everything on one line, tap to open the full ticket
  function ticketRow(x) {
    var rt = rated(x), gr = grade(x), paper = !rt.stake, tot = x.market.indexOf("Total") >= 0 && x.market !== "Team Total", picked = tot ? null : sideOf(x);
    var th = picked ? teamHex(x[picked]) : null, o = x.odds, px = +x.price, need = isNaN(px) ? null : px > 0 ? 100 / (px + 100) : -px / (-px + 100);
    var p = o && o.p != null ? +o.p : (function () { var h = honestOf(sheetSetup((x.setups[0] || {}).name)); return h > 0 && h < 1 ? h : null; })();
    var xmv = x.market === "Teaser" ? null : mvFor(x), to = xmv ? moveTo(xmv.pin && (xmv.pin.sp || xmv.pin.ml) ? xmv.pin : xmv) : -1, ours = to < 0 || !picked ? null : (picked === "home") === (to === 1);
    return '<button type="button" class="t3-row" data-open="' + esc(x.id) + '" style="--tc:' + (th ? th.c : "var(--card-2)") + '"><i></i><span class="r1"><b>' + esc(picked ? pretty(x.pick.replace(/^1H\s+/, "")).replace(x[picked], abbr(x[picked])) : pretty(x.pick)) + "</b><small>" + esc([kickLbl(x) ? kickLbl(x).t : "", price(x.price)].filter(Boolean).join(" · ")) + "</small></span>" +
      '<span class="r0">' + esc(x.market === "Teaser" ? "2-team teaser" : (shortName(x.away) || x.away || "") + (isNeutral(x) ? " vs " : " @ ") + (shortName(x.home) || x.home || "")) + "<small>" + esc([(x.setups[0] || {}).name, x.market].filter(Boolean).join(" · ")) + "</small></span>" +
      '<span class="r2">' + (p != null && need != null ? '<b class="' + (p > need ? "up" : "down") + '">' + pct(p) + "</b><small>needs " + pct(need) + "</small>" : "") + "</span>" +
      '<span class="r3">' + (ours == null ? '<small>no move</small>' : '<b class="' + (ours ? "up" : "down") + '">' + (ours ? "▲ our way" : "▼ against") + "</b>") + "</span>" +
      '<span class="r4"><b>' + (paper ? "0u" : u(rt.stake) + "u") + "</b>" + (settled(gr.r) || gr.r === "live" ? resultChip(x, gr, paper) : "") + "</span></button>";
  }
  function card(x) {
    if (LOOK3 && !state.t3open) return state.t3compact && !(state.t3show || {})[x.id] ? ticketRow(x) : ticket(x);
    var rt = rated(x), gr = grade(x), R = ratings(), paper = !rt.stake, conflict = state.mode === "sheet" ? conflictOf(x) : null;
    var mk = x.market.indexOf("1H") === 0 ? "<b>1H</b> " + esc(x.market.replace(/^1H\s*/, "")) : esc(x.market);
    var picked = x.market.indexOf("Total") >= 0 && x.market !== "Team Total" ? null : sideOf(x);
    var pickTxt = pretty(x.pick.replace(/^1H\s+/, ""));
    var why = x.setups.map(function (s) {
      var r = R[s.name] || {};
      return '<div class="su"><div class="nm">' + esc(s.name) + " " + starsHtml(state.mode === "sheet" ? s.stars : (r.stars || 0)) +
        (r.low && state.mode !== "sheet" ? '<span class="badge red">Low sample · ' + r.n + " games</span>" : "") +
        (!r.stars && state.mode !== "sheet" ? '<span class="badge muted">Watch only</span>' : "") + "</div>" +
        (s.why ? "<p>" + esc(s.why) + "</p>" : "") +
        (r.n ? '<div class="fl">Backtest ' + r.w + "–" + r.l + " (" + pct(r.rate) + (r.leg ? " per leg" : "") + ") over " + r.n + (r.leg ? " legs" : " games") + (honestOf(sheetSetup(s.name)) ? " · honest rate " + pct(honestOf(sheetSetup(s.name))) + (r.leg ? " as a −110 bet" : "") : "") + "</div>" : "") +
        (s.note ? '<div class="fl">' + esc(s.note) + "</div>" : "") + "</div>";
    }).join("");
    var lead = (x.setups[0] || {}).name || "";
    var foot = starsHtml(rt.stars) + '<span class="fs">' + esc(lead) + (x.setups.length > 1 ? " +" + (x.setups.length - 1) : "") + (gr.half && settled(gr.r) ? " · 1H " + gr.A + "–" + gr.H : "") + (x.market === "Teaser" ? " · 2-team teaser" : "") + "</span>";
    var tcs = picked && x.market !== "Teaser" ? tcStyle(x[picked]) : "";
    return '<article class="mc' + (paper ? " watch" : "") + (tcs ? " tc" : "") + '"' + tcs + '>' +
      '<div class="mc-top"><span class="mkt">' + mk + " · " + esc(price(x.price)) + (kickLbl(x) ? ' <span class="kt' + (kickLbl(x).soon ? " soon" : "") + '">\u00b7 ' + esc(kickLbl(x).t) + "</span>" : "") + '</span><span class="stk tnum">' + (paper ? "0u<small>watch</small>" : u(rt.stake) + "u<small>" + money(rt.stake * unitDollars()) + "</small>") + "</span></div>" +
      '<div class="teams">' + (x.market === "Teaser" ? teaserRows(x, gr) : teamRow(x.away, "away", x, gr, picked) + teamRow(x.home, "home", x, gr, picked)) + "</div>" + modelStrip(x) +
      (x.market === "Teaser" ? "" : moveBox(mvFor(x), shortName(x.away) || x.away, shortName(x.home) || x.home, x.market.indexOf("Total") >= 0 ? (x.market === "Team Total" ? null : /^under/i.test(x.pick) ? "under" : /^over/i.test(x.pick) ? "over" : null) : sideOf(x))) +
      (rt.low ? '<div class="alert"><b>⚠ Low sample · Low trust</b><span>' + rt.n + " backtested games · capped at " + u(LOW_STAKE) + "u</span></div>" : "") +
      (conflict ? '<div class="alert warn"><b>⇄ Opposite side also listed</b><span>' + esc(pretty(conflict.pick)) + " · bet one side only</span></div>" : "") +
      (rt.benched === "lost" ? '<div class="alert warn"><b>⇄ Benched: other side is stronger</b><span>Playing ' + esc(pretty(rt.vs.pick)) + " (" + esc(baseRated(rt.vs).by) + ", floor " + pct(baseRated(rt.vs).lo) + " vs " + pct(rt.was.lo) + ")</span></div>" : "") +
      (rt.benched === "tie" ? '<div class="alert warn"><b>⇄ Too close to call: passing both sides</b><span>' + esc(pretty(rt.vs.pick)) + " is on the other side with a similar record</span></div>" : "") +
      (rt.beat ? '<div class="alert warn" style="opacity:.85"><b>⇄ Chosen over the other side</b><span>' + esc(pretty(rt.beat.pick)) + " is benched \u00b7 floor " + pct(rt.lo) + " vs " + pct(baseRated(rt.beat).lo) + "</span></div>" : "") +
      '<div class="chyron"><div class="lbl"><i>PICK</i><span class="pk"><b>' + esc(pickTxt) + "</b>" + goodTo(x, paper) + "</span></div>" + resultChip(x, gr, paper) + "</div>" +
      priceCheck(x, paper) +
      (x.signal ? signalBlock(x) : sharpLine(x) + pinLine(x)) + anglesLine(x) +
      (function () { var ps = pickSide(x), S = x.away && x.home ? splitsOf(x.away, x.home) : null; var c = ps && S ? splitChip(S, ps.mkt, ps.side) : ""; return c ? '<div class="spl-pick">' + c + '<small>' + esc(splitBooks(S).map(function (x) { return (BOOK[x[0]] || { n: x[0] }).n; }).join(" + ") + " splits" + (S.taken ? " \u00b7 " + S.taken : "")) + "</small></div>" : ""; })() + numberBox(x, paper, true) + plainHtml(x) + histLine(x) +
      trackHtml(x) +
      '<div class="mc-foot"><span class="fl2">' + foot + '</span><span class="acts2">' + (x.market !== "Teaser" && x.away && x.home && !isNBA() ? '<button type="button" class="sharebtn" data-mu-a="' + esc(x.away) + '" data-mu-h="' + esc(x.home) + '" data-mu-k="' + esc(x.game || "") + '" data-mu-t="' + esc(x.kickoff || "") + '" data-mu-n="' + (x.neutral ? 1 : 0) + '">Matchup</button>' : "") + trackBtn(sportKey() + ":" + x.id) + '<button type="button" class="sharebtn" data-share="' + esc(x.id || "") + '" aria-label="Share this pick as an image">' + SHARE_ICO + "Share</button></span></div>" +
      (function () { var fb = freeBtn(x, rt); return fb ? '<div class="mc-adm"><span>Owner only</span>' + fb + "</div>" : ""; })() +
      "<details><summary>Why this pick</summary><div class=\"why\">" + fbPreview(x) + why + (isFootball() ? historyHtml(historyFor(x.away, x.home)) : "") +
      (x.qb ? '<div class="flag">QB check: ' + esc(x.qb) + "</div>" : "") + availBox(x) + (x.edge && !x.plain ? '<div class="edge">' + esc(pretty(x.edge)) + "</div>" : "") +
      "</div></details></article>";
  }
  // Dec 21 2026: under an NBA bet, how this kind of bet is doing: the groups it falls in (Back the Sim) and the setup's season
  // record (every game that fit the rule) next to its live record (real bets only). Recomputed by the board on every run.
  function trackHtml(x) {
    var t = x.track; if (!t || !t.season) return "";
    function wl(r) { var n = (r.w || 0) + (r.l || 0); return n ? r.w + "\u2013" + r.l + ' <span class="pc">' + Math.round(100 * r.w / n) + "%</span>" : "0\u20130"; }
    var lv = t.live || {}, ln = (lv.w || 0) + (lv.l || 0);
    var since = lv.since ? new Date(lv.since + "T12:00:00Z").toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" }) : "";
    var g = (t.groups || []).map(function (r) { return "<span>" + esc(r.name) + " <b>" + wl(r) + "</b></span>"; }).join("");
    return '<div class="trk">' + (g ? '<div class="trk-g"><i>This kind of bet</i>' + g + "</div>" : "") +
      '<div class="trk-r"><span><i>' + esc(t.setup) + " this season</i><b>" + wl(t.season) + "</b></span>" +
      "<span><i>Live bets" + (since ? " since " + esc(since) : "") + "</i><b>" + wl(lv) + "</b>" +
      (ln ? ' <b class="' + (lv.units > 0 ? "up" : lv.units < 0 ? "down" : "") + '">' + signed(lv.units || 0) + "u</b>" : "") + "</span></div></div>";
  }
  // Nov 22 2026: where Pinnacle (the sharp book) sits vs the US books on our side of a college basketball pick
  function sharpLine(x) {
    var s = x.sharp; if (!s || !s.state) return "";
    var p = Math.abs(+s.pts || 0).toFixed(1);
    var t = s.state === "agrees" ? ["sharp", "Sharp money agrees", "Pinnacle " + p + " pts stronger on our side \u00b7 our best spot"]
      : s.state === "against" ? ["against", "Sharp money against", "Pinnacle " + p + " pts stronger on the other side \u00b7 check the news"]
      : ["", "Sharp money level", "Pinnacle at the same number as the US books"];
    return '<div class="spl-pick"><span class="spl-chip ' + t[0] + '">' + t[1] + "</span><small>" + t[2] + "</small></div>";
  }
  // Nov 23 2026: the Signal check: one read (bet / caution / pass / paper) with its reason, every data point a tap away
  function signalBlock(x) {
    var g = x.signal; if (!g || !g.read) return "";
    var rows = (g.rows || []).map(function (r) { return "<div><dt>" + esc(r[0]) + "</dt><dd>" + esc(r[1]) + "</dd></div>"; }).join("");
    return '<details class="sig sig-' + esc(g.read) + '"><summary><span class="sig-pill">' + esc(g.label) + '</span><span class="sig-why">' +
      esc(g.reason) + '</span></summary><dl class="sig-rows">' + rows + "</dl></details>";
  }
  // Nov 23 2026: how Pinnacle (the sharp book) moved on this pick since our first look, every sport
  function pinLine(x) {
    var p = x.pin; if (!p || !p.text) return "";
    var t = p.dir === "ours" ? ["sharp", "Pinnacle moved our way"] : p.dir === "theirs" ? ["against", "Pinnacle moved against us"]
      : p.dir === "flat" ? ["", "Pinnacle hasn't moved"] : ["", "Pinnacle line"];
    var w = p.why && p.why.text ? '<small class="pin-why"><b>Why it moved:</b> ' + esc(p.why.text) + "</small>" : "";
    return '<div class="spl-pick"><span class="spl-chip ' + t[0] + '">' + t[1] + "</span><small>" + esc(p.text) + "</small>" + w + "</div>";
  }
  function segHtml(key, opts, cur, label) {
    return '<div class="seg" role="group" aria-label="' + label + '">' + opts.map(function (o) {
      return '<button type="button" data-seg="' + key + '" data-val="' + o[0] + '" aria-pressed="' + (String(o[0]) === String(cur)) + '">' + o[1] + "</button>";
    }).join("") + "</div>";
  }
  function sortCards(t) {
    return t.sort(function (a, b) {
      var oa = settled(grade(a).r) ? 1 : 0, ob = settled(grade(b).r) ? 1 : 0;
      if (oa !== ob) return oa - ob;
      var ka = parseET(a.kickoff), kb = parseET(b.kickoff); return ((ka && ka.utc) || 0) - ((kb && kb.utc) || 0);
    });
  }
  function tierStake(t, n) {
    if (state.mode !== "sheet") return u(STAKE[n]) + "u" + (t.some(function (x) { return rated(x).low; }) ? " · low-sample 0.5u" : " each");
    var v = t.map(function (x) { return rated(x).stake; }), lo = Math.min.apply(null, v), hi = Math.max.apply(null, v);
    return lo === hi ? u(lo) + "u each" : u(lo) + "\u2013" + u(hi) + "u";
  }
  // college basketball: how tonight's stakes were set (edge-sized, then the whole night scaled to the cap if it's over)
  function sizingNote() {
    var z = isCBB() && state.data && state.data.sizing; if (!z || !z.full) return "";
    var n = (state.data.bets || []).filter(function (x) { return rated(x).stake > 0; }).length;
    return '<div class="sizing' + (z.scale < 1 ? " on" : "") + '"><b>' + (z.scale < 1 ? "Busy night: stakes scaled to " + Math.round(z.scale * 100) + "%" : "Stakes grow with the edge") + "</b>" +
      "<span>Each bet is sized by its edge (1.5 pts = 0.5u, 2 = 1u, 2.5+ = 1.5u). Bets are capped at 1.5u until the live bets beat the closing line over 100+ games; then 3 pts = 2u, max 2.5u. " +
      (z.scale < 1 ? "Tonight\u2019s " + n + " bets add up to " + u(z.full) + "u, over the " + u(z.cap) + "u nightly cap, so every stake is cut by the same share. One night\u2019s bets tend to win or lose together, so this keeps a bad night small."
        : "Tonight\u2019s card adds up to " + u(z.full) + "u, under the " + u(z.cap) + "u nightly cap.") + "</span></div>";
  }
  function t3Head() {                    // new look: the night as a poster (day, bets, units), plus Tickets / Compact
    var d = state.data || {}, bets = (d.bets || []).filter(function (x) { return rated(x).stake > 0; });
    var units = bets.reduce(function (a, x) { return a + rated(x).stake; }, 0), watch = (d.bets || []).length - bets.length;
    var day = d.date ? new Date(d.date + "T12:00:00Z").toLocaleDateString("en-US", { weekday: "long", timeZone: "UTC" }) : d.week != null ? "Week " + d.week : "Tonight";
    return '<section class="t3-head"><h2>' + esc(day) + "<span>" + bets.length + " bet" + (bets.length === 1 ? "" : "s") + "</span></h2>" +
      '<div class="t3-tot"><div><b class="o">' + u(units) + "</b>units at risk</div><div><b>" + money(units * unitDollars()) + "</b>at " + money(unitDollars()) + " a unit</div>" +
      (watch ? "<div><b>" + watch + "</b>on the watch list</div>" : "") + "</div>" +
      '<div class="seg t3-view" role="group" aria-label="View"><button type="button" data-t3v="0" aria-pressed="' + !state.t3compact + '">Tickets</button><button type="button" data-t3v="1" aria-pressed="' + !!state.t3compact + '">Compact</button></div></section>';
  }
  function renderWeek(el) {
    if (state.data.members_only) { el.innerHTML = visitorSim() + lockPanel(); bindLock(el); bindSim(el); return; }
    var list = filtered();
    var sn = sizingNote();
    var html = (LOOK3 ? t3Head() + (sn ? '<details class="t3-more t3-size"><summary>How tonight\u2019s stakes were set</summary>' + sn + "</details>" : "") : sn) + '<div class="filters">' + segHtml("status", STATUSF, state.status, "Status") + segHtml("stars", STARF, state.stars, "Stars") +
      '<div class="chips" role="group" aria-label="Market">' + marketsOnCard().map(function (m) { return '<button type="button" class="chip" data-seg="market" data-val="' + m[0] + '" aria-pressed="' + (m[0] === state.market) + '">' + m[1] + "</button>"; }).join("") + "</div>" +
      '<input class="search" id="q" type="search" placeholder="Search team or setup" value="' + esc(state.q) + '" aria-label="Search team or setup"></div>';
    if (!state.data.bets.length) html += '<div class="empty"><h2>No picks ' + (isCBB() ? "today" : "this week") + "</h2><p>Nothing cleared the bar" + (isCBB() ? " on today\u2019s slate. Every game\u2019s numbers are on the Games tab." : ".") + "</p></div>";
    else if (!list.length) html += '<div class="empty"><h2>No picks match</h2><p>Clear a filter to see the rest of the card.</p></div>';
    html += '<div class="tiers">';
    [5, 4, 3, 2, 1].forEach(function (n) {
      var t = list.filter(function (x) { return rated(x).stars === n && rated(x).stake > 0; });
      if (!t.length) return;
      var units = 0, w = 0, l = 0, p = 0, res = 0;
      t.forEach(function (x) { units += rated(x).stake; var g = grade(x); if (g.r === "W") w++; if (g.r === "L") l++; if (g.r === "P") p++; if (g.units) res += g.units; });
      html += '<section class="tier" style="--n:' + Math.min(t.length, 3) + '"><div class="tier-head"><h2>' + TIERNAME[n] + "</h2>" + starsHtml(n) +
        '<span class="stake-tag"><span>' + tierStake(t, n) + "</span></span>" +
        '<span class="rule"></span><span class="meta">' + t.length + " pick" + (t.length > 1 ? "s" : "") + " · " + u(units) + "u" +
        (w + l + p ? " · " + rec(w, l, p) + ' · <b class="' + (res > 0 ? "up" : res < 0 ? "down" : "") + '">' + signed(res) + "u</b>" : "") + "</span></div>" +
        '<div class="grid">' + sortCards(t).map(card).join("") + "</div></section>";
    });
    var watch = list.filter(function (x) { return !rated(x).stake; });
    if (watch.length && !state.stars) {
      var hw = 0, hl = 0; watch.forEach(function (x) { var g = grade(x); if (g.r === "W") hw++; if (g.r === "L") hl++; });
      html += '<details class="tier watchd"' + (state.watchOpen || (isNBA() && state.watchOpen !== false) ? " open" : "") + '><summary class="tier-head"><h2>Watch list</h2><span class="stake-tag" style="background:var(--ink-3)"><span>0u</span></span><span class="rule"></span><span class="meta">' + watch.length + " tracked idea" + (watch.length === 1 ? "" : "s") + (hw + hl ? " · " + rec(hw, hl) : "") + '</span><span class="wd-t">' + (state.watchOpen ? "Hide" : "Show") + "</span></summary>" +
        '<p class="tier-note">' + (isNBA() ? "Tracked on paper (0u): their stars show how strong the backtest was, but they aren\u2019t bets until they prove themselves live." : "Their history doesn’t back them: " + MIN_SAMPLE + "+ backtested games that still can’t prove a 52.4% floor, or a small sample under " + pct(LOW_MIN_RATE, 0) + ". They’re tracked on paper, not bet.") + "</p>" +
        '<div class="grid">' + sortCards(watch).map(card).join("") + "</div></details>";
    }
    html += "</div>";
    el.innerHTML = html;
    var wd = el.querySelector("details.watchd");
    if (wd) wd.addEventListener("toggle", function () { state.watchOpen = wd.open; var t = wd.querySelector(".wd-t"); if (t) t.textContent = wd.open ? "Hide" : "Show"; });
    el.querySelectorAll("[data-seg]").forEach(function (b) {
      b.addEventListener("click", function () { var k = b.getAttribute("data-seg"), v = b.getAttribute("data-val"); state[k] = k === "stars" ? +v : v; render(); });
    });
    var q = document.getElementById("q");
    q.addEventListener("input", function () { state.q = q.value; var pos = q.selectionStart; render(); var n = document.getElementById("q"); n.focus(); try { n.setSelectionRange(pos, pos); } catch (e) {} });
  }

  // ---------- record ----------
  function liveLog() {
    var d = state.data, out = [];
    d.bets.forEach(function (x) {
      var rt = rated(x), g = grade(x); if (!rt.stake || !settled(g.r)) return;
      var es = espnFor(x), kind = pickKind(x);
      out.push({ week: d.week, game: x.game, setup: (x.setups[0] || {}).name || "", setups: x.setups, stars: rt.stars, pick: x.pick, stake: rt.stake, final: finalTxt(g), result: g.r, units: g.units,
        clv: es && es.closed && kind !== "price" ? clvOf(kind, lineOf(x), es.v) : null });
    });
    return out;
  }
  // ---------- live review: the rules for promoting / benching a setup, written before any live results (Nov 10, 2026) ----------
  // Judged only on getting a better number than the closing line, over at least 150 tracked bets with a close (paper included).
  //   avg worse than the close by 0.25+ pts (0.5+ win-chance pts on moneylines)  -> move to paper (tracked, not bet)
  //   avg better by 1+ pts (2+ win-chance pts on moneylines) AND better than the close in at least half the bets -> one more star
  //   anything else -> keep as is. Under 150 -> still collecting. A paper setup that earns the "one more star" verdict comes back at 1 star.
  var REVIEW = { n: 150, down: -0.25, up: 1.0, downPct: -0.5, upPct: 2.0 };   // Nov 12 2026 review: +1 pt (not +0.5) to earn a star; +0.5 is about break-even at -110
  function reviewOf(n, avg, beat, unit) {
    var pctU = unit === "pct", dn = pctU ? REVIEW.downPct : REVIEW.down, up = pctU ? REVIEW.upPct : REVIEW.up;
    if (!n) return { cls: "", label: "No closes yet", sub: "fills in as bets settle" };
    if (n < REVIEW.n) return { cls: "", label: "Collecting", sub: n + " of " + REVIEW.n, prog: n / REVIEW.n };
    if (avg <= dn) return { cls: "down", label: "Rule: move to paper", sub: "losing to the close" };
    if (avg >= up && beat / n >= 0.5) return { cls: "up", label: "Rule: earns a star", sub: "beating the close" };
    return { cls: "", label: "Keep as is", sub: "no clear signal" };
  }
  function reviewPanel(rows) {
    rows = rows.filter(function (r) { return r && r.name; }).sort(function (a, b) { return (b.n || 0) - (a.n || 0); });
    if (!rows.length) return "";
    return '<div class="panel rvw"><h3>Live review: is each setup beating the closing line?</h3><p class="note">Our rules, set before any live results: once a setup has <b>' + REVIEW.n +
      ' bets</b> with a closing line, it is flagged to move to paper (the owner makes the change, and it\u2019s noted here) if it averages ' + Math.abs(REVIEW.down) + "+ points worse than the close (" + Math.abs(REVIEW.downPct) + "+ win-chance points on moneylines), and earns a star if it averages " + REVIEW.up +
      "+ points better (" + REVIEW.upPct + "+ on moneylines) and beats the close at least half the time. Win–loss doesn\u2019t decide it: the closing line shows a real edge much sooner.</p>" +
      '<div class="scroll" tabindex="0" role="region" aria-label="Table, scrolls sideways"><table class="t3-rv"><thead><tr><th>Setup</th><th class="ra">Bets with a close</th><th class="ra">Avg vs close</th><th class="ra">Beat it</th><th>Status</th></tr></thead><tbody>' +
      rows.map(function (r) {
        var v = reviewOf(r.n || 0, r.avg || 0, r.beat || 0, r.unit), pctU = r.unit === "pct";
        return "<tr><td><b>" + esc(r.name) + "</b>" + (r.note ? "<small class=\"rv-n\">" + esc(r.note) + "</small>" : "") + '</td><td class="ra tnum">' + (r.n || 0) + '</td><td class="ra tnum ' + (r.n ? (r.avg > 0 ? "up" : r.avg < 0 ? "down" : "") : "") + '">' +
          (r.n ? clvTxt(Math.round(r.avg * 100) / 100) + (pctU ? "%" : "") : "\u2014") + '</td><td class="ra tnum">' + (r.n ? Math.round(100 * r.beat / r.n) + "%" : "\u2014") + '</td><td><span class="rv ' + v.cls + '">' + esc(v.label) + "</span><small class=\"rv-s\">" + esc(v.sub) + "</small>" +
          (v.prog != null ? '<span class="rv-bar"><i style="width:' + Math.round(v.prog * 100) + '%"></i></span>' : "") + "</td></tr>";
      }).join("") + "</tbody></table></div></div>";
  }
  // Nov 13 2026: setups the cut rule took off the card (benched / paper). Their past bets stay in the record (they were posted as
  // real bets); the site also shows the record of the setups we bet NOW, side by side, clearly labeled.
  function retiredSet() {
    var o = {}; ((state.data || {}).setups || []).forEach(function (x) { if (x && x.name && /benched|paper/i.test(String(x.where || ""))) o[x.name] = 1; });
    return o;
  }
  function splitRecord() {
    var R = retiredSet(), log = (((state.data || {}).record || {}).log || []), a = { w: 0, l: 0, p: 0, units: 0 }, b = { w: 0, l: 0, p: 0, units: 0, names: {} };
    if (!Object.keys(R).length) return null;
    log.forEach(function (x) { if (!/^[WLP]$/.test(x.result)) return; var t = R[x.setup] ? b : a; t[x.result.toLowerCase()]++; t.units += x.units || 0; if (R[x.setup]) b.names[x.setup] = 1; });
    return b.w + b.l + b.p ? { now: a, ret: b } : null;
  }
  function renderRecord(el) {
    var d = state.data, r = d.record || {}, ud = unitDollars();
    var counted = (r.by_week || []).some(function (w) { return String(w.week) === String(d.week); });
    var live = counted ? [] : liveLog(), weeks = (r.by_week || []).slice();
    if (live.length) { var wk = { week: d.week, w: 0, l: 0, p: 0, units: 0 }; live.forEach(function (x) { wk[x.result.toLowerCase()]++; wk.units += x.units; }); weeks.push(wk); }
    var setups = {};
    (r.by_setup || []).forEach(function (s) { setups[s.name] = { name: s.name, w: s.w, l: s.l, p: s.p, units: s.units, cn: s.clv_n || 0, cs: s.clv_sum || 0, cb: s.clv_beat || 0 }; });
    live.forEach(function (x) { x.setups.forEach(function (s) { var o = setups[s.name] || (setups[s.name] = { name: s.name, w: 0, l: 0, p: 0, units: 0, cn: 0, cs: 0, cb: 0 }); o[x.result.toLowerCase()]++; o.units += x.units;
      if (x.clv != null) { o.cn = (o.cn || 0) + 1; o.cs = (o.cs || 0) + x.clv; o.cb = (o.cb || 0) + (x.clv > 0 ? 1 : 0); } }); });
    var sl;
    var R = ratings(), log = live.concat(r.log || []);
    // every game each setup produced, newest week first: this week from the live card, earlier weeks from the sheet's log
    var games = {};
    function addGame(name, g) { (games[name] || (games[name] = [])).push(g); if (!setups[name]) setups[name] = { name: name, w: 0, l: 0, p: 0, units: 0 }; }
    if (!counted) d.bets.forEach(function (x) {
      var rt = rated(x), g = grade(x), done = settled(g.r);
      x.setups.forEach(function (s) { addGame(s.name, { week: d.week, game: x.game, pick: x.pick, stake: rt.stake, final: done ? finalTxt(g) : "", result: done ? g.r : g.r === "live" ? "live" : "open", units: done ? g.units : 0, paper: !rt.stake }); });
    });
    (r.log || []).forEach(function (x) { addGame(x.setup, { week: x.week, game: x.game, pick: x.pick, stake: x.stake, final: x.final || "", result: x.result, units: x.units || 0 }); });
    sl = Object.keys(setups).map(function (k) { return setups[k]; }).sort(function (a, b) { return (b.w + b.l + b.p ? 1 : 0) - (a.w + a.l + a.p ? 1 : 0) || b.units - a.units; });
    function setupRow(s) {
      var rr = R[s.name], list = (games[s.name] || []).slice().sort(function (a, b) { return isCBB() ? (b.week > a.week ? 1 : b.week < a.week ? -1 : 0) : b.week - a.week; }), byWk = {}, order = [];
      list.forEach(function (g) { if (!byWk[g.week]) { byWk[g.week] = []; order.push(g.week); } byWk[g.week].push(g); });
      var body = order.map(function (wk) {
        var rows = byWk[wk], ww = 0, ll = 0, uu = 0;
        rows.forEach(function (g) { if (g.paper) return; if (g.result === "W") ww++; if (g.result === "L") ll++; uu += g.units || 0; });
        return '<div class="wkgrp"><div class="wkhd"><b>' + esc(wkName(wk)) + "</b><span>" + rec(ww, ll) + ' · <span class="' + (uu > 0 ? "up" : uu < 0 ? "down" : "") + '">' + signed(uu) + "u</span></span></div>" +
          rows.map(function (g) {
            var res = g.result === "W" ? '<span class="pill W">' + (g.paper ? "Hit" : "Won") + "</span>" : g.result === "L" ? '<span class="pill L">' + (g.paper ? "Miss" : "Lost") + "</span>" : g.result === "P" ? '<span class="pill">Push</span>' : g.result === "live" ? '<span class="pill" style="color:var(--live)">Live</span>' : '<span class="pill">Open</span>';
            return '<div class="gline"><div class="gl-main"><b>' + esc(pretty(g.pick)) + "</b><small>" + esc(g.game) + (g.final ? " · " + esc(g.final) : "") + "</small></div>" +
              '<span class="tnum gl-stk">' + (g.paper ? "0u" : u(g.stake) + "u") + "</span>" + res +
              '<span class="tnum gl-u ' + (g.units > 0 ? "up" : g.units < 0 ? "down" : "") + '">' + (settled(g.result) && !g.paper ? signed(g.units) : "") + "</span></div>";
          }).join("") + "</div>";
      }).join("");
      var st = rr ? (state.mode === "sheet" ? rr.old : rr.stars) : 0;
      return '<details class="srow2"' + (state.openSetup === s.name ? " open" : "") + ' data-setup="' + esc(s.name) + '"><summary><div class="sr-n"><b>' + esc(s.name) + "</b><small>" + starsHtml(st || 0) + (rr && rr.low && state.mode !== "sheet" ? ' <span class="badge red">Low sample</span>' : "") + (retiredSet()[s.name] ? ' <span class="badge">Retired</span>' : "") + " · " + list.length + " game" + (list.length === 1 ? "" : "s") +
        (s.cn ? ' · <span class="' + (s.cs > 0 ? "up" : s.cs < 0 ? "down" : "") + '">CLV ' + clvTxt(Math.round(s.cs / s.cn * 10) / 10) + "</span> (" + s.cb + " of " + s.cn + " better)" : "") + "</small></div>" +
        '<span class="tnum sr-rec">' + rec(s.w, s.l, s.p) + (s.w + s.l ? ' <small class="sr-pct">' + Math.round(100 * s.w / (s.w + s.l)) + "%</small>" : "") + '</span><b class="tnum sr-u ' + (s.units > 0 ? "up" : s.units < 0 ? "down" : "") + '">' + signed(s.units) + "u</b></summary>" +
        '<div class="sr-body">' + (body || '<p class="note">No games logged for this setup yet.</p>') + "</div></details>";
    }
    var cv = r.clv || {}, cn = cv.n || 0, cb = cv.beat || 0, cs0 = cv.same || 0, csum = (cv.avg || 0) * cn;
    live.forEach(function (x) { if (x.clv == null) return; cn++; if (x.clv > 0) cb++; if (x.clv === 0) cs0++; csum += x.clv; });
    var clvPanel = '<div class="panel"><h3>Did we beat the closing line?</h3><p class="note">The closing line is the market’s sharpest number. Getting a better number than the close is the earliest proof an edge is real: it shows up over dozens of bets, while win–loss takes hundreds. Points = how much better (or worse) our line was than the close. First halves, team totals and props have no free closing line.</p>' +
      (isCBB() && cn >= 10 && cs0 / cn > .9 ? '<p class="note"><b>Not tracked yet for college basketball.</b> The card is built once each morning, so the only number it sees is the one we bet; the true closing line isn’t captured yet.</p>' :
       cn ? '<div class="clvhead"><div><i>Beat the close</i><b>' + cb + " of " + cn + "</b><small>" + pct(cb / cn, 0) + " · " + cs0 + ' same number</small></div><div><i>Average</i><b class="' + (csum > 0 ? "up" : csum < 0 ? "down" : "") + '">' + clvTxt(Math.round(csum / cn * 100) / 100) + "</b><small>points per bet</small></div>" +
        "<div><i>Verdict so far</i><b>" + (cn < 20 ? "Too early" : csum / cn >= 0.5 && cb / cn >= .5 ? "Real edge signs" : csum / cn > 0 ? "Slightly ahead" : "Not beating it") + "</b><small>" + (cn < 20 ? "needs 20+ bets" : cn + " bets with a close") + "</small></div></div>"
        : '<p class="note"><b>No closing lines yet.</b> They fill in as bets settle, starting with the next notebook run.</p>') + "</div>";
    var spl = splitRecord(), splitPanel = !spl ? "" : '<div class="panel rec-split"><h3>Setups we bet now vs retired</h3><p class="note">Every bet we posted stays in the season record, losing ones included. When a setup stops earning its place, our cut rule takes it off the card (it keeps a paper record and can come back). Here is the season split by where each setup stands today.</p>' +
      '<div class="clvhead"><div><i>Setups we bet now</i><b>' + rec(spl.now.w, spl.now.l, spl.now.p) + '</b><small class="' + (spl.now.units > 0 ? "up" : spl.now.units < 0 ? "down" : "") + '">' + signed(spl.now.units) + "u</small></div>" +
      "<div><i>Retired setups</i><b>" + rec(spl.ret.w, spl.ret.l, spl.ret.p) + '</b><small class="' + (spl.ret.units > 0 ? "up" : spl.ret.units < 0 ? "down" : "") + '">' + signed(spl.ret.units) + "u</small></div>" +
      "<div><i>Whole season</i><b>" + rec(spl.now.w + spl.ret.w, spl.now.l + spl.ret.l, spl.now.p + spl.ret.p) + '</b><small class="' + (spl.now.units + spl.ret.units > 0 ? "up" : "down") + '">' + signed(spl.now.units + spl.ret.units) + "u</small></div></div>" +
      '<p class="note">Retired: ' + esc(Object.keys(spl.ret.names).sort().join(", ")) + ".</p></div>";
    var html = '<div class="cards">' + splitPanel + '<div class="rec-top"><div class="rec-l">' + clvPanel +
      '<div class="panel"><h3>Season units</h3><p class="note">' + (live.length ? esc(wkName(d.week)) + " at " + (state.mode === "sheet" ? "the stakes as posted" : "proven-rating stakes") + "; earlier weeks as bet." : "Every settled bet at the stake it was bet at.") + "</p>" + weekChart(weeks) + "</div></div>" +
      '<div class="panel"><h3>By setup</h3><p class="note">Tap a setup to see every game it produced, ' + (isCBB() ? "day by day" : "week by week") + '. A bet with two setups counts for both.</p>' +
      (sl.length ? sl.map(setupRow).join("") : '<p class="note">No settled bets yet.</p>') + "</div></div>" +
      reviewPanel(sl.map(function (s) { return { name: s.name, n: s.cn || 0, avg: s.cn ? s.cs / s.cn : 0, beat: s.cb || 0 }; })) +
      '<div class="panel"><h3>Every bet</h3><p class="note">Newest first.</p><div class="scroll" tabindex="0" role="region" aria-label="Table, scrolls sideways"><table class="t3-log"><thead><tr><th>' + (isCBB() ? "Day" : "Wk") + '</th><th>Game</th><th>Setup</th><th>Bet</th><th class="ra">Stake</th><th>Final</th><th>Result</th><th class="ra">vs close</th><th class="ra">Units</th><th class="ra">$</th></tr></thead><tbody>' +
      (log.length ? log.map(function (x) {
        var pend = x.result === "pending";
        var meta = [isCBB() ? dayShort(x.week) : "Week " + x.week, x.setup, u(x.stake) + "u", x.final ? "Final " + x.final : "", x.clv == null ? "" : "vs close " + clvTxt(x.clv)].filter(Boolean).join(" · ");
        return '<tr data-m="' + esc(meta) + '"><td>' + esc(isCBB() ? dayShort(x.week) : x.week) + "</td><td>" + esc(x.game) + "</td><td>" + esc(x.setup) + (retiredSet()[x.setup] ? ' <span class="badge">Retired</span>' : "") + "</td><td><b>" + esc(pretty(x.pick)) + '</b></td><td class="ra">' + u(x.stake) + "u</td><td>" + esc(x.final || "") +
          '</td><td><span class="pill ' + (pend ? "" : esc(x.result)) + '">' + (pend ? "Open" : x.result === "W" ? "Won" : x.result === "L" ? "Lost" : "Push") + '</span></td><td class="ra ' + (x.clv > 0 ? "up" : x.clv < 0 ? "down" : "") + '">' + (x.clv == null ? "" : clvTxt(x.clv)) + '</td><td class="ra ' + (x.units > 0 ? "up" : x.units < 0 ? "down" : "") + '">' + (pend ? "" : signed(x.units)) +
          '</td><td class="ra">' + (pend ? "" : smoney(x.units * ud)) + "</td></tr>";
      }).join("") : '<tr><td colspan="10">No bets logged yet.</td></tr>') + "</tbody></table></div></div></div>";
    el.innerHTML = html;
    el.querySelectorAll("details.srow2").forEach(function (dd) { dd.addEventListener("toggle", function () { if (dd.open) state.openSetup = dd.getAttribute("data-setup"); else if (state.openSetup === dd.getAttribute("data-setup")) state.openSetup = null; }); });
  }
  // monotone curve through the points (no overshoot between weeks)
  function smoothPath(P) {
    if (P.length < 3) return P.map(function (p, i) { return (i ? "L" : "M") + p[0].toFixed(1) + " " + p[1].toFixed(1); }).join(" ");
    var n = P.length, d = [], m = [], i;
    for (i = 0; i < n - 1; i++) d.push((P[i + 1][1] - P[i][1]) / (P[i + 1][0] - P[i][0]));
    m.push(d[0]); for (i = 1; i < n - 1; i++) m.push(d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2); m.push(d[n - 2]);
    for (i = 0; i < n - 1; i++) { if (d[i] === 0) { m[i] = 0; m[i + 1] = 0; continue; } var a = m[i] / d[i], b = m[i + 1] / d[i], h = a * a + b * b; if (h > 9) { var t = 3 / Math.sqrt(h); m[i] = t * a * d[i]; m[i + 1] = t * b * d[i]; } }
    var out = "M" + P[0][0].toFixed(1) + " " + P[0][1].toFixed(1);
    for (i = 0; i < n - 1; i++) { var dx = (P[i + 1][0] - P[i][0]) / 3; out += " C" + (P[i][0] + dx).toFixed(1) + " " + (P[i][1] + m[i] * dx).toFixed(1) + " " + (P[i + 1][0] - dx).toFixed(1) + " " + (P[i + 1][1] - m[i + 1] * dx).toFixed(1) + " " + P[i + 1][0].toFixed(1) + " " + P[i + 1][1].toFixed(1); }
    return out;
  }
  function weekChart(weeks) {
    if (!weeks.length) return '<p class="note">No settled weeks yet.</p>';
    var W = 560, H = 230, padL = 44, padR = 54, padT = 16, padB = 28;
    var run = 0, pts = weeks.map(function (w) { run += w.units; return { week: w.week, u: w.units, cum: run, rec: rec(w.w, w.l, w.p) }; });
    var vals = pts.map(function (p) { return p.u; }).concat(pts.map(function (p) { return p.cum; }), [0]);
    var max = Math.max.apply(null, vals), min = Math.min.apply(null, vals), step = niceStep((max - min) || 1);
    max = Math.ceil(max / step) * step; min = Math.floor(min / step) * step; if (max === min) max = min + step;
    function y(v) { return padT + (max - v) / (max - min) * (H - padT - padB); }
    var bw = (W - padL - padR) / pts.length, g = "", y0 = y(0);
    function cx(i) { return padL + i * bw + bw / 2; }
    var P = pts.map(function (p, i) { return [cx(i), y(p.cum)]; }), line = smoothPath(P), last = pts[pts.length - 1], lx = cx(pts.length - 1), ly = y(last.cum);
    for (var v = min; v <= max + 1e-9; v += step) {
      var z = Math.abs(v) < 1e-9;
      g += '<line class="' + (z ? "zero" : "gl") + '" x1="' + padL + '" x2="' + (W - padR) + '" y1="' + y(v) + '" y2="' + y(v) + '"/><text x="' + (padL - 8) + '" y="' + (y(v) + 4) + '" text-anchor="end">' + (v > 0 ? "+" : v < 0 ? MIN : "") + Math.abs(+v.toFixed(2)) + "u</text>";
    }
    g += '<path class="area' + (last.cum < 0 ? " neg" : "") + '" d="' + line + " L" + lx.toFixed(1) + " " + y0 + " L" + P[0][0].toFixed(1) + " " + y0 + ' Z"/>';
    pts.forEach(function (p, i) {
      var w = Math.min(26, bw * .42), x = cx(i) - w / 2, y1 = y(p.u);
      g += '<rect class="' + (p.u >= 0 ? "b-pos" : "b-neg") + '" x="' + x + '" y="' + Math.min(y0, y1) + '" width="' + w + '" height="' + Math.max(1, Math.abs(y1 - y0)) + '" rx="3"><title>' + esc(wkName(p.week)) + ": " + p.rec + ", " + signed(p.u) + "u</title></rect>" +
        (pts.length <= 12 || (i % Math.ceil(pts.length / 8) === 0 && pts.length - 1 - i >= Math.ceil(pts.length / 16)) || i === pts.length - 1 ? '<text x="' + cx(i) + '" y="' + (H - 8) + '" text-anchor="middle">' + esc(wkShort(p.week)) + "</text>" : "");
    });
    g += '<path class="line" d="' + line + '"/>' + P.map(function (q, i) { return '<circle class="dotc" cx="' + q[0] + '" cy="' + q[1] + '" r="3"><title>Season after ' + esc(isCBB() ? dayShort(pts[i].week) : "week " + pts[i].week) + ": " + signed(pts[i].cum) + "u</title></circle>"; }).join("") +
      '<circle class="dotp" cx="' + lx + '" cy="' + ly + '" r="5.5"/><text class="endlbl" x="' + (lx + 10) + '" y="' + (ly + 4) + '">' + signed(last.cum) + "u</text>";
    return '<svg class="chart" viewBox="0 0 ' + W + " " + H + '" width="100%" role="img" aria-label="Season running total in units, with each week\u2019s result behind it">' + g + "</svg>" +
      '<div class="legend"><span><i style="background:var(--accent)"></i>Season running total</span><span><i style="background:var(--win);opacity:.45"></i>Winning week</span><span><i style="background:var(--loss);opacity:.45"></i>Losing week</span></div>';
  }
  function niceStep(span) { var raw = span / 4, p = Math.pow(10, Math.floor(Math.log10(raw))), n = raw / p; return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * p; }

  // ---------- teams ----------
  var TSORT_ALL = [["net", "Net"], ["off", "Offense"], ["def", "Defense"], ["gap", "Model vs market"], ["move", "Movers"]];
  // ---------- Rankings (College + NFL): every column from the sheet, pick which to show, sort by any, downloads, matchup calculator ----------
  var RK = {
    nfl: { key: "gte.nflcols", sd: 13.5, name: "NFL", avg: "an average NFL team",
      note: "Rating = points better (+) or worse (−) than an average NFL team on a neutral field, from the stats alone: offense and defense rated play by play and adjusted for every opponent, plus special teams and the projected starting QB.",
      cols: [{ k: "move", l: "Move", d: 1, t: "move" }, { k: "net", l: "Rating", d: 1, t: "bar", fixed: 1 },
        { k: "off", l: "Offense", d: 1, t: "sg" }, { k: "def", l: "Defense", d: 1, t: "sg" },
        { k: "st", l: "Special teams", d: 0, t: "sg" }, { k: "qb_adj", l: "QB adj", d: 0, t: "sg" },
        { k: "sos", l: "Schedule so far", d: 0, t: "sg", nh: 1 }, { k: "sos_rank", l: "SOS rank", d: 0, t: "int", asc: 1 },
        { k: "sos_left", l: "Schedule left", d: 0, t: "sg", nh: 1 }, { k: "qb", l: "Projected QB", d: 1, t: "txt" },
        { k: "record", l: "Record", d: 1, t: "rec" }, { k: "ats", l: "ATS", d: 0, t: "rec" },
        { k: "pf", l: "Pts / game", d: 0, t: "n1" }, { k: "pa", l: "Opp pts / game", d: 0, t: "n1", asc: 1 },
        { k: "since", l: "Since Week 1", d: 1, t: "sg" }, { k: "next", l: "Next game", d: 1, t: "txt" }],
      groups: [["Ratings", ["off", "def", "st", "qb_adj"]], ["Schedule", ["sos", "sos_rank", "sos_left"]], ["Results", ["record", "ats", "pf", "pa"]], ["Other", ["move", "qb", "since", "next"]]] },
    cfb: { key: "gte.cfbcols", sd: 15.5, name: "CFB", avg: "an average FBS team",
      note: "Rating = points better (+) or worse (−) than an average FBS team on a neutral field, from the stats alone, every stat adjusted for the opponents faced. Offense + defense + special teams = the rating. Market = what earlier closing lines say; Us vs market is where we disagree.",
      cols: [{ k: "move", l: "Move", d: 1, t: "move" }, { k: "net", l: "Rating", d: 1, t: "bar", fixed: 1 },
        { k: "conf", l: "Conf", d: 1, t: "txt" }, { k: "record", l: "Record", d: 1, t: "rec" },
        { k: "off", l: "Offense", d: 1, t: "sg", hs: .4 }, { k: "def", l: "Defense", d: 1, t: "sg", hs: .4 }, { k: "st", l: "Special teams", d: 0, t: "sg", hs: 3 },
        { k: "off_epa", l: "Off EPA/play", d: 0, t: "e3", hs: 30 }, { k: "def_epa", l: "Def EPA/play", d: 0, t: "e3", hs: 30 },
        { k: "scoring", l: "Scoring rating", d: 0, t: "sg", hs: .25 },
        { k: "sos", l: "Schedule so far", d: 0, t: "sg", nh: 1 }, { k: "sos_rank", l: "SOS rank", d: 0, t: "int", asc: 1 },
        { k: "market", l: "Market rating", d: 0, t: "sg", nh: 1 }, { k: "market_rank", l: "Market rank", d: 0, t: "int", asc: 1 },
        { k: "gap", l: "Us vs market", d: 1, t: "sg" }, { k: "ats", l: "ATS", d: 0, t: "rec" },
        { k: "since", l: "Since Week 1", d: 1, t: "sg" }, { k: "next", l: "Next game", d: 1, t: "txt" }],
      groups: [["Ratings", ["off", "def", "st", "off_epa", "def_epa", "scoring"]], ["Market", ["market", "market_rank", "gap"]], ["Schedule", ["sos", "sos_rank"]], ["Results", ["record", "ats"]], ["Other", ["move", "conf", "since", "next"]]] }
  };
  RK.nba = { key: "gte.nbacols", sd: 13, name: "NBA", kind: "nba", avg: "an average NBA team",
    note: "Points better than an average NBA team per game on a neutral court, built from the players: each player\u2019s rating \u00d7 his minutes. <b>Now</b> counts who\u2019s available (today\u2019s injury report); <b>Healthy</b> is the same team with everyone back; <b>Missing</b> is what absences cost right now. <b>Market</b> is what this season\u2019s closing lines say; <b>Us vs market</b> is where we disagree. Tap a team to see every player\u2019s value.",
    cols: [{ k: "move", l: "Move", d: 1, t: "move" }, { k: "net", l: "Now", d: 1, t: "bar", fixed: 1 },
      { k: "off", l: "Offense", d: 1, t: "sg" }, { k: "def", l: "Defense", d: 1, t: "sg" },
      { k: "healthy", l: "Healthy", d: 1, t: "sg", nh: 1 }, { k: "healthy_rank", l: "Healthy rank", d: 0, t: "int", asc: 1 },
      { k: "missing_pts", l: "Missing", d: 1, t: "sg", asc: 1 }, { k: "out", l: "Out", d: 1, t: "txt" },
      { k: "market", l: "Market rating", d: 0, t: "sg", nh: 1 }, { k: "market_rank", l: "Market rank", d: 0, t: "int", asc: 1 },
      { k: "gap", l: "Us vs market", d: 1, t: "sg", tip: "Our rating from the minutes each player actually played over the last 10 games, minus the market\u2019s (+ = we like them more)" },
      { k: "sos", l: "Schedule so far", d: 0, t: "sg", nh: 1, tip: "Average full-strength rating of the opponents played so far (+ = tougher)" }, { k: "sos_rank", l: "SOS rank", d: 0, t: "int", asc: 1 },
      { k: "pace", l: "Pace", d: 0, t: "n1" }, { k: "record", l: "Record", d: 1, t: "rec" }, { k: "ats", l: "ATS", d: 0, t: "rec" },
      { k: "pf", l: "Pts / game", d: 0, t: "n1" }, { k: "pa", l: "Opp pts / game", d: 0, t: "n1", asc: 1 },
      { k: "since", l: "Since opening night", d: 0, t: "sg", tip: "Rating change since the first board of the season" }, { k: "best", l: "Most valuable", d: 1, t: "txt" }],
    groups: [["Ratings", ["off", "def", "healthy", "healthy_rank"]], ["Market", ["market", "market_rank", "gap"]], ["Injuries", ["missing_pts", "out"]], ["Schedule", ["sos", "sos_rank"]], ["Results", ["record", "ats", "pf", "pa"]], ["Other", ["move", "pace", "since", "best"]]] };
  RK.cbb = { key: "gte.cbbcols", sd: 11.5, name: "NCAAB", kind: "cbb", avg: "an average Division I team",
    note: "Rating = points per 100 possessions better (+) or worse (\u2212) than an average Division I team on a neutral court, from box scores alone, with shooting luck taken out and every game adjusted for the opponent. <b>Offense</b> = points scored per 100 possessions against an average defense; <b>Defense</b> = points allowed (lower is better); <b>Tempo</b> = possessions per 40 minutes. The small number is the national rank. Preseason ratings start from each roster\u2019s player values, so transfers count.",
    cols: [{ k: "move", l: "Move", d: 1, t: "move", tip: "Rank change since the previous day" }, { k: "net", l: "Rating", d: 1, t: "bar", fixed: 1 },
      { k: "conf", l: "Conf", d: 1, t: "txt" }, { k: "record", l: "Record", d: 1, t: "rec" }, { k: "conf_rec", l: "Conf record", d: 0, t: "rec" },
      { k: "adj_o", l: "Offense", d: 1, t: "kp", rk: "o_rank", tip: "Points scored per 100 possessions against an average D1 defense (rank)" },
      { k: "adj_d", l: "Defense", d: 1, t: "kp", rk: "d_rank", asc: 1, tip: "Points allowed per 100 possessions against an average D1 offense; lower is better (rank)" },
      { k: "tempo", l: "Tempo", d: 1, t: "kp", rk: "t_rank", nh: 1, tip: "Possessions per 40 minutes against an average opponent (rank, 1 = fastest)" },
      { k: "luck", l: "Luck", d: 1, t: "sg", nh: 1, tip: "Points per game the results gained (+) or lost (\u2212) to opponents\u2019 3-point and free-throw shooting luck. The rating ignores it; lucky teams tend to come back to earth." },
      { k: "sos", l: "Schedule", d: 1, t: "sg", nh: 1, tip: "Average rating of the opponents played so far (+ = tougher)" }, { k: "sos_rank", l: "SOS rank", d: 0, t: "int", asc: 1 },
      { k: "pre", l: "Preseason", d: 0, t: "sg", nh: 1, tip: "Where the team started: the rating from its roster's player values" },
      { k: "since", l: "Since preseason", d: 1, t: "sg", tip: "Rating change since the preseason rating" },
      { k: "pf", l: "Pts / game", d: 0, t: "n1" }, { k: "pa", l: "Opp pts / game", d: 0, t: "n1", asc: 1 }, { k: "next", l: "Next game", d: 0, t: "txt" }],
    groups: [["Ratings", ["adj_o", "adj_d", "tempo"]], ["Luck & schedule", ["luck", "sos", "sos_rank"]], ["Season", ["record", "conf_rec", "pf", "pa", "pre", "since"]], ["Other", ["move", "conf", "next"]]] };
  var RK_TIPS = { st: "Special teams, in points per game", qb_adj: "Adjustment for the projected starting QB vs the usual starter",
    sos: "How strong the opponents played so far were (+ = tougher)", sos_rank: "Schedule so far, ranked (1 = toughest)",
    sos_left: "How strong the remaining opponents are (+ = tougher)", since: "Rating change since Week 1", ats: "Record against the spread",
    market: "The rating implied by earlier closing lines", market_rank: "Rank by market rating", gap: "Our rating minus the market's (+ = we like them more)",
    scoring: "Rating from points scored and allowed (used in the matchup calculator)", off_epa: "Expected points added per offensive play", def_epa: "Expected points saved per defensive play" };
  var RK_COLS = {};
  function rkCfg() { return RK[isNBA() ? "nba" : isCBB() ? "cbb" : state.sport === "nfl" ? "nfl" : "cfb"]; }
  function nbaRankData() {
    var d = state.data; if (!d || !d.teams || !d.teams.length) return null;
    return { title: "NBA power rankings", league: d.league || {}, teams: d.teams.map(function (t) { var o = {}; for (var k in t) o[k] = t[k]; o.full = t.team; o.team = t.abbr; o.outFull = t.out || ""; o.out = shortList(t.out); if (o.since == null && t.since_open != null) o.since = t.since_open; return o; }) };
  }
  function nbaCalcHtml(R, P) {
    var T = {}; R.teams.forEach(function (t) { T[t.team] = t; });
    var abbrs = R.teams.slice().sort(function (a, b) { return a.full < b.full ? -1 : 1; }).map(function (t) { return t.team; });
    var L = R.league || {}, paces = R.teams.map(function (t) { return t.pace; }).filter(function (v) { return v; });
    var lp = L.pace || (paces.length ? paces.reduce(function (a, b) { return a + b; }, 0) / paces.length : 100), hca = L.hca != null ? +L.hca : 1.6, b2b = L.b2b != null ? +L.b2b : 1.27;
    var games = (state.data && state.data.games) || [];
    var c = state.calc_nba || (function () { var g = games[0]; return g && T[g.home_abbr] && T[g.away_abbr] ? { home: g.home_abbr, away: g.away_abbr } : { home: abbrs[0], away: abbrs[1] }; })();
    c.roster = c.roster || "now"; c.sit = c.sit || {}; state.calc_nba = c;
    var h = T[c.home], a = T[c.away];
    // what-if: a player who sits hands his minutes to his teammates in proportion to theirs (what the simulator does);
    // an injured player who's back takes his usual minutes from them the same way
    function wiRot(t) { var hm = c.roster === "healthy"; return (t.players || []).map(function (p) { var o = !hm && !!p.out; return { name: p.name, r: (+p.o || 0) + (+p.d || 0), m: hm ? (+p.usual || 0) : (o ? 0 : (+p.min || 0)), usual: +p.usual || 0 }; }).filter(function (p) { return p.m > 0 || p.usual > 0; }); }
    function wiStr(rot, tog) {
      var tot = 0, keep = 0, add = 0, s = 0;
      rot.forEach(function (p) { tot += p.m; if (p.m > 0 && !tog[p.name]) keep += p.m; if (!(p.m > 0) && tog[p.name]) add += p.usual; });
      var sc = keep > 0 ? Math.max(0, tot - add) / keep : 0;
      rot.forEach(function (p) { var m = p.m > 0 ? (tog[p.name] ? 0 : p.m * sc) : (tog[p.name] ? p.usual : 0); s += p.r * m; });
      return s / 48 * lp / 100;
    }
    function wiOf(t) { var rot = wiRot(t), tog = {}, n = 0; Object.keys(c.sit).forEach(function (k) { var i = k.indexOf("|"); if (c.sit[k] && k.slice(0, i) === t.team) { tog[k.slice(i + 1)] = true; n++; } }); return { rot: rot, tog: tog, n: n, d: n ? wiStr(rot, tog) - wiStr(rot, {}) : 0 }; }
    function wiCol(t) {
      var w = wiOf(t), base = wiStr(w.rot, {});
      var list = w.rot.slice().sort(function (x, y) { return (y.m || y.usual * .6) - (x.m || x.usual * .6); }).slice(0, 10);
      return '<div class="wi-col"><div class="wi-h">' + badge(t.team, t.team, "sm", tc(t.team, t.full)) + " <b>" + esc(nbaNick(t.full)) + "</b>" + (w.n ? ' <span class="wi-d ' + (w.d < 0 ? "down" : "up") + '">' + signed(w.d, 1) + " pts</span>" : "") + "</div>" +
        list.map(function (p) {
          var one = {}; one[p.name] = true; var imp = wiStr(w.rot, one) - base, on = !!w.tog[p.name], playing = p.m > 0 ? !on : on;
          return '<button type="button" class="wi-p' + (playing ? "" : " off") + '" data-wi="' + esc(t.team + "|" + p.name) + '" aria-pressed="' + on + '" title="' + esc(p.m > 0 ? "Tap to sit him" : "Out: tap to bring him back") + '"><span class="nm">' + esc(p.name) + "</span><small>" +
            (playing ? (p.m > 0 ? Math.round(p.m) : Math.round(p.usual)) + " min" : p.m > 0 ? "sits" : "out") + '</small><i class="tnum">' + signed(imp, 1) + "</i></button>";
        }).join("") + "</div>";
    }
    function opts(sel) { return abbrs.map(function (n) { return '<option value="' + esc(n) + '"' + (n === sel ? " selected" : "") + ">" + esc(T[n].full) + "</option>"; }).join(""); }
    var out = "";
    if (h && a && c.home !== c.away) {
      var nh = c.roster === "healthy" && h.healthy != null ? h.healthy : h.net, na = c.roster === "healthy" && a.healthy != null ? a.healthy : a.net;
      var wh = wiOf(h), wa = wiOf(a); nh += wh.d; na += wa.d;
      var wiTxt = Object.keys(wa.tog).concat(Object.keys(wh.tog)).map(function (n) { var x = wa.rot.concat(wh.rot).filter(function (p) { return p.name === n; })[0]; return nbaShort(n) + (x && x.m > 0 ? " sits" : " back"); });
      var gp = ((h.pace || lp) + (a.pace || lp)) / 2, hc = c.neu ? 0 : hca * gp / 100, rest = (c.b2bA ? b2b : 0) - (c.b2bH ? b2b : 0);
      var sp = Math.round(((nh - na) * gp / lp + hc + rest) * 10) / 10, fav = sp >= 0 ? c.home : c.away, pw = normCdf(sp / P.sd);
      var g = games.filter(function (x) { return x.home_abbr === c.home && x.away_abbr === c.away; })[0], simTxt = "";
      if (g && g.our_spread != null) simTxt = '<div class="calc-mk">Tonight\u2019s full simulator: <b>' + esc(favTxt(g, g.our_spread)) + "</b>" + (g.mkt_spread != null ? " \u00b7 market " + esc(favTxt(g, g.mkt_spread)) : "") + " \u00b7 it also counts minutes, quarter patterns and travel</div>";
      out = '<div class="calc-out"><div class="calc-big">' + (Math.abs(sp) < .05 ? "Pick\u2019em" : esc(fav) + " " + MIN + Math.abs(sp).toFixed(1)) + "</div>" +
        "<div>" + esc(nbaNick(h.full)) + " win about <b>" + Math.round(pw * 100) + "%</b> \u00b7 " + esc(nbaNick(a.full)) + " " + Math.round((1 - pw) * 100) + "%</div>" +
        '<div class="calc-why">' + esc(c.home) + " " + signed(nh, 1) + " \u2212 " + esc(c.away) + " " + signed(na, 1) + (c.roster === "healthy" ? " (fully healthy" : " (tonight\u2019s rosters") + (wiTxt.length ? ", " + esc(wiTxt.join(", ")) : "") + ")" + " at a " + gp.toFixed(1) + "-possession pace" +
        (c.neu ? " \u00b7 neutral court" : " + " + hc.toFixed(1) + " home court") + (rest ? " " + (rest > 0 ? "+" : MIN) + " " + Math.abs(rest).toFixed(1) + " back-to-back" : "") + " = " + signed(sp, 1) + " for " + esc(c.home) + "</div>" + simTxt + "</div>";
    } else out = '<div class="calc-out"><div class="calc-why">Pick two different teams.</div></div>';
    return '<div class="panel calc"><h3>Matchup calculator</h3><p class="note">Our spread from the team ratings: home rating \u2212 away rating at the two teams\u2019 pace, plus ' + (hca * lp / 100).toFixed(1) + " for home court and " + b2b.toFixed(2) + " for a team on a back-to-back. Within about 0.3 points of the full 10,000-game simulator on average. Not a bet by itself.</p>" +
      '<div class="calc-row"><label>Away<select id="cAway">' + opts(c.away) + '</select></label><button type="button" class="chip" id="cSwap" aria-label="Swap home and away">\u21c4</button><label>Home<select id="cHome">' + opts(c.home) + "</select></label></div>" +
      '<div class="calc-row calc-opts"><label>Rosters<select id="cRoster"><option value="now"' + (c.roster !== "healthy" ? " selected" : "") + '>Tonight (injury report)</option><option value="healthy"' + (c.roster === "healthy" ? " selected" : "") + ">Everyone healthy</option></select></label>" +
      '<label class="chk"><input type="checkbox" id="cNeu"' + (c.neu ? " checked" : "") + '> Neutral court</label><label class="chk"><input type="checkbox" id="cB2bA"' + (c.b2bA ? " checked" : "") + "> " + esc(c.away) + ' on a back-to-back</label><label class="chk"><input type="checkbox" id="cB2bH"' + (c.b2bH ? " checked" : "") + "> " + esc(c.home) + " on a back-to-back</label></div>" +
      (h && a && c.home !== c.away ? '<div class="wi"><div class="wi-top"><b>What if?</b> Tap a player to sit him, or tap an injured player to bring him back. The number is how far his team\u2019s line moves if you tap him (\u2212 = worse without him); his minutes go to his teammates, the way the simulator does it' +
        (Object.keys(c.sit).some(function (k) { return c.sit[k]; }) ? ' · <button type="button" class="lnk" id="wiReset">Reset</button>' : "") + '</div><div class="wi-grid">' + wiCol(a) + wiCol(h) + "</div></div>" : "") + out + "</div>";
  }
  // ---------- college basketball: KenPom-style matchup calculator (projected score from the ratings) ----------
  function cbbCol(name) { var t = teamInfo(name); return t && t.c && /^[0-9a-f]{6}$/i.test(t.c) && t.c.toLowerCase() !== "ffffff" && t.c !== "000000" ? "#" + t.c : hue(name); }
  // projected score: each offense vs the other defense at the two teams' tempo, plus home court; totals carry this
  // season's scoring correction (the ratings run about a point high on totals)
  function cbbProj(R, a, h, neu, sd) {
    var L = R.league || {}, poss = h.tempo + a.tempo - L.tempo, hc = neu ? 0 : L.hca / 2, ta = (L.tadj || 0) / 2;
    var ph = h.adj_o + a.adj_d - L.base + hc, pa = a.adj_o + h.adj_d - L.base - hc, sh = ph * poss / 100 + ta, sa = pa * poss / 100 + ta;
    return { poss: poss, ph: ph, pa: pa, sh: sh, sa: sa, sp: Math.round((sh - sa) * 10) / 10, tot: Math.round((sh + sa) * 2) / 2, pw: normCdf((sh - sa) / (sd || L.sd || 11.5)) };
  }
  function cbbCalcHtml(R, P) {
    var T = {}; R.teams.forEach(function (t) { T[t.team] = t; });
    var names = R.teams.map(function (t) { return t.team; }).sort(function (a, b) { return a.localeCompare(b); });
    var L = R.league || {}, nT = R.teams.length, sd = L.sd || P.sd;
    var c = state.calc_cbb || (function () {
      var keys = Object.keys(R.games || {}).filter(function (k) { var p = k.split(" @ "); return T[p[0]] && T[p[1]]; });
      keys.sort(function (x, y) { var a = x.split(" @ "), b = y.split(" @ "); return (T[b[0]].net + T[b[1]].net) - (T[a[0]].net + T[a[1]].net); });
      var p = keys.length ? keys[0].split(" @ ") : [R.teams[1].team, R.teams[0].team], g = keys.length ? R.games[keys[0]] : null;
      return { away: p[0], home: p[1], neu: !!(g && g.neutral) };
    })();
    state.calc_cbb = c;
    var h = T[c.home], a = T[c.away];
    function opts(sel) { return names.map(function (n) { return '<option value="' + esc(n) + '"' + (n === sel ? " selected" : "") + ">" + esc(n) + "</option>"; }).join(""); }
    var hcPts = (L.hca || 0) * (L.tempo || 68) / 100;
    var head = '<div class="panel calc kpc-panel"><h3>Matchup calculator</h3><p class="note">Any two teams, any court. The projected score comes straight from the ratings: each offense against the other defense, at the two teams’ tempo, plus home court (about ' + hcPts.toFixed(1) + " pts; none on a neutral court). Box scores only, so it can differ from the betting line; only the picks on the card are bets.</p>" +
      '<div class="calc-row"><label>Away<select id="cAway">' + opts(c.away) + '</select></label><button type="button" class="chip" id="cSwap" aria-label="Swap home and away">⇄</button><label>Home<select id="cHome">' + opts(c.home) + "</select></label>" +
      '<label class="chk"><input type="checkbox" id="cNeu"' + (c.neu ? " checked" : "") + "> Neutral court</label></div>";
    if (!h || !a || c.home === c.away) return head + '<div class="calc-out"><div class="calc-why">Pick two different teams.</div></div></div>';
    var X = cbbProj(R, a, h, c.neu, sd), poss = X.poss, ph = X.ph, pa = X.pa, sh = X.sh, sa = X.sa, sp = X.sp, tot = X.tot, pw = X.pw;
    var favT = sp >= 0 ? h : a, mk = (R.games || {})[c.away + " @ " + c.home];
    function side(t, pts, win) {
      return '<div class="kp-side' + (win >= .5 ? " kfav" : "") + '">' + badge(t.team, null, "") + '<div class="kp-nm"><b>' + esc(t.team) + "</b><small>#" + t.rank + " · " + esc(t.record || "0-0") + (t.conf ? " · " + esc(t.conf) : "") + "</small></div>" +
        '<div class="kp-pts tnum">' + Math.round(pts) + '</div><div class="kp-wp tnum">' + Math.round(win * 100) + "% to win</div></div>";
    }
    function rk(n) { return n ? "<small>#" + n + "</small>" : ""; }
    function row(lbl, va, vh, better, fmt, ra, rh) {
      var ba = better && va != null && vh != null && (better > 0 ? va > vh : va < vh), bh = better && va != null && vh != null && (better > 0 ? vh > va : vh < va);
      return '<div class="kp-row"><span class="' + (ba ? "b" : "") + '">' + (va == null ? "—" : fmt(va)) + rk(ra) + "</span><i>" + lbl + '</i><span class="' + (bh ? "b" : "") + '">' + rk(rh) + (vh == null ? "—" : fmt(vh)) + "</span></div>";
    }
    function f1(v) { return (+v).toFixed(1); } function s1(v) { return signed(+v, 1); } function tx(v) { return esc(v); }
    var tape = '<div class="kp-tape">' + row("Rating", a.net, h.net, 1, s1, a.rank, h.rank) + row("Offense", a.adj_o, h.adj_o, 1, f1, a.o_rank, h.o_rank) +
      row("Defense", a.adj_d, h.adj_d, -1, f1, a.d_rank, h.d_rank) + row("Tempo", a.tempo, h.tempo, 0, f1, a.t_rank, h.t_rank) +
      row("Schedule", a.sos, h.sos, 1, s1, a.sos_rank, h.sos_rank) + row("Luck", a.luck, h.luck, 0, s1) + row("Record", a.record, h.record, 0, tx) + "</div>";
    // the matchup that decides it: which offense gains most on the other defense
    var eh = ph - L.mu, ea = pa - L.mu;
    var key = '<div class="kp-key"><b>' + esc(h.team) + "</b> projects " + f1(ph) + " points per 100 possessions against this defense (" + signed(eh, 1) + " vs average), <b>" + esc(a.team) + "</b> " + f1(pa) + " (" + signed(ea, 1) + "), over about " + Math.round(poss) + " possessions.</div>";
    var mkTxt = "";
    if (mk && mk.line_spread != null) {
      var ls = mk.line_spread, diff = Math.round((sp + ls) * 10) / 10;
      mkTxt = '<div class="calc-mk">Today’s line: <b>' + esc(Math.abs(ls) < .05 ? "Pick’em" : (ls < 0 ? c.home : c.away) + " " + MIN + u(Math.abs(ls))) + "</b>" + (mk.line_total != null ? " · total " + u(mk.line_total) : "") +
        (Math.abs(diff) >= 0.5 ? " · the ratings alone are " + u(Math.abs(diff)) + " pts higher on " + esc(diff > 0 ? c.home : c.away) : " · the ratings agree") + ". The picks use the full market model, not this.</div>";
    }
    return head + '<div class="kp-out"><div class="kp-score">' + side(a, sa, 1 - pw) +
      '<div class="kp-mid"><i>Projected</i><b>' + (Math.abs(sp) < .05 ? "Pick’em" : esc(abbr(favT.team)) + " " + MIN + Math.abs(sp).toFixed(1)) + "</b><small>Total " + u(tot) + "</small><small>" + Math.round(poss) + " poss" + (c.neu ? " · neutral" : "") + "</small></div>" +
      side(h, sh, pw) + "</div>" +
      '<div class="kp-bar" style="--a:' + esc(cbbCol(a.team)) + ";--h:" + esc(cbbCol(h.team)) + '" title="Win chance"><i style="width:' + (100 * (1 - pw)).toFixed(1) + '%"></i></div>' +
      '<div class="kp-fair"><span>Fair price <b>' + esc(abbr(a.team)) + " " + fairML(1 - pw) + "</b></span><span><b>" + esc(abbr(h.team)) + " " + fairML(pw) + "</b></span></div>" +
      tape + key + mkTxt + "</div></div>";
  }
  function rkColState(P) { if (!(P.key in RK_COLS)) { var v = null; try { v = JSON.parse(storeGet(P.key) || "null"); } catch (e) {} RK_COLS[P.key] = v && typeof v === "object" ? v : null; } return RK_COLS[P.key]; }
  function rkOn(P, c) { var st = rkColState(P); return !!(c.fixed || (st && st[c.k] != null ? st[c.k] : c.d)); }
  function recPct(s) { var m = /^(\d+)-(\d+)(?:-(\d+))?/.exec(String(s || "")); if (!m) return null; var w = +m[1], l = +m[2], t = +(m[3] || 0), n = w + l + t; return n ? (w + t / 2) / n : null; }
  function rkVal(t, c) { var v = t[c.k]; if (c.t === "rec") return recPct(v); if (c.t === "txt") return v == null ? "" : String(v).toLowerCase(); return v == null ? null : +v; }
  function heat(v) { if (v == null || isNaN(v) || Math.abs(v) < 0.3) return ""; var a = Math.min(1, Math.abs(v) / 6) * 0.26; return "background:" + (v > 0 ? "rgba(47,210,122," : "rgba(255,77,94,") + a.toFixed(3) + ")"; }
  function rkCell(t, c, maxNet) {
    var v = t[c.k];
    if (c.t === "bar") { var w = Math.max(4, Math.round(Math.abs(v || 0) / maxNet * 64)); return '<td><div class="nbar2"><b class="tnum">' + signed(v || 0, 1) + '</b><i class="' + (v >= 0 ? "pos" : "neg") + '" style="width:' + w + 'px"></i></div></td>'; }
    if (c.t === "move") return '<td class="mv">' + (v == null || !v ? '<span class="flat">–</span>' : v > 0 ? '<span class="up">▲' + v + "</span>" : '<span class="down">▼' + Math.abs(v) + "</span>") + "</td>";
    if (v == null || v === "") return '<td class="ra"></td>';
    if (c.t === "kp") { var rkn = t[c.rk], nt = ((state.ratings && state.ratings.teams) || []).length || 360, q = rkn ? (rkn - 1) / Math.max(1, nt - 1) : .5;
      return '<td class="ra hc kpc" style="' + (c.nh ? "" : heat((.5 - q) * 12)) + '">' + (+v).toFixed(1) + (rkn ? '<small class="kr">' + rkn + "</small>" : "") + "</td>"; }
    if (c.t === "sg") return '<td class="ra hc" style="' + (c.nh ? "" : heat(+v * (c.hs || 1))) + '">' + signed(+v, 1) + "</td>";
    if (c.t === "e3") return '<td class="ra hc" style="' + heat(+v * (c.hs || 1)) + '">' + (v > 0 ? "+" : v < 0 ? MIN : "") + Math.abs(+v).toFixed(3) + "</td>";
    if (c.t === "int") return '<td class="ra">' + Math.round(+v) + "</td>";
    if (c.t === "n1") return '<td class="ra">' + (+v).toFixed(1) + "</td>";
    if (c.t === "rec") return '<td class="ra">' + esc(v) + "</td>";
    return '<td class="nw">' + esc(v) + "</td>";
  }
  function normCdf(z) { var t = 1 / (1 + 0.2316419 * Math.abs(z)), d = 0.3989423 * Math.exp(-z * z / 2), p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274)))); return z > 0 ? 1 - p : p; }
  function calcHtml(R, P) {
    var T = {}; R.teams.forEach(function (t) { T[t.team] = t; });
    var names = R.teams.map(function (t) { return t.team; }).sort();
    var ck = "calc_" + state.sport;
    var c = state[ck] || (function () { var keys = Object.keys(R.games || {}).filter(function (g) { var p = g.split(" @ "); return T[p[0]] && T[p[1]]; }), p = keys.length ? keys[0].split(" @ ") : null; return { away: p ? p[0] : names[1], home: p ? p[1] : names[0], neu: false }; })();
    state[ck] = c;
    var hfa = R.hfa != null ? +R.hfa : (state.sport === "nfl" ? 2.4 : 1.9), h = T[c.home], a = T[c.away];
    function opts(sel) { return names.map(function (n) { var nn = shortName(n); return '<option value="' + esc(n) + '"' + (n === sel ? " selected" : "") + ">" + esc(n) + (nn && nn !== n ? " · " + esc(nn) : "") + "</option>"; }).join(""); }
    var out = "";
    if (h && a && c.home !== c.away) {
      var gapS = R.sc_coef != null && h.scoring != null && a.scoring != null ? h.scoring - a.scoring : null;
      var scAdj = gapS != null ? R.sc_coef * gapS * Math.abs(gapS) / (R.sc_div || 30) : 0;
      var qh = c.qb_home && h.qb_adj ? -h.qb_adj : 0, qa = c.qb_away && a.qb_adj ? -a.qb_adj : 0, hn = (h.net || 0) + qh, an = (a.net || 0) + qa;
      var sp = Math.round((hn - an + (c.neu ? 0 : hfa) + scAdj) * 10) / 10, fav = sp >= 0 ? c.home : c.away, pw = normCdf(sp / P.sd);
      var mk = (R.games || {})[c.away + " @ " + c.home], mkTxt = "";
      if (mk && mk.line_spread != null) { var ls = mk.line_spread, diff = Math.round((sp - (-ls)) * 10) / 10;
        mkTxt = '<div class="calc-mk">This week’s line: <b>' + esc(Math.abs(ls) < .05 ? "Pick’em" : (ls < 0 ? c.home : c.away) + " " + MIN + u(Math.abs(ls))) + "</b>" + (Math.abs(diff) >= 0.5 ? " · we’re " + u(Math.abs(diff)) + " pts higher on " + esc(diff > 0 ? c.home : c.away) : " · we agree") + "</div>"; }
      out = '<div class="calc-out"><div class="calc-big">' + (Math.abs(sp) < .05 ? "Pick’em" : esc(fav) + " " + MIN + Math.abs(sp).toFixed(1)) + "</div>" +
        "<div>" + esc(c.home) + " wins about <b>" + Math.round(pw * 100) + "%</b> · " + esc(c.away) + " " + Math.round((1 - pw) * 100) + "%</div>" +
        '<div class="calc-why">' + esc(c.home) + " " + signed(hn, 1) + " − " + esc(c.away) + " " + signed(an, 1) + (qh || qa ? " (no QB adjustment for " + esc(qh && qa ? "either team" : qh ? c.home : c.away) + ")" : "") + (c.neu ? " · neutral field" : " + " + hfa.toFixed(1) + " home field") +
        (gapS != null && Math.abs(scAdj) >= 0.05 ? " " + (scAdj > 0 ? "+" : MIN) + " " + Math.abs(scAdj).toFixed(1) + " scoring adj." : "") + " = " + signed(sp, 1) + " for " + esc(c.home) + "</div>" + mkTxt + "</div>";
    } else out = '<div class="calc-out"><div class="calc-why">Pick two different teams.</div></div>';
    return '<div class="panel calc"><h3>Matchup calculator</h3><p class="note">Our spread from the ratings: home rating − away rating + ' + hfa.toFixed(1) + " for home field (none on a neutral field)" + (R.sc_coef != null ? ", plus a small scoring-style adjustment, same as the sheet" : "") + ". Stats only, so it can differ from the betting line; only the proven setups on the card are bets.</p>" +
      '<div class="calc-row"><label>Away<select id="cAway">' + opts(c.away) + '</select></label><button type="button" class="chip" id="cSwap" aria-label="Swap home and away">⇄</button><label>Home<select id="cHome">' + opts(c.home) + "</select></label>" +
      '<label class="chk"><input type="checkbox" id="cNeu"' + (c.neu ? " checked" : "") + "> Neutral field</label></div>" +
      (h && a && c.home !== c.away && ((a.qb_adj && a.qb) || (h.qb_adj && h.qb)) ? '<div class="calc-row calc-opts">' + [["away", a], ["home", h]].map(function (x) {
        var t = x[1]; if (!t.qb_adj || !t.qb) return "";
        return '<label class="chk"><input type="checkbox" data-qb="' + x[0] + '"' + (c["qb_" + x[0]] ? " checked" : "") + "> " + esc(t.team) + " as it\u2019s played so far, without the adjustment for " + esc(t.qb) + " starting (" + signed(t.qb_adj, 1) + ")</label>";
      }).join("") + "</div>" : "") + out + "</div>";
  }
  function weekTag() { var R = state.ratings || {}; return (R.season || "") + "_Week_" + (R.week || ""); }
  function rankingsCsv(R, cols) {
    var hdr = ["Rank", "Team"].concat(cols.map(function (c) { return c.l; }));
    var rows = R.teams.slice().sort(function (a, b) { return a.rank - b.rank; }).map(function (t) {
      return [t.rank, t.team].concat(cols.map(function (c) { var v = t[c.k]; return v == null ? "" : c.t === "move" ? (v > 0 ? "+" + v : v) : v; }));
    });
    return [hdr].concat(rows).map(function (r) { return r.map(function (x) { x = String(x); return /[",\n]/.test(x) ? '"' + x.replace(/"/g, '""') + '"' : x; }).join(","); }).join("\r\n");
  }
  function saveBlob(blob, name) { var a = document.createElement("a"), url = URL.createObjectURL(blob); a.href = url; a.download = name; document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 1500); }
  function downloadSheet(btn) {
    var R = state.ratings || {}, sp = isNBA() ? "nba" : isCBB() ? "cbb" : state.sport === "nfl" ? "nfl" : "cfb", path = sp === "nba" || sp === "cbb" ? "sheets/" + sp + "/" + state.data.date + ".xlsx" : "sheets/" + sp + "/" + R.season + "-w" + pad(+R.week) + ".xlsx";
    if (!SB || !isMember()) { openAuth(AUTH.user ? "login" : "signup"); return; }
    var old = btn.innerHTML; btn.disabled = true; btn.textContent = "Preparing…";
    SB.from("member_files").select("body").eq("path", path).maybeSingle().then(function (r) {
      btn.disabled = false; btn.innerHTML = old;
      var b = r && r.data && r.data.body;
      if (!b || !b.b64) { alert("This week’s sheet isn’t posted yet. It goes up with the next notebook run."); return; }
      var bin = atob(b.b64), arr = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
      saveBlob(new Blob([arr], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }), b.name || ("Sheet_" + weekTag() + ".xlsx"));
    }, function () { btn.disabled = false; btn.innerHTML = old; alert("Couldn’t download the sheet. Try again in a minute."); });
  }
  function renderRankings(el) {
    var P = rkCfg(), nba = P.kind === "nba", R = nba ? nbaRankData() : state.ratings, cfb = !nba && state.sport !== "nfl";
    if (!R) { el.innerHTML = '<div class="empty"><h2>No rankings yet</h2><p>Rankings post with the daily board.</p></div>'; return; }
    if (state.tpage) return renderTeamPage(el, P, nba, R, state.tpage);
    if ((state["rkmode_" + state.sport] || "power") === "outlook") return renderOutlook(el, P, nba, R);
    if (state.sport === "nfl" && state["rkmode_nfl"] === "style" && !nba) return renderStyle(el, P, R);
    var plays = {};
    if (nba) (state.data.games || []).forEach(function (g) { plays[g.home_abbr] = 1; plays[g.away_abbr] = 1; });
    else (state.data.bets || []).forEach(function (b) { if (rated(b).stake) { plays[b.away] = 1; plays[b.home] = 1; } });
    var anyPlays = Object.keys(plays).length > 0;
    R.teams.forEach(function (t) {
      if (t.move == null && !nba) { var pv = prevOf(t.team); if (pv) t.move = pv.rank - t.rank; }
      if (t.gap == null && t.market != null && t.net != null) t.gap = Math.round((t.net - t.market) * 10) / 10;
    });
    var cols = P.cols.filter(function (c) { return c.fixed || R.teams.some(function (t) { return t[c.k] != null && t[c.k] !== ""; }); });
    var byK = {}; cols.forEach(function (c) { byK[c.k] = c; });
    var shown = cols.filter(function (c) { return rkOn(P, c); });
    var srt = state["rsort_" + state.sport] || { k: "rank", dir: 1 }, sc = byK[srt.k];
    var confs = {}; R.teams.forEach(function (t) { if (t.conf) confs[t.conf] = 1; }); var hasConf = cfb && Object.keys(confs).length > 0;
    var q = state.tq.trim().toLowerCase();
    var list = R.teams.filter(function (t) { return (!q || (t.team + " " + (t.full || shortName(t.team) || "") + " " + (t.qb || "") + " " + (t.conf || "") + " " + (t.best || "") + " " + (t.outFull || "")).toLowerCase().indexOf(q) >= 0) && (!state.tplays || plays[t.team]) && (!hasConf || state.tconf === "all" || t.conf === state.tconf); }).slice();
    list.sort(function (a, b) {
      if (!sc) return (a.rank - b.rank) * srt.dir;
      var x = rkVal(a, sc), y = rkVal(b, sc);
      if (x == null || x === "") return 1; if (y == null || y === "") return -1;
      return (x < y ? -1 : x > y ? 1 : a.rank - b.rank) * srt.dir;
    });
    var maxNet = Math.max.apply(null, R.teams.map(function (t) { return Math.abs(t.net || 0); })) || 1;
    var movers = R.teams.filter(function (t) { return t.move; }).slice().sort(function (a, b) { return b.move - a.move; });
    var climb = R.teams.filter(function (t) { return t.since != null; }).slice().sort(function (a, b) { return b.since - a.since; });
    var gaps = R.teams.filter(function (t) { return t.gap != null; }).slice().sort(function (a, b) { return b.gap - a.gap; });
    function nickOf(t) { if (nba) return nbaNick(t.full); var nn = shortName(t.team); return nn && nn !== t.team ? nn : ""; }
    function bdg(t) { return nba ? badge(t.team, t.team, "sm", tc(t.team, t.full)) : badge(t.team, cfb ? null : t.team, "sm"); }
    var hurt = nba ? R.teams.filter(function (t) { return t.missing_pts != null && t.missing_pts < -0.4; }).slice().sort(function (a, b) { return a.missing_pts - b.missing_pts; }) : [];
    function mini(title, arr, fmt, cls) { return arr.length ? '<div class="ins"><i>' + title + "</i>" + arr.slice(0, 3).map(function (t) { return "<div>" + bdg(t) + "<b>" + esc(t.team) + ' <small class="nick">' + esc(nickOf(t)) + '</small></b><span class="tnum ' + cls + '">' + fmt(t) + "</span></div>"; }).join("") + "</div>" : ""; }
    function th(c) { var on = srt.k === c.k, arrow = on ? (srt.dir > 0 ? " ▴" : " ▾") : ""; return '<th class="' + (c.t === "txt" || c.t === "bar" || c.t === "move" ? "" : "ra") + '"' + (c.tip || RK_TIPS[c.k] ? ' title="' + esc(c.tip || RK_TIPS[c.k]) + '"' : "") + '><button type="button" class="ths' + (on ? " on" : "") + '" data-sortk="' + c.k + '">' + esc(c.l) + arrow + "</button></th>"; }
    var groups = P.groups.map(function (g) {
      var cs = g[1].filter(function (k) { return byK[k]; }); if (!cs.length) return "";
      return '<div class="cg"><span class="cg-l">' + g[0] + "</span>" + cs.map(function (k) { var c = byK[k], on = rkOn(P, c); return '<button type="button" class="tog' + (on ? " on" : "") + '" data-col="' + k + '" aria-pressed="' + on + '">' + (on ? "✓ " : "+ ") + esc(c.l) + "</button>"; }).join("") + "</div>";
    }).join("");
    var isMem = isMember();
    var dl = '<div class="dls"><button type="button" class="dlb" id="dlCsv">' + DL_ICO + '<span class="lg">Rankings </span>.csv</button>' +
      (AUTH.on ? '<button type="button" class="dlb' + (isMem ? "" : " lockd") + '" id="dlXlsx" title="' + (isMem ? "This week’s full spreadsheet" : "Members can download this week’s full spreadsheet") + '">' + (isMem ? DL_ICO : LOCK_ICO) + '<span class="lg">' + (nba || isCBB() ? "Today\u2019s " : "Week " + esc(R.week) + " ") + "</span>sheet .xlsx</button>" : "") + "</div>";
    el.innerHTML = (isCBB() ? "" : rkModeSeg()) + '<div class="nflr' + (isCBB() ? " cbbr" : "") + '"><div class="nflr-top"><div class="panel"><h3>' + esc(R.title || (P.name + " power rankings")) + '</h3><p class="note">' + P.note + "</p>" +
      '<div class="insights">' + mini("Biggest risers", movers, function (t) { return "▲" + t.move; }, "up") + (nba && gaps.length ? "" : mini("Biggest fallers", movers.slice().reverse().filter(function (t) { return t.move < 0; }), function (t) { return "▼" + Math.abs(t.move); }, "down")) +
      (nba ? mini("Hurt most by injuries", hurt, function (t) { return signed(t.missing_pts, 1); }, "down") + (gaps.length ? mini("We like more than the market", gaps, function (t) { return signed(t.gap, 1); }, "up") : "") : cfb && gaps.length ? mini("We like more than the market", gaps, function (t) { return signed(t.gap, 1); }, "up") : mini(isCBB() ? "Most improved since preseason" : "Most improved since Week 1", climb, function (t) { return signed(t.since, 1); }, "up")) + "</div></div>" + (nba ? nbaCalcHtml(R, P) : P.kind === "cbb" ? cbbCalcHtml(R, P) : calcHtml(R, P)) + "</div>" +
      '<div class="panel tablep"><div class="tbar"><input class="search" id="tq" type="search" placeholder="' + (nba ? "Search team or player" : cfb ? "Search team or conference" : "Search team or QB") + '" value="' + esc(state.tq) + '" aria-label="Search">' +
      (hasConf ? '<select class="sel" id="tconf" aria-label="Conference"><option value="all">All conferences</option>' + Object.keys(confs).sort().map(function (c) { return '<option' + (c === state.tconf ? " selected" : "") + ">" + esc(c) + "</option>"; }).join("") + "</select>" : "") +
      (anyPlays ? '<button type="button" class="chip" id="tplays" aria-pressed="' + !!state.tplays + '">' + (nba ? "Playing today" : wkCard()) + "</button>" : "") +
      '<button type="button" class="chip colbtn" id="colsBtn" aria-expanded="' + !!state.colsOpen + '">Columns · ' + shown.length + " of " + cols.length + "</button>" + dl + "</div>" +
      '<div class="colgroups' + (state.colsOpen ? " open" : "") + '">' + groups + '<div class="cg cg-q"><button type="button" class="lnk2" data-cols="core">Core columns</button><button type="button" class="lnk2" data-cols="all">Show all</button></div></div>' +
      '<div class="scroll" tabindex="0" role="region" aria-label="Table, scrolls sideways"><table class="tt nflt"><thead><tr><th class="ra"><button type="button" class="ths' + (srt.k === "rank" ? " on" : "") + '" data-sortk="rank">#' + (srt.k === "rank" ? (srt.dir > 0 ? " ▴" : " ▾") : "") + "</button></th><th>Team</th>" + shown.map(th).join("") + "</tr></thead><tbody>" +
      list.map(function (t) {
        var cell = '<div class="tcell1">' + bdg(t) + "<b>" + esc(t.team) + '</b><small class="nick">' + esc(nickOf(t)) + "</small>" + (plays[t.team] ? '<span class="oncard" title="' + (nba ? "Plays today" : wkCard()) + '">' + (nba ? "today" : "card") + "</span>" : "") +
          '<span class="pl-tog">\u203a</span></div>';
        return "<tr" + (plays[t.team] ? ' class="onslate"' : "") + '><td class="ra rkc">' + t.rank + "</td>" +
          '<td><button type="button" class="tbtn" data-tpage="' + esc(t.team) + '" title="Open the team page">' + cell + "</button></td>" +
          shown.map(function (c) { return rkCell(t, c, maxNet); }).join("") + "</tr>";
      }).join("") + "</tbody></table></div>" + (list.length ? "" : '<p class="note">No teams match.</p>') + "</div></div>";
    el.querySelectorAll("[data-sortk]").forEach(function (b) { b.addEventListener("click", function () {
      var k = b.getAttribute("data-sortk"), c = byK[k];
      state["rsort_" + state.sport] = srt.k === k ? { k: k, dir: -srt.dir } : { k: k, dir: k === "rank" ? 1 : c && (c.asc || c.t === "txt") ? 1 : -1 };
      render();
    }); });
    document.getElementById("colsBtn").addEventListener("click", function () { state.colsOpen = !state.colsOpen; render(); });
    function saveCols(st) { RK_COLS[P.key] = st; storeSet(P.key, JSON.stringify(st)); render(); }
    el.querySelectorAll("[data-col]").forEach(function (b) { b.addEventListener("click", function () {
      var k = b.getAttribute("data-col"), st = rkColState(P) || {}; st[k] = !rkOn(P, byK[k]); saveCols(st);
    }); });
    el.querySelectorAll("[data-cols]").forEach(function (b) { b.addEventListener("click", function () {
      var all = b.getAttribute("data-cols") === "all", st = {}; cols.forEach(function (c) { if (!c.fixed) st[c.k] = all ? true : !!c.d; }); saveCols(st);
    }); });
    document.getElementById("dlCsv").addEventListener("click", function () { saveBlob(new Blob(["\ufeff" + rankingsCsv(R, cols)], { type: "text/csv;charset=utf-8" }), P.name + "_Rankings_" + (nba || isCBB() ? state.data.date : weekTag()) + ".csv"); });
    bindTeamLinks(el); bindRkMode(el);
    [["cRoster", "roster", "value"], ["cB2bA", "b2bA", "checked"], ["cB2bH", "b2bH", "checked"]].forEach(function (x) { var e = document.getElementById(x[0]); if (e) e.addEventListener("change", function () { state.calc_nba[x[1]] = e[x[2]]; if (x[1] === "roster") state.calc_nba.sit = {}; render(); }); });
    el.querySelectorAll("[data-wi]").forEach(function (b) { b.addEventListener("click", function () { var k = b.getAttribute("data-wi"), s = state.calc_nba.sit; s[k] = !s[k]; if (!s[k]) delete s[k]; render(); }); });
    var wr = document.getElementById("wiReset"); if (wr) wr.addEventListener("click", function () { state.calc_nba.sit = {}; render(); });
    el.querySelectorAll("[data-qb]").forEach(function (b) { b.addEventListener("change", function () { var c = state["calc_" + state.sport]; c["qb_" + b.getAttribute("data-qb")] = b.checked; render(); }); });
    var dx = document.getElementById("dlXlsx"); if (dx) dx.addEventListener("click", function () { downloadSheet(dx); });
    if (hasConf) document.getElementById("tconf").addEventListener("change", function (e) { state.tconf = e.target.value; render(); });
    if (anyPlays) document.getElementById("tplays").addEventListener("click", function () { state.tplays = !state.tplays; render(); });
    var tq = document.getElementById("tq");
    tq.addEventListener("input", function () { state.tq = tq.value; var pos = tq.selectionStart; render(); var n = document.getElementById("tq"); n.focus(); try { n.setSelectionRange(pos, pos); } catch (e) {} });
    var ck = "calc_" + state.sport;
    function cset(k, v) { state[ck][k] = v; render(); }
    document.getElementById("cAway").addEventListener("change", function (e) { cset("away", e.target.value); });
    document.getElementById("cHome").addEventListener("change", function (e) { cset("home", e.target.value); });
    document.getElementById("cNeu").addEventListener("change", function (e) { cset("neu", e.target.checked); });
    document.getElementById("cSwap").addEventListener("click", function () { var c = state[ck], n = {}; for (var k in c) n[k] = c[k]; n.home = c.away; n.away = c.home; n.b2bH = c.b2bA; n.b2bA = c.b2bH; state[ck] = n; render(); });
  }
  var DL_ICO = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 4v11"/><path d="M7 10l5 5 5-5"/><path d="M5 20h14"/></svg>';
  function renderTeams(el) {
    var R = state.ratings;
    if (R && R.teams && R.teams.length) return renderRankings(el);
    if (!R || !R.teams) { el.innerHTML = '<div class="empty"><h2>No ratings for this week</h2><p>Team ratings post with the weekly card.</p></div>'; return; }
    var plays = {}; state.data.bets.forEach(function (b) { if (rated(b).stake) { plays[b.away] = 1; plays[b.home] = 1; } });
    var confs = {}; R.teams.forEach(function (t) { if (t.conf) confs[t.conf] = 1; }); var hasConf = Object.keys(confs).length > 0, hasMkt = R.teams.some(function (t) { return t.market != null; }), hasEpa = R.teams.some(function (t) { return t.off_epa != null; });
    var rows = R.teams.map(function (t) { var p = prevOf(t.team); return { t: t, move: p ? p.rank - t.rank : null, gap: t.market != null ? t.net - t.market : null }; });
    // three quick reads at the top: who climbed, and where the model and the market disagree most
    var movers = rows.filter(function (r) { return r.move != null; }).sort(function (a, b) { return b.move - a.move; });
    var under = rows.filter(function (r) { return r.gap != null; }).sort(function (a, b) { return b.gap - a.gap; });
    function mini(title, list, fmt, cls) { return '<div class="ins"><i>' + title + "</i>" + list.slice(0, 3).map(function (r) { return '<div>' + badge(r.t.team, null, "sm") + "<b>" + esc(r.t.team) + '</b><span class="tnum ' + cls + '">' + fmt(r) + "</span></div>"; }).join("") + "</div>"; }
    var q = state.tq.trim().toLowerCase();
    var list = rows.filter(function (r) { return (state.tconf === "all" || r.t.conf === state.tconf) && (!q || r.t.team.toLowerCase().indexOf(q) >= 0) && (!state.tplays || plays[r.t.team]); });
    var key = state.tsort;
    list.sort(function (a, b) {
      if (key === "gap") return (b.gap == null ? -99 : b.gap) - (a.gap == null ? -99 : a.gap);
      if (key === "move") return (b.move == null ? -999 : b.move) - (a.move == null ? -999 : a.move);
      return (b.t[key] || 0) - (a.t[key] || 0);
    });
    var maxNet = Math.max.apply(null, R.teams.map(function (t) { return Math.abs(t.net || 0); })) || 1;
    var html = '<div class="cards"><div class="panel"><h3>' + esc(R.title || "Power ratings") + '</h3><p class="note">' + (state.sport === "nfl" ? "Rating is points better than an average NFL team on a neutral field, from the stats alone (offense, defense, special teams and the projected starting QB)." : "Net is points better than an average FBS team on a neutral field. Market is the rating implied by past closing lines; a big gap means the model and the books disagree about a team.") + "</p>" +
      '<div class="insights">' + (movers.length ? mini("Biggest risers", movers, function (r) { return "\u25b2" + r.move; }, "up") + mini("Biggest fallers", movers.slice().reverse(), function (r) { return "\u25bc" + Math.abs(r.move); }, "down") : "") +
      (under.length ? mini("Model likes more than market", under, function (r) { return "+" + r.gap.toFixed(1); }, "up") +
      mini("Market likes more than model", under.slice().reverse(), function (r) { return MIN + Math.abs(r.gap).toFixed(1); }, "down") : "") + "</div></div>" +
      '<div class="panel"><div class="filters" style="margin-bottom:10px">' + segHtml("tsort", TSORT_ALL.filter(function (o) { return (o[0] !== "gap" || hasMkt) && (o[0] !== "move" || movers.length); }), state.tsort, "Sort") +
      (hasConf ? '<select class="sel" id="tconf" aria-label="Conference"><option value="all">All conferences</option>' + Object.keys(confs).sort().map(function (c) { return '<option' + (c === state.tconf ? " selected" : "") + ">" + esc(c) + "</option>"; }).join("") + "</select>" : "") +
      '<button type="button" class="chip" id="tplays" aria-pressed="' + !!state.tplays + '">On this week\u2019s card</button>' +
      '<input class="search" id="tq" type="search" placeholder="Search team" value="' + esc(state.tq) + '" aria-label="Search team"></div>' +
      '<div class="scroll" tabindex="0" role="region" aria-label="Table, scrolls sideways"><table class="tt"><thead><tr><th class="ra">#</th><th></th><th>Team</th><th>' + (state.sport === "nfl" ? "Rating" : "Net") + '</th><th class="ra">Off</th><th class="ra">Def</th>' + (hasMkt ? '<th class="ra">Market</th><th class="ra">Model\u2212Mkt</th>' : "") + (hasEpa ? '<th class="ra">Off EPA</th><th class="ra">Def EPA</th>' : "") + (state.sport === "nfl" ? '<th>QB</th><th class="ra">Record</th><th class="ra">ATS</th>' : "") + "</tr></thead><tbody>" +
      list.map(function (r) {
        var t = r.t, w = Math.min(50, Math.abs(t.net) / maxNet * 50);
        return "<tr" + (plays[t.team] ? ' class="onslate"' : "") + '><td class="ra rkc">' + t.rank + "</td>" +
          '<td class="mv">' + (r.move == null || !r.move ? '<span class="flat">\u2013</span>' : r.move > 0 ? '<span class="up">\u25b2' + r.move + "</span>" : '<span class="down">\u25bc' + Math.abs(r.move) + "</span>") + "</td>" +
          '<td><div class="tcell">' + badge(t.team, null, "sm") + "<div><b>" + esc(t.team) + "</b><small>" + esc(t.conf || "") + (plays[t.team] ? (t.conf ? " \u00b7 " : "") + '<span class="acc">on the card</span>' : "") + "</small></div></div></td>" +
          '<td><div class="netbar"><span class="' + (t.net >= 0 ? "pos" : "neg") + '" style="' + (t.net >= 0 ? "left:50%" : "right:50%") + ";width:" + w + '%"></span><b class="tnum">' + (t.net > 0 ? "+" : t.net < 0 ? MIN : "") + Math.abs(t.net).toFixed(1) + "</b></div></td>" +
          '<td class="ra">' + (t.off == null ? "" : signed(t.off, 1)) + '</td><td class="ra">' + (t.def == null ? "" : signed(t.def, 1)) + "</td>" +
          (hasMkt ? '<td class="ra">' + (t.market == null ? "\u2014" : signed(t.market, 1)) + "</td>" +
          '<td class="ra ' + (r.gap > 2 ? "up" : r.gap < -2 ? "down" : "") + '">' + (r.gap == null ? "\u2014" : signed(r.gap, 1)) + "</td>" : "") +
          (hasEpa ? '<td class="ra">' + (t.off_epa == null ? "" : signed(t.off_epa, 3)) + '</td><td class="ra">' + (t.def_epa == null ? "" : signed(t.def_epa, 3)) + "</td>" : "") +
          (state.sport === "nfl" ? "<td>" + esc(t.qb || "") + '</td><td class="ra">' + esc(t.record || "") + '</td><td class="ra">' + esc(t.ats || "") + "</td>" : "") + "</tr>";
      }).join("") + "</tbody></table></div>" +
      (list.length ? "" : '<p class="note">No teams match.</p>') + "</div></div>";
    el.innerHTML = html;
    el.querySelectorAll("[data-seg]").forEach(function (b) { b.addEventListener("click", function () { state[b.getAttribute("data-seg")] = b.getAttribute("data-val"); render(); }); });
    if (hasConf) document.getElementById("tconf").addEventListener("change", function (e) { state.tconf = e.target.value; render(); });
    document.getElementById("tplays").addEventListener("click", function () { state.tplays = !state.tplays; render(); });
    var tq = document.getElementById("tq");
    tq.addEventListener("input", function () { state.tq = tq.value; var pos = tq.selectionStart; render(); var n = document.getElementById("tq"); n.focus(); try { n.setSelectionRange(pos, pos); } catch (e) {} });
  }

  // ---------- ratings ----------
  function renderCbbStars(el) {
    var d = state.data, S = d.setups || [], byS = {}, today = {};
    ((d.record && d.record.by_setup) || []).forEach(function (r) { byS[r.name] = r; });
    (d.bets || []).forEach(function (b) { b.setups.forEach(function (x) { today[x.name] = (today[x.name] || 0) + 1; }); });
    function wl(str) { var m = /(\d+)-(\d+)/.exec(str || ""); return m ? { w: +m[1], l: +m[2], n: +m[1] + +m[2], r: +m[1] / (+m[1] + +m[2]) } : null; }
    var lo = .45, hi = .70; function X(v) { return Math.max(0, Math.min(100, (v - lo) / (hi - lo) * 100)); }
    function bar(yrs, kind, str) {
      var x = wl(str); if (!x) return "";
      return '<div class="cs-b"><span><b>' + esc(String(yrs || "").replace("-", "–")) + "</b><small>" + kind + '</small></span><div class="gbar"><i class="' + (x.r < .524 ? "lo" : "") + '" style="width:' + X(x.r).toFixed(1) + '%"></i><span class="be" style="left:' + X(.524) + '%"></span></div><span><b>' + pct(x.r) + "</b> · " + x.w + "–" + x.l + "</span></div>";
    }
    var real = S.filter(function (x) { return !x.paper; }).sort(function (a, b) { return b.stars - a.stars; }), paper = S.filter(function (x) { return x.paper; });
    var tiers = real.map(function (x) {
      var e = wl(x.exam);
      return '<div class="cs-tier">' + starsHtml(x.stars) + "<b>" + esc(String(x.edge || x.where).replace("-", "\u2013")) + '</b><span class="st2">' + esc(x.name) + "</span><small>" + (e ? "Held-out seasons: " + pct(e.r) + " over " + e.n + " bets" : "") + (x.honest ? " · expect about " + pct(x.honest) : "") + '</small><span class="stk">' + (x.stake_txt || u(x.stake) + "u") + "</span></div>";
    }).join("") + '<div class="cs-tier paper"><span class="stars"><span class="off">★★★★★</span></span><b>Watch</b><span class="st2">Paper picks</span><small>Ideas we grade before risking anything. Shown on the card, never staked.</small><span class="stk">0u</span></div>';
    var steps = '<div class="cs-steps">' +
      "<div><b>One model makes every pick</b>The market model starts from our luck-adjusted team ratings and adds what tends to move college lines: shooting luck, schedule, travel and rest, how far a team has drifted from its preseason rating, and what the market itself is doing (sharp books vs the rest, the move since the open). It estimates how many points a side beats the line by.</div>" +
      "<div><b>Stars = size of that edge</b>Under 1.5 points is no bet. 1.5–2 points is three stars, 2–3 is four, 3 or more is five. The bigger the edge, the more often it has won, so the stake grows with it: 0.5u at a 1.5-point edge, 1u at 2, 2u at 3, up to 2.5u. On a busy night the whole card is scaled down to an 8-unit cap, because one night\u2019s bets tend to win or lose together.</div>" +
      "<div><b>Tested the honest way</b>Every season was predicted by a model trained only on earlier seasons. 2024–26 was held back entirely and graded at the 10am line, the number you’d actually bet. Those held-out results are what the tiers are built on.</div>" +
      "<div><b>Why we expect less than the backtest</b>We looked at the held-out seasons while building the model, so they flatter it a little. “Expect” shrinks each record toward 52.4% (break-even at −110) by how many bets are behind it. That’s the rate to plan on.</div>" +
      "<div><b>Bet the morning number</b>Each card shows the worst line it’s still good to. A half point is worth about 1.5% of cover chance in college basketball, so if the line moves past that number, pass. Over 2024–26 the line moved our way by tip on average.</div>" +
      "<div><b>Paper until proven</b>New ideas go on the watch list at 0 units and get graded every day. The totals model waits until we know referee crews are posted before tip; ratings-only edges faded in recent seasons, so they stay on paper.</div></div>";
    function row(x) {
      var r = byS[x.name], n = today[x.name] || 0;
      return '<div class="cs-row"><div><div class="nm">' + esc(x.name) + (n ? '<span class="badge">' + n + " today</span>" : "") + (x.paper ? '<span class="badge muted">Paper</span>' : "") + '</div><div class="why2">' + esc(x.why || "") + "" + "</div></div>" +
        '<div class="cs-bars">' + bar(x.dev_years, "backtest", x.dev) + bar(x.exam_years, "held out", x.exam) + "</div>" +
        '<div class="cs-new">' + (x.paper ? '<span class="badge muted">Watch</span><small>0u</small>' : starsHtml(x.stars) + "<small>" + (x.stake_txt || u(x.stake) + "u") + (x.honest ? " · expect " + pct(x.honest) : "") + "</small>") +
        (r && r.w + r.l + r.p ? '<small class="live">This season ' + rec2(r) + " · " + signed(r.units) + "u</small>" : "<small>This season: no bets graded yet</small>") + "</div></div>";
    }
    function rec2(r) { return rec(r.w, r.l, r.p); }
    el.innerHTML = '<div class="cards"><div class="panel"><h3>How the stars work</h3><p class="note">College basketball stars measure one thing: how far our market model thinks the line is off. Every tier below has won more than the 52.4% it takes to profit at −110, in seasons the model never saw while it learned.</p>' +
      '<div class="cs-tiers">' + tiers + "</div>" + steps + "</div>" +
      '<div class="panel"><h3>Every setup</h3><p class="note">Bars run from 45% to 70%; the dark tick is 52.4%, break-even at −110. The backtest years were scored walk-forward (each season by a model trained only on earlier ones); the held-out years were kept out of the building and graded at the morning line. This season = bets graded so far.</p>' +
      real.concat(paper).map(row).join("") + "</div></div>";
  }
  function stakeWhy(s, st) {            // a stake under its star tier: new this season, or held down until it proves itself live
    var tier = { 5: 1.5, 4: 1.25, 3: 1, 2: .75, 1: .5 }[+s.stars];
    if (!tier || !(st < tier - 1e-9)) return "";
    return /\(new/i.test(s.where || "") ? '<small class="sw"> new</small>' : '<small class="sw"> capped</small>';
  }
  function renderRatings(el) {
    var d = state.data || {}, S = (d.setups || []).slice(), nfl = state.sport === "nfl";
    var count = {}; (d.bets || []).forEach(function (b) { (b.setups || []).forEach(function (s) { count[s.name] = (count[s.name] || 0) + 1; }); });
    function infoOnly(x) { return /information only/i.test(x.where || "") || /\(ML\)/.test(x.record || ""); }   // moneyline-only records sort after the rest
    S.sort(function (a, b) { return (infoOnly(a) - infoOnly(b)) || (histRate(b) || 0) - (histRate(a) || 0) || (+b.stars || 0) - (+a.stars || 0); });
    var TT = [[5, "58.5%+", "1.5u"], [4, "57–58.4%", "1.25u"], [3, "56–56.9%", "1u"], [2, "55–55.9%", "0.75u"], [1, "53.5–54.9%", "0.5u"]];
    var html = '<div class="cards"><div class="panel"><h3>How the stars work</h3>' +
      '<p class="note">The stars here are the stars on our sheet. Each setup is rated by its <b>honest win rate</b>: its backtest record pulled toward 52.4% (the break-even at −110) by how many games it has. A setup that only comes up twice a season still counts; a short record just gets pulled in more, so a 32–16 record (66.7%) is rated like a 55.8% bet, and 269–176 (60.4%) like 58.4%. Teasers are rated as the −110 bet with the same return as a two-leg ticket.' +
      (state.sport === "nba" ? " NBA setups use the same scale: the stars come straight from the honest win rate. Every NBA bet is 0.5u until the Jan 15 review (\u201ccapped\u201d = its stars would allow more). Model Knows is rated on its live record, since its backtest knew final lineups. Bets from Dec 21: Tired Traveler, Combo watch, Rest Edge, Hot vs Cold, Back the Sim and Model Knows. Fade the Sim is paper from Dec 21: it bets against our simulator, and the simulator\u2019s own side has been winning this season. Vegas Knows stays paper: its favorites usually win, but at around \u2212230 its backtest lost about 11% per bet. The four betting-splits setups are paper and only run on days splits are posted. When setups pick opposite sides of a game, there\u2019s no bet on that game; any setup that falls 4u below its starting point goes back to paper." : "") +
      (nfl ? " A setup goes on the NFL card when its honest rate is <b>54% or better</b>. There are no paper bets: everything listed here is bet. Setups new this season bet 0.5u until they have a live season behind them." : "") + "</p>" +
      '<div class="how">' + TT.map(function (t) { return "<div>" + starsHtml(t[0]) + "<b>" + t[1] + "</b><small>honest rate · " + t[2] + "</small></div>"; }).join("") + "</div></div>" +
      '<div class="panel"><h3>Every setup, by historical win rate</h3><div class="scroll" tabindex="0" role="region" aria-label="Table, scrolls sideways"><table class="tt sr-t"><thead><tr><th class="ra">#</th><th>Setup</th><th>Stars</th><th class="ra">Win rate</th><th class="ra">Record</th><th class="ra">Honest rate</th><th class="ra">Stake</th></tr></thead><tbody>' +
      S.map(function (s, i) {
        var r = parseRecord(s.record), hr = histRate(s), hon = honestOf(s), leg = /teaser/i.test(s.name);
        var stake = s.stake != null ? +s.stake : (/(\d+(?:\.\d+)?)u/.exec(s.where || "") || [])[1];
        return '<tr><td class="ra">' + (i + 1) + "</td><td><b>" + esc(s.name) + "</b>" + (count[s.name] ? ' <span class="badge">' + count[s.name] + (isCBB() || isNBA() ? " today" : " this week") + "</span>" : "") +
          (s.why ? '<div class="why2">' + esc(s.why) + "</div>" : "") + "</td><td>" + (!+s.stars ? '<span class="badge muted">' + (state.sport === "nba" && /information/i.test(s.where || "") ? "Info only" : "Not bet") + "</span>" : starsHtml(+s.stars) + (s.paper ? '<small class="sw"> paper</small>' : "")) + '</td><td class="ra"><b>' + (hr != null ? pct(hr) : "—") + "</b>" + (leg ? "<small> as −110</small>" : /\(ML\)/.test(s.record || "") ? "<small> moneyline</small>" : "") +
          '</td><td class="ra">' + (r ? r.w + "–" + r.l + (leg ? "<small> legs</small>" : "") : esc(s.record || "")) + '</td><td class="ra">' + (hon != null ? pct(hon) : "—") + '</td><td class="ra">' + (s.paper ? "0u" : stake != null ? u(+stake) + "u" + stakeWhy(s, +stake) : "—") + "</td></tr>";
      }).join("") + "</tbody></table></div>" +
      '<p class="note" style="margin-top:10px">Win rate = the whole backtest record (most graded at the closing line; props at their real prices). Honest rate = what the stars and stakes are set from. <b>new</b> = first live season, 0.5u until it has one behind it; <b>capped</b> = held at a smaller stake until it proves itself in live bets.</p></div></div>';
    el.innerHTML = html;
  }

  // ---------- NBA: the simulator board (predictions, not bets) ----------
  function isNBA() { return state.sport === "nba"; }
  function nbaTip(iso) { var d = new Date(iso); return isNaN(d) ? "" : d.toLocaleString("en-US", { hour: "numeric", minute: "2-digit", timeZone: "America/Los_Angeles" }) + " PT"; }
  function nbaDay(id, long) { var d = new Date(id + "T12:00:00Z"); return d.toLocaleDateString("en-US", long ? { weekday: "long", month: "short", day: "numeric", timeZone: "UTC" } : { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" }); }
  function sp1(team, v) { if (v == null) return "—"; if (Math.abs(v) < .05) return "Pick’em"; return team + " " + (v > 0 ? "+" : MIN) + Math.abs(v).toFixed(1); }
  function favTxt(g, v) { if (v == null) return "—"; if (Math.abs(v) < .05) return "Pick’em"; return v < 0 ? g.home_abbr + " " + MIN + Math.abs(v).toFixed(1) : g.away_abbr + " " + MIN + Math.abs(v).toFixed(1); }
  function fairML(p) { if (p == null) return "—"; p = Math.min(.995, Math.max(.005, p)); return p >= .5 ? MIN + Math.round(100 * p / (1 - p)) : "+" + Math.round(100 * (1 - p) / p); }
  function sp1Margin(g, m) { if (m == null) return ""; if (Math.abs(m) < .5) return "a tie"; return (m > 0 ? g.home_abbr : g.away_abbr) + " by " + Math.round(Math.abs(m)); }
  function nbaScore(g) { return state.scores && state.scores.games && state.scores.games[g.id] || null; }
  function nbaFlag(g) { return (g.spread_gap != null && Math.abs(g.spread_gap) >= 3) || (g.total_gap != null && Math.abs(g.total_gap) >= 4); }
  // primary team colors (colors only, no logos)
  var NBA_COL = { ATL: "#C8102E", BOS: "#007A33", BKN: "#2b2b2b", CHA: "#1D1160", CHI: "#CE1141", CLE: "#860038", DAL: "#00538C", DEN: "#0E2240",
    DET: "#C8102E", GS: "#1D428A", HOU: "#CE1141", IND: "#002D62", LAC: "#C8102E", LAL: "#552583", MEM: "#5D76A9", MIA: "#98002E", MIL: "#00471B",
    MIN: "#0C2340", NO: "#0C2340", NY: "#006BB6", OKC: "#007AC1", ORL: "#0077C0", PHI: "#006BB6", PHX: "#1D1160", POR: "#E03A3E", SAC: "#5A2D81",
    SA: "#8a8d8f", TOR: "#CE1141", UTAH: "#002B5C", WSH: "#002B5C" };
  // Our NBA line = the morning market model (Nov 13 2026, reports/line_methods.txt: 9 ways of building the line, walk-forward
  // over 3,693 games. The simulator alone misses by 0.25 pts more than the 11am line (95% sure); every market-based method
  // beats it; none really beats the 11am line, and blending the simulator in adds no real edge, so the simplest one wins).
  // The simulator stays on the page as its own number; the bets that were tested on it still use it.
  var BLEND_W = 0;
  function nbaBlendAll(d) {
    if (!d || !d.games || d.sport && d.sport !== "nba") return;
    d.games.forEach(function (g) {
      if (g._bl) return; g._bl = 1;
      g.sim_spread = g.our_spread; g.sim_gap = g.spread_gap;
      if (g.our_spread != null && g.mm_spread != null) {
        g.our_spread = Math.round((BLEND_W * g.sim_spread + (1 - BLEND_W) * g.mm_spread) * 10) / 10;
        if (g.mkt_spread != null) g.spread_gap = Math.round((g.our_spread - g.mkt_spread) * 10) / 10;
      }
    });
  }
  function tc(ab, name) { return NBA_COL[ab] || hue(name || ab || ""); }
  // ---- NBA game page: the 10,000 simulated finishes, v2 (Nov 12 2026). Smoothed curve, split at the VEGAS line (so the two
  // colors are each side's chance to cover), our line and Vegas's marked with labels that can't collide, the middle 80% bracketed.
  function liftCol(hex) {                // team colors that would vanish on the dark card (navy, black) get lightened
    var m = /^#?([0-9a-f]{6})$/i.exec(String(hex || "")); if (!m) return hex;
    var n = parseInt(m[1], 16), r = n >> 16, gg = (n >> 8) & 255, b = n & 255, L = (0.2126 * r + 0.7152 * gg + 0.0722 * b) / 255;
    if (L >= 0.32) return "#" + m[1];
    var k = (0.32 - L) / (1 - L) + 0.12; r = Math.round(r + (255 - r) * k); gg = Math.round(gg + (255 - gg) * k); b = Math.round(b + (255 - b) * k);
    return "#" + ((1 << 24) + (r << 16) + (gg << 8) + b).toString(16).slice(1);
  }
  // chart colors: each team's most recognizable color that still shows on a dark card, plus a second choice when both teams'
  // colors would look alike (Bulls vs Raptors are both red)
  var NBA_VIV = { ATL: ["#E03A3E", "#C1D32F"], BOS: ["#00A651", "#BA9653"], BKN: ["#C9C9C9", "#7A7A7A"], CHA: ["#00A3B4", "#6A5ACD"], CHI: ["#E0213D", "#BBBBBB"],
    CLE: ["#B0204F", "#FDBB30"], DAL: ["#1E7FD6", "#B8C4CA"], DEN: ["#FEC524", "#4A7FD0"], DET: ["#E0213D", "#1D74D9"], GS: ["#FFC72C", "#2F6FD6"],
    HOU: ["#E0213D", "#C4CED4"], IND: ["#FDBB30", "#3A6FC4"], LAC: ["#E0213D", "#2F6FD6"], LAL: ["#FDB927", "#7B4BB5"], MEM: ["#7D98D6", "#F5B112"],
    MIA: ["#E0213D", "#F9A01B"], MIL: ["#3E9E4B", "#EEE1C6"], MIN: ["#78BE20", "#2E7CC6"], NO: ["#C8A75D", "#E0213D"], NY: ["#F58426", "#2F6FD6"],
    OKC: ["#2D9CDB", "#EF3B24"], ORL: ["#1E88E5", "#C4CED4"], PHI: ["#2F6FD6", "#ED174C"], PHX: ["#E56020", "#7B5BC2"], POR: ["#E03A3E", "#BBBBBB"],
    SAC: ["#8A5CC4", "#A1A5A8"], SA: ["#C4CED4", "#7A7A7A"], TOR: ["#E0213D", "#A1A1A4"], UTAH: ["#7B5BC2", "#DDDDDD"], WSH: ["#E31837", "#3A6FC4"] };
  function chartCols(g) {
    function pick(ab, name, k) { var v = NBA_VIV[ab]; return v ? v[k] : liftCol(tc(ab, name)); }
    function rgb(h) { var n = parseInt(String(h).replace("#", ""), 16); return [n >> 16, (n >> 8) & 255, n & 255]; }
    function near(a, b) { var x = rgb(a), y = rgb(b); return Math.abs(x[0] - y[0]) + Math.abs(x[1] - y[1]) + Math.abs(x[2] - y[2]) < 140; }
    var ch = pick(g.home_abbr, g.home, 0), ca = pick(g.away_abbr, g.away, 0);
    if (near(ca, ch)) ca = pick(g.away_abbr, g.away, 1);
    if (near(ca, ch)) ca = "#9aa3b5";
    return [ca, ch];
  }
  function simChart(g) {
    var d = g.dist; if (!d || !d.p || !d.p.length) return "";
    var n = d.p.length, tot = d.p.reduce(function (a, b) { return a + b; }, 0) || 1, A = g.away_abbr, Hh = g.home_abbr;
    var at = function (i) { return d.lo + i * d.step; };
    var sm = d.p.map(function (_, i) { var w = [1, 2, 3, 4, 3, 2, 1], s0 = 0, ws = 0; for (var k = -3; k <= 3; k++) { var j = i + k; if (j >= 0 && j < n) { s0 += d.p[j] * w[k + 3]; ws += w[k + 3]; } } return s0 / ws; });
    var mx = Math.max.apply(null, sm) || 1;
    var phone = window.innerWidth < 700, W = phone ? 360 : window.innerWidth >= 1000 ? 920 : 680, H = phone ? 200 : 230, T = 40, B = 46, PL = phone ? 26 : 34, PR = PL;
    var R = Math.min(45, Math.max(35, Math.ceil(Math.max(Math.abs(d.m10 || 0), Math.abs(d.m90 || 0)) / 5) * 5 + 15));   // wide enough for a blowout
    var lo = Math.max(d.lo + 4 * d.step, -R), hi = Math.min(at(n - 1) - 4 * d.step, R);   // the end bins collect every blowout: leave them off
    function X(v) { return PL + (Math.max(lo, Math.min(hi, v)) - lo) / (hi - lo) * (W - PL - PR); }
    function Y(c) { return H - B - c / mx * (H - T - B); }
    var simS = g.sim_spread != null ? g.sim_spread : g.our_spread;
    var ours = simS == null ? null : -simS, vg = g.mkt_spread == null ? null : -g.mkt_spread;
    var cut = vg != null ? vg : 0;                                    // split at Vegas's line (at a tie when there's no line)
    function pct(f) { var c = 0; d.p.forEach(function (x, i) { if (f(at(i))) c += x; }); return Math.round(100 * c / tot); }
    var homeCov = pct(function (m) { return m > cut; }), awayCov = pct(function (m) { return m < cut; }), push = 100 - homeCov - awayCov;
    var homeWin = Math.round(g.our_home_win * 100);
    var CC = chartCols(g), ca = CC[0], ch = CC[1];
    function area(f) {
      var pts = [], i;
      for (i = 0; i < n; i++) { var v = at(i); if (v < lo || v > hi) continue; if (f(v)) pts.push([X(v), Y(sm[i])]); }
      var ci = (cut - d.lo) / d.step, c0 = Math.floor(ci), fr = ci - c0;           // close the gap at the split: the curve's height at Vegas's line
      if (c0 >= 0 && c0 + 1 < n) { var yc = Y(sm[c0] * (1 - fr) + sm[c0 + 1] * fr); if (f(cut - 1e-6) && !f(cut + 1e-6)) pts.push([X(cut), yc]); else if (f(cut + 1e-6) && !f(cut - 1e-6)) pts.unshift([X(cut), yc]); }
      if (!pts.length) return "";
      return "M" + pts[0][0].toFixed(1) + "," + (H - B) + pts.map(function (q) { return " L" + q[0].toFixed(1) + "," + q[1].toFixed(1); }).join("") + " L" + pts[pts.length - 1][0].toFixed(1) + "," + (H - B) + " Z";
    }
    var outline = []; for (var i = 0; i < n; i++) { var v = at(i); if (v >= lo && v <= hi) outline.push((outline.length ? "L" : "M") + X(v).toFixed(1) + "," + Y(sm[i]).toFixed(1)); }
    var cx = X(cut);
    var svg = '<path d="' + area(function (m) { return m <= cut; }) + '" fill="' + ca + '" fill-opacity=".55"/>' +
      '<path d="' + area(function (m) { return m >= cut; }) + '" fill="' + ch + '" fill-opacity=".55"/>' +
      '<path d="' + outline.join(" ") + '" fill="none" stroke="var(--ink)" stroke-opacity=".55" stroke-width="1.5"/>' +
      '<line x1="' + PL + '" x2="' + (W - PR) + '" y1="' + (H - B) + '" y2="' + (H - B) + '" stroke="var(--line)"/>';
    // axis: "MIN by 20 ... Tie ... CLE by 20"
    var step = phone ? 20 : 10;
    var tstep = phone ? (R >= 40 ? 20 : 15) : 10; for (var t = -Math.floor((R - 8) / tstep) * tstep; t <= R - 8; t += tstep) { if (t < lo || t > hi) continue;
      svg += '<line x1="' + X(t).toFixed(1) + '" x2="' + X(t).toFixed(1) + '" y1="' + (H - B) + '" y2="' + (H - B + 4) + '" stroke="var(--ink-3)"/>' +
        '<text class="sc-ax" x="' + X(t).toFixed(1) + '" y="' + (H - B + 17) + '" text-anchor="middle">' + (t === 0 ? "Tie" : (t < 0 ? A : Hh) + " by " + Math.abs(t)) + "</text>"; }
    // the middle 80%
    if (d.m10 != null && d.m90 != null) {
      var a1 = X(d.m10), a2 = X(d.m90), yb = H - 10;
      svg += '<path d="M' + a1.toFixed(1) + "," + (yb - 5) + " V" + yb + " H" + a2.toFixed(1) + " V" + (yb - 5) + '" fill="none" stroke="var(--ink-3)"/>' +
        '<text class="sc-ax" x="' + ((a1 + a2) / 2).toFixed(1) + '" y="' + (yb - 4) + '" text-anchor="middle">8 in 10 games land in here</text>';
    }
    // our line and Vegas's: lines plus two label rows so they never overlap
    var lines = "", labels = "";
    function mark(v, cls, row, label) {
      var x = X(v), tx = Math.max(PL + 52, Math.min(W - PR - 52, x)), y = row ? 30 : 13;
      lines += '<line class="' + cls + '" x1="' + x.toFixed(1) + '" x2="' + x.toFixed(1) + '" y1="' + (row ? y + 5 : 36) + '" y2="' + (H - B) + '"/>';
      labels += '<text class="sc-lb ' + cls + '" x="' + tx.toFixed(1) + '" y="' + y + '" text-anchor="middle">' + esc(label) + "</text>";
    }
    if (vg != null) mark(vg, "vg", 1, "Vegas " + favTxt(g, g.mkt_spread));
    if (ours != null) mark(ours, "us", 0, "Simulator " + favTxt(g, simS));
    svg += lines + labels;
    var vtxt = vg == null ? null : favTxt(g, g.mkt_spread), atxt = vg == null ? null : favTxt(g, -g.mkt_spread).replace(Hh, A);
    function stat(big, small, col) { return '<div class="sc-st"><b' + (col ? ' style="color:' + col + '"' : "") + ">" + big + "</b><span>" + small + "</span></div>"; }
    var stats = '<div class="sc-stats">' +
      stat((homeWin >= 50 ? Hh : A) + " " + Math.max(homeWin, 100 - homeWin) + "%", "win the game") +
      (vg != null ? stat(Hh + " " + homeCov + "%", "cover " + esc(Hh + " " + lineTxt(g.mkt_spread)), ch) + stat(A + " " + awayCov + "%", "cover " + esc(A + " " + lineTxt(g.mkt_spread == null ? null : -g.mkt_spread)), ca) : "") +
      (d.close != null ? stat(Math.round(d.close * 100) + "%", "decided by 5 or less") : "") + "</div>";
    return stats + '<div class="sc"><svg viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="' + esc("10,000 simulated finishes: " + Hh + " covers Vegas in " + homeCov + "%, " + A + " in " + awayCov + "%") + '">' + svg + "</svg></div>" +
      '<p class="sc-key">The curve is how often each final margin came up in 10,000 simulations. Shaded by who covers <b>Vegas’s</b> line: <i style="background:' + ca + '"></i>' + esc(A) + " side · <i style=\"background:" + ch + '"></i>' + esc(Hh) + " side" + (push > 0 ? " (" + push + "% push)" : "") + ". Total: 8 in 10 sims land between " + d.t10 + " and " + d.t90 + ".</p>";
  }
  function curveSVG(g, Wd) {
    var d = g.dist; if (!d || !d.p || !d.p.length) return "";
    var W = Wd || 320, H = Wd ? 150 : 92, top = 20, bot = 16, n = d.p.length, mx = Math.max.apply(null, d.p) || 1;
    function X(v) { return (v - d.lo) / ((n - 1) * d.step) * W; }
    function Y(c) { return H - bot - c / mx * (H - top - bot); }
    var left = "M" + X(d.lo).toFixed(1) + "," + (H - bot), right = "M" + X(0).toFixed(1) + "," + (H - bot);
    for (var i = 0; i < n; i++) {
      var v = d.lo + i * d.step, pt = " L" + X(v).toFixed(1) + "," + Y(d.p[i]).toFixed(1);
      if (v <= 0) left += pt; if (v >= 0) right += pt;
    }
    left += " L" + X(0).toFixed(1) + "," + (H - bot) + " Z"; right += " L" + X(d.lo + (n - 1) * d.step).toFixed(1) + "," + (H - bot) + " Z";
    var ca = tc(g.away_abbr, g.away), ch = tc(g.home_abbr, g.home);
    if (ca === ch) ch = "#8a8d8f";
    var ours = g.our_spread == null ? null : -g.our_spread, mkt = g.mkt_spread == null ? null : -g.mkt_spread;
    function cl(v) { return Math.max(0, Math.min(W, X(Math.max(d.lo, Math.min(-d.lo, v))))); }
    var pa = Math.round((1 - g.our_home_win) * 100), ph = Math.round(g.our_home_win * 100);
    var marks = "";
    if (mkt != null) marks += '<line class="mkt" x1="' + cl(mkt).toFixed(1) + '" x2="' + cl(mkt).toFixed(1) + '" y1="' + (top - 6) + '" y2="' + (H - bot) + '"/>';
    if (ours != null) marks += '<line class="ours" x1="' + cl(ours).toFixed(1) + '" x2="' + cl(ours).toFixed(1) + '" y1="' + (top - 6) + '" y2="' + (H - bot) + '"/>';
    var tags = "";
    if (ours != null && mkt != null) {
      var oL = cl(ours) <= cl(mkt);
      tags = '<text class="tag" x="' + (cl(ours) + (oL ? -3 : 3)).toFixed(1) + '" y="' + (top - 9) + '" text-anchor="' + (oL ? "end" : "start") + '" fill="var(--ink)">Ours</text>' +
        '<text class="tag" x="' + (cl(mkt) + (oL ? 3 : -3)).toFixed(1) + '" y="' + (top - 9) + '" text-anchor="' + (oL ? "start" : "end") + '" fill="var(--accent)">Market</text>';
    } else if (ours != null) tags = '<text class="tag" x="' + cl(ours).toFixed(1) + '" y="' + (top - 9) + '" text-anchor="middle" fill="var(--ink)">Ours</text>';
    var ticks = [-30, -15, 15, 30].map(function (v) { return '<text class="axis" x="' + X(v).toFixed(1) + '" y="' + (H - 3) + '" text-anchor="middle">' + (v < 0 ? g.away_abbr : g.home_abbr) + " +" + Math.abs(v) + "</text>"; }).join("") +
      '<text class="axis" x="' + X(0).toFixed(1) + '" y="' + (H - 3) + '" text-anchor="middle">tie</text>';
    return '<div class="curve"><svg viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="10,000 simulated final margins: ' + esc(g.away) + " win " + pa + "%, " + esc(g.home) + " win " + ph + '%">' +
      '<path d="' + left + '" fill="' + ca + '" fill-opacity=".85"/><path d="' + right + '" fill="' + ch + '" fill-opacity=".85"/>' +
      '<line class="base" x1="0" x2="' + W + '" y1="' + (H - bot) + '" y2="' + (H - bot) + '"/><line class="zero" x1="' + X(0).toFixed(1) + '" x2="' + X(0).toFixed(1) + '" y1="' + top + '" y2="' + (H - bot) + '"/>' +
      marks + tags + ticks + "</svg></div>";
  }
  // our line in pieces: each bar points toward the team it helps (away left, home right)
  function whyBlock(g) {
    var w = g.why; if (!w || !w.parts) return "";
    var ca = tc(g.away_abbr, g.away), ch = tc(g.home_abbr, g.home); if (ca === ch) ch = "#8a8d8f";
    var mx = Math.max(6, Math.max.apply(null, w.parts.map(function (p) { return Math.abs(p.v); }).concat([Math.abs(w.total)])));
    function bar(v) { var pct = Math.min(50, Math.abs(v) / mx * 50); return '<span class="wbar"><i style="' + (v >= 0 ? "left:50%;background:" + ch : "right:50%;background:" + ca) + ";width:" + pct + '%"></i></span>'; }
    function tow(v) { return Math.abs(v) < .05 ? "even" : (v > 0 ? g.home_abbr : g.away_abbr) + " +" + Math.abs(v).toFixed(1); }
    var short = { strength: "Roster strength", injuries: "Injuries", home: "Home court", rest: "Rest & travel", other: "Rotation & minutes" };
    var html = '<div class="wl"><h5><span>Why the simulator\u2019s line</span><span>' + esc(g.away_abbr) + " \u2190 \u2192 " + esc(g.home_abbr) + "</span></h5>" +
      w.parts.map(function (p) { return '<div class="wr" title="' + esc(p.label) + '"><span>' + esc(short[p.key] || p.label) + "</span>" + bar(p.v) + '<span class="v">' + esc(tow(p.v)) + "</span></div>"; }).join("") +
      '<div class="wr sum"><span>Simulator</span>' + bar(w.total) + '<span class="v">' + esc(tow(w.total)) + "</span></div>" +
      (g.mkt_spread != null ? '<div class="wr"><span>Market</span>' + bar(-g.mkt_spread) + '<span class="v" style="color:var(--accent)">' + esc(tow(-g.mkt_spread)) + "</span></div>" : "");
    var notes = [];
    (w.outs || []).forEach(function (o) { notes.push("<b>" + esc(o.name) + "</b> out (" + esc(o.team) + " " + Math.abs(o.pts).toFixed(1) + " worse)"); });
    (w.q || []).forEach(function (q) { notes.push("<b>" + esc(q.name) + "</b> questionable, counted as playing \u2014 if he sits, " + esc(q.team) + " " + Math.abs(q.pts).toFixed(1) + " worse"); });
    (w.flags || []).forEach(function (f) { notes.push(esc(f.text)); });
    if (notes.length) html += '<div class="wnote">' + notes.join(" \u00b7 ") + "</div>";
    return html + "</div>";
  }
  function nbaHero() {
    var d = state.data, board = document.getElementById("board"), sub = document.getElementById("sub"), tick = document.getElementById("ticker");
    document.getElementById("eyebrow").textContent = (d ? d.season + " · " : "") + "NBA · Simulator board";
    if (!d) { board.innerHTML = ""; sub.textContent = ""; tick.innerHTML = ""; document.getElementById("wk").innerHTML = "NBA <span>&mdash;</span>"; document.getElementById("cnt").textContent = ""; return; }
    var dt = new Date(d.date + "T12:00:00Z");
    document.getElementById("wk").innerHTML = esc(dt.toLocaleDateString("en-US", { month: "short", timeZone: "UTC" })) + " <span>" + dt.getUTCDate() + "</span>";
    var games = d.games || [], flagged = games.filter(nbaFlag).length, live = 0, fin = 0, tzn = d.members_only && d.teaser ? d.teaser : null;
    if (tzn) flagged = tzn.big_gaps || 0;
    var nGames = tzn ? tzn.games || 0 : games.length;
    games.forEach(function (g) { var s = nbaScore(g); if (s && s.status === "live") live++; if (s && s.status === "final") fin++; });
    document.getElementById("cnt").textContent = nGames;
    var up = d.updated ? new Date(d.updated) : null;
    sub.innerHTML = "<span>" + nGames + " games · each played out 10,000 times" + (tzn ? " \u00b7 members only" : "") + "</span>" +
      (d.injury_report ? "<span>" + (d.injury_players === 0 ? "\u26a0\ufe0f Injury report unread (" : "Injury report ") + esc(d.injury_report.replace(/_/g, ":").replace(/^0/, "")) + " ET" + (d.injury_players === 0 ? ")" : "") + "</span>" : "") +
      '<span class="pulse' + (live ? "" : " idle") + '">' + (up ? "Updated " + esc(up.toLocaleString("en-US", { weekday: "short", hour: "numeric", minute: "2-digit" })) : "") + "</span>";
    // Same three boxes as the other models: Today / Open / Season, real bets only (paper picks are tracked, not counted)
    var T = d.tracking || {}, SB = ((T.summary || {}).bets) || null;
    var tp = (T.picks || []).filter(function (p) { return p.date === d.date && p.paper !== true; });
    var tw = { w: 0, l: 0, p: 0, u: 0 }, open = 0;
    tp.forEach(function (p) { if (p.result === "W") tw.w++; else if (p.result === "L") tw.l++; else if (p.result === "P") tw.p++; else { open++; return; } tw.u += +p.units || 0; });
    var tg = tw.w + tw.l + tw.p, nTp = tzn ? (tzn.bets != null ? tzn.bets : null) : tp.length;
    board.innerHTML =
      '<div><div class="k">Today</div><div class="v">' + (tg ? rec(tw.w, tw.l, tw.p) : nTp != null ? nTp : "\u2014") + '</div><div class="s' + (tg ? (tw.u > 0 ? " h-up" : tw.u < 0 ? " h-down" : "") : "") + '">' +
        (tg ? signed(tw.u) + "u" : nTp ? "bet" + (nTp === 1 ? "" : "s") + " tonight" : "no bets yet tonight") + "</div></div>" +
      '<div><div class="k">Open</div><div class="v">' + (tzn ? "\u2014" : open) + '</div><div class="s">' + (tzn ? "members only" : open ? (live ? live + " game" + (live === 1 ? "" : "s") + " live" : "waiting on tip") : tp.length ? "all settled" : "nothing open") + "</div></div>" +
      '<div><div class="k">Season</div><div class="v">' + (SB ? rec(SB.w || 0, SB.l || 0, SB.p || 0) : "0\u20130") + '</div><div class="s' + (SB && SB.units > 0 ? " h-up" : SB && SB.units < 0 ? " h-down" : "") + '">' + (SB ? signed(SB.units || 0) + "u \u00b7 real bets only" : "starts with tonight\u2019s bets") + "</div></div>";
    var items = games.map(function (g) { return { g: g, s: nbaScore(g) }; }).filter(function (it) { return it.s && (it.s.status === "live" || it.s.status === "final"); });
    items.sort(function (a, b) { return (a.s.status === "live" ? 0 : 1) - (b.s.status === "live" ? 0 : 1); });
    tick.innerHTML = items.map(function (it) {
      var a = +it.s.away, h = +it.s.home, f = it.s.status === "final";
      return '<div class="tk"><span class="t' + (f && a < h ? " lose" : "") + '">' + esc(it.g.away_abbr) + '</span><span class="sc' + (f && a < h ? " lose" : "") + '">' + a + "</span>" +
        '<span class="t' + (f && h < a ? " lose" : "") + '">' + esc(it.g.home_abbr) + '</span><span class="sc' + (f && h < a ? " lose" : "") + '">' + h + "</span>" +
        '<span class="fin">' + (f ? "Final" : it.s.period ? (it.s.period > 4 ? "OT" : "Q" + it.s.period) : "Live") + "</span></div>";
    }).join("");
  }
  // ---------- favorites (this device only) ----------
  var favs = {}; try { (JSON.parse(storeGet("gte.nbafav") || "[]") || []).forEach(function (a) { favs[a] = 1; }); } catch (e) {}
  function toggleFav(ab) { if (favs[ab]) delete favs[ab]; else favs[ab] = 1; storeSet("gte.nbafav", JSON.stringify(Object.keys(favs))); render(); }
  function isFavGame(g) { return !!(favs[g.home_abbr] || favs[g.away_abbr]); }
  function favBtn(ab) { return '<button type="button" class="fav' + (favs[ab] ? " on" : "") + '" data-fav="' + esc(ab) + '" aria-pressed="' + !!favs[ab] + '" aria-label="' + (favs[ab] ? "Unpin " : "Pin ") + esc(ab) + '">' + (favs[ab] ? "★" : "☆") + "</button>"; }
  function nbaTeamRow(g, side, s) {
    var name = side === "home" ? g.home : g.away, ab = side === "home" ? g.home_abbr : g.away_abbr;
    var p = g.our_home_win == null ? null : side === "home" ? g.our_home_win : 1 - g.our_home_win;
    var mp = g.mkt_home_win == null ? null : side === "home" ? g.mkt_home_win : 1 - g.mkt_home_win;
    var right = s && (s.status === "live" || s.status === "final") ? '<span class="tsc' + (s.status === "final" && +(side === "home" ? s.home : s.away) < +(side === "home" ? s.away : s.home) ? " dim" : "") + (FLASH[g.id] && Date.now() - FLASH[g.id] < 4000 ? " flash" : "") + '">' + (side === "home" ? s.home : s.away) + "</span>"
      : '<span class="tsc">' + (p == null ? "" : Math.round(p * 100) + "%") + "<small>" + (mp == null ? "to win" : "market " + Math.round(mp * 100) + "%") + "</small></span>";
    return '<div class="team">' + badge(ab, ab, "", tc(ab, name)) +
      '<span class="tname">' + (nbaRank(ab) ? '<i class="rk">' + nbaRank(ab) + "</i>" : "") + '<span class="nfull">' + esc(name) + '</span><span class="nnick">' + esc(nbaNick(name)) + "</span>" + (side === "home" ? "<small>home</small>" : "") + favBtn(ab) + "</span>" + right + "</div>";
  }
  var nbaRankIdx = null, nbaRankFor = null;
  function nbaRank(ab) {
    if (!state.data || !state.data.teams) return null;
    if (nbaRankFor !== state.data) { nbaRankIdx = {}; state.data.teams.forEach(function (t) { nbaRankIdx[t.abbr] = t.rank; }); nbaRankFor = state.data; }
    return nbaRankIdx[ab] || null;
  }
  function nbaStatus(g) { var s = nbaScore(g); return s && s.status === "final" ? "Final" : s && s.status === "live" ? "Live" + (s.period ? " · " + (s.period > 4 ? "OT" : "Q" + s.period) : "") : nbaTip(g.tip); }
  function gapCell(g) { var sg = g.spread_gap; return sg == null ? "—" : Math.abs(sg) < .05 ? "0" : Math.abs(sg).toFixed(1) + " " + esc(sg > 0 ? g.home_abbr : g.away_abbr); }
  function totGapCell(g) { var tg = g.total_gap; return tg == null ? "—" : (tg > 0 ? "▲ " : tg < 0 ? "▼ " : "") + Math.abs(tg).toFixed(1); }
  function linesTable(g) {
    var hotS = g.spread_gap != null && Math.abs(g.spread_gap) >= 3, hotT = g.total_gap != null && Math.abs(g.total_gap) >= 4;
    return '<div class="nb"><div class="hd"><span></span><span>Ours</span><span>Market</span><span class="gp">Gap</span></div>' +
      '<div' + (hotS ? ' class="flagged"' : "") + '><span class="lb">Spread</span><span class="us">' + esc(favTxt(g, g.our_spread)) + "</span><span>" + esc(favTxt(g, g.mkt_spread)) + '</span><span class="gp' + (hotS ? " hot" : "") + '" title="How many points more the market leans to that team than we do">' + gapCell(g) + "</span></div>" +
      (g.sim_spread != null && g.sim_spread !== g.our_spread ? '<div class="sub"><span class="lb">Sim</span><span>' + esc(favTxt(g, g.sim_spread)) + "</span><span></span><span class=\"gp\">" + (g.sim_gap == null ? "" : Math.abs(g.sim_gap).toFixed(1)) + "</span></div>" : "") +
      '<div' + (hotT ? ' class="flagged"' : "") + '><span class="lb">Total</span><span class="us">' + (g.our_total == null ? "—" : g.our_total.toFixed(1)) + "</span><span>" + (g.mkt_total == null ? "—" : g.mkt_total.toFixed(1)) + '</span><span class="gp' + (hotT ? " hot" : "") + '" title="Our total minus the market’s">' + totGapCell(g) + "</span></div></div>";
  }
  function gapHint(g) {
    var sg = g.spread_gap; if (sg == null || Math.abs(sg) < 3) return "";
    var more = sg > 0 ? g.home : g.away, cand = [], mab = sg > 0 ? g.home_abbr : g.away_abbr, oab = sg > 0 ? g.away_abbr : g.home_abbr;
    ((g.why && g.why.q) || []).forEach(function (q) { if (q.team === oab) cand.push(q.name + " sitting (" + oab + " questionable)"); });
    ((g.why && g.why.flags) || []).forEach(function (f) { if (f.team === oab && /back-to-back|4th game/.test(f.text)) cand.push(f.text); if (f.team === mab && /rested/.test(f.text)) cand.push(f.text); });
    return '<div class="hint"><span>The market leans <b>' + Math.abs(sg).toFixed(1) + " pts more to " + esc(more) + "</b> than we do. " + (cand.length ? "It may be pricing: " + esc(cand.join("; ")) + "." : "Nothing on our list explains it, so it’s likely news we don’t have yet (a late scratch or rest). Check before trusting ours.") + "</span></div>";
  }
  function resultLine(g) {
    var s = nbaScore(g); if (!(s && s.status === "final")) return "";
    var m = +s.home - +s.away, w = m > 0 ? g.home_abbr : g.away_abbr;
    return '<div class="cl-res"><span><b>' + esc(w) + " won</b> " + esc(g.away_abbr) + " " + s.away + "\u2013" + s.home + " " + esc(g.home_abbr) + "</span>" + closerTag(closerOf(m, g.our_spread, g.mkt_spread)) + "</div>";
  }
  function changeChip(g, all) {
    var c = g.changes || []; if (!c.length) return "";
    return (all ? c : c.slice(0, 1)).map(function (x) { return '<div class="chg"><b>' + esc(x.t) + "</b><span>" + esc(x.text) + "</span></div>"; }).join("");
  }
  function moreLines(g) {
    return "<div class=\"mini\"><span>Fair moneyline <b>" + esc(g.away_abbr) + " " + fairML(1 - g.our_home_win) + " / " + esc(g.home_abbr) + " " + fairML(g.our_home_win) + "</b></span></div>" +
      '<div class="mini"><span>1st half <b>' + esc(favTxt(g, g.h1_spread)) + "</b> · " + (g.h1_total == null ? "" : g.h1_total.toFixed(1)) + "</span><span>1st quarter <b>" + esc(favTxt(g, g.q1_spread)) + "</b> · " + (g.q1_total == null ? "" : g.q1_total.toFixed(1)) + "</span></div>";
  }
  function rangeLine(g) { return g.dist ? '<div class="range">10,000 sims: 80% land between ' + esc(sp1Margin(g, g.dist.m10)) + " and " + esc(sp1Margin(g, g.dist.m90)) + " · total " + g.dist.t10 + "–" + g.dist.t90 + " · " + Math.round(g.dist.close * 100) + "% within 5</div>" : ""; }
  function luChip(st) {
    return st === "Confirmed" ? '<span class="lu ok">✓ Confirmed starters</span>' : st === "Expected" ? '<span class="lu">NBA expected starters</span>' : '<span class="lu">Starters: our guess</span>';
  }
  function plRow(p) {
    var tip = "Offense " + signed(p.o, 1) + ", defense " + signed(p.d, 1) + " per 100 possessions" + (p.note ? " · " + p.note : "");
    return '<div class="pl' + (p.start ? " st" : "") + '" title="' + esc(tip) + '"><span>' + esc(p.name) + (p.q ? ' <span class="qtag" title="' + esc(p.note || "Questionable on the NBA injury report") + '">Questionable</span>' : "") + '</span><span class="ra">' + p.min + '</span><span class="ra v' + (p.val > 0 ? " pos" : "") + (p.val >= 3 ? " hi" : "") + '">' + (p.val == null ? "" : signed(p.val, 1)) + "</span></div>";
  }
  function rotList(arr, outsArr, ab, lu) {
    arr = arr || [];
    var st = arr.filter(function (p) { return p.start; }), bn = arr.filter(function (p) { return !p.start; });
    return "<div><h4>" + esc(ab) + luChip(lu) + '</h4><div class="pl hd"><span>Player</span><span class="ra">Min</span><span class="ra">Value</span></div>' +
      st.map(plRow).join("") + (bn.length ? '<div class="pl sep"><span>Bench</span></div>' + bn.map(plRow).join("") : "") +
      (outsArr || []).map(function (o) {
        var why = String(o.why || "").replace(/^(Out|Doubtful): /, "");
        return '<div class="pl out" title="' + esc((o.why || "Out") + (o.usual ? " · usually " + o.usual + " min" : "")) + '"><span><span class="nm">' + esc(o.name) + '</span> <span class="otag">' + (/^Doubtful/.test(o.why || "") ? "Doubtful" : "Out") + "</span>" + (why ? " <small>" + esc(why.length > 28 ? why.slice(0, 27) + "…" : why) + "</small>" : "") +
          '</span><span class="ra">0</span><span class="ra v">' + (o.val != null && o.val > 0 ? MIN + o.val.toFixed(1) : "out") + "</span></div>";
      }).join("") + "</div>";
  }
  var VALUE_NOTE = "<b>Value</b> = how far our line moves if he sits: his minutes go to his teammates, so it’s how much better he is than them, over his minutes (checked against the full simulator: within about 0.1 pts). Out players (struck through) show what they’re usually worth. Starters come from the NBA’s own lineup feed once it’s posted (✓ Confirmed about 30 minutes before tip); before that, our guess from each team’s last game. Tap or hover a player for his offense and defense ratings.";
  function luBadge(g) {
    var n = (g.home_lineup === "Confirmed") + (g.away_lineup === "Confirmed");
    return n === 2 ? '<span class="badge ok">Lineups ✓</span>' : n === 1 ? '<span class="badge muted">1 of 2 lineups ✓</span>' : "";
  }
  // a tracked pick on this game (NBA's only one so far: Tired Traveler)
  function angleBar(g) {
    var a = g.angle; if (!a) return "";
    var s = nbaScore(g), res = "";
    var m = /([+-]?\d+(?:\.\d+)?)$/.exec(a.pick || ""), line = m ? +m[1] : (/ PK$/.test(a.pick || "") ? 0 : null);
    if (s && s.status === "final" && line != null) { var c = (+s.home - +s.away) + line; res = c > 0 ? '<span class="res W">\u2713 Won</span>' : c < 0 ? '<span class="res L">\u2717 Lost</span>' : '<span class="res P">Push</span>'; }
    return '<div class="pickbar" title="' + esc(a.backtest || "") + '"><div><span class="stars">' + "\u2605".repeat(a.stars) + '</span><b>' + esc(a.name) + "</b><i>Bet " + esc(a.pick) + " \u00b7 " + a.stake + "u \u00b7 tracking</i>" +
      "<small>" + esc(a.why) + "</small>" + (a.dir ? '<div class="tt-dir ' + esc(a.dir) + '"><b>' + (a.dir === "west" ? "\u2190 Flew west" : "Flew east \u2192") + "</b><span>" +
        esc(a.rec || "") + " in this spot since 2020-21 \u00b7 " + esc(a.note || "") + "</span></div>" : "") + angleNumber(g, line) + "</div>" + res + "</div>";
  }
  // Combo watch: the combined model's most confident ~5% of games. Paper until Nov 8 2026, a 0.5u bet since Nov 9
  function comboBar(g) {
    var c = g.combo; if (!c) return "";
    var s = nbaScore(g), res = "", home = c.team === g.home_abbr;
    if (s && s.status === "final" && c.line != null) { var v = (home ? +s.home - +s.away : +s.away - +s.home) + c.line; res = v > 0 ? '<span class="res W">\u2713 Won</span>' : v < 0 ? '<span class="res L">\u2717 Lost</span>' : '<span class="res P">Push</span>'; }
    var ln = s && s.ln, now = "";
    if (ln && ln.sp != null && s.status === "pre") { var cur = home ? ln.sp : -ln.sp; now = '<div class="numbox"><span><i>Flagged at</i><b>' + esc(c.team + " " + lineTxt(c.line)) + '</b></span><span class="now"><i>Line now' + (ln.by ? " (" + esc(ln.by) + ")" : "") + "</i><b>" + esc(c.team + " " + lineTxt(cur)) + "</b></span></div>"; }
    return '<div class="pickbar cw" title="' + esc(c.backtest || "") + '"><div><span class="ico">\u25ce</span><b>' + esc(c.name) + "</b><i>" + esc(c.pick) + (c.p != null ? " \u00b7 model " + Math.round(c.p * 100) + "% to cover" : "") + (c.paper ? " \u00b7 paper" : " \u00b7 " + (c.stake || 0.5) + "u bet") + "</i>" +
      "<small>" + esc(c.why || "") + "</small>" + now + "</div>" + res + "</div>";
  }
  // Vegas Knows: our line has it close, Vegas has a real favorite. A 1u bet on the favorite's moneyline since Nov 9 2026
  function vkBar(g) {
    var v = g.vk; if (!v) return "";
    var s = nbaScore(g), res = "", home = v.team === g.home_abbr;
    if (s && s.status === "final") { var c = home ? +s.home - +s.away : +s.away - +s.home; res = c > 0 ? '<span class="res W">\u2713 Won</span>' : '<span class="res L">\u2717 Lost</span>'; }
    var now = "";
    var nums = v.ours != null && v.mkt != null ? " \u00b7 we had " + esc(favTxt(g, v.ours)) + ", Vegas " + esc(favTxt(g, v.mkt)) : "";
    return '<div class="pickbar vk" title="' + esc(v.backtest || "") + '"><div><span class="stars">\u26a0</span><b>' + esc(v.name) + "</b><i>" + esc(v.pick) + " \u00b7 moneyline \u00b7 " + (v.paper || !v.stake ? "paper (not a bet)" : (v.stake || 1) + "u bet") + "</i>" +
      "<small>Heads up: in the backtest the favorite won 62% outright, but at its usual price (around \u2212230) it needs ~70% to pay, so it lost about 11% per bet. " + (v.paper || !v.stake ? "Tracked on paper since Nov 12, not bet." : "We\u2019re betting it at 1u to test it live.") + "</small>" +
      (nums ? "<small>" + nums.replace(" \u00b7 ", "") + "</small>" : "") +
      "<small>" + esc(v.why || "") + "</small>" + now + "</div>" + res + "</div>";
  }
  // Model Knows: we and Vegas pick different winners and our line has our team by 2+. A 1u bet on our team's moneyline since Nov 9 2026
  // Injury Value (paper from Nov 14 2026): the players ruled out on today's injury report vs what the line seems to price
  function ivBar(g) {
    var v = g.iv; if (!v) return "";
    var s = nbaScore(g), res = "", home = v.team === g.home_abbr;
    if (s && s.status === "final" && v.line != null) { var c = (home ? +s.home - +s.away : +s.away - +s.home) + v.line; res = c > 0 ? '<span class="res W">\u2713 Won</span>' : c < 0 ? '<span class="res L">\u2717 Lost</span>' : '<span class="res P">Push</span>'; }
    return '<div class="pickbar iv"><div><span class="stars">\u271a</span><b>' + esc(v.name) + "</b><i>" + esc(v.pick) + " \u00b7 " + (v.tier === "A" ? "strong" : "lean") +
      " \u00b7 paper (not a bet)</i><small>" + esc(v.why || "") + "</small>" + (v.p != null ? "<small>Model: " + Math.round(v.p * 100) + "% to cover" + (v.logged_at ? " \u00b7 logged " + esc(v.logged_at) : "") + "</small>" : "") + "</div>" + res + "</div>";
  }
  function mkBar(g) {
    var v = g.mk; if (!v) return "";
    var s = nbaScore(g), res = "", home = v.team === g.home_abbr;
    if (s && s.status === "final") { var w = home ? +s.home > +s.away : +s.away > +s.home; res = w ? '<span class="res W">\u2713 Won</span>' : '<span class="res L">\u2717 Lost</span>'; }
    var nums = v.ours != null && v.mkt != null ? "we have " + favTxt(g, v.ours) + ", Vegas " + favTxt(g, v.mkt) : "";
    return '<div class="pickbar mk" title="' + esc(v.backtest || "") + '"><div><span class="stars">\u25c6</span><b>' + esc(v.name) + "</b><i>" + esc(v.pick) + (v.paper || !v.stake ? " \u00b7 paper (not a bet)" : " \u00b7 " + (v.stake || 1) + "u bet \u00b7 check the price near tip") + "</i>" +
      (nums ? "<small>" + esc(nums) + "</small>" : "") + "<small>" + esc(v.why || "") + "</small></div>" + res + "</div>";
  }
  // Fade the Sim: our simulator likes a side by 2+ but the morning market model leans the other way: bet against the simulator (0.5u, Nov 9 2026)
  function fsBar(g) {
    var v = g.fs; if (!v) return "";
    var s = nbaScore(g), res = "", home = v.team === g.home_abbr;
    if (s && s.status === "final" && v.line != null) { var c = (home ? +s.home - +s.away : +s.away - +s.home) + v.line; res = c > 0 ? '<span class="res W">\u2713 Won</span>' : c < 0 ? '<span class="res L">\u2717 Lost</span>' : '<span class="res P">Push</span>'; }
    var other = home ? g.away_abbr : g.home_abbr;
    var nums = (v.sim != null ? "Our simulator likes " + other + " by " + Math.abs(v.sim).toFixed(1) + " vs the line" : "") + (v.mm != null ? "; the morning market model has " + v.team + " by " + Math.abs(v.mm).toFixed(1) : "");
    return '<div class="pickbar fs" title="' + esc(v.backtest || "") + '"><div><span class="stars">' + "\u2605".repeat(v.stars || 1) + '</span><b>' + esc(v.name) + "</b><i>" + (v.paper || !(+v.stake > 0) ? "Paper (tracked, not bet): " + esc(v.pick) : "Bet " + esc(v.pick) + " \u00b7 " + (v.stake || 0.5) + "u \u00b7 bet near tip") + "</i>" +
      (nums ? "<small>" + esc(nums) + "</small>" : "") + "<small>" + esc(v.why || "") + "</small></div>" + res + "</div>";
  }
  // Line Held / Follow the Move (Nov 11 2026): betting-splits setups, live 0.5u test bets; their backtest record shows under every pick
  function spBar(g, key) {
    var v = g[key]; if (!v) return "";
    var s = nbaScore(g), res = "", home = v.team === g.home_abbr;
    if (s && s.status === "final" && v.line != null) { var c = key === "ft" ? (+s.home + +s.away) - v.line : (home ? +s.home - +s.away : +s.away - +s.home) + v.line; res = c > 0 ? '<span class="res W">\u2713 Won</span>' : c < 0 ? '<span class="res L">\u2717 Lost</span>' : '<span class="res P">Push</span>'; }
    return '<div class="pickbar fs" title="' + esc(v.backtest || "") + '"><div><span class="stars">' + "\u2605".repeat(v.stars || 1) + '</span><b>' + esc(v.name) + "</b><i>" + (v.paper || !(+v.stake > 0) ? "Paper (tracked, not bet): " + esc(v.pick) : "Bet " + esc(v.pick) + " \u00b7 " + v.stake + "u" + (/^(lh|fm|rm|ft)$/.test(key) ? " \u00b7 live test" : "")) + "</i>" +
      (v.note ? "<small>" + esc(v.note) + "</small>" : "") + "<small>" + esc(v.why || "") + "</small>" +
      '<small class="sp-rec"><b>Backtest record: ' + esc(v.record || "") + ".</b> " + esc(v.backtest || "") + "</small></div>" + res + "</div>";
  }
  function angleNumber(g, L) {
    var a = g.angle, s = nbaScore(g), ln = s && s.ln, ab = g.home_abbr;
    if (L == null) return "";
    function spot(v) { return ab + " " + lineTxt(v); }
    if (s && s.status !== "pre") {
      if (!ln || ln.sp == null) return "";
      var c = clvOf("spread", L, ln.sp);
      return '<div class="numbox"><span><i>Closed</i><b>' + esc(spot(ln.sp)) + '</b></span><span class="clv ' + (c > 0 ? "up" : c < 0 ? "down" : "") + '"><i>vs the close</i><b>' + (c === 0 ? "Same number" : clvTxt(c) + (c > 0 ? " better" : " worse")) + "</b></span></div>";
    }
    var lim = limitOf(a.win || .545, "spread", L, -110);
    if (!lim || !lim.ok) return "";
    var html = '<div class="numbox"><span><i>Good to</i><b>' + (lim.steps ? esc(spot(lim.line)) + " <small>" + MIN + "110 \u00b7 " + esc(amerTxt(lim.worst)) + " at " + esc(lineTxt(L)) + "</small>" : esc(spot(L)) + " only <small>\u00b7 " + esc(amerTxt(lim.worst)) + " or better</small>") + "</b></span>";
    if (ln && ln.sp != null) { var good = ln.sp >= lim.line; html += '<span class="now ' + (good ? "up" : "down") + '"><i>Line now' + (ln.by ? " (" + esc(ln.by) + ")" : "") + "</i><b>" + esc(spot(ln.sp)) + (good ? " \u2713 still good" : " \u2717 past the limit") + "</b></span>"; }
    return html + "</div>";
  }
  function gameHref(g) { return "#nba/" + String(state.data.date).replace(/[^0-9-]/g, "") + "/" + String(g.id).replace(/[^0-9A-Za-z_-]/g, ""); }
  function nbaTile(g) {
    var s = nbaScore(g), st = s ? s.status : "pre", fc = teamColors(g.our_home_win != null && g.our_home_win < .5 ? g.away_abbr : g.home_abbr);
    var dS = g.mkt_spread == null || g.our_spread == null ? null : r2(g.mkt_spread - g.our_spread), dT = g.mkt_total == null || g.our_total == null ? null : r2(g.our_total - g.mkt_total);
    var picks = [], papers = [];
    var pk = function (t) { return String(t || "").replace(/(\d+\.\d)\d+/g, function (m) { return (Math.round(parseFloat(m) * 2) / 2).toString(); }); };   // Over 225.724 -> Over 225.5
    [["angle", "\u2605"], ["mk", "\u25c6"], ["fs", "\u2605"], ["lh", "\u2605"], ["fm", "\u2605"], ["rm", "\u2605"], ["ft", "\u2605"], ["vk", "\u26a0"], ["combo", "\u25ce"], ["bs", "\u2605"], ["hc", "\u2605"], ["re", "\u2605"]].forEach(function (k) {
      var v = g[k[0]]; if (!v || !v.pick) return;
      if (v.paper || v.stake === 0) { papers.push(k[1] + " " + (v.name || "") + " (paper): " + pk(v.pick)); return; }
      picks.push('<button type="button" class="sg-pick" data-nbapicks="1" title="' + esc(v.name || "") + '">' + k[1] + " " + esc(pk(v.pick)) + "</button>");
    });
    var flags = []; var lb = luBadge(g); if (lb) flags.push(lb); if (nbaFlag(g)) flags.push('<span class="badge">Big gap</span>');
    return gameTile({ aAb: g.away_abbr, hAb: g.home_abbr, aName: g.away, hName: g.home, aRank: nbaRank(g.away_abbr), hRank: nbaRank(g.home_abbr),
      aBadge: badge(g.away_abbr, g.away_abbr, "sm", tc(g.away_abbr, g.away)), hBadge: badge(g.home_abbr, g.home_abbr, "sm", tc(g.home_abbr, g.home)),
      when: nbaTip(g.tip), status: st === "live" || st === "final" ? st : "pre", liveTxt: s && s.period ? (s.period > 4 ? "OT" : "Q" + s.period) : "", sa: s ? s.away : null, sh: s ? s.home : null,
      pH: g.our_home_win, ls: g.mkt_spread, ms: g.our_spread, lt: g.mkt_total, mt: g.our_total, dS: dS, dT: dT, fc: fc ? fc.d : NBA_COL[g.home_abbr], fcl: fc ? fc.l : NBA_COL[g.home_abbr],
      models: (g.mm_spread != null ? [{ n: "Ours", s: g.mm_spread, t: null }] : []).concat([{ n: "Simulator", s: g.sim_spread != null ? g.sim_spread : g.our_spread, t: g.our_total }]),
      splits: splitsBlock(g.away_abbr, g.home_abbr, g.away_abbr, g.home_abbr, v2Agree(g.mkt_spread, g.mkt_total, [{ s: g.sim_spread != null ? g.sim_spread : g.our_spread, t: g.our_total }].concat(g.mm_spread != null ? [{ s: g.mm_spread, t: null }] : []))),
      spot: ((g.why && g.why.flags) || []).filter(function (f) { return !f.priced; }).map(function (f) { return String(f.text || ""); }).filter(Boolean)
        .concat(papers).concat(g.iv ? ["\u271a Injury Value (paper): " + g.iv.pick] : []),
      notes: (function () { var c = ((g.why && g.why.comps) || []).filter(function (x) { return x.key === "injuries"; })[0]; return c && Math.abs(c.v) >= 1.5 ? ["Injuries swing this game " + u(Math.abs(c.v)) + " points toward " + (c.v > 0 ? g.home_abbr : g.away_abbr) + "."] : []; })(),
      flags: flags, picks: picks, href: gameHref(g), go: '<a class="gt-go" href="' + gameHref(g) + '">Full game page \u203a</a>' });
  }
  function nbaCard(g) {
    var flag = nbaFlag(g);
    return '<article class="mc' + (isFavGame(g) ? " favd" : "") + '">' +
      '<div class="mc-top"><span class="mkt">' + esc(nbaStatus(g)) + "</span><span>" + luBadge(g) + (flag ? ' <span class="badge">Big gap</span>' : "") + "</span></div>" +
      '<div class="teams">' + nbaTeamRow(g, "away", nbaScore(g)) + nbaTeamRow(g, "home", nbaScore(g)) + "</div>" + resultLine(g) + (function () { var m = sharpMini(g.away_abbr, g.home_abbr, g.away_abbr, g.home_abbr); return m ? '<div class="spl-pick">' + m + "</div>" : ""; })() + angleBar(g) + comboBar(g) + vkBar(g) + mkBar(g) + ivBar(g) + changeChip(g) +
      curveSVG(g) + rangeLine(g) + linesTable(g) + (mvFor(g, g.home, g.away) ? moveBox(mvFor(g, g.home, g.away), g.away_abbr, g.home_abbr, null) : moveNote(g)) + gapHint(g) + whyBlock(g) +
      '<div class="openrow"><a class="open" href="' + gameHref(g) + '">Full game page<span aria-hidden="true">›</span></a>' + trackBtn("nba:" + g.id) + '<button type="button" class="sharebtn" data-share-nba="' + esc(g.id) + '" aria-label="Share this game as an image">' + SHARE_ICO + "Share</button></div>" +
      '<details><summary>Preview \u00b7 the game in a few sentences</summary><div class="why">' + nbaPreview(g) + "</div></details>" +
      "<details><summary>More lines · 1st half, 1st quarter, moneyline</summary>" + moreLines(g) + "</details>" +
      '<details><summary>Who plays · starters, minutes, player value</summary><div class="why"><div class="rot">' + rotList(g.away_players, g.away_out, g.away_abbr, g.away_lineup) + rotList(g.home_players, g.home_out, g.home_abbr, g.home_lineup) + "</div>" +
      '<div class="fl" style="font-size:12px;color:var(--ink-2)">' + VALUE_NOTE + "</div></div></details></article>";
  }
  // ---------- tonight's story: the 3 things worth looking at first ----------
  function storyItems(games) {
    var out = [], used = {};
    function pick(list) { for (var i = 0; i < list.length; i++) if (!used[list[i].id]) return list[i]; return null; }
    function add(g, kicker, text) { if (!g || out.length >= 3) return; used[g.id] = 1; out.push({ g: g, k: kicker, t: text }); }
    var tt = pick(games.filter(function (g) { return g.angle; }));
    if (tt) add(tt, "\u2605".repeat(tt.angle.stars || 1) + " " + tt.angle.name, "Bet " + tt.angle.pick + ": " + tt.away + " are on a back-to-back after crossing a time zone.");
    var cw = pick(games.filter(function (g) { return g.combo; }).sort(function (a, b) { return (b.combo.p || 0) - (a.combo.p || 0); }));
    if (cw) add(cw, "\u25ce Combo watch \u00b7 0.5u", "Our combined model\u2019s strongest lean tonight: " + cw.combo.pick + (cw.combo.p != null ? " (" + Math.round(cw.combo.p * 100) + "% to cover)" : "") + ". A 0.5u bet.");
    var mg = pick(games.filter(function (g) { return g.mk; }));
    if (mg && !mg.mk.paper) add(mg, "\u25c6 Model Knows \u00b7 " + mg.mk.stake + "u", "We pick " + mg.mk.team + " to win; Vegas picks the other side. When we\u2019re this sure (2+ pts), our side has usually been right. " + mg.mk.stake + "u on the moneyline; check the price near tip.");
    var bsg = pick(games.filter(function (g) { return g.bs && !g.bs.paper; }).sort(function (a, b) { return (b.bs.stars || 0) - (a.bs.stars || 0); }));
    if (bsg) add(bsg, "\u2605".repeat(bsg.bs.stars || 1) + " Back the Sim \u00b7 " + bsg.bs.stake + "u", "Bet " + bsg.bs.pick + ": " + (bsg.bs.note || "our simulator is 2+ points off the line") + ". This season the sim\u2019s side won 67\u201333 in these spots.");
    var hcg = pick(games.filter(function (g) { return g.hc && !g.hc.paper; }));
    if (hcg) add(hcg, "\u2605\u2605 Hot vs Cold \u00b7 " + hcg.hc.stake + "u", "Bet " + hcg.hc.pick + ": " + (hcg.hc.note || "the hot team against the cold one") + ".");
    var reg = pick(games.filter(function (g) { return g.re && !g.re.paper; }));
    if (reg) add(reg, "\u2605\u2605\u2605 Rest Edge \u00b7 " + reg.re.stake + "u", "Bet " + reg.re.pick + ": " + (reg.re.note || "the home team is much more rested") + ".");
    var vg = pick(games.filter(function (g) { return g.vk; }));
    if (vg) add(vg, "\u26a0 Vegas Knows \u00b7 " + (vg.vk.paper || !vg.vk.stake ? "paper" : vg.vk.stake + "u"), "We have it close; Vegas has " + vg.vk.team + " as a clear favorite. They usually win (62% in our backtest), but at these prices the backtest lost money, so " + (vg.vk.paper || !vg.vk.stake ? "it\u2019s tracked on paper, not bet." : "this is a live test."));
    var bg = pick(games.filter(function (g) { return g.spread_gap != null && Math.abs(g.spread_gap) >= 2; }).sort(function (a, b) { return Math.abs(b.spread_gap) - Math.abs(a.spread_gap); }));
    if (bg) add(bg, "Biggest disagreement", "The market is " + Math.abs(bg.spread_gap).toFixed(1) + " pts more on " + (bg.spread_gap > 0 ? bg.home : bg.away) + " than we are.");
    var c = pick(games.filter(function (g) { return (g.changes || []).length; }));
    if (c) add(c, "Just changed \u00b7 " + c.changes[0].t, c.changes[0].text + ".");
    var tg = pick(games.filter(function (g) { return g.total_gap != null && Math.abs(g.total_gap) >= 4; }).sort(function (a, b) { return Math.abs(b.total_gap) - Math.abs(a.total_gap); }));
    if (tg) add(tg, "Total gap", "Our total is " + Math.abs(tg.total_gap).toFixed(1) + " " + (tg.total_gap < 0 ? "below" : "above") + " the market\u2019s (" + tg.our_total.toFixed(1) + " vs " + tg.mkt_total.toFixed(1) + ").");
    var cl = pick(games.slice().sort(function (a, b) { return Math.abs(a.our_home_win - .5) - Math.abs(b.our_home_win - .5); }));
    if (cl) add(cl, "Closest game", "We have it " + Math.round(Math.max(cl.our_home_win, 1 - cl.our_home_win) * 100) + "/" + Math.round(Math.min(cl.our_home_win, 1 - cl.our_home_win) * 100) + "; " + Math.round((cl.dist ? cl.dist.close : 0) * 100) + "% of sims end within 5.");
    return out;
  }
  function storyHtml(games) {
    var it = storyItems(games); if (!it.length) return "";
    return '<div class="story">' + it.map(function (x) {
      return '<a class="st-card" href="' + gameHref(x.g) + '"><i>' + esc(x.k) + "</i><b>" + '' + badge(x.g.away_abbr, x.g.away_abbr, "sm", tc(x.g.away_abbr, x.g.away)) + ' @ ' + badge(x.g.home_abbr, x.g.home_abbr, "sm", tc(x.g.home_abbr, x.g.home)) + " <small>" + esc(nbaStatus(x.g)) + "</small></b><span>" + esc(x.t) + "</span></a>";
    }).join("") + "</div>";
  }
  // ---------- board: sort, cards or list ----------
  var NSORT = [["time", "Start time"], ["gap", "Biggest gap"], ["close", "Closest"]], NVIEW = [["cards", "Cards"], ["full", "Detailed"], ["list", "List"]];
  function sortGames(list) {
    var k = state.nsort || "time";
    return list.slice().sort(function (a, b) {
      var f = (isFavGame(b) ? 1 : 0) - (isFavGame(a) ? 1 : 0); if (f) return f;
      if (k === "gap") return Math.abs(b.spread_gap || 0) + Math.abs(b.total_gap || 0) / 2 - (Math.abs(a.spread_gap || 0) + Math.abs(a.total_gap || 0) / 2);
      if (k === "close") return Math.abs(a.our_home_win - .5) - Math.abs(b.our_home_win - .5);
      return new Date(a.tip) - new Date(b.tip);
    });
  }
  function listHtml(list) {
    return '<div class="panel" style="padding:6px 8px"><div class="scroll" tabindex="0" role="region" aria-label="Table, scrolls sideways"><table class="gl"><thead><tr><th>Tip</th><th>Game</th><th class="ra">Ours</th><th class="ra">Market</th><th class="ra">Gap</th><th class="ra">Total</th><th class="ra">Mkt total</th><th class="ra">Win %</th></tr></thead><tbody>' +
      list.map(function (g) {
        var s = nbaScore(g), score = s && (s.status === "live" || s.status === "final") ? " <small>" + s.away + "–" + s.home + "</small>" : "";
        if (s && s.status === "final") score += " " + closerTag(closerOf(+s.home - +s.away, g.our_spread, g.mkt_spread));
        var hotS = g.spread_gap != null && Math.abs(g.spread_gap) >= 3, hotT = g.total_gap != null && Math.abs(g.total_gap) >= 4;
        return '<tr data-go="' + gameHref(g) + '" tabindex="0"><td>' + esc(nbaStatus(g)) + "</td><td><b>" + esc(g.away_abbr) + "</b> @ <b>" + esc(g.home_abbr) + "</b>" + (isFavGame(g) ? ' <span class="favd-dot">★</span>' : "") + score + (g.changes && g.changes.length ? ' <span class="badge">new</span>' : "") + (function () { var m = sharpMini(g.away_abbr, g.home_abbr, g.away_abbr, g.home_abbr); return m ? '<div class="gl-sharp">' + m + "</div>" : ""; })() + "</td>" +
          '<td class="ra"><b>' + esc(favTxt(g, g.our_spread)) + '</b></td><td class="ra">' + esc(favTxt(g, g.mkt_spread)) + '</td><td class="ra' + (hotS ? " acc2" : "") + '">' + gapCell(g) + "</td>" +
          '<td class="ra"><b>' + (g.our_total == null ? "" : g.our_total.toFixed(1)) + '</b></td><td class="ra' + (hotT ? " acc2" : "") + '">' + (g.mkt_total == null ? "—" : g.mkt_total.toFixed(1)) + '</td><td class="ra">' + esc(g.home_abbr) + " " + Math.round(g.our_home_win * 100) + "%</td></tr>";
      }).join("") + "</tbody></table></div></div>";
  }
  function bindCommon(el) {
    el.querySelectorAll("[data-fav]").forEach(function (b) { b.addEventListener("click", function (e) { e.preventDefault(); e.stopPropagation(); toggleFav(b.getAttribute("data-fav")); }); });
    el.querySelectorAll("tr[data-go]").forEach(function (r) {
      function go() { location.hash = r.getAttribute("data-go"); }
      r.addEventListener("click", go); r.addEventListener("keydown", function (e) { if (e.key === "Enter") go(); });
    });
  }
  var lastGame = null;
  // ---------- NBA Picks: tonight's flagged plays (Tired Traveler is the bet; the rest are tracked on paper) ----------
  function nbaPickList(d) {
    var out = [];
    (d.games || []).forEach(function (g) {
      if (g.angle) out.push({ g: g, k: "tt", rank: 0, bar: angleBar(g) });
      if (g.mk) out.push({ g: g, k: "mk", rank: 1, bar: mkBar(g) });
      if (g.fs) out.push({ g: g, k: "fs", rank: 1.5, bar: fsBar(g) });
      if (g.lh) out.push({ g: g, k: "lh", rank: 1.7, bar: spBar(g, "lh") });
      if (g.fm) out.push({ g: g, k: "fm", rank: 1.8, bar: spBar(g, "fm") });
      if (g.rm) out.push({ g: g, k: "rm", rank: 1.85, bar: spBar(g, "rm") });
      if (g.ft) out.push({ g: g, k: "ft", rank: 1.9, bar: spBar(g, "ft") });
      if (g.vk) out.push({ g: g, k: "vk", rank: 2, bar: vkBar(g) });
      if (g.combo) out.push({ g: g, k: "cw", rank: 3, bar: comboBar(g) });
      if (g.bs) out.push({ g: g, k: "bs", rank: 0.5, bar: spBar(g, "bs") });
      if (g.hc) out.push({ g: g, k: "hc", rank: 0.6, bar: spBar(g, "hc") });
      if (g.re) out.push({ g: g, k: "re", rank: 0.7, bar: spBar(g, "re") });
    });
    return out.sort(function (a, b) { return a.rank - b.rank || (a.g.tip < b.g.tip ? -1 : 1); });
  }
  function renderNbaPicks(el) {
    var d = state.data || {}, s = ((d.tracking || {}).summary) || {};
    var SET = [["tt", "\u2605 Tired Traveler", "bet \u00b7 0.5u", s.tired], ["mk", "\u25c6 Model Knows", "bet \u00b7 0.5u moneyline (paper Nov 13\u2013Dec 20)", s.mk_real || s.mk],
               ["bs", "\u2605\u2605\u2605\u2605 Back the Sim", "bet \u00b7 0.5u spread, from Dec 21", s.bs_real || s.bs], ["hc", "\u2605\u2605 Hot vs Cold", "bet \u00b7 0.5u spread, from Dec 21", s.hc_real || s.hc],
               ["re", "\u2605\u2605\u2605 Rest Edge", "bet \u00b7 0.5u spread, from Dec 21", s.re_real || s.re],
               ["fs", "Fade the Sim", "paper from Dec 21 \u00b7 spread", s.fs],
               ["lh", "\u2605 Line Held", "paper from Nov 13 \u00b7 spread", s.lh], ["fm", "\u2605 Follow the Move", "paper from Nov 13 \u00b7 spread", s.fm],
               ["rm", "\u2605 Reverse Line Move", "paper from Nov 13 \u00b7 spread", s.rm], ["ft", "\u2605 Falling Total Over", "paper from Nov 13 \u00b7 total", s.ft],
               ["vk", "\u26a0 Vegas Knows", "paper since Nov 12 \u00b7 moneyline", s.vk_real || s.vk], ["cw", "\u25ce Combo watch", "bet \u00b7 0.5u spread", s.combo_real || s.combo]];
    var recs = '<div class="np-recs">' + SET.map(function (x) {
      var r = x[3] || {}, n = (r.w || 0) + (r.l || 0);
      return '<div class="np-rec"><b>' + x[1] + "</b><small>" + x[2] + '</small><span class="tnum">' + (n ? r.w + "\u2013" + r.l : "no games yet") + "</span>" +
        (n ? '<span class="tnum ' + (r.units > 0 ? "up" : r.units < 0 ? "down" : "") + '">' + signed(r.units || 0) + "u</span>" : "") + "</div>";
    }).join("") + "</div>";
    var head = '<div class="panel np-head"><h3>Tonight\u2019s flagged plays</h3><p class="note"><b>Tired Traveler</b>, <b>Fade the Sim</b> and <b>Combo watch</b> are bets (Combo watch since Nov 9). <b>Vegas Knows</b> (since Nov 12) and <b>Model Knows</b> (since Nov 13) are paper: tracked, not bet. <b>Line Held</b>, <b>Follow the Move</b>, <b>Reverse Line Move</b> and <b>Falling Total Over</b> are paper from Nov 13 (tracked live, not bet): they\u2019re built on DraftKings betting splits and none passed our full test, so each needs 200+ live bets that beat the closing line before it becomes a bet. Each shows its backtest record. If two setups land on opposite sides of a game, only the higher-star one is bet. Fade the Sim can appear or drop off during the day as lines and lineups move, so check it near tip. Model Knows and Vegas Knows are moneyline bets judged at the price just before tip, so check them once lineups are in; their records count real bets from Nov 9.</p>' + recs + "</div>";
    if (d.members_only) { el.innerHTML = head + lockPanel(); bindLock(el); return; }
    var L = nbaPickList(d);
    var cnt = document.getElementById("cntPicks"); if (cnt) cnt.textContent = L.length ? String(L.length) : "";
    if (!(d.games || []).length) { el.innerHTML = head + '<div class="empty"><h2>No games today</h2><p>Check back on the next game day.</p></div>'; return; }
    if (!L.length) { el.innerHTML = head + '<div class="empty"><h2>Nothing flagged tonight</h2><p>None of tonight\u2019s ' + d.games.length + " games fits a setup yet. Flags can appear during the day as lines and lineups change; the Board has every game.</p></div>"; return; }
    var cards = L.map(function (x) {
      var g = x.g, sc = nbaScore(g), st = sc && sc.status !== "pre" ? (sc.status === "final" ? "Final " : "Live ") + sc.away + "\u2013" + sc.home : "";
      return '<div class="panel np-card"><div class="np-top"><span>' + esc(nbaTip(g.tip)) + (st ? " \u00b7 " + esc(st) : "") + '</span><button type="button" class="np-go" data-go="' + esc(g.id) + '">Game page \u203a</button></div>' +
        '<div class="np-m"><b>' + esc(g.away) + '</b> <span class="at">@</span> <b>' + esc(g.home) + "</b></div>" +
        '<div class="np-l"><span>Ours <b>' + esc(favTxt(g, g.our_spread)) + "</b></span><span>Vegas <b>" + esc(favTxt(g, g.mkt_spread)) + "</b></span></div>" + x.bar +
        (function () {
          var S = splitsOf(g.away_abbr, g.home_abbr); if (!S) return "";
          var kk = { cw: "combo", tt: "angle" }[x.k] || x.k, v = g[kk] || {}, team = x.k === "tt" ? g.home_abbr : v.team;
          var c = x.k === "ft" ? splitChip(S, "total", "over") : team ? splitChip(S, "spread", team === g.home_abbr ? "home" : "away") : "";
          return c ? '<div class="spl-pick">' + c + "<small>" + esc(splitBooks(S).map(function (x) { return (BOOK[x[0]] || { n: x[0] }).n; }).join(" + ") + " splits" + (S.taken ? " \u00b7 " + S.taken : "")) + "</small></div>" : "";
        })() + "</div>";
    }).join("");
    el.innerHTML = head + '<div class="np-grid">' + cards + "</div>";
    el.querySelectorAll("[data-go]").forEach(function (b) { b.addEventListener("click", function () { state.view = "week"; state.game = b.getAttribute("data-go"); render(); window.scrollTo(0, 0); }); });
  }
  function renderNbaBoard(el) {
    var d = state.data;
    if (d.members_only) { el.innerHTML = lockPanel(); bindLock(el); return; }
    if (!state.game) lastGame = null;
    if (state.game) { var gm = (d.games || []).filter(function (g) { return g.id === state.game; })[0]; if (gm) return renderNbaGame(el, gm); state.game = null; }
    if (!(d.games || []).length) {
      el.innerHTML = '<div class="empty"><h2>No games today</h2><p>' + (d.next ? "Next slate: " + esc(nbaDay(d.next.date, true)) + ", " + d.next.games + " game" + (d.next.games === 1 ? "" : "s") + ". Rankings and tracking are up to date." : "Check back on the next game day.") + "</p></div>";
      return;
    }
    var q = state.q.trim().toLowerCase();
    var list = sortGames((d.games || []).filter(function (g) {
      if (state.market === "flag" && !nbaFlag(g)) return false;
      if (q && (g.away + " " + g.home + " " + g.away_abbr + " " + g.home_abbr).toLowerCase().indexOf(q) < 0) return false;
      return true;
    }));
    var NCL = []; (d.games || []).forEach(function (g) { var s = nbaScore(g); if (s && s.status === "final") { var c = closerOf(+s.home - +s.away, g.our_spread, g.mkt_spread); if (c) NCL.push(c); } });
    var html = storyHtml(d.games) + tallyHtml(NCL, "tonight") +
      '<div class="filters"><div class="chips" role="group" aria-label="Games">' +
      [["all", "All games"], ["flag", "Big gaps"]].map(function (m) { return '<button type="button" class="chip" data-seg="market" data-val="' + m[0] + '" aria-pressed="' + ((state.market === m[0]) || (m[0] === "all" && state.market !== "flag")) + '">' + m[1] + "</button>"; }).join("") +
      "</div>" + segHtml("nsort", NSORT, state.nsort || "time", "Sort") + segHtml("nview", NVIEW, state.nview || "cards", "View") +
      '<input class="search" id="q" type="search" placeholder="Search team" value="' + esc(state.q) + '" aria-label="Search team"></div>' +
      '<details class="howto"><summary>Our line for every game, next to the market. Predictions, not bets. <u>How this works</u></summary><p>Our line is our market model: the morning line adjusted for rest, travel, form, injuries and line moves. We tested nine ways of building a line on 3,693 past games: it misses final scores by about a quarter point less than our player simulator, and nothing we tried, the simulator blended in included, beats Vegas\u2019s own number by a real margin. So treat a gap as information to check, not a bet. The simulator (players × minutes, 10,000 simulations) is shown next to it. The market is Pinnacle with its margin removed. Over five seasons the simulator landed within about 2 points of the closing line but didn’t beat it, so a big gap usually means news we don’t have. Spreads show the favorite. Tap ☆ to pin your teams to the top.</p></details>';
    html += !list.length ? '<div class="empty"><h2>No games match</h2><p>Try All games.</p></div>' : (state.nview === "list" ? listHtml(list) : state.nview === "full" ? '<div class="grid nbag">' + list.map(nbaCard).join("") + "</div>" :
      '<div class="gt-grid">' + list.map(nbaTile).join("") + '</div><p class="note" style="margin-top:14px">The bar under each number runs toward the side our number leans to; the highlighted end shows by how many points. Chips are tonight\u2019s flagged plays. Tap a game for the full page, or choose Detailed for everything at once.</p>');
    el.innerHTML = html;
    el.querySelectorAll("[data-seg]").forEach(function (b) { b.addEventListener("click", function () { var k = b.getAttribute("data-seg"), v = b.getAttribute("data-val"); state[k] = v; if (k !== "market") storeSet("gte." + k, v); render(); }); });
    bindCommon(el);
    el.querySelectorAll("[data-nbapicks]").forEach(function (b) { b.addEventListener("click", function () { state.view = "picks"; storeSet("gte.view", "picks"); render(); window.scrollTo(0, 0); }); });
    var qi = document.getElementById("q");
    qi.addEventListener("input", function () { state.q = qi.value; var pos = qi.selectionStart; render(); var n = document.getElementById("q"); n.focus(); try { n.setSelectionRange(pos, pos); } catch (e) {} });
  }
  // ---------- one game, full page ----------
  // ---------- MATCHUP PAGE: head-to-head over the last 5 seasons + projected starters (X's and O's / a starting five on a court) ----------
  // Everything here is public ESPN data fetched in the browser (schedules, depth charts, last box scores, injury lists), cached
  // for the visit. NBA starters come from our own board (the injury report + the NBA's lineup feed the notebook already reads).
  var MU = {};
  function muSeason() { var d = new Date(), y = d.getFullYear(), m = d.getMonth() + 1; return isFootball() ? (m >= 3 ? y : y - 1) : (m >= 8 ? y + 1 : y); }
  function muPath() { return LG_PATH[sportKey()][0]; }
  function muLast(n) { var p = String(n || "").split(" ").filter(function (x) { return !/^(jr\.?|sr\.?|ii|iii|iv|v)$/i.test(x); }); return p.length > 1 ? p.slice(1).join(" ") : String(n || ""); }
  function muScore(c) { var s = c && c.score; if (s == null) return null; if (typeof s === "object") s = s.value != null ? s.value : s.displayValue; s = parseFloat(s); return isNaN(s) ? null : s; }
  function muGet(key, fn) {                                  // one load per key per visit; re-render when it lands
    if (MU[key]) return MU[key].v;
    MU[key] = { v: null };
    fn().then(function (v) { MU[key].v = v || { err: 1 }; }, function () { MU[key].v = { err: 1 }; }).then(function () { if (state.view === "matchup" || isNBA()) render(); });
    return null;
  }
  // ---- head-to-head: the home team's schedule, each season, regular season + postseason, games against the other team
  function h2hLoad(away, home) {
    var A = { id: tid(away) }, H = { id: tid(home) };
    if (!A.id || !H.id) return Promise.resolve({ err: 1, why: "team ids not loaded" });
    var S = muSeason(), qs = [];
    for (var s = S - 5; s <= S; s++) [2, 3].forEach(function (t) { qs.push("/apis/site/v2/sports/" + muPath() + "/teams/" + H.id + "/schedule?season=" + s + "&seasontype=" + t); });
    return Promise.all(qs.map(function (q) { return espnGet(q).catch(function () { return null; }); })).then(function (all) {
      var seen = {}, rows = [];
      all.forEach(function (j) {
        ((j && j.events) || []).forEach(function (ev) {
          if (seen[ev.id]) return; var c = ev.competitions && ev.competitions[0]; if (!c) return;
          var st = (c.status || ev.status || {}).type || {}; if (!st.completed) return;
          var me = null, op = null;
          (c.competitors || []).forEach(function (t) { var id = String(t.id || (t.team && t.team.id)); if (id === String(H.id)) me = t; else op = t; });
          if (!me || !op || String(op.id || (op.team && op.team.id)) !== String(A.id)) return;
          var hs = muScore(me), as = muScore(op); if (hs == null || as == null) return;
          seen[ev.id] = 1;
          rows.push({ date: ev.date, us: hs, them: as, at: c.neutralSite ? "neutral" : me.homeAway === "home" ? "home" : "away", post: (ev.seasonType && +ev.seasonType.type === 3) || false,
                      name: (ev.seasonType && ev.seasonType.name) || "" });
        });
      });
      rows.sort(function (a, b) { return a.date < b.date ? 1 : -1; });
      return { rows: rows, since: S - 5 };
    });
  }
  function h2hHtml(away, home, h) {
    var hd = '<div class="panel mu-h2h"><h3>Head to head <small>· last 5 seasons</small></h3>';
    if (!h) return hd + '<p class="note">Loading past meetings…</p></div>';
    if (h.err) return hd + '<p class="note">Past meetings aren’t available right now (ESPN didn’t answer).</p></div>';
    if (!h.rows.length) return hd + '<p class="note">These teams haven’t met in the last 5 seasons.</p></div>';
    var hw = 0, aw = 0, mg = 0; h.rows.forEach(function (r) { if (r.us > r.them) hw++; else if (r.us < r.them) aw++; mg += r.us - r.them; });
    var lead = hw === aw ? "Series tied " + hw + "–" + aw : (hw > aw ? shortName(home) : shortName(away)) + " lead " + Math.max(hw, aw) + "–" + Math.min(hw, aw);
    var avg = mg / h.rows.length;
    return hd + '<div class="mu-sum"><b>' + esc(lead) + "</b><span>" + h.rows.length + " meeting" + (h.rows.length === 1 ? "" : "s") + " · average margin " + esc(shortName(avg >= 0 ? home : away)) + " +" + Math.abs(avg).toFixed(1) + "</span></div>" +
      (function () { var tr = function (r) {
        var d = new Date(r.date), w = r.us > r.them ? home : away, where = r.at === "neutral" ? "Neutral" : r.at === "home" ? "at " + shortName(home) : "at " + shortName(away);
        return "<tr><td>" + esc(d.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })) + (r.post ? ' <small class="mu-post">' + esc(/play|post|tourn/i.test(r.name) ? r.name : "Postseason") + "</small>" : "") +
          "</td><td>" + esc(where) + '</td><td class="tnum">' + esc(shortName(away)) + " " + r.them + " – " + r.us + " " + esc(shortName(home)) + "</td><td>" + (r.us === r.them ? "Tie" : '<span class="mu-w">' + badge(w, isNBA() || state.sport === "nfl" ? w : null, "sm") + " " + esc(shortName(w)) + " by " + Math.abs(r.us - r.them) + "</span>") + "</td></tr>"; };
        var th = '<div class="scroll" tabindex="0" role="region" aria-label="Table, scrolls sideways"><table class="mu-tbl"><thead><tr><th>Date</th><th>Where</th><th>Final</th><th>Winner</th></tr></thead><tbody>';
        return th + h.rows.slice(0, 5).map(tr).join("") + "</tbody></table></div>" +
          (h.rows.length > 5 ? '<details class="gp-more"><summary>Show all ' + h.rows.length + " meetings</summary>" + th + h.rows.slice(5).map(tr).join("") + "</tbody></table></div></details>" : "");
      })() + '<p class="note">History, not a pick: head-to-head records didn’t beat the closing line in our tests.</p></div>';
  }
  // ---- injuries for one game (ESPN's game summary), by team id -> {name lowercased: status}
  function injLoad(eid) {
    if (!eid) return Promise.resolve({});
    return espnGet("/apis/site/v2/sports/" + muPath() + "/summary?event=" + eid).then(function (j) {
      var out = {};
      (j.injuries || []).forEach(function (t) {
        var id = String((t.team && t.team.id) || ""), m = out[id] = out[id] || {};
        (t.injuries || []).forEach(function (x) { var a = x.athlete || {}, nm = String(a.displayName || a.fullName || "").toLowerCase(); if (nm) m[nm] = String(x.status || (x.type && x.type.description) || "Injured"); });
      });
      out._leaders = j.leaders || [];
      return out;
    }).catch(function () { return {}; });
  }
  function isOut(st) { return /out|doubtful|suspend|injured reserve|^ir$/i.test(String(st || "")); }
  // ---- football: ESPN depth chart (site API first, then the core API with each player looked up)
  function depthLoad(team) {
    var T = { id: tid(team) }; if (!T.id) return Promise.resolve(null);
    var lg = state.sport === "nfl" ? "nfl" : "college-football", S = muSeason();
    function tryHost() { return espnGet("/apis/site/v2/sports/football/" + lg + "/teams/" + T.id + "/depthcharts"); }
    function https(u) { return String(u || "").replace(/^http:/, "https:"); }
    function core() {
      return fetch("https://sports.core.api.espn.com/v2/sports/football/leagues/" + lg + "/seasons/" + S + "/teams/" + T.id + "/depthcharts?limit=10", { cache: "no-store" })
        .then(function (r) { if (!r.ok) throw 0; return r.json(); }).then(function (j) {
          var items = j.items || [], refs = {};
          items.forEach(function (it) { Object.keys(it.positions || {}).forEach(function (k) { ((it.positions[k] || {}).athletes || []).slice(0, 2).forEach(function (a) { var r = a.athlete && a.athlete.$ref; if (r) refs[r] = 1; }); }); });
          var list = Object.keys(refs);
          return Promise.all(list.map(function (r) { return fetch(https(r)).then(function (x) { return x.ok ? x.json() : null; }).catch(function () { return null; }); })).then(function (ath) {
            var nm = {}; list.forEach(function (r, i) { if (ath[i]) nm[r] = ath[i]; });
            items.forEach(function (it) { Object.keys(it.positions || {}).forEach(function (k) { ((it.positions[k] || {}).athletes || []).forEach(function (a) { var r = a.athlete && a.athlete.$ref; if (r && nm[r]) a.athlete = nm[r]; }); }); });
            return { depthchart: items };
          });
        });
    }
    return tryHost().then(function (j) {
      var dc = j && (j.depthchart || j.depthCharts || j.items); if (!dc || !dc.length) throw (j && j._none ? "none" : 0); return { depthchart: dc };
    }).catch(function (e) { if (e === "none") throw e; return core(); })      // "none": our saved copy says ESPN has no chart for this team
      .then(function (j) { return parseDepth(j); }, function () { return null; })
      .then(function (d) {                                       // no ESPN depth chart (most of college): fill in from the last game
        if (d && d.off && d.def) return d;
        return boxDepth(team).then(function (b) { if (!b) return d; if (!d) return b; return { off: d.off || b.off, def: d.def || b.def, box: b.box }; });
      }).catch(function () { return null; });          // no ESPN depth chart (most of college): build it from the last game
  }
  // projected starters from the team's last box score: offense by touches, defense by tackles; positions from ESPN's roster.
  // Box scores don't list offensive linemen, so the line is drawn without names.
  function boxDepth(team) {
    var id = tid(team); if (!id) return Promise.resolve(null);
    var P = muPath();
    return Promise.all([
      espnGet("/apis/site/v2/sports/" + P + "/teams/" + id + "/schedule?season=" + muSeason()).catch(function () { return null; }),
      espnGet("/apis/site/v2/sports/" + P + "/teams/" + id + "/roster").catch(function () { return null; })
    ]).then(function (r) {
      var done = ((r[0] && r[0].events) || []).filter(function (ev) { var c = ev.competitions && ev.competitions[0]; return c && ((c.status || {}).type || {}).completed; })
        .sort(function (a, b) { return a.date < b.date ? 1 : -1; });
      if (!done.length) return null;
      var pos = {};
      ((r[1] && r[1].athletes) || []).forEach(function (grp) { (grp.items || [grp]).forEach(function (a) { if (a && a.id) pos[String(a.id)] = String((a.position && (a.position.abbreviation || a.position.name)) || "").toUpperCase(); }); });
      return espnGet("/apis/site/v2/sports/" + P + "/summary?event=" + done[0].id).then(function (b) {
        var mine = ((b.boxscore && b.boxscore.players) || []).filter(function (t) { return String((t.team || {}).id) === String(id); })[0];
        if (!mine) return null;
        function cat(name) { return (mine.statistics || []).filter(function (x) { return String(x.name || "").toLowerCase() === name; })[0] || { athletes: [], keys: [] }; }
        function list(name) { return (cat(name).athletes || []).map(function (a) { var x = a.athlete || {}; return { name: x.displayName || "", id: String(x.id || ""), stats: a.stats || [] }; }).filter(function (a) { return a.name; }); }
        function pp(a, dflt) { return pos[a.id] || dflt; }
        var qbs = list("passing"), rush = list("rushing"), rec = list("receiving"), dk = cat("defensive"), def = list("defensive");
        var ti = (dk.keys || []).indexOf("totalTackles"); if (ti < 0) ti = (dk.labels || []).indexOf("TOT");
        def.sort(function (a, b) { return (parseFloat(b.stats[ti]) || 0) - (parseFloat(a.stats[ti]) || 0); });
        var off = [], used = {};
        function take(arr, n, want, dflt) { var out = []; arr.forEach(function (a) { if (out.length < n && !used[a.name] && (!want || want.test(pp(a, dflt)))) { used[a.name] = 1; out.push(a); } }); return out; }
        var qb = take(qbs, 1), rb = take(rush, 1, /^(RB|HB|FB|TB)$/, "RB"); if (!rb.length) rb = take(rush, 1);
        var te = take(rec, 1, /^TE$/, ""), wr = take(rec, 3, /^(WR|SB|SE|FL)$/, "WR");
        if (wr.length < 3) wr = wr.concat(take(rec, 3 - wr.length));
        function slot(p, a, next) { return { pos: p, key: p, ath: [{ name: a ? a.name : "" }].concat((next || []).map(function (n) { return { name: n.name }; })) }; }
        if (qb.length) off.push(slot("QB", qb[0], qbs.filter(function (a) { return a.name !== qb[0].name; }).slice(0, 1)));
        if (rb.length) off.push(slot("RB", rb[0], rush.filter(function (a) { return !used[a.name]; }).slice(0, 1)));
        wr.forEach(function (a) { off.push(slot("WR", a, rec.filter(function (x) { return !used[x.name]; }).slice(0, 1))); });
        te.forEach(function (a) { off.push(slot("TE", a)); });
        ["LT", "LG", "C", "RG", "RT"].forEach(function (p) { off.push({ pos: p, key: p, ath: [{ name: "" }] }); });
        // a normal shape (4 linemen, 3 backers, 2 corners, 2 safeties), each spot going to that group's top tackler
        var QUOTA = { dl: 4, lb: 3, cb: 2, s: 2 }, G = { dl: [], lb: [], cb: [], s: [] };
        def.forEach(function (a) { var p = pp(a, "LB"); if (!/^(DE|DT|NT|DL|EDGE|LB|OLB|ILB|MLB|WLB|SLB|CB|S|SS|FS|DB|NB)$/.test(p)) p = "LB"; a.p = p; G[grp(p, true)].push(a); });
        var pick = [], left = [];
        Object.keys(QUOTA).forEach(function (g) { pick = pick.concat(G[g].slice(0, QUOTA[g])); left = left.concat(G[g].slice(QUOTA[g])); });
        left.sort(function (a, b) { return (parseFloat(b.stats[ti]) || 0) - (parseFloat(a.stats[ti]) || 0); });
        pick = pick.concat(left.splice(0, Math.max(0, 11 - pick.length)));
        var D = pick.map(function (a, i) {
          var g = grp(a.p, true), nx = G[g].filter(function (x) { return pick.indexOf(x) < 0; })[0];
          return { pos: a.p, key: a.p + i, ath: [{ name: a.name }].concat(nx ? [{ name: nx.name }] : []) };
        });
        return off.length >= 6 && D.length >= 8 ? { off: { name: "From the last game", slots: off }, def: { name: "From the last game", slots: D }, box: done[0].date } : null;
      });
    }).catch(function () { return null; });
  }
  var OFF_POS = /^(QB|RB|HB|FB|WR|TE|LT|LG|C|RG|RT|OT|OG|T|G|OL)$/, DEF_POS = /^(LDE|RDE|DE|EDGE|LDT|RDT|DT|NT|DL|WLB|MLB|SLB|LILB|RILB|LOLB|ROLB|OLB|ILB|LB|LCB|RCB|CB|NB|NCB|SS|FS|S|DB)$/;
  function parseDepth(j) {
    var forms = (j && j.depthchart) || []; if (!forms.length) return null;
    function slots(f) {
      return Object.keys(f.positions || {}).map(function (k) {
        var p = f.positions[k] || {}, ab = String((p.position && (p.position.abbreviation || p.position.name)) || k).toUpperCase();
        var ath = (p.athletes || []).map(function (a) { var x = a.athlete || a; return { name: x.displayName || x.fullName || x.shortName || "", short: x.shortName || "" }; }).filter(function (a) { return a.name; });
        return { pos: ab, key: k, ath: ath };
      }).filter(function (s) { return s.ath.length; });
    }
    var off = null, def = null;
    forms.forEach(function (f) {
      var S = slots(f), o = S.filter(function (s) { return OFF_POS.test(s.pos); }).length, d = S.filter(function (s) { return DEF_POS.test(s.pos); }).length;
      if (!off && S.some(function (s) { return s.pos === "QB"; }) && o >= 8) off = { name: f.name || "Offense", slots: S.filter(function (s) { return OFF_POS.test(s.pos); }) };
      if (!def && d >= 8) def = { name: f.name || "Defense", slots: S.filter(function (s) { return DEF_POS.test(s.pos); }) };
    });
    return off || def ? { off: off, def: def } : null;
  }
  // the 11 starters, with anyone listed out (or doubtful) replaced by the next man on the depth chart
  function starters(side, inj) {
    if (!side) return [];
    return side.slots.slice(0, 11).map(function (s) {
      var i = 0, out = [];
      while (i < s.ath.length - 1 && isOut(inj[s.ath[i].name.toLowerCase()])) { out.push(s.ath[i].name + " (" + inj[s.ath[i].name.toLowerCase()] + ")"); i++; }
      var a = s.ath[i]; return { pos: s.pos, name: a.name, st: inj[a.name.toLowerCase()] || "", next: out.length ? out.join(", ") : "" };
    });
  }
  function grp(pos, def) {
    if (!def) return /^(LT|LG|C|RG|RT|OT|OG|T|G|OL)$/.test(pos) ? "ol" : pos === "TE" ? "te" : pos === "WR" ? "wr" : pos === "QB" ? "qb" : "rb";
    return /DE|EDGE|DT|NT|DL/.test(pos) ? "dl" : /LB/.test(pos) ? "lb" : /CB|NB|DB/.test(pos) ? "cb" : "s";
  }
  // x/y spots for each group (offense moves up the page; the line of scrimmage is y = 180, yard lines run across)
  var F_SPOT = {
    ol: function (n) { return spread(n, 320, 52).map(function (x) { return [x, 196]; }); },
    te: function (n) { return spread(n, 320, 330).map(function (x) { return [n === 1 ? 158 : x, 204]; }); },
    wr: function (n) { var xs = [56, 584, 512, 128]; return xs.slice(0, n).map(function (x, i) { return [x, i < 2 ? 196 : 214]; }); },
    qb: function (n) { return spread(n, 320, 70).map(function (x) { return [x, 258]; }); },
    rb: function (n) { return spread(n, 320, 70).map(function (x) { return [x, 312]; }); },
    dl: function (n) { return spread(n, 320, n === 3 ? 80 : 66).map(function (x) { return [x, 164]; }); },
    lb: function (n) { return spread(n, 320, n === 2 ? 120 : 110).map(function (x) { return [x, 112]; }); },
    cb: function (n) { var xs = [56, 584, 512, 128]; return xs.slice(0, n).map(function (x, i) { return [x, i < 2 ? 150 : 130]; }); },
    s: function (n) { return spread(n, 320, 190).map(function (x) { return [x, 52]; }); }
  };
  function spread(n, cx, gap) { var out = []; for (var i = 0; i < n; i++) out.push(cx + (i - (n - 1) / 2) * gap); return out; }
  function fieldSVG(offTeam, defTeam, O, D) {
    var co = teamColors(offTeam) || { d: "#8b96ad", l: "#56627d" }, cd = teamColors(defTeam) || { d: "#ff6b2c", l: "#e8551a" };
    function place(list, def) {
      var G = {}; list.forEach(function (p) { var g = grp(p.pos, def); (G[g] = G[g] || []).push(p); });
      var out = []; Object.keys(G).forEach(function (g) { var pts = (F_SPOT[g] || F_SPOT.rb)(G[g].length); G[g].forEach(function (p, i) { out.push({ p: p, x: pts[i][0], y: pts[i][1] }); }); });
      return out;
    }
    function lab(m, below) {
      var nm = muLast(m.p.name), y = below ? m.y + 25 : m.y - 15;
      return '<text x="' + m.x + '" y="' + y + '" class="fx-n' + (m.p.next ? " fill" : "") + (m.p.st ? " q" : "") + '">' + esc(nm) + (m.p.st && !isOut(m.p.st) ? " (" + esc(m.p.st.charAt(0)) + ")" : "") + "</text>" +
        '<text x="' + m.x + '" y="' + (below ? m.y + 36 : m.y - 26) + '" class="fx-p">' + esc(m.p.pos) + "</text>";
    }
    var o = place(O, false), d = place(D, true), s = '<svg class="fx" viewBox="0 0 640 350" role="img" aria-label="' + esc(shortName(offTeam) + " offense vs " + shortName(defTeam) + " defense") + '">' +
      '<rect x="0" y="0" width="640" height="350" rx="12" class="fx-bg"/>';
    for (var y = 20; y < 350; y += 60) s += '<line x1="0" y1="' + y + '" x2="640" y2="' + y + '" class="fx-yd"/>';
    s += '<line x1="0" y1="180" x2="640" y2="180" class="fx-los"/>';
    d.forEach(function (m) { s += '<g class="fx-x" style="--c:var(--mx)"><path d="M' + (m.x - 8) + " " + (m.y - 8) + "l16 16M" + (m.x + 8) + " " + (m.y - 8) + 'l-16 16"/></g>' + lab(m, false); });
    o.forEach(function (m) { s += '<circle cx="' + m.x + '" cy="' + m.y + '" r="9" class="fx-o"/>' + lab(m, true); });
    return '<div class="fx-wrap" style="--mo:' + co.d + ";--mx:" + cd.d + ";--mo-l:" + co.l + ";--mx-l:" + cd.l + '">' + s + "</svg></div>";
  }
  function footballPanel(away, home, eid) {
    var key = "fb|" + sportKey() + "|" + away + "|" + home;
    var v = muGet(key, function () { return Promise.all([depthLoad(away), depthLoad(home), injLoad(eid)]).then(function (r) { return { a: r[0], h: r[1], inj: r[2] }; }); });
    var hd = '<div class="panel mu-lu"><h3>Projected starters <small>· depth chart with the injury report applied</small></h3>';
    if (!v) return hd + '<p class="note">Loading depth charts…</p></div>';
    var A = { id: tid(away) }, H = { id: tid(home) }, ia = (v.inj || {})[String(A.id)] || {}, ih = (v.inj || {})[String(H.id)] || {};
    function sideHtml(offT, defT, oDC, dDC, oInj, dInj) {
      if (!oDC || !oDC.off || !dDC || !dDC.def) return "";
      var O = starters(oDC.off, oInj), D = starters(dDC.def, dInj), fills = O.concat(D).filter(function (p) { return p.next; });
      return '<div class="mu-side"><div class="mu-cap">' + badge(offT, state.sport === "nfl" ? offT : null, "sm") + " <b>" + esc(shortName(offT)) + "</b> offense <span>(O)</span> vs " + badge(defT, state.sport === "nfl" ? defT : null, "sm") + " <b>" + esc(shortName(defT)) + "</b> defense <span>(X)</span></div>" +
        fieldSVG(offT, defT, O, D) + (fills.length ? '<p class="mu-fill">Filling in: ' + fills.map(function (p) { return "<b>" + esc(p.name) + "</b> for " + esc(p.next); }).join("; ") + "</p>" : "") + "</div>";
    }
    var body = sideHtml(away, home, v.a, v.h, ia, ih) + sideHtml(home, away, v.h, v.a, ih, ia);
    if (!body) {                                              // no depth chart from ESPN (common in college): the key players instead
      var L = (v.inj && v.inj._leaders) || [];
      var rows = L.map(function (t) {
        var nm = (t.team && (t.team.displayName || t.team.location)) || "";
        return "<div><b>" + esc(nm) + "</b><ul>" + (t.leaders || []).slice(0, 4).map(function (c) { var x = (c.leaders || [])[0]; return x ? "<li>" + esc(c.displayName || c.name) + ": " + esc((x.athlete || {}).displayName || "") + " <small>" + esc(x.displayValue || "") + "</small></li>" : ""; }).join("") + "</ul></div>";
      }).join("");
      return hd + '<p class="note">ESPN has no depth chart for ' + (v.a && v.h ? "these teams" : "at least one of these teams") + " right now" + (rows ? "; here are each team’s key players this season." : ".") + "</p>" + (rows ? '<div class="mu-lead">' + rows + "</div>" : "") + "</div>";
    }
    var outs = [];
    [[away, ia], [home, ih]].forEach(function (t) { Object.keys(t[1]).forEach(function (n) { if (isOut(t[1][n])) outs.push(shortName(t[0]) + ": " + n.replace(/\b\w/g, function (c) { return c.toUpperCase(); }) + " (" + t[1][n] + ")"); }); });
    var fromBox = (v.a && v.a.box) || (v.h && v.h.box);
    if (fromBox) hd = hd.replace("depth chart with the injury report applied", "from each team\u2019s last game, with the injury report applied");
    return hd + body + '<p class="note">' + (fromBox ? "ESPN doesn\u2019t post a depth chart for " + ((v.a && v.a.box) && (v.h && v.h.box) ? "these teams" : "one of these teams") +
      ", so the starters come from each team\u2019s last game: offense by who touched the ball, defense by who made the most tackles. Box scores don\u2019t list offensive linemen, so the line is shown without names."
      : "From ESPN\u2019s depth charts.") + (eid ? " This game\u2019s injury report is applied." : "") + " Out or doubtful starters are replaced by the next man up; (Q) = questionable." +
      (outs.length ? " Out: " + esc(outs.slice(0, 12).join(" · ")) + (outs.length > 12 ? " …" : "") : "") + "</p></div>";
  }
  // ---- basketball: a starting five on a half court
  var CT_WOOD = "<rect x='-115' y='0' width='259' height='10' fill='#b97b41'/><path d='M-109 7q130 -1.5 247 0' stroke='#8a5427' stroke-opacity='.22' fill='none' stroke-width='.7'/><path d='M-115 0v10' stroke='#6b3f1c' stroke-opacity='.4' stroke-width='.8'/><rect x='144' y='0' width='187' height='10' fill='#d6a062'/><path d='M150 7q94 1.5 175 0' stroke='#8a5427' stroke-opacity='.22' fill='none' stroke-width='.7'/><path d='M144 0v10' stroke='#6b3f1c' stroke-opacity='.4' stroke-width='.8'/><rect x='331' y='0' width='187' height='10' fill='#c98e52'/><path d='M337 6q94 1.5 175 0' stroke='#8a5427' stroke-opacity='.22' fill='none' stroke-width='.7'/><path d='M331 0v10' stroke='#6b3f1c' stroke-opacity='.4' stroke-width='.8'/><path d='M0 0H480' stroke='#6b3f1c' stroke-opacity='.28' stroke-width='.7'/><rect x='-36' y='10' width='163' height='10' fill='#cc9256'/><path d='M-30 13q82 1.5 151 0' stroke='#8a5427' stroke-opacity='.22' fill='none' stroke-width='.7'/><path d='M-36 10v10' stroke='#6b3f1c' stroke-opacity='.4' stroke-width='.8'/><rect x='127' y='10' width='255' height='10' fill='#c48849'/><path d='M133 17q128 -1.5 243 0' stroke='#8a5427' stroke-opacity='.22' fill='none' stroke-width='.7'/><path d='M127 10v10' stroke='#6b3f1c' stroke-opacity='.4' stroke-width='.8'/><rect x='382' y='10' width='143' height='10' fill='#d6a062'/><path d='M388 17q72 -1.5 131 0' stroke='#8a5427' stroke-opacity='.22' fill='none' stroke-width='.7'/><path d='M382 10v10' stroke='#6b3f1c' stroke-opacity='.4' stroke-width='.8'/><path d='M0 10H480' stroke='#6b3f1c' stroke-opacity='.28' stroke-width='.7'/><rect x='-15' y='20' width='149' height='10' fill='#bf8247'/><path d='M-9 24q74 -1.5 137 0' stroke='#8a5427' stroke-opacity='.22' fill='none' stroke-width='.7'/><path d='M-15 20v10' stroke='#6b3f1c' stroke-opacity='.4' stroke-width='.8'/><rect x='134' y='20' width='258' height='10' fill='#d39a5c'/><path d='M140 26q129 -1.5 246 0' stroke='#8a5427' stroke-opacity='.22' fill='none' stroke-width='.7'/><path d='M134 20v10' stroke='#6b3f1c' stroke-opacity='.4' stroke-width='.8'/><rect x='392' y='20' width='272' height='10' fill='#bf8247'/><path d='M398 25q136 1.5 260 0' stroke='#8a5427' stroke-opacity='.22' fill='none' stroke-width='.7'/><path d='M392 20v10' stroke='#6b3f1c' stroke-opacity='.4' stroke-width='.8'/><path d='M0 20H480' stroke='#6b3f1c' stroke-opacity='.28' stroke-width='.7'/><rect x='-1' y='30' width='161' height='10' fill='#b97b41'/><path d='M5 35q80 1.5 149 0' stroke='#8a5427' stroke-opacity='.22' fill='none' stroke-width='.7'/><path d='M-1 30v10' stroke='#6b3f1c' stroke-opacity='.4' stroke-width='.8'/><rect x='160' y='30' width='161' height='10' fill='#c48849'/><path d='M166 35q80 1.5 149 0' stroke='#8a5427' stroke-opacity='.22' fill='none' stroke-width='.7'/><path d='M160 30v10' stroke='#6b3f1c' stroke-opacity='.4' stroke-width='.8'/><rect x='321' y='30' width='198' height='10' fill='#cc9256'/><path d='M327 35q99 -1.5 186 0' stroke='#8a5427' stroke-opacity='.22' fill='none' stroke-width='.7'/><path d='M321 30v10' stroke='#6b3f1c' stroke-opacity='.4' stroke-width='.8'/><path d='M0 30H480' stroke='#6b3f1c' stroke-opacity='.28' stroke-width='.7'/><rect x='-17' y='40' width='167' height='10' fill='#b97b41'/><path d='M-11 43q84 1.5 155 0' stroke='#8a5427' stroke-opacity='.22' fill='none' stroke-width='.7'/><path d='M-17 40v10' stroke='#6b3f1c' stroke-opacity='.4' stroke-width='.8'/><rect x='150' y='40' width='238' height='10' fill='#c98e52'/><path d='M156 43q119 -1.5 226 0' stroke='#8a5427' stroke-opacity='.22' fill='none' stroke-width='.7'/><path d='M150 40v10' stroke='#6b3f1c' stroke-opacity='.4' stroke-width='.8'/><rect x='388' y='40' width='194' height='10' fill='#bf8247'/><path d='M394 43q97 1.5 182 0' stroke='#8a5427' stroke-opacity='.22' fill='none' stroke-width='.7'/><path d='M388 40v10' stroke='#6b3f1c' stroke-opacity='.4' stroke-width='.8'/><path d='M0 40H480' stroke='#6b3f1c' stroke-opacity='.28' stroke-width='.7'/><rect x='-96' y='50' width='241' height='10' fill='#b97b41'/><path d='M-90 53q120 -1.5 229 0' stroke='#8a5427' stroke-opacity='.22' fill='none' stroke-width='.7'/><path d='M-96 50v10' stroke='#6b3f1c' stroke-opacity='.4' stroke-width='.8'/><rect x='145' y='50' width='209' height='10' fill='#d39a5c'/><path d='M151 53q104 1.5 197 0' stroke='#8a5427' stroke-opacity='.22' fill='none' stroke-width='.7'/><path d='M145 50v10' stroke='#6b3f1c' stroke-opacity='.4' stroke-width='.8'/><rect x='354' y='50' width='225' height='10' fill='#c98e52'/><path d='M360 56q112 -1.5 213 0' stroke='#8a5427' stroke-opacity='.22' fill='none' stroke-width='.7'/><path d='M354 50v10' stroke='#6b3f1c' stroke-opacity='.4' stroke-width='.8'/><path d='M0 50H480' stroke='#6b3f1c' stroke-opacity='.28' stroke-width='.7'/><rect x='-34' y='60' width='203' height='10' fill='#c48849'/><path d='M-28 63q102 -1.5 191 0' stroke='#8a5427' stroke-opacity='.22' fill='none' stroke-width='.7'/><path d='M-34 60v10' stroke='#6b3f1c' stroke-opacity='.4' stroke-width='.8'/><rect x='169' y='60' width='155' height='10' fill='#b97b41'/><path d='M175 66q78 -1.5 143 0' stroke='#8a5427' stroke-opacity='.22' fill='none' stroke-width='.7'/><path d='M169 60v10' stroke='#6b3f1c' stroke-opacity='.4' stroke-width='.8'/><rect x='324' y='60' width='188' height='10' fill='#b97b41'/><path d='M330 67q94 -1.5 176 0' stroke='#8a5427' stroke-opacity='.22' fill='none' stroke-width='.7'/><path d='M324 60v10' stroke='#6b3f1c' stroke-opacity='.4' stroke-width='.8'/><path d='M0 60H480' stroke='#6b3f1c' stroke-opacity='.28' stroke-width='.7'/><rect x='-187' y='70' width='173' height='10' fill='#b97b41'/><path d='M-181 76q86 -1.5 161 0' stroke='#8a5427' stroke-opacity='.22' fill='none' stroke-width='.7'/><path d='M-187 70v10' stroke='#6b3f1c' stroke-opacity='.4' stroke-width='.8'/><rect x='-14' y='70' width='241' height='10' fill='#b97b41'/><path d='M-8 74q120 -1.5 229 0' stroke='#8a5427' stroke-opacity='.22' fill='none' stroke-width='.7'/><path d='M-14 70v10' stroke='#6b3f1c' stroke-opacity='.4' stroke-width='.8'/><rect x='227' y='70' width='209' height='10' fill='#d6a062'/><path d='M233 77q104 1.5 197 0' stroke='#8a5427' stroke-opacity='.22' fill='none' stroke-width='.7'/><path d='M227 70v10' stroke='#6b3f1c' stroke-opacity='.4' stroke-width='.8'/><rect x='436' y='70' width='145' height='10' fill='#bf8247'/><path d='M442 74q72 1.5 133 0' stroke='#8a5427' stroke-opacity='.22' fill='none' stroke-width='.7'/><path d='M436 70v10' stroke='#6b3f1c' stroke-opacity='.4' stroke-width='.8'/><path d='M0 70H480' stroke='#6b3f1c' stroke-opacity='.28' stroke-width='.7'/>";                  // hardwood boards for the court diagrams
  var C_SPOT = [[240, 92], [370, 140], [110, 140], [310, 236], [170, 236]];   // PG top of the key, wings, then the blocks
  function posRank(p) { p = String(p || "").toUpperCase(); return p === "PG" ? 0 : p === "SG" ? 1 : p === "G" ? 1.5 : p === "GF" ? 2 : p === "SF" ? 2.5 : p === "F" ? 3 : p === "PF" ? 3.5 : p === "FC" ? 4 : p === "C" ? 5 : 3; }
  function courtSVG(team, five) {
    var c = teamColors(team) || { d: "#8b96ad", l: "#56627d" };
    var s = '<svg class="ct" viewBox="0 0 480 300" role="img" aria-label="' + esc(shortName(team) + " starting five") + '"><defs><pattern id="ctWood" patternUnits="userSpaceOnUse" width="480" height="80">' + CT_WOOD + '</pattern></defs><rect x="0" y="0" width="480" height="300" rx="12" class="ct-bg"/><rect x="0" y="0" width="480" height="300" rx="12" class="ct-wood" fill="url(#ctWood)"/>' +
      '<g class="ct-ln"><rect x="160" y="190" width="160" height="110"/><circle cx="240" cy="190" r="48"/><path d="M40 300V250A205 205 0 0 1 440 250V300"/><circle cx="240" cy="272" r="7"/><path d="M210 290h60"/><path d="M0 2h480"/><path d="M190 2a50 50 0 0 0 100 0"/></g>';
    five.slice().sort(function (a, b) { return posRank(a.pos) - posRank(b.pos); }).forEach(function (p, i) {
      var xy = C_SPOT[i] || [240, 150], last = muLast(p.name);
      s += '<circle cx="' + xy[0] + '" cy="' + xy[1] + '" r="15" class="ct-p' + (p.q ? " q" : "") + (p.fill ? " fill" : "") + '"/>' +
        '<text x="' + xy[0] + '" y="' + (xy[1] + 4) + '" class="ct-pos">' + esc(String(p.pos || "").slice(0, 2)) + "</text>" +
        '<text x="' + xy[0] + '" y="' + (xy[1] + 31) + '" class="ct-n">' + esc(last) + (p.q ? " (Q)" : "") + "</text>" +
        '<text x="' + xy[0] + '" y="' + (xy[1] + 44) + '" class="ct-m">' + [p.ht ? htTxt(p.ht) : "", p.rt != null ? '<tspan class="ct-r ' + (p.rt > 0 ? "up" : p.rt < 0 ? "down" : "") + '">' + esc(signed(p.rt, 1)) + "</tspan>" : "", p.min ? esc(Math.round(p.min)) + " min" : ""].filter(Boolean).join(" \u00b7 ") + "</text>";
    });
    return '<div class="ct-wrap" style="--tc-c:' + c.d + ";--tc-cl:" + c.l + '">' + s + "</svg></div>";
  }
  function courtCard(team, five, outs, note) {
    return '<div class="mu-court"><div class="mu-cap">' + badge(team, isNBA() ? team : null, "sm") + " <b>" + esc(shortName(team)) + "</b>" + (note ? " <span>" + esc(note) + "</span>" : "") + "</div>" +
      (five.length ? courtSVG(team, five) : '<p class="note">No starters found.</p>') +
      (outs.length ? '<p class="mu-fill">Out: ' + outs.map(esc).join(", ") + "</p>" : "") + "</div>";
  }
  function nbaFive(g, side) {
    var P = g[side + "_players"] || [], st = P.filter(function (p) { return p.start; }).slice(0, 5);
    var outs = (g[side + "_out"] || []).map(function (o) { return o.name + (o.why ? " (" + String(o.why).replace(/^Out:\s*/, "").slice(0, 40) + ")" : ""); });
    return { five: st.map(function (p) { return { name: p.name, pos: p.pos || "", q: p.q, min: p.min, ht: p.ht, rt: p.o != null && p.d != null ? +p.o + +p.d : null }; }), outs: outs };
  }
  function nbaCourtPanel(g) {
    var a = nbaFive(g, "away"), h = nbaFive(g, "home"), lu = g.home_lineup || g.away_lineup;
    return '<div class="panel mu-lu" style="margin-top:16px"><h3>Starting fives <small>· ' + esc(lu ? "the NBA’s lineup feed: " + lu : "projected from the injury report and recent starts") + "</small></h3>" +
      '<div class="mu-courts">' + courtCard(g.away_abbr, a.five, a.outs, g.away_lineup || "") + courtCard(g.home_abbr, h.five, h.outs, g.home_lineup || "") + "</div></div>";
  }
  // college basketball: each team's starting five from its last game, with ESPN's injury list for this game applied
  function lastGameFive(team, inj) {
    var T = { id: tid(team) }; if (!T.id) return Promise.resolve(null);
    var S = muSeason();
    return espnGet("/apis/site/v2/sports/" + muPath() + "/teams/" + T.id + "/schedule?season=" + S).then(function (j) {
      var done = (j.events || []).filter(function (ev) { var c = ev.competitions && ev.competitions[0]; return c && ((c.status || {}).type || {}).completed; }).sort(function (a, b) { return a.date < b.date ? 1 : -1; });
      if (!done.length) return null;
      return espnGet("/apis/site/v2/sports/" + muPath() + "/summary?event=" + done[0].id).then(function (b) {
        var mine = ((b.boxscore && b.boxscore.players) || []).filter(function (t) { return String((t.team || {}).id) === String(T.id); })[0];
        var st = mine && mine.statistics && mine.statistics[0]; if (!st) return null;
        var mi = (st.keys || []).indexOf("minutes"); if (mi < 0) mi = (st.labels || []).indexOf("MIN");
        var all = (st.athletes || []).map(function (a) { var x = a.athlete || {}; return { name: x.displayName || "", pos: (x.position && x.position.abbreviation) || "", start: !!a.starter, min: mi >= 0 ? parseFloat((a.stats || [])[mi]) || 0 : 0 }; }).filter(function (p) { return p.name; });
        var five = all.filter(function (p) { return p.start; }), bench = all.filter(function (p) { return !p.start; }).sort(function (a, b) { return b.min - a.min; }), outs = [];
        five = five.map(function (p) {
          var s = inj[p.name.toLowerCase()];
          if (!isOut(s)) return { name: p.name, pos: p.pos, q: !!s, min: null };
          outs.push(p.name + " (" + s + ")");
          var r = bench.shift(); while (r && isOut(inj[r.name.toLowerCase()])) r = bench.shift();
          return r ? { name: r.name, pos: r.pos, fill: true, min: null } : null;
        }).filter(Boolean);
        return { five: five, outs: outs, last: done[0].date };
      });
    }).catch(function () { return null; });
  }
  function rosterFive(R, inj) {
    var P = R.players || [], five = [], outs = [], bench = P.filter(function (p) { return !p.start; }).slice().sort(function (a, b) { return (b.mpg || 0) - (a.mpg || 0); });
    function bad(p) { return isOut(inj[String(p.name).toLowerCase()]); }
    P.filter(function (p) { return p.start; }).forEach(function (p) {
      if (!bad(p)) { five.push({ name: p.name, pos: p.pos, ht: p.ht, rt: p.rating, q: !!inj[String(p.name).toLowerCase()] }); return; }
      outs.push(p.name + " (" + inj[String(p.name).toLowerCase()] + ")");
      var r = bench.shift(); while (r && bad(r)) r = bench.shift();
      if (r) five.push({ name: r.name, pos: r.pos, ht: r.ht, rt: r.rating, fill: true });
    });
    return { five: five.slice(0, 5), outs: outs, last: R.last };
  }
  function cbbCourtPanel(away, home, eid) {
    var RS = (state.data || {}).rosters || {};
    if (RS[away] && RS[home]) {
      var vi = muGet("cbbinj|" + eid, function () { return injLoad(eid); });
      var A0 = { id: tid(away) }, H0 = { id: tid(home) }, ij = vi || {};
      var ra = rosterFive(RS[away], ij[String(A0.id)] || {}), rh = rosterFive(RS[home], ij[String(H0.id)] || {});
      function one0(t, x) { return courtCard(t, x.five, x.outs, x.last ? "last start " + new Date(x.last + "T12:00:00").toLocaleDateString(undefined, { month: "short", day: "numeric" }) : ""); }
      return '<div class="panel mu-lu"><h3>Projected starting fives <small>· last game’s starters, with ESPN’s injury list applied</small></h3><div class="mu-courts">' + one0(away, ra) + one0(home, rh) +
        '</div><p class="note">Under each player: height · rating (points per 100 possessions vs an average player, from box scores this season, early season leans on last season). Hollow = filling in for a starter who’s out.</p></div>';
    }
    var key = "cbb|" + away + "|" + home;
    var v = muGet(key, function () {
      return injLoad(eid).then(function (inj) {
        var A = { id: tid(away) }, H = { id: tid(home) };
        return Promise.all([lastGameFive(away, inj[String(A.id)] || {}), lastGameFive(home, inj[String(H.id)] || {})]).then(function (r) { return { a: r[0], h: r[1] }; });
      });
    });
    var hd = '<div class="panel mu-lu"><h3>Projected starting fives <small>· each team’s last starting five, with ESPN’s injury list applied</small></h3>';
    if (!v) return hd + '<p class="note">Loading lineups…</p></div>';
    function one(t, x) { return x ? courtCard(t, x.five, x.outs, "last start " + new Date(x.last).toLocaleDateString(undefined, { month: "short", day: "numeric" })) : courtCard(t, [], [], ""); }
    return hd + '<div class="mu-courts">' + one(away, v.a) + one(home, v.h) + '</div><p class="note">College injury reports are thin, so this is a projection: the five who started last time, with anyone ESPN lists as out swapped for the next player by minutes (shown hollow).</p></div>';
  }
  // ---- who has the edge, category by category (the numbers our models and the market lean on most)
  function htTxt(i) { i = +i; return i ? Math.floor(i / 12) + "′" + Math.round(i % 12) + "″" : ""; }
  function edgeRows(away, home) {
    var R = [], sp = state.sport;
    var SC = { "Rating tonight": 10, "Rating": isCBB() ? 20 : 14, "Offense": isCBB() ? 15 : 8, "Defense": isCBB() ? 15 : 8, "Fully healthy": 10, "Lost to injuries": 5, "Last 10 games": 10,
      "Schedule so far": isCBB() ? 10 : 6, "Pace": 6, "Luck": 4, "Tempo": 8, "Height": 3, "Offense EPA/play": .2, "Defense EPA/play": .2, "QB adjustment": 6, "Special teams": 3, "Roster talent": 4, "Transfers added": 2, "Returning minutes": .5 };
    function add(l, a, h, better, fmt, ra, rh, tip, main) { if (a == null || h == null || isNaN(+a) || isNaN(+h)) return; R.push({ l: l, a: +a, h: +h, b: better, f: fmt, ra: ra, rh: rh, tip: tip || "", main: !!main, sc: SC[l] || 10 }); }
    var f1 = function (v) { return (+v).toFixed(1); }, s1 = function (v) { return signed(+v, 1); }, s2 = function (v) { return signed(+v, 2); };
    if (isNBA()) {
      var T = {}; ((state.data || {}).teams || []).forEach(function (t) { T[t.abbr] = t; }); var A = T[away], H = T[home]; if (!A || !H) return R;
      add("Rating tonight", A.net, H.net, 1, s1, A.rank, H.rank, "Points per 100 possessions vs an average team, with tonight's injuries", 1);
      add("Offense", A.off, H.off, 1, s1, null, null, "Points scored per 100 vs average");
      add("Defense", A.def, H.def, 1, s1, null, null, "Points prevented per 100 vs average (+ = better)");
      add("Fully healthy", A.healthy, H.healthy, 1, s1, A.healthy_rank, H.healthy_rank, "Rating if everyone played");
      add("Lost to injuries", A.missing_pts, H.missing_pts, 1, s1, null, null, "Rating points lost to the players out tonight (closer to 0 is better: fewer or less important players out)", 1);
      add("Last 10 games", A.recent, H.recent, 1, s1, null, null, "Rating over the last 10 games");
      add("Schedule so far", A.sos, H.sos, 0, s1, A.sos_rank, H.sos_rank, "How tough the opponents have been (+ = tougher)");
      add("Pace", A.pace, H.pace, 0, f1, null, null, "Possessions per game (style, no edge)");
    } else if (isCBB()) {
      var A2 = teamRow0(away), H2 = teamRow0(home); if (!A2 || !H2) return R;
      add("Rating", A2.net, H2.net, 1, s1, A2.rank, H2.rank, "Points per 100 possessions vs an average D1 team, neutral court", 1);
      add("Offense", A2.adj_o, H2.adj_o, 1, f1, A2.o_rank, H2.o_rank, "Points scored per 100 vs an average defense");
      add("Defense", A2.adj_d, H2.adj_d, -1, f1, A2.d_rank, H2.d_rank, "Points allowed per 100 vs an average offense (lower is better)");
      add("Schedule so far", A2.sos, H2.sos, 0, s1, A2.sos_rank, H2.sos_rank, "Average rating of opponents (+ = tougher)");
      add("Luck", A2.luck, H2.luck, 0, s1, null, null, "Points a game gained (+) or lost to opponents' shooting luck; lucky teams tend to come back to earth");
      add("Tempo", A2.tempo, H2.tempo, 0, f1, A2.t_rank, H2.t_rank, "Possessions per 40 (style, no edge)");
      var sg = slateGame(away, home); if (sg) add("Height", sg.away_ht, sg.home_ht, 1, htTxt, null, null, "Average height weighted by minutes (tested: the line already prices it)");
      var pc = function (v) { return Math.round(100 * v) + "%"; };
      add("Roster talent", A2.talent, H2.talent, 1, s1, A2.talent_rank, H2.talent_rank, "Coming into the season: each player's box plus-minus from last season (any team), weighted by his minutes, top 9. Freshmen have no D1 numbers yet and count at a bench-level default (we don't have recruiting rankings)", 1);
      add("Transfers added", A2.xfer_val, H2.xfer_val, 1, s1, null, null, "What the D1 transfers add to the roster talent (their share of it)");
      add("Returning minutes", A2.ret_share, H2.ret_share, 1, pc, null, null, "Share of the expected minutes from players who were on this team last season (continuity)");
    } else {
      var A3 = teamRow0(away), H3 = teamRow0(home);
      if (A3 && H3) {
        add("Rating", A3.net, H3.net, 1, s1, A3.rank, H3.rank, "Points better than an average team on a neutral field", 1);
        add("Offense", A3.off, H3.off, 1, s1, null, null, "Points per game added by the offense vs average");
        add("Defense", A3.def, H3.def, 1, s1, null, null, "Points per game saved by the defense vs average (+ = better)");
        add("Offense EPA/play", A3.off_epa, H3.off_epa, 1, s2, null, null, "Expected points added per play");
        add("Defense EPA/play", A3.def_epa, H3.def_epa, -1, s2, null, null, "Expected points allowed per play (lower is better)");
        add("QB adjustment", A3.qb_adj, H3.qb_adj, 1, s1, null, null, "Projected starting QB vs the usual starter, in points", 1);
        add("Special teams", A3.st, H3.st, 1, s1, null, null, "Points per game from special teams");
        add("Schedule so far", A3.sos, H3.sos, 0, s1, A3.sos_rank, H3.sos_rank, "How tough the opponents have been (+ = tougher)");
      }
      var SD = styleData(), sA = SD && SD.teams[away], sH = SD && SD.teams[home];      // luck and form (Nov 12 2026)
      if (sA && sH) {
        add("Last 5 games (avg margin)", sA.last5, sH.last5, 1, s1, null, null, "Average scoring margin over the last 5 games. Form counts a little; full-season ratings count more");
        add("Turnover margin per game (luck)", sA.luck_to, sH.luck_to, 0, s2, null, null, "Takeaways minus giveaways per game. Mostly luck: teams far above 0 tend to fall back, and our Lucky Team Fade bets on that");
        add("Kicking luck (FG points over expected)", sA.luck_fg, sH.luck_fg, 0, s2, null, null, "Field-goal points per game above what the kicks' distances predict. Mostly luck: it fades");
      }
    }
    return R;
  }
  function styleMatchups(away, home) {                       // NFL: each offense against the other defense, by rank (1 = best)
    var S = styleData(); if (!S || !S.teams[away] || !S.teams[home]) return [];
    var A = S.teams[away], H = S.teams[home], out = [];
    function m(lbl, oT, oR, dT, dR) { if (oR == null || dR == null) return; out.push({ l: lbl, oT: oT, oR: oR, dT: dT, dR: dR, edge: oR < dR ? oT : dR < oR ? dT : null, gap: Math.abs(oR - dR) }); }
    m("Pass game", away, A.pass_off_rank, home, H.pass_def_rank); m("Pass game", home, H.pass_off_rank, away, A.pass_def_rank);
    m("Run game", away, A.run_off_rank, home, H.run_def_rank); m("Run game", home, H.run_off_rank, away, A.run_def_rank);
    m("Pass rush vs protection", home, H.pres_made_rank, away, A.pres_allowed_rank); m("Pass rush vs protection", away, A.pres_made_rank, home, H.pres_allowed_rank);
    m("Big plays", away, A.expl_off_rank, home, H.expl_def_rank); m("Big plays", home, H.expl_off_rank, away, A.expl_def_rank);
    return out;
  }
  // ---------- Who has the edge, in points (Nov 12 2026) ----------
  function edgePieces(away, home) {      // [{l, v (+ = helps home), note}], our home margin, Vegas home margin
    var P = [], ours = null, vegas = null;
    function add(l, v, note) { if (v != null && !isNaN(v)) P.push({ l: l, v: Math.round(v * 10) / 10, note: note || "" }); }
    if (isNBA()) {
      var g = ((state.data || {}).games || []).filter(function (x) { return x.away_abbr === away && x.home_abbr === home; })[0];
      if (!g || !g.why || !g.why.comps) return null;
      g.why.comps.forEach(function (c) { add(c.label, c.v, ""); });
      var sp = g.sim_spread != null ? g.sim_spread : g.our_spread;
      ours = sp == null ? null : -sp; vegas = g.mkt_spread == null ? null : -g.mkt_spread;
      return { P: P, ours: ours, vegas: vegas, model: "simulator" };
    }
    var sg = slateGame(away, home), A = teamRow0(away), H = teamRow0(home); if (!sg || !A || !H) return null;
    vegas = sg.line_spread == null ? null : -sg.line_spread;
    if (isCBB()) {
      var poss = sg.poss || 68, st = (H.net - A.net) * poss / 100, rm = sg.ratings_spread != null ? -sg.ratings_spread : -sg.model_spread;
      add("Team ratings (offense + defense, schedule-adjusted)", st, "net rating gap \u00d7 " + poss + " possessions");
      add(sg.neutral ? "Neutral site: no home court" : "Home court", rm - st, "");
      ours = -sg.model_spread;            // Nov 17 2026: the market model isn't a piece of the ratings sum; it starts from Vegas and adds the value it finds
      if (sg.model_kind === "market" && sg.ratings_spread != null) return { P: P, ours: rm, vegas: vegas, model: "ratings", mkt: ours, vlbl: "Vegas this morning" };
      return { P: P, ours: ours, vegas: vegas, model: "ratings", vlbl: "Vegas this morning" };
    }
    // football: only the model's own pieces (sent by the notebook as sg.pieces), never a guess from the ratings table
    if (sg.model_spread == null || !sg.pieces || !sg.pieces.length) return null;
    ours = -sg.model_spread;
    sg.pieces.forEach(function (x) { add(x.l, x.v, x.note); });
    return { P: P, ours: ours, vegas: vegas, model: state.sport === "cfb" ? "stats-only" : "model" };
  }
  function edgePointsHtml(away, home) {
    var E = edgePieces(away, home); if (!E || !E.P.length) return "";
    var big = Math.max(3, Math.max.apply(null, E.P.map(function (x) { return Math.abs(x.v); })));
    var sh = function (t) { return esc(isNBA() ? t : shortName(t)); };
    var rows = E.P.map(function (x) {
      var w = Math.min(50, 50 * Math.abs(x.v) / big), side = x.v > 0 ? "r" : x.v < 0 ? "l" : "";
      return '<div class="ep-row"><div class="ep-top"><span>' + esc(x.l) + '</span><b class="' + side + '">' + (x.v === 0 ? "even" : sh(x.v > 0 ? home : away) + " +" + u(Math.abs(x.v))) + "</b></div>" +
        '<div class="ep-track"><i class="' + side + '" style="width:' + w.toFixed(1) + '%"></i></div>' + (x.note ? "<small>" + esc(x.note) + "</small>" : "") + "</div>";
    }).join("");
    var fav = function (m) { return m == null ? "\u2014" : m === 0 ? "Even" : sh(m > 0 ? home : away) + " by " + u(Math.abs(m)); };
    var mix = null;                       // college football: the stats line mixed with the market = our line
    if (state.sport === "cfb" && E.vegas != null) { var sg0 = slateGame(away, home), tl0 = sg0 ? trueLine(sg0, -E.vegas, sg0.line_total) : null; if (tl0 && tl0.s != null) mix = -tl0.s; }
    var diff = (mix != null ? mix : E.ours) != null && E.vegas != null ? (mix != null ? mix : E.ours) - E.vegas : null;
    var risk = "";                        // Nov 17 2026 (NFL audit): what could break this number
    if (E.ours != null && Math.abs(E.ours) >= 1) {
      var top = E.P.filter(function (x) { return x.v && Math.sign(x.v) === Math.sign(E.ours); }).sort(function (a, b) { return Math.abs(b.v) - Math.abs(a.v); })[0];
      var share = top ? Math.abs(top.v) / Math.abs(E.ours) : 0;
      if (top && share >= .6) risk = '<p class="ep-risk"><b>What could break it:</b> ' + (share >= 1 ? "all" : Math.round(100 * share) + "%") + " of this number is " +
        esc(String(top.l).replace(/\s*\(.*\)$/, "").toLowerCase()) + ". If that\u2019s worth less than we think in this game, so is " + sh(E.ours > 0 ? home : away) + "\u2019s edge.</p>";
    }
    return '<div class="ep"><div class="ep-ends"><span>\u2190 helps ' + sh(away) + "</span><span>helps " + sh(home) + " \u2192</span></div>" + rows +
      '<div class="ep-sum"><span>Adds up to our ' + esc(E.model) + " line</span><b>" + fav(E.ours) + "</b></div>" +
      (mix != null ? '<div class="ep-sum"><span title="Our stats mixed with the market, weighted the way that predicted best over 2015-2025">Our line (mixed with the market)</span><b>' + fav(Math.round(mix * 10) / 10) + "</b></div>" : "") +
      '<div class="ep-sum mute"><span>' + esc(E.vlbl || (isNBA() ? "Vegas" : "Vegas when our sheet was built")) + '</span><b>' + fav(E.vegas) + "</b></div>" +
      (E.mkt != null ? (function () { var v = E.vegas == null ? null : E.mkt - E.vegas;
        return '<div class="ep-sum"><span title="Our market model starts from the betting line and predicts how far off it is, using line moves, the books and our ratings. Bets come from this number.">Market model line (bets come from this)</span><b>' + fav(Math.round(E.mkt * 10) / 10) + "</b></div>" +
          (v != null && Math.abs(v) >= .5 ? '<div class="ep-sum hi"><span>Value it found vs this morning\u2019s line</span><b>' + sh(v > 0 ? home : away) + " " + u(Math.abs(Math.round(v * 10) / 10)) + " pts</b></div>" : '<div class="ep-sum mute"><span>Value it found vs this morning\u2019s line</span><b>none</b></div>'); })()
        : (diff != null && Math.abs(diff) >= .5 ? '<div class="ep-sum hi"><span>We\u2019re higher on ' + sh(diff > 0 ? home : away) + " by</span><b>" + u(Math.abs(diff)) + "</b></div>" : "")) + risk + "</div>";
  }
  function luckRow(away, home) {         // record vs point margin: wins above or below what the margin says (NBA), or the card's luck number
    if (isNBA()) {
      var T = {}; ((state.data || {}).teams || []).forEach(function (t) { T[t.abbr] = t; });
      function luck(t) { if (!t || !t.record || t.net == null) return null; var m = /(\d+)-(\d+)/.exec(t.record); if (!m) return null; var w = +m[1], l = +m[2], n = w + l; if (!n) return null; return Math.round((w - n * Math.min(.97, Math.max(.03, .5 + .03 * t.net))) * 10) / 10; }
      var a = luck(T[away]), h = luck(T[home]); if (a == null || h == null) return "";
      return '<div class="eg-row" title="Wins above (+) or below (\u2212) what their point margin says. Close-game luck doesn\u2019t last."><span class="eg-v">' + signed(a, 1) + '</span><span class="eg-mid"><i>Luck (wins vs margin)</i><span class="eg-track"></span></span><span class="eg-v r">' + signed(h, 1) + "</span></div>";
    }
    return "";
  }
  // ---------- Matchup evaluator, every sport (Nov 12 2026): one team's offense against the other team's defense, by rank ----------
  var MU_PAIRS = {
    nfl: [["Pass game", "pass_off", "pass_def"], ["Run game", "run_off", "run_def"], ["Pass rush vs protection", "pres_made", "pres_allowed", 1], ["Big plays", "expl_off", "expl_def"]],
    cfb: [["Run game", "run_off", "run_def"], ["Pass game", "pass_off", "pass_def"], ["Success rate", "sr_off", "sr_def"],
          ["Big plays", "expl_off", "expl_def"], ["Turnovers", "to_off", "to_def"], ["Field position", "fp_off", "fp_def"]],
    bb: [["Shooting (eFG%)", "efg_off", "efg_def"], ["Turnovers", "tov_off", "tov_def"],
         ["Offensive rebounding", "orb_off", "orb_def"], ["Free throws", "ftr_off", "ftr_def"],
         ["3-point volume", "fg3r_off", "fg3r_def", 0, 1], ["Paint scoring", "paint_off", "paint_def"]]
  };
  function muStyle() {
    if (isNBA() || isCBB()) { var s = (state.data || {}).style; return s && s.teams && Object.keys(s.teams).length ? s : null; }
    return styleData();
  }
  function muPairs(away, home) {
    var S = muStyle(); if (!S) return [];
    var A = S.teams[away], H = S.teams[home]; if (!A || !H) return [];
    var n = S.n_all || S.n || Object.keys(S.teams).length || 30, P = MU_PAIRS[isNBA() || isCBB() ? "bb" : state.sport === "nfl" ? "nfl" : "cfb"] || [];
    var out = [];
    P.forEach(function (p) {
      [[away, A, home, H], [home, H, away, A]].forEach(function (x) {
        var att = p[3] ? x[2] : x[0], atT = p[3] ? x[3] : x[1], dfn = p[3] ? x[0] : x[2], dfT = p[3] ? x[1] : x[3];   // pass rush: the defense attacks
        var oR = atT[p[1] + "_rank"], dR = dfT[p[2] + "_rank"]; if (oR == null || dR == null) return;
        var gap = Math.abs(oR - dR), edge = p[4] ? null : oR < dR ? att : dR < oR ? dfn : null;      // p[4]: a style stat (3-point volume), never an "edge"
        out.push({ l: p[0], oT: att, oR: oR, dT: dfn, dR: dR, edge: edge, gap: gap, n: n, big: !p[4] && gap >= n / 2, real: !p[4] && gap >= n / 5, style: !!p[4] });
      });
    });
    return out;
  }
  // Nov 17 2026: the four factors with the actual rates, both teams side by side, and a plain note from the numbers (no hand-written text)
  var FF_ROWS = [
    ["Offense", "efg_off", "Shooting (effective FG%)", "pct", "shoots better"], ["", "tov_off", "Turnovers per 100 possessions", "n1", "protects the ball better"],
    ["", "orb_off", "Offensive rebounding", "pct", "gets more second chances"], ["", "ftr_off", "Free throws per shot", "r3", "gets to the line more"],
    ["Defense", "efg_def", "Shooting allowed (eFG%)", "pct", "holds teams to worse shooting"], ["", "tov_def", "Turnovers forced per 100", "n1", "forces more turnovers"],
    ["", "orb_def", "Offensive rebounds allowed", "pct", "cleans the defensive glass better"], ["", "ftr_def", "Free throws allowed per shot", "r3", "fouls less"],
    ["Style", "fg3r_off", "Share of shots from three", "pct", ""], ["", "pace", "Possessions per game", "n1", ""]];
  function ffTable(away, home) {
    var S = muStyle(); if (!S) return ""; var A = S.teams[away], H = S.teams[home]; if (!A || !H) return "";
    var n = S.n_all || S.n || 0, sh = function (t) { return esc(isNBA() ? t : shortName(t)); };
    var fmt = function (k, v) { if (v == null) return "\u2014"; return k === "pct" ? (100 * v).toFixed(1) + "%" : k === "r3" ? v.toFixed(3).replace(/^0/, "") : (+v).toFixed(1); };
    var body = FF_ROWS.map(function (r) {
      var a = A[r[1]], h = H[r[1]]; if (a == null || h == null) return "";
      var ra = A[r[1] + "_rank"], rh = H[r[1] + "_rank"], note = "", win = 0;
      if (!r[4]) {
        if (r[1] === "fg3r_off") note = Math.abs(a - h) < .04 ? "Similar shot mix" : sh(a > h ? away : home) + " shoots far more threes: a style, not an edge by itself";
        else note = Math.abs(a - h) < 1.5 ? "Similar pace" : sh(a > h ? away : home) + " plays faster";
      } else if (ra != null && rh != null && n) {
        var gap = Math.abs(ra - rh);
        if (gap < n / 8) note = "About even";
        else { win = ra < rh ? -1 : 1; note = (gap >= n / 2 ? "Big edge " : gap >= n / 4 ? "Edge " : "Slight edge ") + sh(win < 0 ? away : home) + ": " + r[4]; }
      }
      var cell = function (v, rk, w) { return '<td class="ra' + (w ? " ff-w" : "") + '">' + fmt(r[3], v) + (rk != null && r[4] ? "<small>#" + rk + "</small>" : "") + "</td>"; };
      return (r[0] ? '<tr class="ff-grp"><th colspan="4">' + r[0] + "</th></tr>" : "") + "<tr><td>" + esc(r[2]) + "</td>" + cell(a, ra, win < 0) + cell(h, rh, win > 0) + '<td class="ff-n">' + note + "</td></tr>";
    }).join("");
    if (!body) return "";
    var gA = A.games, gH = H.games;
    return '<div class="eg-sub">The four factors <small>(this season\u2019s actual rates; # = rank' + (n ? " of " + n + (isCBB() ? " Division I teams" : " teams") : "") + ", 1 = best)</small></div>" +
      '<div class="scroll" tabindex="0" role="region" aria-label="Table, scrolls sideways"><table class="tt ff-t"><thead><tr><th></th><th class="ra">' + badge(away, isNBA() ? away : null, "sm") + " " + sh(away) + '</th><th class="ra">' + badge(home, isNBA() ? home : null, "sm") + " " + sh(home) + "</th><th>What it tells us</th></tr></thead><tbody>" + body + "</tbody></table></div>" +
      '<p class="note">Raw season numbers' + (gA && gH ? " through " + gA + " and " + gH + " games" : "") + ", not adjusted for who they played, so early in the season they can mislead. Our ratings above already include them; nothing in this table is added on top.</p>" +
      shootNote(S, away, home);
  }
  // Hot or cold 3-point shooting that usually doesn't last (Nov 19 2026). Same shrink our ratings use (ratings.adj_points: 300 attempts toward
  // the league average for a team's own shooting; opponents' 3-point % is mostly luck, so it's pulled harder). Shown when it's worth 2+ points a game.
  function shootNote(S, away, home) {
    if (!isCBB() || !S || !S.lg3) return "";
    var lg = +S.lg3, out = [], sh = function (t) { return esc(shortName(t)); }, pc = function (v) { return (100 * v).toFixed(1) + "%"; };
    [away, home].forEach(function (t) {
      var x = S.teams[t]; if (!x || !x.fg3a || !x.games) return;
      var p = x.fg3m / x.fg3a, e = (x.fg3m + 300 * lg) / (x.fg3a + 300), pts = 3 * (e - p) * x.fg3a / x.games;
      if (Math.abs(pts) >= 2) out.push("<li><b>" + sh(t) + "</b> " + (pts < 0 ? "is shooting " : "is only shooting ") + pc(p) + " from three (" + x.fg3m + " of " + x.fg3a +
        "). Teams rarely keep that up: expect closer to " + pc(e) + ", about " + Math.abs(pts).toFixed(1) + (pts < 0 ? " fewer" : " more") + " points a game from three than so far.</li>");
      if (x.fg3a_o) {
        var q = x.fg3m_o / x.fg3a_o, f = (x.fg3m_o + 800 * lg) / (x.fg3a_o + 800), d = 3 * (f - q) * x.fg3a_o / x.games;
        if (Math.abs(d) >= 2) out.push("<li>Opponents are shooting " + (d > 0 ? "only " : "") + pc(q) + " from three against <b>" + sh(t) + "</b>. Most of that is luck, not defense: expect closer to " +
          pc(f) + ", about " + Math.abs(d).toFixed(1) + " points a game " + (d > 0 ? "more" : "fewer") + " allowed from three than so far.</li>");
      }
    });
    return out.length ? '<div class="ff-shoot"><b>Shooting likely to even out</b><ul>' + out.join("") +
      '</ul><p class="note">Our numbers already count this: our ratings expect hot and cold three-point shooting to drift back toward normal, which is one reason our line can differ from the raw stats.</p></div>' : "";
  }
  function edgesHtml(away, home, part) {
    var R = edgeRows(away, home), M = muPairs(away, home);
    if (!R.length && !M.length) return "";
    var nfl = state.sport === "nfl" || isNBA(), ca = 0, ch = 0;
    var rows = R.map(function (r) {
      var e = !r.b || r.a === r.h ? 0 : (r.b > 0 ? r.a > r.h : r.a < r.h) ? -1 : 1;
      if (e < 0) ca++; else if (e > 0) ch++;
      var gap = Math.abs(r.a - r.h), w = Math.max(3, Math.min(50, 50 * gap / r.sc));          // a full half-bar = a big gap for that category
      var bar = e ? '<span class="eg-bar ' + (e < 0 ? "l" : "r") + '" style="width:' + w.toFixed(0) + '%"></span>' : "";
      return '<div class="eg-row' + (r.main ? " main" : "") + '" title="' + esc(r.tip) + '"><span class="eg-v' + (e < 0 ? " b" : "") + '">' + esc(r.f(r.a)) + (r.ra ? "<small>#" + r.ra + "</small>" : "") + "</span>" +
        '<span class="eg-mid"><i>' + esc(r.l) + (r.main ? " ★" : "") + '</i><span class="eg-track">' + bar + "</span></span>" +
        '<span class="eg-v r' + (e > 0 ? " b" : "") + '">' + (r.rh ? "<small>#" + r.rh + "</small>" : "") + esc(r.f(r.h)) + "</span></div>";
    }).join("");
    var nm = function (t) { return esc(isNBA() ? t : shortName(t)); };
    var best = M.filter(function (m) { return m.edge && m.real; }).sort(function (a, b) { return b.gap - a.gap; })[0];
    var mList = M.map(function (m, i) { return { m: m, i: i, k: m.edge && m.real ? m.gap : -1 }; }).sort(function (a, b) { return b.k - a.k || a.i - b.i; });
    var top3 = mList.slice(0, 3).map(function (x) { return x.m; }), rest = mList.slice(3).map(function (x) { return x.m; });
    var mrow = function (m) {
        var awayAtt = m.oT === away, lv = awayAtt ? m.oR : m.dR, rv = awayAtt ? m.dR : m.oR;
        var e = m.edge && m.real ? (m.edge === away ? -1 : 1) : 0, w = Math.max(3, Math.min(50, 50 * m.gap / (m.n / 1.5)));
        var bar = e ? '<span class="eg-bar ' + (e < 0 ? "l" : "r") + '" style="width:' + w.toFixed(0) + '%"></span>' : "";
        return '<div class="eg-row mxe-row" title="' + esc(nm(m.oT) + " offense #" + m.oR + " vs " + nm(m.dT) + " defense #" + m.dR + " (of " + m.n + ", 1 = best)") + '">' +
          '<span class="eg-v' + (e < 0 ? " b" : "") + '">#' + lv + "<small>" + (awayAtt ? "off" : "def") + "</small></span>" +
          '<span class="eg-mid"><i>' + (grp ? nm(m.oT) + " with the ball" : esc(m.l) + " \u00b7 " + nm(m.oT) + " with the ball") + "<small>" + nm(m.oT) + " offense vs " + nm(m.dT) + " defense</small></i><span class=\"eg-track\">" + bar + "</span></span>" +
          '<span class="eg-v r' + (e > 0 ? " b" : "") + '"><small>' + (awayAtt ? "def" : "off") + "</small>#" + rv + "</span></div>";
    };
    var grp = false;
    var byStat = function () {               // every stat with both ends of the floor together
      grp = true; var out = "", seen = {};
      M.forEach(function (m) { if (seen[m.l]) return; seen[m.l] = 1;
        out += '<div class="mu-grp">' + esc(m.l) + "</div>" + M.filter(function (x) { return x.l === m.l; }).map(mrow).join(""); });
      grp = false; return out;
    };
    if (part === "mu") {
      if (!M.length) return '<div class="panel"><h3>Matchups</h3><p class="note">Style numbers for these teams aren\u2019t in yet.</p></div>';
      return '<div class="panel mu-edges"><h3>Matchups <small>\u00b7 one team\u2019s strength vs the other\u2019s weakness</small></h3>' + ((isCBB() || isNBA()) ? ffTable(away, home) : "") +
        (best ? '<p class="mu-best"><b>Biggest mismatch:</b> ' + esc(best.l.toLowerCase()) + ", " + nm(best.oT) + " #" + best.oR + " vs " + nm(best.dT) + " #" + best.dR + " (of " + best.n + "), edge " + nm(best.edge) + ".</p>" : '<p class="note">No big mismatches in this game.</p>') +
        '<div class="eg-head"><span>' + badge(away, nfl ? away : null, "sm") + " " + esc(shortName(away)) + "</span><span>" + esc(shortName(home)) + " " + badge(home, nfl ? home : null, "sm") + "</span></div>" +
        '<div class="eg-sub">The 3 biggest <small>(ranks this season, 1 = best; every stat counts twice, once for each team\u2019s offense)</small></div>' + top3.map(mrow).join("") +
        (rest.length ? '<details class="gp-more"><summary>All ' + (M.length / 2) + " stats, both ends of the floor</summary>" + byStat() + "</details>" : "") + (isCBB() ? talentBars(away, home) : "") +
        '<p class="note">Vegas prices much of this already. We\u2019re testing which mismatches still beat the line; those will get a \u2605.</p></div>';
    }
    if (part === "edge") {
      return '<div class="panel mu-edges"><h3>Who has the edge</h3>' + edgePointsHtml(away, home) +
        '<div class="eg-sub">The numbers behind it <small>(\u2605 = moves the line most; the bar shows who\u2019s better and by how much)</small></div>' +
        '<div class="eg-head"><span>' + badge(away, nfl ? away : null, "sm") + " " + esc(shortName(away)) + "</span><span>" + esc(shortName(home)) + " " + badge(home, nfl ? home : null, "sm") + "</span></div>" + rows +
        luckRow(away, home) + '<p class="note">' + (isNBA() || isCBB() ? "Luck and recent form are shown because they mislead: lucky records and hot streaks tend to fade. " : "") + "The bars at the top of this card are our model\u2019s actual math.</p></div>";
    }
    var mrows = (best ? '<p class="mu-best"><b>Biggest mismatch:</b> ' + esc(best.l.toLowerCase()) + ", " + nm(best.oT) + " #" + best.oR + " vs " + nm(best.dT) + " #" + best.dR + " (of " + best.n + "), edge " + nm(best.edge) + ".</p>" : "") +
      M.map(function (m) {
        var awayAtt = m.oT === away, lv = awayAtt ? m.oR : m.dR, rv = awayAtt ? m.dR : m.oR;
        var e = m.edge && m.real ? (m.edge === away ? -1 : 1) : 0, w = Math.max(3, Math.min(50, 50 * m.gap / (m.n / 1.5)));
        var bar = e ? '<span class="eg-bar ' + (e < 0 ? "l" : "r") + '" style="width:' + w.toFixed(0) + '%"></span>' : "";
        return '<div class="eg-row mxe-row" title="' + esc(nm(m.oT) + " offense #" + m.oR + " vs " + nm(m.dT) + " defense #" + m.dR + " (of " + m.n + ", 1 = best)") + '">' +
          '<span class="eg-v' + (e < 0 ? " b" : "") + '">#' + lv + "<small>" + (awayAtt ? "off" : "def") + "</small></span>" +
          '<span class="eg-mid"><i>' + esc(m.l) + "<small>" + nm(m.oT) + " offense vs " + nm(m.dT) + " defense</small></i><span class=\"eg-track\">" + bar + "</span></span>" +
          '<span class="eg-v r' + (e > 0 ? " b" : "") + '"><small>' + (awayAtt ? "def" : "off") + "</small>#" + rv + "</span></div>";
    }).join("");
    var tb = isCBB() ? talentBars(away, home) : "";
    // Nov 12 2026: no more counting "edges" (5 small wins could hide a 10-point underdog). The top is our line in points, piece by
    // piece; below it, the other numbers that matter, with what each one tells you.
    return '<div class="panel mu-edges"><h3>Who has the edge</h3>' + edgePointsHtml(away, home) +
      '<div class="eg-sub">The numbers behind it <small>(★ = moves the line most; the bar shows who\u2019s better and by how much)</small></div>' +
      '<div class="eg-head"><span>' + badge(away, nfl ? away : null, "sm") + " " + esc(shortName(away)) + "</span><span>" + esc(shortName(home)) + " " + badge(home, nfl ? home : null, "sm") + "</span></div>" + rows +
      luckRow(away, home) +
      ((isCBB() || isNBA()) && ffTable(away, home) ? ffTable(away, home) : mrows ? '<div class="eg-sub">Matchup evaluator <small>(one team\u2019s strength vs the other\u2019s weakness: ranks this season, 1 = best)</small></div>' + mrows +
        '<p class="note">Vegas prices much of this already. We\u2019re testing which mismatches still beat the line; those will get a \u2605.</p>' : "") + tb +
      '<p class="note">' + (isNBA() || isCBB() ? "Luck and recent form are shown because they mislead: lucky records and hot streaks tend to fade. " : "") + "The bars at the top of this card are our model\u2019s actual math.</p></div>";
  }
  function talentBars(away, home) {
    var A = teamRow0(away), H = teamRow0(home); if (!A || !H || A.talent == null || H.talent == null) return "";
    function bar(t, T) {
      var r = Math.round(100 * (T.ret_share || 0)), x = Math.round(100 * (T.xfer_share || 0)), n = Math.max(0, 100 - r - x);
      return '<div class="tb-row"><div class="tb-h">' + badge(t, null, "sm") + " <b>" + esc(shortName(t)) + '</b><span>talent ' + signed(T.talent, 1) + (T.talent_rank ? " · #" + T.talent_rank : "") + "</span></div>" +
        '<div class="tb-bar"' + tcStyle(t) + ">" + (r ? '<span class="tb-s ret" style="width:' + r + '%" title="Returning: ' + r + '% of the minutes">' + (r >= 12 ? "Returning " + r + "%" : "") + "</span>" : "") +
        (x ? '<span class="tb-s xfer" style="width:' + x + '%" title="' + esc((T.xfer_n || 0) + " D1 transfer" + (T.xfer_n === 1 ? "" : "s") + ": " + x + "% of the minutes, adding " + signed(T.xfer_val || 0, 1)) + '">' + (x >= 12 ? "Transfers " + x + "%" : "") + "</span>" : "") +
        (n ? '<span class="tb-s new" style="width:' + n + '%" title="' + esc((T.new_n || 0) + " newcomer" + (T.new_n === 1 ? "" : "s") + " with no D1 minutes (freshmen, JUCO, international): " + n + "% of the minutes, not rated yet") + '">' + (n >= 14 ? "New " + n + "%" : "") + "</span>" : "") +
        '</div><div class="tb-f">' + (T.xfer_n || 0) + " transfer" + (T.xfer_n === 1 ? "" : "s") + " (" + signed(T.xfer_val || 0, 1) + ") · " + (T.new_n || 0) + " newcomer" + (T.new_n === 1 ? "" : "s") + " not rated yet</div></div>";
    }
    return '<div class="eg-sub">Talent bar <small>(where each roster\u2019s minutes come from)</small></div>' + bar(away, A) + bar(home, H) +
      '<p class="note" style="margin-top:6px">Talent = last season\u2019s box plus-minus of the players on this roster, weighted by minutes (it tracks the final rating closely: 0.82 correlation in 2025-26). Freshmen and other newcomers have no D1 numbers, so they count at a bench-level default until they play; we don\u2019t have recruiting rankings, so a team built on elite freshmen will look less talented here than it is.</p>';
  }
  function slateGame(away, home) { var out = null; ((state.data || {}).slate || []).forEach(function (g) { if (g.away === away && g.home === home) out = g; }); return out; }
  // ---- our number vs Vegas, and any picks on this game
  function ourNumberHtml(away, home) {
    var g = slateGame(away, home); if (!g) return "";
    var ha = abbr(home), aa = abbr(away), sc = state.scores && state.scores.games && (state.scores.games[away + " @ " + home] || (g.id != null && state.scores.games[String(g.id)]));
    var ls = sc && sc.ln && sc.ln.sp != null && sc.status === "pre" ? sc.ln.sp : g.line_spread, lt = sc && sc.ln && sc.ln.tot != null && sc.status === "pre" ? sc.ln.tot : g.line_total;
    var tl = trueLine(g, ls, lt), ms = tl ? tl.s : g.model_spread, mt = tl ? tl.t : g.model_total;
    var pH = ms == null ? null : normCdf(-ms / rkCfg().sd);
    var picks = ((state.data || {}).bets || []).filter(function (x) { return x.away === away && x.home === home && rated(x).stake > 0; });
    function cell(l, v, sub) { return '<div class="on-c"><i>' + l + "</i><b>" + v + "</b>" + (sub ? "<small>" + sub + "</small>" : "") + "</div>"; }
    return '<div class="panel mu-our"><h3>Our number</h3><div class="on-g">' +
      cell(tl ? "Our stats" : "Our line", esc(fmtSpread(ha, aa, g.model_spread)), "Vegas " + esc(fmtSpread(ha, aa, ls)) + (tl && ms != null ? " · our line " + esc(fmtSpread(ha, aa, ms)) : "")) +
      cell("Our total", g.model_total == null ? "—" : u(g.model_total), "Vegas " + (lt == null ? "—" : u(lt)) + (tl && mt != null ? " · our line " + u(mt) : "")) +
      cell("Win chance", pH == null ? "—" : esc(pH >= .5 ? ha : aa) + " " + Math.round(100 * Math.max(pH, 1 - pH)) + "%", "from our line") + "</div>" +
      (picks.length ? '<div class="on-p">' + picks.map(function (x) { return '<span class="sg-pick">' + starsHtml(rated(x).stars) + " " + esc(pretty(x.pick)) + " · " + u(rated(x).stake) + "u</span>"; }).join("") + "</div>" : '<p class="note">No pick on this game.</p>') + "</div>";
  }
  // ---- recent form: each team's last 5 results this season (ESPN schedules)
  function formLoad(team) {
    var T = { id: tid(team) }; if (!T.id) return Promise.resolve(null);
    return espnGet("/apis/site/v2/sports/" + muPath() + "/teams/" + T.id + "/schedule?season=" + muSeason()).then(function (j) {
      return (j.events || []).map(function (ev) {
        var c = ev.competitions && ev.competitions[0]; if (!c || !((c.status || {}).type || {}).completed) return null;
        var me = null, op = null; (c.competitors || []).forEach(function (t) { if (String(t.id || (t.team && t.team.id)) === String(T.id)) me = t; else op = t; });
        if (!me || !op) return null; var a = muScore(me), b = muScore(op); if (a == null || b == null) return null;
        return { date: ev.date, us: a, them: b, opp: (op.team && (op.team.abbreviation || op.team.shortDisplayName)) || "", at: me.homeAway === "home" ? "vs" : "@",
          oid: String(op.id || (op.team && op.team.id) || ""), oname: (op.team && (op.team.location || op.team.shortDisplayName || op.team.displayName)) || "", oabbr: (op.team && op.team.abbreviation) || "",
          home: me.homeAway === "home", neutral: !!c.neutralSite };
      }).filter(Boolean).sort(function (a, b) { return a.date < b.date ? 1 : -1; }).slice(0, 5);
    }).catch(function () { return null; });
  }
  // Momentum 1-5 (Nov 19 2026, owner's request): over the last 5 games against rated D1 teams, how many points a game each team beat
  // (or missed) the margin its CURRENT rating predicted, opponent strength, tempo and home court included. Display only: untested as a bet signal.
  function momentumOf(team, L) {
    if (!isCBB() || !L || !L.length) return null;
    var me = teamRow0(team); if (!me || me.net == null) return null;
    var R = state.ratings || {}, hfa = R.hfa != null ? +R.hfa : 3, per = [];
    L.forEach(function (g) {
      var o = cbbRowById(g.oid); if (!o || o.net == null) return;
      var poss = ((+me.tempo || 68) + (+o.tempo || 68)) / 2;
      var exp = (me.net - o.net) * poss / 100 + (g.neutral ? 0 : g.home ? hfa : -hfa);
      g.vs = (g.us - g.them) - exp; per.push(g.vs);
    });
    if (per.length < 3) return null;
    var m = per.reduce(function (a, b) { return a + b; }, 0) / per.length;
    var s = m <= -6 ? 1 : m <= -2.5 ? 2 : m < 2.5 ? 3 : m < 6 ? 4 : 5;
    return { m: m, s: s, n: per.length, lbl: ["", "Cold", "Cooling", "Steady", "Warming", "Hot"][s] };
  }
  function momHtml(M) {
    if (!M) return "";
    var bars = ""; for (var i = 1; i <= 5; i++) bars += '<i class="' + (i <= M.s ? "on" : "") + '"></i>';
    return '<span class="fm-mom s' + M.s + '" title="Momentum ' + M.s + "/5: over the last " + M.n + " games vs D1 teams, " + (M.m >= 0 ? "+" : "") + M.m.toFixed(1) +
      ' points a game ' + (M.m >= 0 ? "better" : "worse") + ' than their rating predicted (opponent, tempo and home court included). Not tested as a bet signal."><span class="fm-bars">' + bars + "</span><b>" + M.s + "/5</b> " + esc(M.lbl) + "</span>";
  }
  function formHtml(away, home) {
    var v = muGet("form|" + sportKey() + "|" + away + "|" + home, function () { return Promise.all([formLoad(away), formLoad(home)]).then(function (r) { return { a: r[0], h: r[1] }; }); });
    var hd = '<div class="panel mu-form"><h3>Recent form <small>· last 5 games</small></h3>';
    if (!v) return hd + '<p class="note">Loading…</p></div>';
    var cbb = isCBB(), lgo = function (t) { return isNBA() || state.sport === "nfl" ? t : null; };
    function oppName(g) { var o = cbb ? cbbRowById(g.oid) : null; return o ? o.team : (g.oname || g.opp); }
    function oppRank(g) { var o = cbb ? cbbRowById(g.oid) : null; return o && o.rank ? '<small class="fm-rk">#' + o.rank + "</small>" : cbb ? '<small class="fm-rk">non-D1</small>' : ""; }
    function block(t, L) {
      var row = cbb ? teamRow0(t) : null;
      if (!L || !L.length) return '<div class="fm-t"><div class="fm-h">' + badge(t, lgo(t), "sm") + " <b>" + esc(shortName(t)) + '</b></div><p class="note">No games yet.</p></div>';
      var w = L.filter(function (g) { return g.us > g.them; }).length, M = momentumOf(t, L);
      var sos = row && row.sos != null ? '<span class="fm-sos" title="Schedule so far: the average rating of every opponent played this season (+ = tougher), ranked among D1 teams (1 = toughest)">SOS ' + signed(+row.sos, 1) + (row.sos_rank ? " · #" + row.sos_rank : "") + "</span>" : "";
      var trs = L.map(function (g) {
        var on = oppName(g), win = g.us > g.them, tie = g.us === g.them, wn = win ? t : on;
        var where = g.neutral ? "Neutral" : g.home ? "Home" : "Away";
        var fin = g.home && !g.neutral ? esc(shortName(on)) + oppRank(g) + " " + g.them + " – " + g.us + " " + esc(shortName(t)) : esc(shortName(t)) + " " + g.us + " – " + g.them + " " + esc(shortName(on)) + oppRank(g);
        var vs = g.vs != null ? '<small class="fm-vs ' + (g.vs >= 0 ? "up" : "dn") + '" title="Margin vs what the ratings predicted">' + (g.vs >= 0 ? "+" : "") + g.vs.toFixed(1) + "</small>" : "";
        return "<tr><td>" + esc(new Date(g.date).toLocaleDateString(undefined, { month: "short", day: "numeric" })) + "</td><td>" + where + '</td><td class="tnum">' + fin + "</td><td>" +
          (tie ? "Tie" : '<span class="mu-w">' + badge(wn, lgo(wn), "sm") + " " + esc(shortName(wn)) + " by " + Math.abs(g.us - g.them) + "</span>") + vs + "</td></tr>";
      }).join("");
      return '<div class="fm-t"><div class="fm-h">' + badge(t, lgo(t), "sm") + " <b>" + esc(shortName(t)) + "</b> <span>" + w + "–" + (L.length - w) + "</span>" + sos + momHtml(M) + "</div>" +
        '<div class="scroll" tabindex="0" role="region" aria-label="Table, scrolls sideways"><table class="mu-tbl fm-tbl"><thead><tr><th>Date</th><th>Where</th><th>Final</th><th>Winner</th></tr></thead><tbody>' + trs + "</tbody></table></div></div>";
    }
    return hd + '<div class="fm-g2">' + block(away, v.a) + block(home, v.h) + "</div>" +
      (cbb ? '<p class="note"><b>SOS</b> = how tough the schedule has been so far (+ = tougher, #1 = toughest). <b>Momentum</b> (1 cold to 5 hot) = how many points a game each team beat or missed what its rating predicted over these games, after opponent, pace and home court; the small number under each result is that game. It\u2019s here to read: we haven\u2019t tested it as a bet signal, and recent form is usually priced into the line quickly.</p>' : "") + "</div>";
  }
  // ---------- college football game page: the full pregame breakdown (Nov 14 2026, owner's request: "this kind of information for every game") ----------
  // Built for every game from: our sheet (numbers, picks, the line when it was built, QB check), the publish step's extras (every game this season with
  // closing lines, season stats, SP+/FPI/SRS/Elo, the venue), the season simulation (what a win or loss is worth), the splits, ESPN's game summary
  // (news, leaders, injuries, matchup predictor) and Open-Meteo (the kickoff forecast). Display only: nothing here changes a number or a bet.
  function gxRow(away, home) { var out = null; slateRows().forEach(function (r) { if (r.g.away === away && r.g.home === home) out = r; }); return out; }
  function gxSum(eid) { return eid ? muGet("sum|" + sportKey() + "|" + eid, function () { return espnGet("/apis/site/v2/sports/" + muPath() + "/summary?event=" + eid); }) : { err: 1 }; }
  function gxTeamId(j, side) { var c = j && j.header && j.header.competitions && j.header.competitions[0]; var out = ""; ((c && c.competitors) || []).forEach(function (t) { if (t.homeAway === side) out = String(t.id || (t.team && t.team.id) || ""); }); return out; }
  function gxByTeam(arr, id) { var out = null; (arr || []).forEach(function (t) { if (String((t.team && t.team.id) || "") === String(id)) out = t; }); return out; }
  function gxPanel(id, title, body) { return '<div class="panel gx" id="gx-' + id + '"><h3>' + title + "</h3>" + body + "</div>"; }
  function gxFav(ha, aa, v) { return fmtSpread(ha, aa, v); }
  function gxSide(v, ha, aa) { return v > 0 ? ha : aa; }                       // a home-spread gap (line - ours): + = we like home more
  // Nov 15 2026 (design critique): the page reads in three tiers. The call stays open; Why and Background fold into rows with a one-line summary
  var GX_NAV = [["t-call", "The call"], ["t-why", "Why"], ["t-bg", "Background"]];
  function gxNav() { return '<nav class="gx-nav" aria-label="Sections of this game">' + GX_NAV.map(function (n) { return '<button type="button" data-jump="gx-' + n[0] + '">' + esc(n[1]) + "</button>"; }).join("") + "</nav>"; }
  function gxTier(id, title) { return '<h2 class="gx-tier" id="gx-' + id + '">' + esc(title) + "</h2>"; }
  function gxFold(id, title, summary, body, dflt) {
    if (!body) return "";
    var open = state.gxOpen && id in state.gxOpen ? !!state.gxOpen[id] : !!dflt;
    return '<details class="gx-fold" data-fold="' + id + '"' + (open ? " open" : "") + '><summary><span class="gx-ft">' + esc(title) + '</span><span class="gx-fs">' + summary + "</span></summary>" + body + "</details>";
  }
  function gxVerdict(m, r, j) {
    var g = r.g, ha = abbr(g.home), aa = abbr(g.away), tone = "pass", head, why;
    if (r.picks.length) {
      tone = "bet";
      head = "Our bet: " + r.picks.map(function (x) { return esc(pretty(x.pick)); }).join(" \u00b7 ");
      why = r.picks.map(function (x) { var q = rated(x); return starsHtml(q.stars) + " " + u(q.stake) + "u" + ((x.setups || [])[0] ? " \u00b7 " + esc(x.setups[0].name) : ""); }).join("<br>") + betNowHtml(r.picks);
    } else {
      head = "No bet on this game";
      why = r.dS == null || Math.abs(r.dS) < 1 ? "We\u2019re in line with Vegas." :
        "Our stats like " + esc(gxSide(r.dS, ha, aa)) + " by " + u(Math.abs(r.dS)) + " more than Vegas, but none of our tested setups fired, so we pass.";
      var mv = gxMove(r);
      if (Math.abs(r.dS || 0) >= 6 && mv && mv.ours === -1 && Math.abs(mv.d) >= 1) why += " It fits Gap Reversal, which we track on paper.";
    }
    var sc = r.sc, k = (parseET(m.kickoff || g.kickoff) || {}).utc, when = "";
    if (sc && sc.status === "live") when = "Live \u00b7 " + esc(aa) + " " + sc.away + ", " + esc(ha) + " " + sc.home;
    else if (sc && sc.status === "final") when = "Final \u00b7 " + esc(aa) + " " + sc.away + ", " + esc(ha) + " " + sc.home;
    else if (k) { var mins = Math.round((k - Date.now()) / 60000); when = mins > 0 && mins < 48 * 60 ? "Kickoff in " + (mins >= 60 ? Math.floor(mins / 60) + "h " : "") + (mins % 60) + "m" : esc(kickText(m.kickoff || g.kickoff)); }
    var line = r.ls == null ? "" : "Vegas " + esc(gxFav(ha, aa, r.ls)) + (r.live ? " now" : " at our sheet");
    return '<section class="gx-verdict" data-tone="' + tone + '" aria-label="Verdict"><div class="gv-main"><b>' + head + '</b><span>' + why + '</span></div><div class="gv-side">' +
      (when ? "<span>" + when + "</span>" : "") + (line ? "<span>" + line + "</span>" : "") + "</div></section>";
  }
  // the verdict for sports without the college football extras: our bets on this game, or why we pass (from our line vs Vegas)
  // Nov 17 2026 (game-page audit): the bet as posted stays; underneath, the line now and whether it's still worth betting at that number
  function betNow(x) {
    var kind = pickKind(x); if (!kind || kind === "price") return null;
    var gr = grade(x); if (settled(gr.r) || gr.r === "live") return null;
    var L = lineOf(x), es = espnFor(x); if (L == null || isNaN(L) || !es || es.closed) return null;
    var side = sideOf(x), nm = kind === "spread" ? (side === "home" ? abbr(x.home) : abbr(x.away)) + " " : "";
    var t = function (v) { return kind === "spread" ? nm + lineTxt(v) : (kind === "over" ? "Over " : "Under ") + u(v); };
    var better = function (a, b) { return kind === "over" ? a <= b : a >= b; };        // a is at least as good as b for this bet
    var lim = limitOf(floorOf(x), kind, L, x.price), worst = lim && lim.ok && lim.line != null ? lim.line : L;
    var moved = Math.abs(es.v - L) >= .25, ok = better(es.v, worst);
    return { posted: t(L), now: t(es.v), moved: moved, ok: ok, worst: t(worst), same: Math.abs(worst - L) < .01 };
  }
  function betNowHtml(picks) {
    var out = picks.map(function (x) { var b = betNow(x); if (!b) return "";
      if (!b.moved) return '<span class="gv-now ok">Posted at ' + esc(b.posted) + " \u00b7 line hasn\u2019t moved</span>";
      return '<span class="gv-now ' + (b.ok ? "ok" : "no") + '">Posted at ' + esc(b.posted) + " \u00b7 now " + esc(b.now) + " \u00b7 " +
        (b.ok ? "still a bet" + (b.same ? " at this number or better" : " down to " + esc(b.worst)) : "<b>past our number: don\u2019t bet it at " + esc(b.now) + "</b>") + "</span>"; }).join("");
    return out ? '<div class="gv-nows">' + out + "</div>" : "";
  }
  function gvVerdict(m) {
    var away = m.away, home = m.home, ha = abbr(home), aa = abbr(away), g = slateGame(away, home), tone = "pass", head, why;
    var picks = ((state.data || {}).bets || (state.data || {}).picks || []).filter(function (x) { return x.away === away && x.home === home && !x.paper && rated(x).stake > 0; });
    var sc = state.scores && state.scores.games && (state.scores.games[away + " @ " + home] || (g && g.id != null && state.scores.games[String(g.id)]));
    var ls = g ? (sc && sc.ln && sc.ln.sp != null && sc.status === "pre" ? sc.ln.sp : g.line_spread) : null, ms = g ? g.model_spread : null;
    var dS = ls != null && ms != null ? ls - ms : null;
    if (picks.length) {
      tone = "bet";
      head = "Our bet" + (picks.length > 1 ? "s" : "") + ": " + picks.map(function (x) { return esc(pretty(x.pick)); }).join(" \u00b7 ");
      why = picks.map(function (x) { var q = rated(x); return starsHtml(q.stars) + " " + u(q.stake) + "u" + ((x.setups || [])[0] && x.setups[0].name ? " \u00b7 " + esc(x.setups[0].name) : ""); }).join("<br>");
    } else {
      head = "No bet on this game";
      why = dS == null ? "None of our tested setups fired on this game, so we pass." : Math.abs(dS) < 1 ? "We\u2019re in line with Vegas, so there\u2019s nothing to bet." :
        "Our line likes " + esc(dS > 0 ? ha : aa) + " by " + u(Math.abs(dS)) + " more than Vegas, but none of our tested setups fired, so we pass.";
    }
    var k = (parseET(m.kickoff || (g && g.kickoff)) || {}).utc, when = "";
    if (sc && sc.status === "live") when = "Live \u00b7 " + esc(aa) + " " + sc.away + ", " + esc(ha) + " " + sc.home;
    else if (sc && sc.status === "final") when = "Final \u00b7 " + esc(aa) + " " + sc.away + ", " + esc(ha) + " " + sc.home;
    else if (k) { var mins = Math.round((k - Date.now()) / 60000); when = mins > 0 && mins < 48 * 60 ? (isCBB() ? "Tip in " : "Kickoff in ") + (mins >= 60 ? Math.floor(mins / 60) + "h " : "") + (mins % 60) + "m" : esc(kickText(m.kickoff || g.kickoff)); }
    var live = sc && sc.ln && sc.ln.sp != null && sc.status === "pre";
    var line = ls == null ? "" : "Vegas " + (live ? "now " : (isCBB() ? "this morning " : "at our sheet ")) + esc(gxFav(ha, aa, ls));
    if (picks.length) why += betNowHtml(picks);
    var lt0 = g ? (sc && sc.ln && sc.ln.tot != null && sc.status === "pre" ? sc.ln.tot : g.line_total) : null, mt0 = g ? g.model_total : null;
    var hasTot = picks.some(function (x) { return /Total/.test(x.market || ""); });
    if (!hasTot && lt0 != null && mt0 != null && Math.abs(mt0 - lt0) >= 3)          // Nov 17 2026 (NFL audit): the total gap, said plainly
      why += '<span class="gv-tot">Our total ' + u(Math.round(mt0 * 10) / 10) + " vs Vegas " + u(lt0) + ": " + u(Math.round(Math.abs(mt0 - lt0) * 10) / 10) + " points " + (mt0 > lt0 ? "higher" : "lower") +
        ". The model\u2019s total on its own isn\u2019t a tested bet, so no total bet either.</span>";
    return '<section class="gx-verdict" data-tone="' + tone + '" aria-label="Verdict"><div class="gv-main"><b>' + head + '</b><span>' + why + '</span></div><div class="gv-side">' +
      (when ? "<span>" + when + "</span>" : "") + (line ? "<span>" + line + "</span>" : "") + "</div></section>";
  }
  function gxSumEdge(g) { var P = (g.pieces || []).filter(function (p) { return p && p.v; }).sort(function (a, b) { return Math.abs(b.v) - Math.abs(a.v); })[0]; return P ? "Biggest factor: " + esc(String(P.l).replace(/\s*\(.*\)$/, "").toLowerCase()) + ", " + esc(P.v > 0 ? abbr(g.home) : abbr(g.away)) + " +" + u(Math.abs(P.v)) : "How the two teams compare"; }
  function gxSumOthers(r) { var O = r.g.others || {}, K = Object.keys(O).filter(function (k) { return O[k] != null; }); if (!K.length) return "Posts with the next notebook run"; var avg = K.reduce(function (a, k) { return a + O[k]; }, 0) / K.length; return "Average of " + K.length + " public ratings: " + esc(gxFav(abbr(r.g.home), abbr(r.g.away), Math.round(avg * 10) / 10)); }
  function gxSumNews(j, g) { var n = j && !j.err && j.news && (j.news.articles || []).length; return (g.qb ? "QB check \u00b7 " : "") + (n ? n + " ESPN " + (n === 1 ? "story" : "stories") : j && !j.err ? "No ESPN stories yet" : "Kickoff, venue and TV"); }
  function gxSumPlayers(j, g) { if (!j || j.err) return "Season leaders and ESPN\u2019s injury list"; var n = []; [["away", g.away], ["home", g.home]].forEach(function (x) { var t = gxByTeam(j.injuries, gxTeamId(j, x[0])), k = ((t && t.injuries) || []).filter(function (y) { return isOut(y.status); }).length; if (k) n.push(abbr(x[1]) + " " + k + " out"); }); return n.length ? esc(n.join(" \u00b7 ")) : "Nobody listed out"; }
  function gxSumWx(m, g) { if (g.roof === "dome" || g.roof === "closed" || (g.venue && g.venue.dome)) return "Indoors"; var k = (parseET(m.kickoff || g.kickoff) || {}).utc, w = k && MU["wx|" + g.away + "|" + g.home + "|" + k]; w = w && w.v; var h = w && w.hrs && w.hrs[0]; return h ? Math.round(h.temp) + "\u00b0, wind " + Math.round(h.wind) + " mph at kickoff" : "The kickoff forecast"; }
  function gxSumStats(g) { var R = g.rec || {}; function one(n, x) { return x ? abbr(n) + " " + x.w + "\u2013" + x.l + (x.ats ? " (ATS " + x.ats[0] + "\u2013" + x.ats[1] + ")" : "") : ""; } var t = [one(g.away, R.away), one(g.home, R.home)].filter(Boolean).join(" \u00b7 "); return t ? esc(t) : "Yards, points, third downs, turnovers"; }
  function gxSumStakes(g) { var a = projOf(g.away), h = projOf(g.home), sw = function (t) { var s = t && t.stakes; return s ? (s.bowl_w - s.bowl_l) + ((s.ccg_w || 0) - (s.ccg_l || 0)) : null; }; var A = sw(a), H = sw(h); return A != null && H != null && Math.abs(A - H) >= .1 ? "More riding on " + esc(shortName(A > H ? g.away : g.home)) : "Bowl and title-game chances, win or lose"; }
  function gxSumH2h(m) { var x = historyFor(m.away, m.home); return x && (x.facts || [])[0] ? esc(x.facts[0]) : "Past meetings"; }
  // long explanation notes go behind "How to read this" (built after render so every panel gets the same treatment)
  function gxHowTo(root) {
    root.querySelectorAll(".gx-page .panel > p.note").forEach(function (p) {
      if (p.closest("#gx-read") || p.textContent.length < 110 || p.parentNode.tagName === "DETAILS") return;
      var rest = [].filter.call(p.parentNode.children, function (c) { return c !== p && c.tagName !== "H3"; });
      if (!rest.length) return;                  // an empty state's message stays in view
      var prev = p.parentNode.querySelector(":scope > details.gx-how");
      if (prev) { prev.appendChild(p); return; }   // a second long note joins the first, so each panel has one "How to read this"
      var d = document.createElement("details"); d.className = "gx-how"; d.innerHTML = "<summary>How to read this</summary>";
      p.parentNode.insertBefore(d, p); d.appendChild(p);
    });
  }

  // ---- the quick read: the whole page in a few plain sentences
  function gxRead(m, r, j) {
    var g = r.g, ha = abbr(g.home), aa = abbr(g.away), out = [];
    if (g.model_spread != null && r.ls != null) {
      var t = "Our stats make it " + gxFav(ha, aa, g.model_spread) + "; Vegas has " + gxFav(ha, aa, r.ls) + ". ";
      t += r.dS == null || Math.abs(r.dS) < 1 ? "We’re right in line with Vegas." : (Math.abs(r.dS) >= 6 ? "That’s a big gap: " : "That’s ") + u(Math.abs(r.dS)) + " points more on " + gxSide(r.dS, ha, aa) + " than the market.";
      out.push(esc(t));
    }
    var mv = gxMove(r);
    if (mv && Math.abs(mv.d) >= .5) out.push(esc("The line opened " + gxFav(ha, aa, g.open_spread) + " and is " + gxFav(ha, aa, r.ls) + " now: " + u(Math.abs(mv.d)) + " toward " + mv.to + (mv.keys.length ? ", through " + mv.keys.join(" and ") : "") + "." +
      (mv.ours === 1 ? " That’s toward the side our stats like." : mv.ours === -1 ? " That’s away from the side our stats like." : "")));
    if (Math.abs(r.dS || 0) >= 6 && mv && mv.ours === -1 && Math.abs(mv.d) >= 1) out.push("This fits our <b>Gap Reversal</b> setup (a big gap with the line moving against us), which we track on paper but don’t bet yet.");
    var S = splitsOf(g.away, g.home);
    if (S) {
      var sh = [];
      splitBooks(S).forEach(function (x) { ["spread", "total"].forEach(function (mk) { var q = splitRead(x[1], mk); if (q && q.sharp) sh.push((x[0] === "DK" ? "DraftKings" : "Circa") + " on " + sideName(q.sharp, aa, ha) + (mk === "total" ? "" : " (spread)")); }); });
      out.push(sh.length ? "Bigger bets (money share 10+ points above ticket share): " + esc(sh.join("; ")) + "." : "No side with clearly bigger bets in the splits.");
    }
    var O = g.others || {}, keys = Object.keys(O);
    if (keys.length && r.ls != null && g.model_spread != null && r.dS != null && Math.abs(r.dS) >= 1) {
      var same = keys.filter(function (k) { return O[k] != null && (r.ls - O[k]) * r.dS > 0 && Math.abs(r.ls - O[k]) >= 1; });
      out.push(esc(same.length + " of " + keys.length + " public ratings (" + keys.join(", ") + ") also like " + gxSide(r.dS, ha, aa) + " more than Vegas does."));
    }
    if (g.qb) out.push("QB check: " + esc(g.qb) + ".");
    if (j && !j.err) {
      var n = [];
      [["away", aa], ["home", ha]].forEach(function (s) { var t = gxByTeam(j.injuries, gxTeamId(j, s[0])), k = ((t && t.injuries) || []).filter(function (x) { return isOut(x.status); }).length; if (k) n.push(s[1] + " " + k); });
      if (n.length) out.push(esc("ESPN lists players out: " + n.join(", ") + " (see Players & injuries)."));
    }
    if (g.wind_flag) out.push("Wind 12+ mph is in the forecast, one of the signals behind our under bets.");
    return gxPanel("read", "Quick read", "<ul class=\"gx-read\">" + out.map(function (s) { return "<li>" + s + "</li>"; }).join("") + "</ul>");
  }

  // ---- projected score and every market side by side
  function gxBoard(r) {
    var g = r.g, ha = abbr(g.home), aa = abbr(g.away), sd = rkCfg().sd;
    if (g.model_spread == null || g.model_total == null) return "";
    function score(sp, tot) { var mg = -sp; return { h: Math.round((tot + mg) / 2), a: Math.round((tot - mg) / 2) }; }
    var s = score(g.model_spread, g.model_total);
    var sc = '<div class="gx-score"><div><i>' + esc(shortName(g.away)) + "</i><b>" + s.a + '</b></div><span>–</span><div><i>' + esc(shortName(g.home)) + "</i><b>" + s.h + "</b></div>" +
      '<small>From our stats: ' + esc(gxFav(ha, aa, g.model_spread)) + ", total " + u(g.model_total) + "</small></div>";
    var mine = {}; r.picks.forEach(function (x) { var p = pickSide(x); if (p) mine[p.mkt + "|" + p.side] = x; });
    function call(k) { var x = mine[k]; return x ? '<span class="sg-pick">' + starsHtml(rated(x).stars) + " Bet · " + u(rated(x).stake) + "u</span>" : '<span class="gx-pass">Pass</span>'; }
    function gapCell(ed, k) { if (ed == null) return "—"; if (Math.abs(ed) < .5) return "0"; var t = (ed > 0 ? "+" : MIN) + u(Math.abs(ed)); return mine[k] && ed > 0 ? '<b class="up">' + t + "</b>" : '<span class="gx-q">' + t + "</span>"; }
    var rows = [];
    if (r.ls != null) {
      var pHc = r.ms == null ? null : normCdf((r.ls - r.ms) / sd);           // home covers the line
      [["away", aa, -r.ls, pHc == null ? null : 1 - pHc], ["home", ha, r.ls, pHc]].forEach(function (x) {
        var ed = r.dS == null ? null : (x[0] === "home" ? r.dS : -r.dS);
        rows.push("<tr><td>" + esc(x[1]) + " " + (x[2] > 0 ? "+" : x[2] < 0 ? MIN : "") + u(Math.abs(x[2])) + '</td><td>' + call("spread|" + x[0]) + '</td><td class="ra">' + gapCell(ed, "spread|" + x[0]) +
          '</td><td class="ra">' + (x[3] == null ? "—" : Math.round(100 * x[3]) + "%") + "</td></tr>");
      });
    }
    if (r.lt != null) {
      [["over", "Over"], ["under", "Under"]].forEach(function (x) {
        var ed = r.dT == null ? null : (x[0] === "over" ? r.dT : -r.dT);
        rows.push("<tr><td>" + x[1] + " " + u(r.lt) + '</td><td>' + call("total|" + x[0]) + '</td><td class="ra">' + gapCell(ed, "total|" + x[0]) + '</td><td class="ra">—</td></tr>');
      });
    }
    if (r.pH != null) {
      [[aa, 1 - r.pH], [ha, r.pH]].forEach(function (x) { var a = amerExact(x[1]); rows.push("<tr><td>" + esc(x[0]) + ' to win</td><td><small class="gx-q">fair ' + (a == null ? "—" : (a > 0 ? "+" : MIN) + Math.abs(a)) + '</small></td><td class="ra">—</td><td class="ra">' + Math.round(100 * x[1]) + "%</td></tr>"); });
    }
    return gxPanel("board", "Projected score &amp; bet board", sc +
      '<div class="scroll" tabindex="0" role="region" aria-label="Table, scrolls sideways"><table class="mu-tbl gx-bb"><thead><tr><th>Market</th><th>Call</th><th class="ra">Stats gap</th><th class="ra">Chance</th></tr></thead><tbody>' + rows.join("") + "</tbody></table></div>" +
      '<p class="note"><b>Call</b> = what we’re betting: only the setups on the Picks tab beat closing lines in our backtests, so a gap alone is a pass. <b>Stats gap</b> = how many points better this side is by our stats than the number you can bet. <b>Chance</b> comes from our line (stats mixed with the market), the number that predicted best in testing. ' +
      "<b>Fair</b> = the moneyline that chance is worth; a book price better than fair is value only if our line is right.</p>");
  }

  // ---- line movement: open -> when the sheet was built -> now, key numbers, and what our gap test says it means
  var GX_KEYS = [3, 7, 10, 14];
  function gxMove(r) {
    var g = r.g, o = g.open_spread, n = r.ls; if (o == null || n == null) return null;
    var d = n - o, keys = [];                                          // d < 0: moved toward home
    if (o * n < 0 && Math.abs(o) >= .5 && Math.abs(n) >= .5) keys.push("a new favorite");
    else GX_KEYS.forEach(function (k) { var lo = Math.min(Math.abs(o), Math.abs(n)), hi = Math.max(Math.abs(o), Math.abs(n)); if (lo < k && hi > k) keys.push(String(k)); });
    var to = Math.abs(d) < .5 ? "" : d < 0 ? abbr(g.home) : abbr(g.away);
    var ours = r.dS == null || Math.abs(r.dS) < 1 || Math.abs(d) < .5 ? 0 : ((d < 0) === (r.dS > 0) ? 1 : -1);
    return { o: o, n: n, d: d, to: to, keys: keys, ours: ours };
  }
  function gxMoveHtml(r) {
    var g = r.g, ha = abbr(g.home), aa = abbr(g.away), mv = gxMove(r);
    var pts = [];
    if (g.open_spread != null) pts.push(["Opened", gxFav(ha, aa, g.open_spread), g.open_total]);
    if (g.line_spread != null) pts.push(["When our sheet ran", gxFav(ha, aa, g.line_spread), g.line_total]);
    if (r.live && r.ls != null) pts.push(["Now (ESPN)", gxFav(ha, aa, r.ls), r.lt]);
    if (!pts.length) return gxPanel("move", "Line movement", '<p class="note">No line recorded for this game yet.</p>');
    var steps = '<div class="gx-steps">' + pts.map(function (p, i) { return (i ? '<span class="arr">→</span>' : "") + "<div><i>" + p[0] + "</i><b>" + esc(p[1]) + "</b><small>Total " + (p[2] == null ? "—" : u(p[2])) + "</small></div>"; }).join("") + "</div>";
    var txt = "";
    if (mv && Math.abs(mv.d) >= .5) {
      txt = "The spread moved <b>" + u(Math.abs(mv.d)) + " points toward " + esc(mv.to) + "</b>" + (mv.keys.length ? ", through " + esc(mv.keys.join(" and ")) + (mv.keys[0] === "a new favorite" ? "" : " (key numbers: more games land on 3 and 7 than any others)") : "") + ". ";
      if (Math.abs(r.dS || 0) >= 6) txt += mv.ours === 1 ? "With a gap this big and the line coming our way, our gap test had our side covering 59.4% at the opening number but only 51.6% at the close: the value gets bet out, so the earlier the better." :
        mv.ours === -1 ? "With a gap this big and the line moving against us, our side covered just 47.4% at the opening number, but 56.1% at the closing number (98 games, a small sample). That’s the Gap Reversal setup we’re tracking on paper." : "";
      else txt += "For gaps under 6 points our tests didn’t find that line movement predicts anything on its own.";
    } else txt = "The spread hasn’t moved since it opened.";
    if (g.open_total != null && r.lt != null && Math.abs(r.lt - g.open_total) >= .5) txt += " The total moved " + (r.lt > g.open_total ? "up " : "down ") + u(Math.abs(r.lt - g.open_total)) + " (" + u(g.open_total) + " → " + u(r.lt) + ").";
    return gxPanel("move", "Line movement", steps + '<p class="gx-p">' + txt + '</p><p class="note">Opening = the consensus opener; the sheet line is what our numbers were built against; now = ESPN’s live line before kickoff.' + (splitsOf(g.away, g.home) ? " The betting splits show who’s moving it." : "") + "</p>");
  }

  // ---- other public ratings next to ours and Vegas
  function gxOthers(r, j) {
    var g = r.g, ha = abbr(g.home), aa = abbr(g.away), O = g.others || {}, rows = [];
    function row(name, v, note, cls) {
      var gap = v == null || r.ls == null ? null : r.ls - v;
      rows.push("<tr" + (cls ? ' class="' + cls + '"' : "") + "><td>" + name + (note ? " <small>" + note + "</small>" : "") + '</td><td class="ra">' + esc(v == null ? "—" : gxFav(ha, aa, v)) + '</td><td class="ra">' + (gap == null || Math.abs(gap) < .5 ? "—" : u(Math.abs(gap)) + " more on " + esc(gxSide(gap, ha, aa))) + "</td></tr>");
    }
    row("Our stats", g.model_spread, "", "ours");
    if (r.tl && r.ms != null) row("Our line", r.ms, "mixed with the market", "ours");
    var names = { "SP+": "SP+ (Bill Connelly)", FPI: "FPI (ESPN)", Elo: "Elo", SRS: "SRS (schedule-adjusted margin)" };
    var vals = [];
    ["SP+", "FPI", "Elo", "SRS"].forEach(function (k) { if (O[k] != null) { row(names[k], O[k]); vals.push(O[k]); } });
    if (vals.length >= 2) row("<b>Average of public ratings</b>", Math.round(10 * vals.reduce(function (a, b) { return a + b; }, 0) / vals.length) / 10);
    if (r.ls != null) rows.push('<tr class="vegas"><td><b>Vegas</b></td><td class="ra"><b>' + esc(gxFav(ha, aa, r.ls)) + '</b></td><td class="ra"></td></tr>');
    var pr = j && !j.err && j.predictor, pw = "";
    if (pr && pr.homeTeam && pr.awayTeam) {
      var ph = parseFloat(pr.homeTeam.gameProjection), pa = parseFloat(pr.awayTeam.gameProjection);
      if (!isNaN(ph) && !isNaN(pa)) pw = '<p class="gx-p">ESPN’s matchup predictor: <b>' + esc(ph >= pa ? ha : aa) + " " + Math.round(Math.max(ph, pa)) + "%</b> to win" + (r.pH != null ? " (ours: " + esc(r.pH >= .5 ? ha : aa) + " " + Math.round(100 * Math.max(r.pH, 1 - r.pH)) + "%)" : "") + ".</p>";
    }
    if (!Object.keys(O).length && !pw) return gxPanel("others", "Other models vs Vegas", '<p class="note">The other ratings post with the next notebook run.</p>');
    return gxPanel("others", "Other models vs Vegas", '<div class="scroll" tabindex="0" role="region" aria-label="Table, scrolls sideways"><table class="mu-tbl gx-oth"><thead><tr><th>Model</th><th class="ra">Line</th><th class="ra">vs Vegas</th></tr></thead><tbody>' + rows.join("") + "</tbody></table></div>" + pw +
      '<p class="note">Each public rating is turned into a spread the simple way: the rating gap plus 2.5 points for home field (Elo: gap ÷ 25). They’re approximate and none of them is a bet signal; we haven’t tested whether agreeing with them helps. When most of them sit on Vegas’ side of our number, that’s worth a look at what our stats might be missing.</p>');
  }

  // ---- news (ESPN stories on this game and both teams)
  function gxNews(m, r, j) {
    var g = r.g, items = [];
    if (j && !j.err) ((j.news && j.news.articles) || []).slice(0, 5).forEach(function (a) {
      var href = a.links && a.links.web && a.links.web.href, when = a.published ? new Date(a.published) : null;
      if (!a.headline) return;
      items.push("<li>" + (href ? '<a href="' + esc(href) + '" target="_blank" rel="noopener">' + esc(a.headline) + "</a>" : esc(a.headline)) + (when && !isNaN(when) ? " <small>" + esc(when.toLocaleDateString(undefined, { month: "short", day: "numeric" })) + "</small>" : "") + (a.description ? "<p>" + esc(a.description) + "</p>" : "") + "</li>");
    });
    var notes = [];
    if (g.qb) notes.push("<li><b>QB check (last game):</b> " + esc(g.qb) + "</li>");
    var gi = j && !j.err && j.gameInfo, vn = gi && gi.venue;
    if (vn && vn.fullName) notes.push("<li><b>Where:</b> " + esc(vn.fullName) + (vn.address && vn.address.city ? ", " + esc(vn.address.city) + (vn.address.state ? ", " + esc(vn.address.state) : "") : "") + (g.neutral ? " (neutral site)" : "") + "</li>");
    var bc = j && !j.err && (j.broadcasts || []).map(function (b) { return (b.media && (b.media.shortName || b.media.name)) || b.station || ""; }).filter(Boolean);
    if (m.kickoff) notes.push("<li><b>Kickoff:</b> " + esc(kickText(m.kickoff)) + (bc && bc.length ? " on " + esc(bc.join(", ")) : "") + "</li>");
    var body = (notes.length ? '<ul class="gx-facts">' + notes.join("") + "</ul>" : "") +
      (items.length ? '<ul class="gx-news">' + items.join("") + "</ul>" : '<p class="note">' + (j && j.err ? "ESPN didn’t answer, so no stories right now." : j ? "ESPN has no stories tagged to this game yet." : "Loading stories…") + "</p>") +
      '<p class="note">Late news is where the market moves first: a QB’s status, travel trouble, a kickoff change. Read these before betting, especially when the line is moving away from our number.</p>';
    return gxPanel("news", "News &amp; notes", body);
  }

  // ---- season stats side by side
  function gxStats(r) {
    var g = r.g, S = g.stats || {}, R = g.rec || {}, a = S.away || {}, h = S.home || {}, ra = R.away || {}, rh = R.home || {};
    if (!g.stats && !g.rec) return gxPanel("stats", "Season stats", '<p class="note">Season stats post with the next notebook run.</p>');
    function rec3(x) { return x ? x[0] + "–" + x[1] + (x[2] ? "–" + x[2] : "") : "—"; }
    var L = [
      ["Record", ra.w != null ? ra.w + "–" + ra.l : "—", rh.w != null ? rh.w + "–" + rh.l : "—", null],
      ["Against the spread", rec3(ra.ats), rec3(rh.ats), null],
      ["Over / under", rec3(ra.ou), rec3(rh.ou), null],
      ["Points per game", ra.ppg, rh.ppg, 1], ["Points allowed", ra.papg, rh.papg, -1],
      ["Yards per game", a.ypg, h.ypg, 1], ["Passing yards", a.pass, h.pass, 1], ["Rushing yards", a.rush, h.rush, 1],
      ["Yards allowed", a.ypg_a, h.ypg_a, -1], ["Passing allowed", a.pass_a, h.pass_a, -1], ["Rushing allowed", a.rush_a, h.rush_a, -1],
      ["3rd down %", a.third, h.third, 1], ["Turnover margin", a.to_m, h.to_m, 1], ["Sacks (defense)", a.sacks, h.sacks, 1], ["Sacks allowed", a.sacks_a, h.sacks_a, -1]
    ].filter(function (x) { return x[1] != null || x[2] != null; });
    var rows = L.map(function (x) {
      var better = x[3] && typeof x[1] === "number" && typeof x[2] === "number" && x[1] !== x[2] ? ((x[1] > x[2]) === (x[3] > 0) ? "a" : "h") : "";
      function c(v, side) { return '<td class="ra' + (better === side ? " gx-b" : "") + '">' + (v == null ? "—" : esc(typeof v === "number" && x[0] === "Turnover margin" && v > 0 ? "+" + v : String(v))) + "</td>"; }
      return "<tr><td>" + x[0] + "</td>" + c(x[1], "a") + c(x[2], "h") + "</tr>";
    }).join("");
    return gxPanel("stats", "Season stats", '<div class="scroll" tabindex="0" role="region" aria-label="Table, scrolls sideways"><table class="mu-tbl gx-st"><thead><tr><th></th><th class="ra">' + badge(g.away, null, "sm") + " " + esc(shortName(g.away)) + '</th><th class="ra">' + badge(g.home, null, "sm") + " " + esc(shortName(g.home)) + "</th></tr></thead><tbody>" + rows + "</tbody></table></div>" +
      '<p class="note">Raw season totals per game (bold = better), not adjusted for who they played: a team with a hard schedule looks worse here than it is. The opponent-adjusted version is <b>Who has the edge</b> above, and that’s what our numbers use. ATS and over/under are graded at the closing line.</p>');
  }

  // ---- season leaders and the injury list (ESPN)
  function gxPlayers(r, j) {
    var g = r.g, hd = "Players &amp; injuries";
    if (!j) return gxPanel("players", hd, '<p class="note">Loading…</p>');
    if (j.err) return gxPanel("players", hd, '<p class="note">ESPN didn’t answer, so the player list isn’t available right now.</p>');
    function team(side, name) {
      var id = gxTeamId(j, side), L = gxByTeam(j.leaders, id), I = gxByTeam(j.injuries, id);
      var lead = ((L && L.leaders) || []).slice(0, 4).map(function (c) {
        var x = (c.leaders || [])[0]; if (!x || !x.athlete) return "";
        return "<li><i>" + esc(String(c.displayName || c.name || "").replace(/ Yards$/, "")) + "</i><b>" + esc(x.athlete.displayName || "") + "</b><small>" + esc(x.displayValue || "") + "</small></li>";
      }).join("");
      var inj = ((I && I.injuries) || []).slice().sort(function (a, b) { return (isOut(b.status) ? 1 : 0) - (isOut(a.status) ? 1 : 0); }).map(function (x) {
        var a = x.athlete || {}, pos = a.position && a.position.abbreviation, det = x.details && (x.details.type || x.details.detail);
        return '<li><span class="' + (isOut(x.status) ? "otag" : "qtag") + '">' + esc(x.status || "Injured") + "</span><b>" + esc(a.displayName || "") + "</b>" + (pos ? " <small>" + esc(pos) + "</small>" : "") + (det ? " <small>· " + esc(det) + "</small>" : "") + "</li>";
      }).join("");
      return '<div class="gx-pl"><h4>' + badge(name, null, "sm") + " " + esc(shortName(name)) + "</h4>" + (lead ? '<ul class="gx-lead">' + lead + "</ul>" : '<p class="note">No season leaders listed.</p>') +
        '<div class="eg-sub">Injury report</div>' + (inj ? '<ul class="gx-inj">' + inj + "</ul>" : '<p class="note">Nobody listed.</p>') + "</div>";
    }
    return gxPanel("players", hd, '<div class="gx-two">' + team("away", g.away) + team("home", g.home) + "</div>" +
      '<p class="note">Leaders and injuries come from ESPN. College injury lists are often thin or late; conferences that publish official availability reports (two hours before kickoff in some leagues) are the final word. Out players are taken out of the projected starters below.</p>');
  }

  // ---- weather at kickoff (Open-Meteo forecast, free and keyless)
  var GX_ST = { AL: "Alabama", AK: "Alaska", AZ: "Arizona", AR: "Arkansas", CA: "California", CO: "Colorado", CT: "Connecticut", DE: "Delaware", DC: "District of Columbia", FL: "Florida", GA: "Georgia", HI: "Hawaii", ID: "Idaho", IL: "Illinois", IN: "Indiana", IA: "Iowa", KS: "Kansas", KY: "Kentucky", LA: "Louisiana", ME: "Maine", MD: "Maryland", MA: "Massachusetts", MI: "Michigan", MN: "Minnesota", MS: "Mississippi", MO: "Missouri", MT: "Montana", NE: "Nebraska", NV: "Nevada", NH: "New Hampshire", NJ: "New Jersey", NM: "New Mexico", NY: "New York", NC: "North Carolina", ND: "North Dakota", OH: "Ohio", OK: "Oklahoma", OR: "Oregon", PA: "Pennsylvania", RI: "Rhode Island", SC: "South Carolina", SD: "South Dakota", TN: "Tennessee", TX: "Texas", UT: "Utah", VT: "Vermont", VA: "Virginia", WA: "Washington", WV: "West Virginia", WI: "Wisconsin", WY: "Wyoming" };
  function gxJson(url) { return fetch(url, { cache: "no-store" }).then(function (x) { if (!x.ok) throw 0; return x.json(); }); }
  function gxWxLoad(g, j, kick) {
    var v = g.venue, gi = j && !j.err && j.gameInfo, ad = gi && gi.venue && gi.venue.address;
    var where = v && v.lat != null ? Promise.resolve({ lat: v.lat, lon: v.lon }) : ad && ad.city ? gxJson("https://geocoding-api.open-meteo.com/v1/search?count=10&language=en&format=json&name=" + encodeURIComponent(ad.city)).then(function (x) {
      var st = GX_ST[String(ad.state || "").toUpperCase()] || ad.state, hit = null;
      ((x && x.results) || []).forEach(function (p) { if (!hit && p.country_code === "US" && (!st || p.admin1 === st)) hit = p; });
      return hit ? { lat: hit.latitude, lon: hit.longitude } : null;
    }) : Promise.resolve(null);
    return where.then(function (p) {
      if (!p) return { none: 1 };
      return gxJson("https://api.open-meteo.com/v1/forecast?latitude=" + p.lat + "&longitude=" + p.lon + "&hourly=temperature_2m,apparent_temperature,precipitation_probability,wind_speed_10m,wind_gusts_10m&temperature_unit=fahrenheit&wind_speed_unit=mph&timezone=GMT&forecast_days=16").then(function (w) {
        var H = w && w.hourly; if (!H || !H.time) return { none: 1 };
        var k0 = new Date(Math.floor(kick / 3600000) * 3600000).toISOString().slice(0, 13), i0 = -1;
        H.time.forEach(function (t, i) { if (i0 < 0 && t.slice(0, 13) === k0) i0 = i; });
        if (i0 < 0) return { far: 1 };
        var hrs = []; for (var i = i0; i < Math.min(i0 + 4, H.time.length); i++) hrs.push({ t: Date.parse(H.time[i] + "Z"), temp: H.temperature_2m[i], feel: H.apparent_temperature[i], rain: H.precipitation_probability[i], wind: H.wind_speed_10m[i], gust: H.wind_gusts_10m[i] });
        return { hrs: hrs };
      });
    });
  }
  function gxWx(m, r, j) {
    var g = r.g, hd = "Weather at kickoff", kick = (parseET(m.kickoff || g.kickoff) || {}).utc;
    var indoor = g.roof === "dome" || g.roof === "closed" || (g.venue && g.venue.dome) || (j && !j.err && j.gameInfo && j.gameInfo.venue && j.gameInfo.venue.indoor);
    if (indoor) return gxPanel("wx", hd, '<p class="gx-p">Indoors: weather won’t matter.</p>');
    if (!kick) return gxPanel("wx", hd, '<p class="note">Kickoff time isn’t set yet.</p>');
    if (kick < Date.now() - 4 * 3600000) return gxPanel("wx", hd, '<p class="note">This game has been played.</p>');
    if (!g.venue && !j) return gxPanel("wx", hd, '<p class="note">Loading…</p>');
    var w = muGet("wx|" + g.away + "|" + g.home + "|" + kick, function () { return gxWxLoad(g, j, kick); });
    if (!w) return gxPanel("wx", hd, '<p class="note">Loading the forecast…</p>');
    if (w.err || w.none) return gxPanel("wx", hd, '<p class="note">No forecast for this stadium right now.</p>');
    if (w.far) return gxPanel("wx", hd, '<p class="note">The forecast reaches 16 days out; check back closer to kickoff.</p>');
    var mx = Math.max.apply(null, w.hrs.map(function (h) { return h.wind || 0; })), cells = w.hrs.map(function (h, i) {
      return '<div class="gx-wx-h"><i>' + (i ? "+" + i + "h" : "Kickoff") + "</i><b>" + Math.round(h.temp) + "°</b><small>feels " + Math.round(h.feel) + "°</small><small>Wind " + Math.round(h.wind) + " mph" + (h.gust != null ? ", gusts " + Math.round(h.gust) : "") + "</small><small>Rain " + (h.rain == null ? "—" : h.rain + "%") + "</small></div>";
    }).join("");
    var k0 = w.hrs[0] || {}, flag = mx >= 12 ? '<p class="gx-p"><span class="sg-flag">Wind ' + Math.round(k0.wind || 0) + " mph at kickoff" + (Math.round(mx) > Math.round(k0.wind || 0) ? ", up to " + Math.round(mx) : "") + "</span> A 12+ mph wind forecast is one of the signals behind our under bets; our sheet checks it when it runs.</p>" : "";
    return gxPanel("wx", hd, '<div class="gx-wx">' + cells + "</div>" + flag + '<p class="note">Forecast from Open-Meteo for the stadium, kickoff through the next three hours. Wind is the part that matters most for scoring.</p>');
  }

  // ---- what a win or a loss is worth (from the season simulation), and what's left on the schedule
  function gxStakes(r) {
    var g = r.g, P = projData();
    if (!P) return gxPanel("stakes", "What’s at stake", '<p class="note">The season outlook posts with the weekly sheet.</p>');
    function pc(p) { return p == null ? "—" : pc1(p); }
    function team(name) {
      var t = projOf(name); if (!t) return '<div class="gx-pl"><h4>' + esc(shortName(name)) + '</h4><p class="note">Not in our season outlook (FCS or not rated).</p></div>';
      var s = t.stakes || null, nx = ((P.next || {})[name] || []).filter(function (x) { return !(s && x.opp === s.opp); });
      var rows = '<tr><td>Bowl (6+ wins)</td><td class="ra">' + pc(t.bowl) + '</td><td class="ra">' + pc(s && s.bowl_w) + '</td><td class="ra">' + pc(s && s.bowl_l) + "</td></tr>";
      if (t.ccg != null && (t.ccg > 0 || (s && s.ccg_w))) rows += '<tr><td>Conference title game</td><td class="ra">' + pc(t.ccg) + '</td><td class="ra">' + pc(s && s.ccg_w) + '</td><td class="ra">' + pc(s && s.ccg_l) + "</td></tr>";
      return '<div class="gx-pl"><h4>' + badge(name, null, "sm") + " " + esc(shortName(name)) + " <small>" + t.w + "–" + t.l + " · projected " + t.wins.toFixed(1) + " wins</small></h4>" +
        '<div class="scroll" tabindex="0" role="region" aria-label="Table, scrolls sideways"><table class="mu-tbl gx-stk"><thead><tr><th></th><th class="ra">Now</th><th class="ra">Win</th><th class="ra">Lose</th></tr></thead><tbody>' + rows + "</tbody></table></div>" +
        (nx.length ? '<div class="eg-sub">Still to play</div><ul class="gx-next">' + nx.map(function (x) { return "<li>" + (x.home ? "vs " : "@ ") + esc(shortName(x.opp) || x.opp) + ' <small>our win chance ' + Math.round(100 * x.win) + "%</small></li>"; }).join("") + "</ul>" : "") + "</div>";
    }
    var swing = function (name) { var t = projOf(name), s = t && t.stakes; return s ? (s.bowl_w - s.bowl_l) + ((s.ccg_w || 0) - (s.ccg_l || 0)) : null; };
    var sa = swing(g.away), sh = swing(g.home), who = "";
    if (sa != null && sh != null && Math.abs(sa - sh) >= .1) who = '<p class="gx-p"><b>' + esc(shortName(sa > sh ? g.away : g.home)) + "</b> has more riding on this one (bowl and title-game chances swing more with the result).</p>";
    return gxPanel("stakes", "What’s at stake", who + '<div class="gx-two">' + team(g.away) + team(g.home) + "</div>" +
      '<p class="note">From 10,000 simulated seasons with our ratings: each team’s chances now, if it wins this game, and if it loses it. Motivation isn’t in our numbers, and we haven’t tested a “must-win” angle, so read this as context.</p>');
  }

  // ---- every game this season, with the closing line
  function gxLog(r) {
    var g = r.g, L = g.log;
    if (!L) return "";
    function team(name, rows, rec) {
      var tr = rows.slice().reverse().map(function (x) {
        var w = x.us > x.them, sp = x.sp == null ? "—" : x.sp === 0 ? "PK" : (x.sp > 0 ? "+" : MIN) + u(Math.abs(x.sp));
        return "<tr><td>" + (x.wk != null ? x.wk : "") + "</td><td>" + (x.at === "n" ? "vs " : x.at === "@" ? "@ " : "vs ") + esc(shortName(x.opp) || x.opp) + (x.at === "n" ? " <small>(n)</small>" : "") + '</td><td class="' + (w ? "gx-w" : "gx-l") + '">' + (w ? "W" : "L") + " " + x.us + "–" + x.them + '</td><td class="ra">' + sp +
          (x.ats ? ' <small class="' + (x.ats === "W" ? "gx-w" : x.ats === "L" ? "gx-l" : "") + '">' + (x.ats === "W" ? "covered" : x.ats === "L" ? "missed" : "push") + "</small>" : "") + '</td><td class="ra">' + (x.tot == null ? "—" : u(x.tot)) + (x.ou ? " <small>" + (x.ou === "O" ? "over" : x.ou === "U" ? "under" : "push") + "</small>" : "") + "</td></tr>";
      }).join("");
      return '<div class="gx-pl"><h4>' + badge(name, null, "sm") + " " + esc(shortName(name)) + (rec ? " <small>" + rec.w + "–" + rec.l + (rec.ats ? " · ATS " + rec.ats[0] + "–" + rec.ats[1] + (rec.ats[2] ? "–" + rec.ats[2] : "") : "") + "</small>" : "") + "</h4>" +
        (tr ? '<div class="scroll" tabindex="0" role="region" aria-label="Table, scrolls sideways"><table class="mu-tbl gx-lg"><thead><tr><th>Wk</th><th>Opponent</th><th>Result</th><th class="ra">Spread</th><th class="ra">Total</th></tr></thead><tbody>' + tr + "</tbody></table></div>" : '<p class="note">No games yet.</p>') + "</div>";
    }
    var R = g.rec || {};
    return gxPanel("log", "Every game this season", '<div class="gx-two">' + team(g.away, L.away || [], R.away) + team(g.home, L.home || [], R.home) + "</div>" +
      '<p class="note">Newest first. Spread = the team’s closing line (− = favored); covered / missed and over / under are graded at that line. Look at who a team beat, not just the record: a blowout of an FCS team inflates the stats.</p>');
  }
  // ---- the page
  function openMatchup(m) { trk("matchup", m.away + "@" + m.home); state.mu = m; state.muFrom = state.view; state.view = "matchup"; render(); window.scrollTo(0, 0); }
  var MUID = {};                                          // team name -> ESPN id learned from a game summary (when the team list is missing it)
  function tid(name) { var t = teamInfo(name); return (t && t.id) || MUID[sportKey() + "|" + name] || ""; }
  function idsFromEvent(m) {                             // ESPN's summary for this game lists both teams' ids
    if (!m.eid) return Promise.resolve(false);
    return espnGet("/apis/site/v2/sports/" + muPath() + "/summary?event=" + m.eid).then(function (j) {
      var c = j && j.header && j.header.competitions && j.header.competitions[0]; if (!c) return false;
      (c.competitors || []).forEach(function (t) { var id = String(t.id || (t.team && t.team.id) || ""); if (!id) return; MUID[sportKey() + "|" + (t.homeAway === "home" ? m.home : m.away)] = id; });
      return true;
    }).catch(function () { return false; });
  }
  function idsReady(a, b, m) {                           // true once both teams' ESPN ids are known; "missing" if they can't be found
    if (tid(a) && tid(b)) return true;
    loadTeams(sportKey());
    var key = sportKey() + "|" + a + "|" + b, w = MU["ids|" + key];
    if (!w) { MU["ids|" + key] = w = { t: Date.now(), done: false }; idsFromEvent(m || { away: a, home: b, eid: "" }).then(function () { w.done = true; render(); }); }
    if (TEAMREG[sportKey()] && w.done) return "missing";
    if (Date.now() - w.t > 8000) return "missing";        // ESPN didn't answer in time: show what we can
    return false;
  }
  function renderMatchup(el) {
    var m = state.mu; if (!m) { state.view = state.muFrom || "week"; return render(); }
    var rdy = idsReady(m.away, m.home, m);
    if (!rdy) { el.innerHTML = '<button type="button" class="back mu-back">‹ Back</button><div class="panel"><p class="note">Loading the matchup…</p></div>'; el.querySelector(".mu-back").addEventListener("click", function () { state.view = state.muFrom || "week"; state.mu = null; render(); }); setTimeout(function () { if (state.view === "matchup") render(); }, 1000); return; }
    var wantH2h = !!(state.gxOpen && state.gxOpen.h2h);    // head to head is 12 ESPN requests: load it only when its row is opened (Nov 16 2026)
    var h = rdy === "missing" ? { err: 1 } : wantH2h ? muGet("h2h|" + sportKey() + "|" + m.away + "|" + m.home, function () { return h2hLoad(m.away, m.home); }) : null;
    var lu = isFootball() ? footballPanel(m.away, m.home, m.eid) : isCBB() ? cbbCourtPanel(m.away, m.home, m.eid) : "";
    var nfl = state.sport === "nfl";
    var gx = state.sport === "cfb" ? gxRow(m.away, m.home) : null, sj = gx ? (m.eid ? gxSum(m.eid) : { err: 1 }) : null;   // the full breakdown (college football)
    el.innerHTML = '<button type="button" class="back mu-back">‹ Back</button>' +
      '<div class="gp-head mu-head"><h1 class="mu-vs">' + badge(m.away, nfl ? m.away : null, "") + "<b>" + esc(shortName(m.away) || m.away) + '</b><span class="at">' + (m.neutral ? "vs" : "@") + "</span>" + badge(m.home, nfl ? m.home : null, "") + "<b>" + esc(shortName(m.home) || m.home) + "</b></h1>" +
      (m.kickoff ? '<div class="mkt">' + esc(kickText(m.kickoff)) + "</div>" : "") + "</div>" +
      (gx ? (function () {
        var hist = isFootball() && historyFor(m.away, m.home), noH2h = !h || h.err || !(h.rows || []).length;
        var h2h = (noH2h && hist ? "" : h2hHtml(m.away, m.home, h)) + (hist ? '<div class="panel" style="margin-top:16px">' + historyHtml(hist) + "</div>" : "");
        return '<div class="gx-page">' + gxVerdict(m, gx, sj) + gxNav() +
          gxTier("t-call", "The call") + gxRead(m, gx, sj) + ourNumberHtml(m.away, m.home) + gxBoard(gx) + gxMoveHtml(gx) + splitsPanel(m.away, m.home, abbr(m.away), abbr(m.home), mvGame(m)) +
          gxTier("t-why", "Why") +
          gxFold("edge", "Who has the edge", gxSumEdge(gx.g), edgesHtml(m.away, m.home)) +
          gxFold("others", "Other models vs Vegas", gxSumOthers(gx), gxOthers(gx, sj)) +
          gxFold("news", "News & notes", gxSumNews(sj, gx.g), gxNews(m, gx, sj)) +
          gxFold("players", "Players & injuries", gxSumPlayers(sj, gx.g), gxPlayers(gx, sj)) +
          gxFold("lineups", "Projected starters", (parseET(m.kickoff) || {}).utc < Date.now() - 4 * 3600000 ? "Today\u2019s depth chart, not who started this game" : "From each team\u2019s last game, injuries applied", lu) +
          gxFold("wx", "Weather at kickoff", gxSumWx(m, gx.g), gxWx(m, gx, sj)) +
          gxTier("t-bg", "Background") +
          gxFold("stats", "Season stats", gxSumStats(gx.g), gxStats(gx)) +
          gxFold("stakes", "What\u2019s at stake", gxSumStakes(gx.g), gxStakes(gx)) +
          gxFold("log", "Every game this season", "Each result with its closing line", gx.g.log ? gxLog(gx) : formHtml(m.away, m.home)) +
          gxFold("h2h", "Head to head", gxSumH2h(m), h2h) + "</div>";
      })()
      : (function () {                          // NFL and college basketball (Nov 15 2026): the same verdict + three tiers as college football
        var hist = isFootball() && historyFor(m.away, m.home), noH2h = !h || h.err || !(h.rows || []).length;
        var h2h = (noH2h && hist ? "" : h2hHtml(m.away, m.home, h)) + (hist ? '<div class="panel" style="margin-top:16px">' + historyHtml(hist) + "</div>" : "");
        var g0 = slateGame(m.away, m.home) || { away: m.away, home: m.home, kickoff: m.kickoff }, sj0 = isFootball() && m.eid ? gxSum(m.eid) : null;
        var kk = (parseET(m.kickoff || g0.kickoff) || {}).utc, played = kk && kk < Date.now() - 4 * 3600000;   // Nov 17 2026 (NFL audit)
        return '<div class="gx-page">' + gvVerdict(m) + gxNav() +
          gxTier("t-call", "The call") + ourNumberHtml(m.away, m.home) + (isCBB() ? anglesHtml(g0.report, m.away, m.home) : "") + splitsPanel(m.away, m.home, abbr(m.away), abbr(m.home), mvGame(m)) +
          gxTier("t-why", "Why") +
          gxFold("edge", "Who has the edge", "How the two teams compare, and the matchups that matter", edgesHtml(m.away, m.home), true) +
          gxFold("lineups", isCBB() ? "Projected starting fives" : "Projected starters", played ? "Today\u2019s depth chart, not who started this game" : "From each team\u2019s last game, injuries applied", lu) +
          (isFootball() ? gxFold("wx", "Weather at kickoff", gxSumWx(m, g0), gxWx(m, { g: g0 }, sj0)) : "") +
          gxTier("t-bg", "Background") +
          gxFold("form", "Recent form", "Each team\u2019s last 5 games", formHtml(m.away, m.home)) +
          gxFold("h2h", "Head to head", gxSumH2h(m), h2h) + "</div>";
      })());
    el.querySelector(".mu-back").addEventListener("click", function () { state.view = state.muFrom || "week"; state.mu = null; render(); });
    el.querySelectorAll("[data-jump]").forEach(function (b) { b.addEventListener("click", function () { var t = document.getElementById(b.getAttribute("data-jump")); if (t) t.scrollIntoView({ behavior: "smooth", block: "start" }); }); });
    if (el.querySelector(".gx-page")) {
      gxHowTo(el);
      el.querySelectorAll("details.gx-fold").forEach(function (d) { d.addEventListener("toggle", function () { var k = d.getAttribute("data-fold"), was = !!(state.gxOpen && state.gxOpen[k]); state.gxOpen = state.gxOpen || {}; state.gxOpen[k] = d.open; if (k === "h2h" && d.open && !was) render(); }); });
      var bar = document.querySelector(".bar"); if (bar) document.documentElement.style.setProperty("--barH", bar.offsetHeight + "px");
    }
  }
  // ---- NBA game page (v3, Nov 12 2026): one summary bar, the verdict first, five tabs, and a side rail with our bets, lines and sharp money
  var GTABS = [["edge", "Who has the edge"], ["mu", "Matchups"], ["lineups", "Lineups"], ["market", "Market"], ["history", "History"]];
  function gpTabs() {
    var cur = state.gtab || "edge";
    return '<div class="gp-tabs" role="group" aria-label="Sections">' + GTABS.map(function (t) { return '<button type="button" data-gtab="' + t[0] + '" aria-pressed="' + (t[0] === cur) + '">' + t[1] + "</button>"; }).join("") + "</div>";
  }
  function gpSum(g) {
    var s = nbaScore(g), live = s && (s.status === "live" || s.status === "final");
    function tm(ab, sc) { return '<span class="gs-t">' + badge(ab, ab, "sm", tc(ab, ab)) + "<b>" + esc(ab) + "</b>" + (live ? "<em>" + sc + "</em>" : "") + "</span>"; }
    function n(l, v, cls) { return '<span class="gs-n' + (cls ? " " + cls : "") + '"><i>' + l + "</i><b>" + v + "</b></span>"; }
    var hot = g.spread_gap != null && Math.abs(g.spread_gap) >= 3;
    return '<div class="gp-sum"><div class="gs-l">' + tm(g.away_abbr, s && s.away) + '<span class="gs-at">@</span>' + tm(g.home_abbr, s && s.home) + '<small>' + esc(nbaStatus(g)) + "</small></div>" +
      '<div class="gs-r">' + n("Ours", esc(favTxt(g, g.our_spread))) + n("Vegas", esc(favTxt(g, g.mkt_spread))) + n("Gap", gapCell(g), hot ? "hot" : "") +
      n("Total", (g.our_total == null ? "—" : g.our_total.toFixed(1)) + ' <small>/ ' + (g.mkt_total == null ? "—" : g.mkt_total.toFixed(1)) + "</small>") + "</div></div>";
  }
  function nbaVerdict(g) {
    var H = g.home_abbr, A = g.away_abbr, sg = g.spread_gap, out = [];
    if (g.our_spread != null && g.mkt_spread != null) {
      var t = "Our line (market model) is " + favTxt(g, g.our_spread) + ", Vegas has " + favTxt(g, g.mkt_spread) + (g.sim_spread != null && g.sim_spread !== g.our_spread ? " and our simulator " + favTxt(g, g.sim_spread) : "") + ". ";
      if (sg != null && Math.abs(sg) >= 3) t += "That’s a big gap: Vegas leans " + Math.abs(sg).toFixed(1) + " points more to " + (sg > 0 ? H : A) + " than we do.";
      else if (sg != null && Math.abs(sg) >= 1.5) t += "Vegas leans a little more to " + (sg > 0 ? H : A) + " (" + Math.abs(sg).toFixed(1) + " pts).";
      else t += "We’re right in line with Vegas.";
      out.push(esc(t));
    }
    var C = ((g.why && (g.why.comps || g.why.parts)) || []).filter(function (c) { return c.v && Math.abs(c.v) >= 0.5; }).sort(function (a, b) { return Math.abs(b.v) - Math.abs(a.v); }).slice(0, 2);
    if (C.length) out.push("What drives the simulator: " + C.map(function (c) { return esc(String(c.label).replace(/\s*\(.*\)$/, "").toLowerCase()) + " (" + esc(c.v > 0 ? H : A) + " +" + Math.abs(c.v).toFixed(1) + ")"; }).join(" and ") + ".");
    var outs = []; [[A, g.away_out], [H, g.home_out]].forEach(function (x) { (x[1] || []).slice(0, 2).forEach(function (p) { var nm = typeof p === "string" ? p : p && (p.name || p.player); if (nm) outs.push(nbaShort(nm) + " (" + x[0] + ")"); }); });
    if (outs.length) out.push("Out tonight: " + esc(outs.join(", ")) + ".");
    var qs = []; [[A, g.away_players], [H, g.home_players]].forEach(function (x) { (x[1] || []).forEach(function (p) { if (p.q) qs.push(nbaShort(p.name) + " (" + x[0] + (p.val != null && Math.abs(p.val) >= 0.5 ? ", " + Math.abs(p.val).toFixed(1) + " pts" : "") + ")"); }); });
    if (qs.length) out.push("Questionable: " + esc(qs.join(", ")) + ".");
    var real = function (x) { return x && x.pick && !x.paper && x.stake !== 0 ? x.pick : null; };
    var bets = [real(g.angle), real(g.vk), real(g.mk), real(g.combo)].filter(Boolean);
    out.push(bets.length ? "Our bet" + (bets.length > 1 ? "s" : "") + ": <b>" + esc(bets.join(" · ")) + "</b>." : "No bet on this game; it’s here to analyze.");
    var chips = (nbaFlag(g) ? '<span class="vd-chip gap">Big gap</span>' : "") + sharpMini(A, H, A, H);
    return '<div class="panel gp-verdict"><h3>The verdict</h3><p>' + out.join(" ") + "</p>" + (chips ? '<div class="vd-chips">' + chips + "</div>" : "") +
      (nbaPreview(g) ? '<details class="gp-more"><summary>Game preview</summary>' + nbaPreview(g) + "</details>" : "") + "</div>";
  }
  function gpRail(g) {
    var bets = angleBar(g) + vkBar(g) + mkBar(g) + comboBar(g) + ivBar(g), sm = sharpMini(g.away_abbr, g.home_abbr, g.away_abbr, g.home_abbr);
    return '<aside class="gp-rail">' +
      '<div class="panel rl-bets"><h3>Our bets</h3>' + (bets || '<p class="note">No bet on this game.</p>') + "</div>" +
      '<div class="panel"><h3>Lines</h3>' + linesTable(g) + moreLines(g) + resultLine(g) + "</div>" +
      '<div class="panel rl-sharp"><h3>Betting splits</h3>' + (sm ? '<div class="vd-chips">' + sm + "</div>" : '<p class="note">No splits posted for this game yet.</p>') +
      '<button type="button" class="linkish" data-gtab="market">Full splits ›</button></div></aside>';
  }
  function injuryBox(g) {                 // who's out and who's questionable tonight, from the NBA's official injury report
    var d = state.data || {};
    function team(ab, outs, pl, lu) {
      var O = (outs || []).map(function (o) {
        var why = String(o.why || "").replace(/^(Out|Doubtful): /, ""), dbt = /^Doubtful/.test(o.why || "");
        return '<li><span class="otag">' + (dbt ? "Doubtful" : "Out") + "</span><b>" + esc(o.name) + "</b>" + (why ? " <small>" + esc(why) + "</small>" : "") + (o.val != null && o.val > 0 ? '<em>costs ' + esc(ab) + " " + o.val.toFixed(1) + " pts</em>" : "") + "</li>";
      });
      var Q = (pl || []).filter(function (p) { return p.q; }).map(function (p) {
        return '<li><span class="qtag">Questionable</span><b>' + esc(p.name) + "</b>" + (p.note ? " <small>" + esc(String(p.note).replace(/^Questionable: /, "")) + "</small>" : "") + (p.val != null && p.val > 0 ? "<em>worth " + p.val.toFixed(1) + " pts if he sits</em>" : "") + "</li>";
      });
      return '<div class="ij-t"><h4>' + esc(ab) + luChip(lu) + "</h4>" + (O.length + Q.length ? "<ul>" + O.concat(Q).join("") + "</ul>" : '<p class="note">Nobody on the report.</p>') + "</div>";
    }
    return '<div class="panel ij"><h3>Injury report <small>\u00b7 ' + esc(d.injury_report ? (d.injury_players === 0 ? "the NBA\u2019s " + d.injury_report.replace(/_/g, ":") + " ET report couldn\u2019t be read" : "NBA official, " + d.injury_report.replace(/_/g, ":") + " ET") : "the NBA\u2019s report isn\u2019t out yet") + "</small></h3>" +
      (d.injury_report && d.injury_players === 0 ? '<p class="mr-warn">\u26a0\ufe0f We downloaded the NBA\u2019s injury report but couldn\u2019t read any players from it. Players ruled out today may still be counted as playing; only those who missed their team\u2019s last 2+ games are out.</p>' : "") +
      '<div class="ij-g">' + team(g.away_abbr, g.away_out, g.away_players, g.away_lineup) + team(g.home_abbr, g.home_out, g.home_players, g.home_lineup) + "</div>" +
      '<p class="note">Out and Doubtful players are taken out of the lineup and our numbers. Questionable players are counted as playing, and their \u201cif he sits\u201d value shows how far our line would move. We re-check the report and the NBA\u2019s lineup feed every 10 minutes until tip, and re-run the numbers whenever anything changes.</p></div>';
  }
  // ---------- What everything is telling us (Dec 10 2026, owner's Phase 2): every angle on a game and the team it points to.
  // Built by the notebooks (angles.py), so the page, the pick cards and the graded log always agree. Context, not a pick.
  var AG_ORDER = ["number", "matchup", "out", "market", "spot", "form"];
  var AG_LABEL = { number: "Our number", matchup: "Matchup", out: "Who’s out", market: "Market", spot: "Rest & travel", form: "Recent form" };
  function agBadge(t) { return isNBA() ? badge(t, t, "sm") : badge(t, null, "sm"); }
  function agName(t) { return isNBA() ? t : (shortName(t) || t); }
  function agRecord() {
    var d = state.data || {}, r = isNBA() ? ((d.tracking || {}).summary || {}).report : d.angles_record;
    if (!r || !r.since) return "We grade every angle against the spread; the record shows here once games are in.";
    var bits = AG_ORDER.filter(function (k) { return r[k] && r[k].w + r[k].l > 0; }).map(function (k) { return AG_LABEL[k].toLowerCase() + " " + r[k].w + "–" + r[k].l; });
    var a2 = r.agree2 && r.agree2.w + r.agree2.l ? "; when 2+ agree and none disagree " + r.agree2.w + "–" + r.agree2.l : "";
    return "Against the spread since " + esc(nbaDay ? nbaDay(r.since) : r.since) + ": " + (bits.length ? esc(bits.join(" · ")) : "no graded games yet") + esc(a2) + ".";
  }
  function anglesHtml(r, A, H) {
    if (!r || !r.angles) return "";
    var G = r.angles, pts = r.points || {}, rows = AG_ORDER.filter(function (k) { return k in G; }).map(function (k) {
      var a = G[k];
      if (!a) return '<div class="ag-row na"><span class="ag-k">' + AG_LABEL[k] + '</span><span class="ag-lean even">n/a</span><span class="ag-t">' +
        (k === "out" ? "No injury feed for college basketball: check team news before betting." : "Not available.") + "</span></div>";
      var lean = a.lean ? '<span class="ag-lean' + (isNBA() ? " txt" : "") + '">' + (isNBA() ? "" : agBadge(a.lean) + " ") + esc(agName(a.lean)) + "</span>" : '<span class="ag-lean even">Even</span>';
      var extra = "";
      if (k === "out" && ((a.away || []).length || (a.home || []).length)) {
        var li = function (t, L) { return (L || []).map(function (p) { var why = String(p.why || "").replace(/^(Out|Doubtful): /, "");
          return "<li><b>" + esc(p.name) + "</b> <small>" + esc(t) + (p.val > 0 ? " · " + p.val.toFixed(1) + " pts" : "") + (why ? " · " + esc(why) : "") + "</small></li>"; }).join(""); };
        extra = '<ul class="ag-list">' + li(agName(A), a.away) + li(agName(H), a.home) + "</ul>";
      }
      return '<div class="ag-row' + (a.lean ? "" : " flat") + '"><span class="ag-k">' + AG_LABEL[k] + "</span>" + lean + '<span class="ag-t">' + esc(a.text || "") + extra + "</span></div>";
    }).join("");
    var pa = (pts[A] || []).length, ph = (pts[H] || []).length;
    var head = pa === ph ? (pa ? "The angles split evenly" : "Nothing stands out") : "Points to " + esc(agName(pa > ph ? A : H)) + " on " + Math.max(pa, ph) + " of " + (r.n || AG_ORDER.length);
    var ag = pa > ph ? (pts[A] || []) : (pts[H] || []), bad = pa > ph ? (pts[H] || []) : (pts[A] || []);
    var sub = pa === ph ? "" : '<p class="ag-sub">' + esc(ag.map(function (k) { return AG_LABEL[k]; }).join(", ")) + (bad.length ? "; " + esc(agName(pa > ph ? H : A)) + ": " + esc(bad.map(function (k) { return AG_LABEL[k]; }).join(", ")) : "") + "</p>";
    return '<div class="panel ag"><h3>What everything is telling us <small>· each angle and the team it points to</small></h3>' +
      '<p class="ag-head">' + head + "</p>" + sub + '<div class="ag-rows">' + rows + "</div>" +
      '<p class="note">Context, not a pick: the line already prices most of this, so none of it changes our bets. ' + agRecord() + "</p></div>";
  }
  function anglesLine(x) {                // on each pick card: how the game's angles line up with this bet
    var a = x && x.angles; if (!a || (!(a["with"] || []).length && !(a.against || []).length)) return "";
    var con = (a.against || []).map(function (k) { return AG_LABEL[k] || k; }), pro = (a["with"] || []).filter(function (k) { return k !== "number"; }).map(function (k) { return AG_LABEL[k] || k; });
    var chip = con.length >= 2 ? ["against", "⚠️ Angles against"] : con.length ? ["", "Angles mixed"] : ["sharp", "Angles with us"];
    var txt = (pro.length ? "With us: " + pro.join(", ") : "") + (pro.length && con.length ? " · " : "") + (con.length ? "Against: " + con.join(", ") : "");
    return '<div class="spl-pick ag-pick"><span class="spl-chip ' + chip[0] + '">' + chip[1] + "</span><small>" + esc(txt || "Nothing else points either way") + "</small></div>";
  }
  function gpTab(g) {
    var A = g.away_abbr, H = g.home_abbr, t = state.gtab || "edge", ids = idsReady(A, H, { away: A, home: H, eid: g.id }) === true;
    if (t === "mu") return edgesHtml(A, H, "mu");
    if (t === "lineups") return injuryBox(g) + nbaCourtPanel(g) + '<div class="panel"><h3>Who plays</h3><p class="note">' + VALUE_NOTE + '</p><div class="rot two-col">' + rotList(g.away_players, g.away_out, A, g.away_lineup) + rotList(g.home_players, g.home_out, H, g.home_lineup) + "</div></div>";
    if (t === "market") {
      var mk = mktSeries(g, "s"), moved = mk.length > 1 && Math.max.apply(null, mk.map(function (p) { return p.v; })) - Math.min.apply(null, mk.map(function (p) { return p.v; })) >= 0.5;
      return (splitsPanel(A, H, A, H) || '<div class="panel"><h3>Betting splits &amp; handle</h3><p class="note">No splits posted for this game yet. They post around 3 PM PT.</p></div>') +
        '<div class="panel"><h3>Line movement today</h3>' + (moved || state.mvk === "tot" ? moveChart(g) : '<p class="note">The spread hasn’t really moved today (' + esc(favTxt(g, g.mkt_spread)) + "). " + '<button type="button" class="linkish" data-mvk="tot">See the total</button></p>') +
        ((g.changes || []).length ? '<div class="eg-sub">What changed</div>' + changeChip(g, true) : "") + "</div>";
    }
    if (t === "history") return (ids ? formHtml(A, H) : "") + (ids ? h2hHtml(A, H, muGet("h2h|nba|" + A + "|" + H, function () { return h2hLoad(A, H); })) : h2hHtml(A, H, null));
    var ep = edgesHtml(A, H, "edge");
    return anglesHtml(g.report, A, H) + (/ep-/.test(ep) ? "" : '<div class="panel"><h3>The simulator\u2019s line, piece by piece</h3>' + whyBlock(g) + "</div>") + ep +
      '<div class="panel"><h3>10,000 simulated finishes</h3>' + simChart(g) + gapHint(g) + "</div>";
  }
  // Dec 10 2026 (owner): the NBA game page now reads like the college basketball one: the matchup in big type, the verdict,
  // then The call / Why / Background, full width, with the deeper sections folded into rows (the old tabs and side rail are gone)
  function nbaGv(g) {
    var A = g.away_abbr, H = g.home_abbr, real = function (x) { return x && x.pick && !x.paper && x.stake !== 0 ? x : null; };
    var bets = [real(g.angle), real(g.vk), real(g.mk), real(g.combo)].filter(Boolean), tone = bets.length ? "bet" : "pass", head, why = [];
    head = bets.length ? "Our bet" + (bets.length > 1 ? "s" : "") + ": " + bets.map(function (x) { return esc(x.pick); }).join(" · ") : "No bet on this game";
    if (bets.length) why.push(bets.map(function (x) { return (x.stars ? starsHtml(x.stars) + " " : "") + (x.stake || 0) + "u · " + esc(x.name || ""); }).join("<br>"));
    var sg = g.spread_gap;
    if (g.our_spread != null && g.mkt_spread != null) {
      if (sg == null || Math.abs(sg) < 1) why.push(bets.length ? "Our line is right in line with Vegas." : "We’re in line with Vegas, so there’s nothing to bet.");
      else why.push("Our line likes " + esc(sg > 0 ? A : H) + " by " + Math.abs(sg).toFixed(1) + " more than Vegas" + (bets.length ? "." : ", but none of our tested setups fired, so we pass."));
    }
    var outs = []; [[A, g.away_out], [H, g.home_out]].forEach(function (x) { (x[1] || []).slice(0, 3).forEach(function (p) { var nm = typeof p === "string" ? p : p && (p.name || p.player); if (nm) outs.push(nbaShort(nm) + " (" + x[0] + ")"); }); });
    if (outs.length) why.push("Out tonight: " + esc(outs.join(", ")) + ".");
    var qs = []; [[A, g.away_players], [H, g.home_players]].forEach(function (x) { (x[1] || []).forEach(function (p) { if (p.q) qs.push(nbaShort(p.name) + " (" + x[0] + (p.val != null && Math.abs(p.val) >= 0.5 ? ", " + Math.abs(p.val).toFixed(1) + " pts" : "") + ")"); }); });
    if (qs.length) why.push("Questionable: " + esc(qs.join(", ")) + ".");
    var s = nbaScore(g), when = "";
    if (s && (s.status === "live" || s.status === "final")) when = esc(nbaStatus(g)) + " · " + esc(A) + " " + s.away + ", " + esc(H) + " " + s.home;
    else { var k = Date.parse(g.tip), mins = k ? Math.round((k - Date.now()) / 60000) : null; when = mins != null && mins > 0 && mins < 12 * 60 ? "Tip in " + (mins >= 60 ? Math.floor(mins / 60) + "h " : "") + (mins % 60) + "m" : esc(nbaStatus(g)); }
    var line = g.mkt_spread == null ? "" : "Vegas " + esc(favTxt(g, g.mkt_spread));
    return '<section class="gx-verdict" data-tone="' + tone + '" aria-label="Verdict"><div class="gv-main"><b>' + head + "</b><span>" + why.join(" ") + '</span></div><div class="gv-side">' +
      (when ? "<span>" + when + "</span>" : "") + (line ? "<span>" + line + "</span>" : "") + "</div></section>";
  }
  function nbaOurNumber(g) {
    var A = g.away_abbr, H = g.home_abbr, pH = g.our_home_win;
    function cell(l, v, sub) { return '<div class="on-c"><i>' + l + "</i><b>" + v + "</b>" + (sub ? "<small>" + sub + "</small>" : "") + "</div>"; }
    var bets = angleBar(g) + vkBar(g) + mkBar(g) + comboBar(g) + ivBar(g);
    return '<div class="panel mu-our"><h3>Our number</h3><div class="on-g">' +
      cell(g.mm_spread != null ? "Our line \u00b7 11 AM" : "Our line", esc(favTxt(g, g.our_spread)), "Vegas " + esc(favTxt(g, g.mkt_spread)) + (g.sim_spread != null && g.sim_spread !== g.our_spread ? " · simulator " + esc(favTxt(g, g.sim_spread)) : "")) +
      cell("Our total", g.our_total == null ? "—" : g.our_total.toFixed(1), "Vegas " + (g.mkt_total == null ? "—" : g.mkt_total.toFixed(1))) +
      cell("Win chance", pH == null ? "—" : esc(pH >= .5 ? H : A) + " " + Math.round(100 * Math.max(pH, 1 - pH)) + "%", pH == null ? "" : "fair moneyline " + esc(pH >= .5 ? H : A) + " " + fairML(Math.max(pH, 1 - pH))) + "</div>" +
      sinceMorning(g) + (bets ? '<div class="nb-bets">' + bets + "</div>" : '<p class="note">No pick on this game.</p>') + resultLine(g) + "</div>";
  }
  // Dec 23 2026 (owner): our line is the morning market model, set from the 11 AM line before lineup news. When Vegas has
  // moved since then, say how far and what news came in after 11 AM (the game's lineup changes, with their times).
  function sinceMorning(g) {
    if (g.mm_spread == null || g.morn_spread == null || g.mkt_spread == null) return "";
    var d = g.mkt_spread - g.morn_spread; if (Math.abs(d) < 1) return "";
    var to = d < 0 ? g.home_abbr : g.away_abbr, day = null;
    try { day = new Date(g.tip).toLocaleDateString("en-US", { timeZone: "America/New_York" }); } catch (e) { day = null; }
    var news = (g.changes || []).filter(function (c) {
      if (!c || !c.ts) return false;
      var t = new Date(c.ts), et = t.toLocaleString("en-US", { timeZone: "America/New_York", hour12: false, hour: "2-digit" });
      return (!day || t.toLocaleDateString("en-US", { timeZone: "America/New_York" }) === day) && +et >= 11;
    }).slice(0, 3).map(function (c) { return (c.t ? c.t + ": " : "") + c.text; });
    return '<div class="since-am"><b>Since 11 AM</b> Vegas moved ' + Math.abs(d).toFixed(1) + " toward " + esc(to) + " (" + esc(favTxt(g, g.morn_spread)) + " \u2192 " + esc(favTxt(g, g.mkt_spread)) + ")" +
      (news.length ? ". News since then: " + esc(news.join("; ")) : "") + ". Our line was set at 11 AM, before that news; the simulator already includes tonight\u2019s lineups.</div>";
  }
  function nbaSumSim(g) { var d = g.dist, pH = g.our_home_win; return (pH != null ? esc(pH >= .5 ? g.home_abbr : g.away_abbr) + " wins " + Math.round(100 * Math.max(pH, 1 - pH)) + "% of sims" : "10,000 simulated games") + (d && d.close != null ? " · " + Math.round(d.close * 100) + "% decided by 5 or less" : ""); }
  function nbaSumOut(g) { var n = []; [[g.away_abbr, g.away_out, g.away_players], [g.home_abbr, g.home_out, g.home_players]].forEach(function (x) { var o = (x[1] || []).length, q = (x[2] || []).filter(function (p) { return p.q; }).length; if (o || q) n.push(x[0] + " " + (o ? o + " out" : "") + (o && q ? ", " : "") + (q ? q + " questionable" : "")); }); return n.length ? esc(n.join(" · ")) : "Nobody on the injury report"; }
  function nbaSumMove(g) { var mk = mktSeries(g, "s"); if (mk.length < 2) return "Our lines next to the market"; var d = mk[mk.length - 1].v - mk[0].v; return Math.abs(d) < 0.5 ? "The spread hasn’t really moved today" : "The spread moved " + Math.abs(d).toFixed(1) + " today"; }
  // Dec 10 2026 (owner): "whose been playing better basketball recently coming into this matchup", in one place at the top of Why.
  // Built from what the morning run already publishes (each team's last 3 / last 10 / season, against the spread, our rating by day). Display only.
  function nbaTeamsBy() { var T = {}; ((state.data || {}).teams || []).forEach(function (t) { T[t.abbr] = t; }); return T; }
  function nbaFormPanel(g) {
    var D = state.data || {}, T = nbaTeamsBy(), A = g.away_abbr, H = g.home_abbr, ta = T[A], th = T[H];
    if (!ta || !th) return "";
    var fa = ta.form || {}, fh = th.form || {};
    function m(f, k) { var x = f[k]; return x && x.n ? x : null; }
    function hist(ab) {
      var L = (D.team_hist || {})[ab] || []; if (!L.length) return null;
      var now = L[L.length - 1], t0 = Date.parse(now[0]) - 14 * 864e5, then = L[0];
      L.forEach(function (x) { if (Date.parse(x[0]) <= t0) then = x; });
      return { now: now[1], rk: now[2], then: then[1], rk0: then[2], L: L };
    }
    var ha = hist(A), hh = hist(H);
    function rec(x) { return x ? x.w + "–" + x.l : "—"; }
    function mg(x) { return x && x.margin != null ? signed(x.margin, 1) + " a game" : ""; }
    function bm(x, y, gap) { if (x == null || y == null) return null; return x - y >= gap ? A : y - x >= gap ? H : null; }
    function row(lbl, va, vh, better, tip) {
      return '<tr><th scope="row">' + lbl + (tip ? "<small>" + tip + "</small>" : "") + "</th><td" + (better === A ? ' class="pf-up"' : "") + ">" + va + "</td><td" + (better === H ? ' class="pf-up"' : "") + ">" + vh + "</td></tr>";
    }
    var a10 = m(fa, "l10"), h10 = m(fh, "l10"), a3 = m(fa, "l3"), h3 = m(fh, "l3"), aS = m(fa, "season"), hS = m(fh, "season");
    var d10 = a10 && h10 ? h10.margin - a10.margin : null, lead, why = [];
    // the same rule as the "Recent form" angle: last-10 average margin, 4+ points a game apart
    if (d10 == null) lead = "Not enough games yet";
    else if (Math.abs(d10) >= 4) lead = esc(d10 > 0 ? H : A) + " has been playing better";
    else lead = "About even coming in";
    if (a10 && h10) why.push("Last 10 games: " + esc(A) + " " + rec(a10) + ", " + signed(a10.margin, 1) + " a game; " + esc(H) + " " + rec(h10) + ", " + signed(h10.margin, 1) + " a game.");
    if (a10 && h10 && a10.vs_line != null && h10.vs_line != null && Math.abs(h10.vs_line - a10.vs_line) >= 4) {
      var bx = h10.vs_line > a10.vs_line ? H : A, bv = bx === H ? h10.vs_line : a10.vs_line;
      why.push(esc(bx) + " has been beating expectations: " + signed(bv, 1) + " a game against Vegas’ spread over the last 10.");
    }
    if (a3 && h3) {
      var d3 = h3.margin - a3.margin;
      if (Math.abs(d3) >= 4 && (d10 == null || Math.abs(d10) < 4 || (d3 > 0) !== (d10 > 0))) why.push(esc(d3 > 0 ? H : A) + " has been better over the last 3, but 3 games is a small sample.");
    }
    if (ha && hh) [[A, ha.now - ha.then], [H, hh.now - hh.then]].forEach(function (x) { if (Math.abs(x[1]) >= 2) why.push("Our rating of " + esc(x[0]) + " is " + (x[1] > 0 ? "up " : "down ") + Math.abs(x[1]).toFixed(1) + " in two weeks."); });
    function ats(x) { return x && x.ncov ? x.cov + "–" + (x.ncov - x.cov) + "<small>" + (x.vs_line != null ? signed(x.vs_line, 1) + " vs the line" : "") + "</small>" : "—"; }
    var trs =
      row("Last 10 games", rec(a10) + "<small>" + mg(a10) + "</small>", rec(h10) + "<small>" + mg(h10) + "</small>", bm(a10 && a10.margin, h10 && h10.margin, 2)) +
      row("Last 3 games", rec(a3) + "<small>" + mg(a3) + "</small>", rec(h3) + "<small>" + mg(h3) + "</small>", bm(a3 && a3.margin, h3 && h3.margin, 4)) +
      row("Season", rec(aS) + "<small>" + mg(aS) + "</small>", rec(hS) + "<small>" + mg(hS) + "</small>", bm(aS && aS.margin, hS && hS.margin, 2)) +
      row("Players getting minutes, last 10", ta.recent == null ? "—" : signed(ta.recent, 1), th.recent == null ? "—" : signed(th.recent, 1), bm(ta.recent, th.recent, 2), "how good the players actually on the floor have been, from our player ratings") +
      (ha && hh ? row("Our rating, 2 weeks ago → now", signed(ha.then, 1) + " → " + signed(ha.now, 1) + "<small>#" + ha.rk0 + " → #" + ha.rk + "</small>", signed(hh.then, 1) + " → " + signed(hh.now, 1) + "<small>#" + hh.rk0 + " → #" + hh.rk + "</small>", bm(ha.now - ha.then, hh.now - hh.then, 1.5), "which way each team is heading") : "") +
      row("Against the spread, last 10", ats(a10), ats(h10), bm(a10 && a10.vs_line, h10 && h10.vs_line, 2), "covers, and points a game better or worse than Vegas expected");
    var chart = "";
    if (ha && hh && ha.L.length > 2 && hh.L.length > 2) {
      var end = Date.parse(ha.L[ha.L.length - 1][0]), cut = end - 30 * 864e5;
      var LA = ha.L.filter(function (x) { return Date.parse(x[0]) >= cut; }), LH = hh.L.filter(function (x) { return Date.parse(x[0]) >= cut; });
      var all = LA.concat(LH).map(function (x) { return x[1]; }), lo = Math.floor(Math.min.apply(null, all) - 1), hi = Math.ceil(Math.max.apply(null, all) + 1);
      var W = 640, Hh = 160, l = 34, r = 52, tp = 10, bt = 24, t0 = Math.min(Date.parse(LA[0][0]), Date.parse(LH[0][0]));
      var X = function (d) { return l + (W - l - r) * (end > t0 ? (Date.parse(d) - t0) / (end - t0) : 1); }, Y = function (v) { return tp + (Hh - tp - bt) * (hi - v) / (hi - lo || 1); };
      var line = function (L, cls, ab) { var last = L[L.length - 1]; return '<path class="' + cls + '" d="' + L.map(function (x, i) { return (i ? "L" : "M") + X(x[0]).toFixed(1) + " " + Y(x[1]).toFixed(1); }).join("") + '"/><text class="' + cls + '-t" x="' + (X(last[0]) + 6).toFixed(1) + '" y="' + (Y(last[1]) + 4).toFixed(1) + '">' + esc(ab) + "</text>"; };
      var z = lo < 0 && hi > 0 ? '<line class="pf-zero" x1="' + l + '" x2="' + (W - r) + '" y1="' + Y(0).toFixed(1) + '" y2="' + Y(0).toFixed(1) + '"/>' : "";
      chart = '<div class="eg-sub">Our rating of each team, last 30 days</div><svg class="pf-chart" viewBox="0 0 ' + W + " " + Hh + '" role="img" aria-label="Our rating of ' + esc(A) + " and " + esc(H) + ' over the last 30 days">' + z +
        '<text x="' + (l - 6) + '" y="' + (Y(hi) + 4).toFixed(1) + '" text-anchor="end">' + signed(hi, 0) + '</text><text x="' + (l - 6) + '" y="' + (Y(lo) + 4).toFixed(1) + '" text-anchor="end">' + signed(lo, 0) + "</text>" +
        '<text x="' + l + '" y="' + (Hh - 6) + '">' + esc(nbaDay(new Date(t0).toISOString().slice(0, 10))) + '</text><text x="' + (W - r) + '" y="' + (Hh - 6) + '" text-anchor="end">' + esc(nbaDay(ha.L[ha.L.length - 1][0])) + "</text>" +
        line(LA, "pf-a", A) + line(LH, "pf-h", H) + "</svg>";
    }
    return '<div class="panel pf"><div class="pf-lead"><b>' + lead + "</b><span>" + why.join(" ") + "</span></div>" +
      '<div class="scroll" tabindex="0" role="region" aria-label="Table, scrolls sideways"><table class="pf-tbl"><thead><tr><th></th><th>' + esc(A) + "</th><th>" + esc(H) + "</th></tr></thead><tbody>" + trs + "</tbody></table></div>" + chart +
      '<p class="note">Green marks the team that’s clearly better on that line. Vegas sees all of this too, so recent form is already in the line: on this season’s picks it didn’t pick winners by itself. Use it to understand the game, not as the reason to bet.</p></div>';
  }
  function nbaSumForm(g) {
    var T = nbaTeamsBy(), a = T[g.away_abbr], h = T[g.home_abbr], fa = a && a.form && a.form.l10, fh = h && h.form && h.form.l10;
    if (!fa || !fh) return "Last 10 games, last 3, and which way each team is heading";
    return esc(g.away_abbr) + " " + fa.w + "–" + fa.l + " (" + signed(fa.margin, 1) + ") · " + esc(g.home_abbr) + " " + fh.w + "–" + fh.l + " (" + signed(fh.margin, 1) + ") over the last 10";
  }
  function renderNbaGame(el, g) {
    if (lastGame !== g.id) state.gxOpen = null;
    var A = g.away_abbr, H = g.home_abbr, ids = idsReady(A, H, { away: A, home: H, eid: g.id }) === true;
    var mk = mktSeries(g, "s"), moved = mk.length > 1 && Math.max.apply(null, mk.map(function (p) { return p.v; })) - Math.min.apply(null, mk.map(function (p) { return p.v; })) >= 0.5;
    var ep = edgesHtml(A, H, "edge"), mu = edgesHtml(A, H, "mu"), wantH2h = !!(state.gxOpen && state.gxOpen.h2h);
    var team = function (ab, full) { return badge(ab, ab, "", tc(ab, ab)) + "<b>" + esc(full || ab) + "</b>"; };
    el.innerHTML = '<a class="back mu-back" href="#nba">‹ All games</a>' +
      '<div class="gp-head mu-head"><h1 class="mu-vs">' + team(A, g.away) + '<span class="at">@</span>' + team(H, g.home) + '</h1><div class="mkt">' + esc(nbaStatus(g)) + "</div></div>" +
      '<div class="gx-page">' + nbaGv(g) + gxNav() +
        gxTier("t-call", "The call") + nbaOurNumber(g) + anglesHtml(g.report, A, H) +
        (splitsPanel(A, H, A, H) || '<div class="panel"><h3>Betting splits &amp; handle</h3><p class="note">No splits posted for this game yet. They post around 3 PM PT.</p></div>') +
        gxTier("t-why", "Why") +
        gxFold("pform", "Who’s playing better", nbaSumForm(g), nbaFormPanel(g) + (ids ? formHtml(A, H) : ""), true) +
        gxFold("edge", "Who has the edge", "How the two teams compare, and the numbers behind our line", ep, true) +
        gxFold("sim", "Our simulator", nbaSumSim(g), '<div class="panel"><h3>The simulator’s line, piece by piece</h3>' + whyBlock(g) + "</div>" + '<div class="panel"><h3>10,000 simulated finishes</h3>' + simChart(g) + gapHint(g) + "</div>") +
        gxFold("mu", "Matchups", "One team’s strength vs the other’s weakness", mu) +
        gxFold("lineups", "Injuries & lineups", nbaSumOut(g), injuryBox(g) + nbaCourtPanel(g) + '<div class="panel"><h3>Who plays</h3><p class="note">' + VALUE_NOTE + '</p><div class="rot two-col">' + rotList(g.away_players, g.away_out, A, g.away_lineup) + rotList(g.home_players, g.home_out, H, g.home_lineup) + "</div></div>") +
        gxTier("t-bg", "Background") +
        gxFold("market", "Lines & movement", nbaSumMove(g), '<div class="panel"><h3>Lines</h3>' + linesTable(g) + moreLines(g) + "</div>" +
          '<div class="panel"><h3>Line movement today</h3>' + (moved || state.mvk === "tot" ? moveChart(g) : '<p class="note">The spread hasn’t really moved today (' + esc(favTxt(g, g.mkt_spread)) + "). " + '<button type="button" class="linkish" data-mvk="tot">See the total</button></p>') +
          ((g.changes || []).length ? '<div class="eg-sub">What changed</div>' + changeChip(g, true) : "") + "</div>") +
        (nbaPreview(g) ? gxFold("preview", "Game preview", "The story lines going in", '<div class="panel">' + nbaPreview(g) + "</div>") : "") +
        gxFold("h2h", "Head to head", "Past meetings", ids && wantH2h ? h2hHtml(A, H, muGet("h2h|nba|" + A + "|" + H, function () { return h2hLoad(A, H); })) : '<div class="panel"><p class="note">Loading…</p></div>') +
      "</div>";
    bindCommon(el);
    el.querySelectorAll("[data-mvk]").forEach(function (b) { b.addEventListener("click", function () { state.mvk = b.getAttribute("data-mvk"); render(); }); });
    el.querySelectorAll("[data-jump]").forEach(function (b) { b.addEventListener("click", function () { var t = document.getElementById(b.getAttribute("data-jump")); if (t) t.scrollIntoView({ behavior: "smooth", block: "start" }); }); });
    gxHowTo(el);
    el.querySelectorAll("details.gx-fold").forEach(function (d) { d.addEventListener("toggle", function () { var k = d.getAttribute("data-fold"), was = !!(state.gxOpen && state.gxOpen[k]); state.gxOpen = state.gxOpen || {}; state.gxOpen[k] = d.open; if (k === "h2h" && d.open && !was) render(); }); });
    var bar = document.querySelector(".bar"); if (bar) document.documentElement.style.setProperty("--barH", bar.offsetHeight + "px");
    if (lastGame !== g.id) { lastGame = g.id; window.scrollTo(0, 0); }
  }
  var NBA_TSORT = [["net", "Now"], ["off", "Offense"], ["def", "Defense"], ["healthy", "Healthy"], ["missing_pts", "Missing"]];
  function nbaShort(n) { var p = String(n || "").split(" ").filter(function (x) { return !/^(jr\.?|sr\.?|ii|iii|iv)$/i.test(x); }); return p.length > 1 ? p[p.length - 1] : String(n || ""); }
  function nbaNick(full) { full = String(full || ""); return /Trail Blazers$/.test(full) ? "Trail Blazers" : full.split(" ").pop(); }
  function shortList(s) { var a = String(s || "").split(/\s*,\s*/).filter(Boolean); return a.length > 2 ? a.slice(0, 2).join(", ") + " +" + (a.length - 2) : a.join(", "); }
  function teamRoster(t) {
    var P = t.players || [], h = Math.ceil(P.length / 2);
    function col(arr) {
      return '<div><div class="pl hd"><span>Player</span><span class="ra">Now</span><span class="ra">Usual</span><span class="ra">Value</span></div>' + arr.map(function (p) {
        return '<div class="pl' + (p.out ? " out" : "") + '" title="Offense ' + signed(p.o, 1) + ", defense " + signed(p.d, 1) + ' per 100 possessions"><span><span class="nm">' + esc(p.name) + '</span></span><span class="ra">' + (p.out ? "out" : p.min) + '</span><span class="ra">' + p.usual + '</span><span class="ra v' + (p.val > 0 ? " pos" : "") + (p.val >= 3 ? " hi" : "") + '">' + signed(p.val, 1) + "</span></div>";
      }).join("") + "</div>";
    }
    return '<p class="note" style="margin:0 0 8px">Value = how far the line moves when he sits: how much better he is than the teammates who take his minutes, over his usual minutes (checked against the full simulator). Now = minutes tonight (or lately), Usual = when he plays. Struck through = out right now.</p><div class="roster">' + col(P.slice(0, h)) + col(P.slice(h)) + "</div>";
  }
  function renderNbaTeams(el) {
    var d = state.data, T = d.teams || [];
    if (!T.length) { el.innerHTML = '<div class="empty"><h2>No rankings yet</h2><p>Rankings post with the daily board.</p></div>'; return; }
    var playing = {}; (d.games || []).forEach(function (g) { playing[g.home_abbr] = 1; playing[g.away_abbr] = 1; });
    var key = NBA_TSORT.some(function (o) { return o[0] === state.tsort; }) ? state.tsort : "net";
    var q = state.tq.trim().toLowerCase();
    var list = T.filter(function (t) { return (!q || (t.team + " " + t.abbr).toLowerCase().indexOf(q) >= 0) && (!state.tplays || playing[t.abbr]); });
    list.sort(function (a, b) { return key === "missing_pts" ? (a.missing_pts || 0) - (b.missing_pts || 0) : (b[key] || 0) - (a[key] || 0); });
    var movers = T.filter(function (t) { return t.move; }).sort(function (a, b) { return b.move - a.move; });
    var hurt = T.filter(function (t) { return t.missing_pts != null && t.missing_pts < -0.4; }).sort(function (a, b) { return a.missing_pts - b.missing_pts; });
    function mini(title, arr, fmt, cls) { return arr.length ? '<div class="ins"><i>' + title + "</i>" + arr.slice(0, 3).map(function (t) { return '<div>' + badge(t.abbr, t.abbr, "sm", tc(t.abbr, t.team)) + "<b>" + esc(t.team) + '</b><span class="tnum ' + cls + '">' + fmt(t) + "</span></div>"; }).join("") + "</div>" : ""; }
    var maxNet = Math.max.apply(null, T.map(function (t) { return Math.abs(t.net || 0); })) || 1;
    el.innerHTML = '<div class="cards"><div class="panel"><h3>NBA power rankings</h3><p class="note">Points better than an average NBA team per game on a neutral court, built from the players: each player’s rating × his projected minutes. <b>Now</b> counts who’s available (today’s injury report); <b>Healthy</b> is the same team with everyone back; <b>Missing</b> is what absences cost them right now. Tap a team to see every player’s value.</p>' +
      '<div class="insights">' + mini("Biggest risers", movers, function (t) { return "▲" + t.move; }, "up") + mini("Biggest fallers", movers.slice().reverse().filter(function (t) { return t.move < 0; }), function (t) { return "▼" + Math.abs(t.move); }, "down") +
      mini("Hurt most by injuries", hurt, function (t) { return MIN + Math.abs(t.missing_pts).toFixed(1); }, "down") + "</div></div>" +
      '<div class="panel"><div class="filters" style="margin-bottom:10px">' + segHtml("tsort", NBA_TSORT, key, "Sort") +
      '<button type="button" class="chip" id="tplays" aria-pressed="' + !!state.tplays + '">Playing today</button>' +
      '<input class="search" id="tq" type="search" placeholder="Search team" value="' + esc(state.tq) + '" aria-label="Search team"></div>' +
      '<div class="scroll" tabindex="0" role="region" aria-label="Table, scrolls sideways"><table class="tt"><thead><tr><th class="ra">#</th><th></th><th>Team</th><th>Now</th><th class="ra">Off</th><th class="ra">Def</th><th class="ra">Healthy</th><th class="ra">Missing</th><th>Out</th><th class="ra">Pace</th><th>Most valuable</th></tr></thead><tbody>' +
      list.map(function (t) {
        var w = Math.min(50, Math.abs(t.net) / maxNet * 50);
        var cls = (playing[t.abbr] ? "onslate " : "") + (state.topen === t.abbr ? "tr-open" : "");
        return "<tr" + (cls ? ' class="' + cls.trim() + '"' : "") + '><td class="ra rkc">' + t.rank + "</td>" +
          '<td class="mv">' + (!t.move ? '<span class="flat">–</span>' : t.move > 0 ? '<span class="up">▲' + t.move + "</span>" : '<span class="down">▼' + Math.abs(t.move) + "</span>") + "</td>" +
          '<td><button type="button" class="tbtn" data-team="' + esc(t.abbr) + '" aria-expanded="' + (state.topen === t.abbr) + '"><div class="tcell">' + badge(t.abbr, t.abbr, "sm", tc(t.abbr, t.team)) + '<div><b title="' + esc(t.team) + '">' + esc(nbaNick(t.team)) + "</b><small>" + esc(t.record || "") + (playing[t.abbr] ? ' · <span class="acc">plays today</span>' : "") + ((t.players || []).length ? " · <i>" + (state.topen === t.abbr ? "hide players ▴" : "players ▾") + "</i>" : "") + "</small></div></div></button></td>" +
          '<td><div class="netbar"><span class="' + (t.net >= 0 ? "pos" : "neg") + '" style="' + (t.net >= 0 ? "left:50%" : "right:50%") + ";width:" + w + '%"></span><b class="tnum">' + signed(t.net, 1) + "</b></div></td>" +
          '<td class="ra">' + signed(t.off, 1) + '</td><td class="ra">' + signed(t.def, 1) + '</td><td class="ra">' + signed(t.healthy, 1) + "</td>" +
          '<td class="ra ' + (t.missing_pts <= -1 ? "down" : "") + '">' + (t.missing_pts ? signed(t.missing_pts, 1) : "–") + "</td>" +
          '<td title="' + esc(t.out || "") + '">' + esc(shortList(t.out)) + '</td><td class="ra">' + (t.pace == null ? "" : t.pace.toFixed(1)) + '</td><td class="nw">' + esc(t.best || "") + "</td></tr>" +
          (state.topen === t.abbr && (t.players || []).length ? '<tr class="det"><td colspan="11">' + teamRoster(t) + "</td></tr>" : "");
      }).join("") + "</tbody></table></div>" + (list.length ? "" : '<p class="note">No teams match.</p>') + "</div></div>";
    el.querySelectorAll("[data-seg]").forEach(function (b) { b.addEventListener("click", function () { state[b.getAttribute("data-seg")] = b.getAttribute("data-val"); render(); }); });
    document.getElementById("tplays").addEventListener("click", function () { state.tplays = !state.tplays; render(); });
    el.querySelectorAll(".tbtn").forEach(function (b) { b.addEventListener("click", function () { var a = b.getAttribute("data-team"); state.topen = state.topen === a ? null : a; render(); }); });
    var tq = document.getElementById("tq");
    tq.addEventListener("input", function () { state.tq = tq.value; var pos = tq.selectionStart; render(); var n = document.getElementById("tq"); n.focus(); try { n.setSelectionRange(pos, pos); } catch (e) {} });
  }
  function renderNbaTracking(el) {
    var t = (state.data.tracking || {}), s = t.summary || {}, rec = t.recent || [];
    function row(lbl, ours, mkt, n, lowerBetter) {
      var better = ours != null && mkt != null && (lowerBetter ? ours < mkt : ours > mkt);
      return '<div class="lrow"><div>' + lbl + "<small>" + (n ? n + " games" : "") + '</small></div><div class="tnum ' + (ours == null ? "" : better ? "up" : "down") + '"><b>' + (ours == null ? "—" : ours) + '</b> ours</div><div class="tnum">' + (mkt == null ? "—" : mkt) + " market</div></div>";
    }
    function sig(lbl, x) { return x ? '<div class="lrow"><div>' + lbl + '</div><div class="tnum">' + rec2(x) + '</div><div class="tnum ' + (x.units > 0 ? "up" : x.units < 0 ? "down" : "") + '">' + signed(x.units || 0) + "u</div></div>" : ""; }
    function rec2(x) { return x.w + "–" + x.l; }
    el.innerHTML = '<div class="cards' + ((t.picks || []).length ? " two-up" : "") + '"><div class="panel"><h3>How our numbers are doing</h3><p class="note">Every game keeps its last pregame numbers and is graded from the final score. Average miss = how far the line was from the final margin or total (lower is better). The market is very hard to beat; this is how we’ll know if the simulator ever does.</p>' +
      (s.games ? row("Spread: average miss", s.spread_ours, s.spread_mkt, s.n_spread, true) + row("Total: average miss", s.total_ours, s.total_mkt, s.n_total, true) +
        row("Picked the winner", s.picked_winner == null ? null : pct(s.picked_winner), s.mkt_picked_winner == null ? null : pct(s.mkt_picked_winner), s.games, false) +
        sig("\u2605 Tired Traveler: home team vs an away team on a back-to-back that crossed a time zone (0.5u at \u2212110; graded at 1u before Nov 6)", s.tired) +
        (s.tired && s.tired.clv && s.tired.clv.n ? '<div class="lrow"><div>Tired Traveler vs the closing line<small>' + s.tired.clv.n + ' picks · last line before tip</small></div><div class="tnum">' + s.tired.clv.beat + " of " + s.tired.clv.n + ' better</div><div class="tnum ' + (s.tired.clv.avg > 0 ? "up" : s.tired.clv.avg < 0 ? "down" : "") + '">' + clvTxt(s.tired.clv.avg) + " pts</div></div>" : "") +
        sig("\u25ce Combo watch: the combined model\u2019s most confident 5% of games (0.5u bet from Nov 9; 1u on paper before)", s.combo) +
        (s.combo && s.combo.clv && s.combo.clv.n ? '<div class="lrow"><div>Combo watch vs the closing line<small>' + s.combo.clv.n + ' picks · last line before tip</small></div><div class="tnum">' + s.combo.clv.beat + " of " + s.combo.clv.n + ' better</div><div class="tnum ' + (s.combo.clv.avg > 0 ? "up" : s.combo.clv.avg < 0 ? "down" : "") + '">' + clvTxt(s.combo.clv.avg) + " pts</div></div>" : "") +
        sig("\u2605\u2605\u2605\u2605 Back the Sim: our simulator 2+ off the line; its side a home underdog, a 6+ point underdog, or a line under 3; bet the simulator\u2019s side (0.5u at \u2212110, from Dec 21)", s.bs) +
        sig("\u2605\u2605 Hot vs Cold: last 3 games +12 a game vs \u221212 a game; bet the hot team (0.5u at \u2212110, from Dec 21)", s.hc) +
        sig("\u2605\u2605\u2605 Rest Edge: the home team has 2+ more days off than the visitor (0.5u at \u2212110, from Dec 21)", s.re) +
        sig("Fade the Sim: the simulator 2+ one way, the morning market model 0.5+ the other; bet against the simulator (0.5u Nov 9\u2013Dec 20; paper from Dec 21)", s.fs) +
        sig("\u25c6 Model Knows: we and Vegas pick different winners, ours by 2+; our team\u2019s moneyline before tip (a bet Nov 9\u201312; paper before and from Nov 13: its backtest knew final lineups)", s.mk) +
        sig("\u2605 Line Held: our number 3+ off, 60%+ of DraftKings tickets on the other side, the line didn\u2019t move toward them (paper from Nov 13, tracked not bet; a 0.5u live test Nov 11\u201312; backtest 20\u201315)", s.lh) +
        sig("\u2605 Follow the Move: 60%+ of DraftKings tickets on a side and the line moved 1+ toward it (paper from Nov 13, tracked not bet; a 0.5u live test Nov 11\u201312; backtest 115\u201387)", s.fm) +
        sig("\u2605 Reverse Line Move: 65%+ of DraftKings tickets on a side, yet the line moved 0.5+ against them: bet the other side (paper from Nov 13, tracked not bet; a 0.5u live test Nov 11\u201312; backtest 159\u2013126)", s.rm) +
        sig("\u2605 Falling Total Over: 75%+ of DraftKings tickets on the over, total dropped or held since the opener: the over (paper from Nov 13, tracked not bet; a 0.5u live test Nov 11\u201312; backtest 270\u2013218)", s.ft) +
        sig("\u26a0 Vegas Knows: we have it within 4, Vegas has the favorite 3+ pts bigger; the favorite\u2019s moneyline, 1u at its price (1u bet from Nov 9, paper before; backtest: won 62%, lost ~11% per bet)" + (s.vk && s.vk.won_outright != null ? "<small>favorite won outright " + s.vk.won_outright + " of " + (s.vk.w + s.vk.l + (s.vk.p || 0)) + "</small>" : ""), s.vk) +
        sig("Tracked at 0 units: our win % 5+ pts above the market (moneyline)", s.ml_edge) + sig("Tracked at 0 units: underdog moneyline 3+ pts cheaper than its spread", s.cheap_dog)
        : '<p class="note">Nothing graded yet. The first games grade the morning after they’re played.</p>') + "</div>" +
      ((t.picks || []).length ? '<div class="panel"><h3>Tracked picks</h3><p class="note">The line when we flagged it, where it closed, and the result. “vs close” = points our number beat the close by (+ is good): the earliest sign an edge is real.</p><div class="scroll" tabindex="0" role="region" aria-label="Table, scrolls sideways"><table><thead><tr><th>Date</th><th>Game</th><th>Bet</th><th class="ra">Closed</th><th class="ra">vs close</th><th>Result</th><th class="ra">Units</th></tr></thead><tbody>' +
        t.picks.map(function (p) {
          return "<tr><td>" + esc(nbaDay(p.date)) + "</td><td>" + esc(p.game) + "</td><td><b>" + esc(pretty(p.pick)) + "</b>" + (p.angle ? '<span class="pk-ang">' + esc(p.angle === "Tired Traveler" ? "\u2605 " + p.angle : (p.angle === "Vegas Knows" ? "\u26a0 " : p.angle === "Model Knows" ? "\u25c6 " : (p.angle === "Fade the Sim" || p.angle === "Line Held" || p.angle === "Follow the Move" || p.angle === "Falling Total Over" || p.angle === "Reverse Line Move" || p.angle === "Back the Sim" || p.angle === "Hot vs Cold" || p.angle === "Rest Edge") ? "\u2605 " : "\u25ce ") + p.angle + (p.paper ? " \u00b7 paper" : "")) + "</span>" : "") + '</td><td class="ra">' + (p.close == null ? "" : lineTxt(p.close)) + '</td><td class="ra ' + (p.clv > 0 ? "up" : p.clv < 0 ? "down" : "") + '">' + (p.clv == null ? "" : clvTxt(p.clv)) + "</td><td>" +
            (p.result ? '<span class="pill ' + esc(p.result) + '">' + (p.result === "W" ? "Won" : p.result === "L" ? "Lost" : "Push") + "</span>" : '<span class="pill">Open</span>') + '</td><td class="ra ' + (p.units > 0 ? "up" : p.units < 0 ? "down" : "") + '">' + (p.units == null ? "" : signed(p.units)) + "</td></tr>";
        }).join("") + "</tbody></table></div></div>" : "") +
      (rec.length ? '<div class="panel span2"><h3>Recent games</h3><div class="scroll" tabindex="0" role="region" aria-label="Table, scrolls sideways"><table><thead><tr><th>Date</th><th>Game</th><th class="ra">Ours</th><th class="ra">Market</th><th class="ra">Final</th><th>Closer</th></tr></thead><tbody>' +
        rec.map(function (r) {
          var o = Math.abs(r.margin + r.ours), m = r.mkt == null ? null : Math.abs(r.margin + r.mkt);
          return "<tr><td>" + esc(nbaDay(r.date)) + "</td><td>" + esc(r.game) + '</td><td class="ra">' + (r.ours > 0 ? "+" : "") + r.ours + '</td><td class="ra">' + (r.mkt == null ? "—" : (r.mkt > 0 ? "+" : "") + r.mkt) + '</td><td class="ra">' + esc(r.final) + "</td><td>" +
            (m == null ? "" : '<span class="pill ' + (o < m ? "W" : o > m ? "L" : "") + '">' + (o < m ? "Ours" : o > m ? "Market" : "Even") + "</span>") + "</td></tr>";
        }).join("") + '</tbody></table></div><p class="note">Spreads are the home team’s number (− = home favored). Final is away–home.</p></div>' : "") +
      (s.games ? '<div class="span2">' + reviewPanel([["Tired Traveler", s.tired], ["Combo watch", s.combo], ["Back the Sim", s.bs], ["Hot vs Cold", s.hc], ["Rest Edge", s.re], ["Fade the Sim", s.fs], ["Line Held", s.lh], ["Follow the Move", s.fm], ["Reverse Line Move", s.rm], ["Falling Total Over", s.ft, "total: + = our total was lower than the close"], ["Vegas Knows", s.vk, "moneyline bet; measured on the spread"], ["Model Knows", s.mk, "moneyline: win-chance points"]].map(function (x) {
        var c = x[1] && x[1].clv; return { name: x[0], n: c ? c.n || 0 : 0, avg: c && c.avg != null ? c.avg : 0, beat: c ? c.beat || 0 : 0, unit: c && c.unit, note: x[2] || "" };
      })) + "</div>" : "") + "</div>";
  }
  // ESPN's public scoreboard: try the main host, then its mirror
  // ESPN's betting line on a scoreboard event: home team's spread (− = home favored) and the total. Before kickoff it's the
  // current line; once the game starts it's where the line closed.
  function espnLine(c, H) {
    var o = (c && c.odds || [])[0]; if (!o) return null;
    function num(v) { if (v == null) return null; var t = String(v).replace("−", "-"); if (/^\s*(pk|even)/i.test(t)) return 0; var m = /[-+]?\d+(?:\.\d+)?/.exec(t); return m ? +m[0] : null; }
    function pickLine(x) { if (!x) return null; var y = x.close || x.current || x.open; return y && y.line != null ? num(y.line) : null; }
    function isClose(x) { return !!(x && x.close && x.close.line != null); }
    var spClose = isClose(o.pointSpread && o.pointSpread.home), totClose = isClose(o.total && o.total.over);
    var sp = pickLine(o.pointSpread && o.pointSpread.home);
    if (sp == null && o.spread != null && !isNaN(+o.spread)) sp = +o.spread;
    var d = String(o.details || "").trim(), m = /^(\S+)\s+([-+−]?\d+(?:\.\d+)?)$/.exec(d), hab = H && H.team && H.team.abbreviation;
    if (/^(pk|even)/i.test(d)) sp = 0;
    else if (m && hab) {
      // "AF -13.5": the favorite's code and number. Only trust the code when it matches one of the two teams (Nov 13 2026:
      // a code that matched neither was read as the AWAY team favored, flipping San Jose State @ Air Force by 26 points)
      var aw = ((c.competitors || []).filter(function (t) { return t.homeAway === "away"; })[0] || {}).team || {};
      var codes = function (t) { return [t.abbreviation, t.shortDisplayName, t.location, t.name].filter(Boolean).map(function (x) { return String(x).toUpperCase(); }); };
      var who = codes(H.team || {}).indexOf(m[1].toUpperCase()) >= 0 ? "home" : codes(aw).indexOf(m[1].toUpperCase()) >= 0 ? "away" : null;
      var mag = sp != null ? Math.abs(sp) : Math.abs(num(m[2]));
      if (who) sp = who === "home" ? -mag : mag;            // otherwise keep the home line ESPN gives directly (already signed)
    }
    var tot = pickLine(o.total && o.total.over); if (tot == null && o.overUnder != null && !isNaN(+o.overUnder)) tot = +o.overUnder;
    if (sp == null && tot == null) return null;
    return { sp: sp, tot: tot, by: (o.provider && o.provider.name) || "", spClose: spClose, totClose: totClose };
  }
  // ESPN data saved on our own site (data/espn/, refreshed every 2 hours by a GitHub Action) is read first; ESPN itself is the
  // fallback. Live scoreboards always go to ESPN first (they change by the minute). A file name is the request with the
  // path prefix dropped and anything unusual turned into "_" (the Action builds names the same way).
  var ESPN_STAMP = null;
  function espnKey(q) { return "data/espn/" + q.replace(/^\/apis\/site\/v2\/sports\//, "").replace(/[^A-Za-z0-9.\-]+/g, "_").replace(/^_+|_+$/g, "") + ".json"; }
  function espnStamp() {
    if (!ESPN_STAMP) ESPN_STAMP = fetch("data/espn/_stamp.json", { cache: "no-cache" }).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; });
    return ESPN_STAMP;
  }
  function espnCached(q) { return fetch(espnKey(q), { cache: "no-cache" }).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; }); }
  function espnFresh(q, j, st) {
    if (/\/teams\?limit=/.test(q)) return true;                                   // team lists barely change
    var m = /\/schedule\?season=(\d+)/.exec(q);
    if (m) { var d = new Date(), y = d.getFullYear(), mo = d.getMonth() + 1, cur = /football/.test(q) ? (mo >= 3 ? y : y - 1) : (mo >= 8 ? y + 1 : y); if (+m[1] < cur) return true; }
    if (/\/summary\?/.test(q)) { var c = j && j.header && j.header.competitions && j.header.competitions[0]; if (c && c.status && c.status.type && c.status.type.completed) return true; }
    return !!(st && st.t && Date.now() - Date.parse(st.t) < 3 * 3600000);            // the Action ran in the last 3 hours
  }
  var ESPN_INF = {};                                        // one request per address at a time: sections asking for the same thing share it
  function espnGet(q) {
    if (/\/scoreboard\?/.test(q)) return espnLive(q);
    if (ESPN_INF[q]) return ESPN_INF[q];
    var pr = espnGet0(q); ESPN_INF[q] = pr;
    pr.then(function () { setTimeout(function () { delete ESPN_INF[q]; }, 30000); }, function () { delete ESPN_INF[q]; });
    return pr;
  }
  function espnGet0(q) {
    return Promise.all([espnCached(q), espnStamp()]).then(function (r) {
      var j = r[0];
      if (j && espnFresh(q, j, r[1])) return j;
      return espnLive(q).catch(function (e) { if (j) return j; throw e; });
    });
  }
  function espnLive(q) {
    function one(host) {                                   // gives up after 15 seconds so one slow answer can't stall the page
      var ac = window.AbortController ? new AbortController() : null, tm = ac ? setTimeout(function () { ac.abort(); }, 15000) : null;
      return fetch(host + q, ac ? { cache: "no-store", signal: ac.signal } : { cache: "no-store" }).then(function (r) { if (tm) clearTimeout(tm); if (!r.ok) throw new Error(r.status); return r.json(); }, function (e) { if (tm) clearTimeout(tm); throw e; });
    }
    return one("https://site.api.espn.com").catch(function () { return one("https://site.web.api.espn.com"); });
  }
  function fetchScoresNBA() {
    var d = state.data; if (!d || !d.games || !d.games.length) return Promise.resolve(null);
    return espnGet("/apis/site/v2/sports/basketball/nba/scoreboard?dates=" + d.date.replace(/-/g, "")).then(function (j) {
      var games = {};
      (j.events || []).forEach(function (ev) {
        var c = ev.competitions && ev.competitions[0]; if (!c) return;
        var H = null, A = null; (c.competitors || []).forEach(function (t) { if (t.homeAway === "home") H = t; else A = t; });
        if (!H || !A) return;
        var st = c.status || ev.status || {}, ty = st.type || {};
        games[String(ev.id)] = { home: +H.score || 0, away: +A.score || 0, period: st.period || 0, status: ty.state === "post" ? "final" : ty.state === "in" ? "live" : "pre", ln: espnLine(c, H) };
      });
      return { games: games, updated: new Date().toISOString() };
    });
  }

  // ---------- my bets: each member's own tracked bets (Supabase tables "bets" and "member_settings"; row-level security
  // means a member can only ever read or change their own rows). Bets grade themselves from ESPN's final scores, and
  // spreads/totals also record where the line closed, so a member sees whether they beat the close.
  var MB = { list: null, loading: false, err: null, set: null, filter: "all", sport: "all", busy: {} };
  var AUTO_MK = { "Spread": 1, "Total": 1, "Moneyline": 1, "1H Spread": 1, "1H Total": 1 };
  var SPORT_NM = { nba: "NBA", nfl: "NFL", cfb: "NCAAF", cbb: "NCAAB", other: "Other" };
  function r2(x) { return Math.round(x * 100) / 100; }
  function loadBets() {
    if (!SB || !isMember()) { MB.list = null; MB.set = null; return; }
    MB.loading = true;
    Promise.all([
      SB.from("bets").select("*").order("starts_at", { ascending: false }).limit(3000),
      SB.from("member_settings").select("bankroll,unit_pct").maybeSingle()
    ]).then(function (rs) {
      MB.loading = false;
      if (rs[0].error) { MB.err = rs[0].error.message || "error"; MB.list = []; } else { MB.err = null; MB.list = rs[0].data || []; }
      MB.set = (rs[1] && !rs[1].error && rs[1].data) || null; applyBankroll();
      render(); gradeBets();
    }, function (e) { MB.loading = false; MB.err = String((e && e.message) || e); MB.list = []; render(); });
  }
  function bankUnit() { var s = MB.set; return s && s.bankroll > 0 && isMember() ? s.bankroll * (s.unit_pct || 1) / 100 : null; }
  function applyBankroll() { var u = bankUnit(); if (u) { state.unit = Math.round(u * 100) / 100; unitInput.value = state.unit; } }
  // prices: American odds (-110, +125) or exchange cents (54c / 54¢ / .54); fees not included
  function parsePrice(s) {
    s = String(s == null ? "" : s).trim().replace(/−/g, "-");
    if (!s) return -110;
    var c = /^(\d{1,2}(?:\.\d+)?)\s*[c¢]$/i.exec(s) || /^0?(\.\d+)$/.exec(s);
    if (c) { var p = c[0].indexOf(".") === 0 || /^0\./.test(c[0]) ? +c[1] : +c[1] / 100; if (!(p > 0 && p < 1)) return null; return Math.round(p >= .5 ? -100 * p / (1 - p) : 100 * (1 - p) / p); }
    var v = +s.replace(/^\+/, ""); if (isNaN(v) || Math.abs(v) < 100) return null; return Math.round(v);
  }
  function clvOf(b) {
    if (b.close_line == null || b.line == null) return null;
    if (/Spread/.test(b.market)) return r2(+b.line - +b.close_line);
    if (/Total/.test(b.market)) return r2(b.side === "over" ? +b.close_line - +b.line : +b.line - +b.close_line);
    return null;
  }
  function betProfit(r, stake, pr) { return r === "W" ? r2(winUnits(+stake, pr)) : r === "L" ? -(+stake) : 0; }
  function pickFor(o, line) {
    var mk = o.market.replace(/^1H\s*/, ""), h = /^1H/.test(o.market) ? "1H " : "";
    if (mk === "Spread") return h + o.team + " " + (line == null || isNaN(line) ? "" : lineTxt(+line));
    if (mk === "Total") return h + (o.side === "over" ? "Over " : "Under ") + (line == null || isNaN(line) ? "" : u(Math.abs(+line)));
    if (mk === "Moneyline") return o.team + " moneyline";
    return o.pick || "";
  }
  function trackedBy(id) { return (MB.list || []).filter(function (b) { return b.from_pick && (b.from_pick === id || b.from_pick.indexOf(id + ":") === 0); })[0]; }
  // ---------- free pick of the day: the site owner picks it here; the social poster (GitHub Actions) posts it on X and Instagram
  function etDay(ms) { var d = new Date(ms == null ? Date.now() : ms), y = d.getUTCFullYear(), off = 5;
    var de = new Date(Date.UTC(y, 10, 1)); de.setUTCDate(1 + (7 - de.getUTCDay()) % 7); var ds = new Date(Date.UTC(y, 2, 1)); ds.setUTCDate(1 + (7 - ds.getUTCDay()) % 7 + 7);
    if (d.getTime() >= ds.getTime() + 7 * 3600000 && d.getTime() < de.getTime() + 6 * 3600000) off = 4;
    return new Date(d.getTime() - off * 3600000).toISOString().slice(0, 10); }
  function freeLoad(uid) {
    AUTH.admin = false; FREE.choice = null;
    SB.from("site_admins").select("user_id").eq("user_id", uid).maybeSingle().then(function (r) {
      if (!r || r.error || !r.data) return;                 // not the owner (or the table isn't set up): no button
      AUTH.admin = true;
      SB.from("free_pick_choice").select("*").eq("day", etDay()).maybeSingle().then(function (q) { FREE.choice = (q && !q.error && q.data) || null; freePoll(); render(); }, function () { render(); });
    }, function () {});
  }
  function freeBtn(x, rt) {
    if (!AUTH.admin || !rt.stake || x.market === "Teaser" || String(x.kickoff || "").slice(0, 10) !== etDay() || started(x.kickoff)) return "";
    var c = FREE.choice, mine = c && c.sport === sportKey() && String(c.bet_id) === String(x.id), posted = c && c.posted_at;
    if (posted && !mine) return "";
    var queued = mine && c.publish_at && !posted;
    return '<button type="button" class="freebtn' + (mine ? " on" : "") + '" data-free="' + esc(x.id) + '" aria-label="' + (mine ? (posted ? "Today\u2019s Free Play, posted" : queued ? "Today\u2019s Free Play, queued to post" : "Today\u2019s Free Play") : "Make this today\u2019s Free Play") + '">' +
      (mine ? (posted ? "\u2713 Posted" : queued ? "\u23f3 Posting\u2026" : "\u2713 Free Play") : "\ud83d\udce3 Free Play") + "</button>";
  }
  function freeChoose(id) {
    if (FREE.busy || !SB || !AUTH.admin) return;
    var x = ((state.data && state.data.bets) || []).filter(function (y) { return String(y.id) === String(id); })[0]; if (!x) return;
    var c = FREE.choice, day = etDay();
    if (c && c.posted_at) return;
    FREE.busy = true;
    var undo = c && c.sport === sportKey() && String(c.bet_id) === String(id);
    var q = undo ? SB.from("free_pick_choice").delete().eq("day", day)
      : SB.from("free_pick_choice").upsert({ day: day, sport: sportKey(), card: String(state.weekId), bet_id: String(x.id), pick: pretty(x.pick), game: x.game || "", kickoff: x.kickoff || "", chosen_by: AUTH.user.id, chosen_at: new Date().toISOString() }, { onConflict: "day" }).select().maybeSingle();
    q.then(function (r) {
      FREE.busy = false;
      if (r && r.error) { alert("Couldn\u2019t save the free pick: " + r.error.message); return; }
      FREE.choice = undo ? null : (r && r.data) || null; render();
    }, function (e) { FREE.busy = false; alert("Couldn\u2019t save the free pick: " + ((e && e.message) || e)); });
  }
  // GTE Free Play of the Day: draws the post image (1080 x 1350, Instagram's 4:5 portrait size) on a canvas.
  // d = { sport, date, away, home, awayAb, homeAb, awayCol, homeCol, tip, pick, stars, ours, market, edge, why, setup }
  var potdDraw = (function () {
    var W = 1080, H = 1350;
    // the same palettes as Settings > Colors on the site (Dec 14 2026), so the post matches what you've switched the site to
    var PALS = {
      navy: { bg: "#090d18", ink: "#f2f4fa", ink2: "#98a3bd", ink3: "#5d6782", line: "rgba(255,255,255,.10)", acc: "#ff6b2c", accInk: "#0b1020", why: "#c9d1e3", plate: "rgba(255,255,255,.04)" },
      charcoal: { bg: "#0f0d0c", ink: "#f4f1ee", ink2: "#a9a29b", ink3: "#6b645d", line: "rgba(255,255,255,.10)", acc: "#ff5a1f", accInk: "#1a0a03", why: "#d4cdc6", plate: "rgba(255,255,255,.04)" },
      gold: { bg: "#0a0a0a", ink: "#f5f1e8", ink2: "#b3ab9c", ink3: "#6e685f", line: "rgba(232,206,150,.14)", acc: "#d8ad55", accInk: "#1a1408", why: "#d8d1c4", plate: "rgba(232,206,150,.05)" },
      xmas: { bg: "#08150f", ink: "#f7f3ea", ink2: "#b9c8bd", ink3: "#5f7468", line: "rgba(214,240,226,.13)", acc: "#e0303f", accInk: "#ffffff", why: "#d5e0d8", plate: "rgba(255,255,255,.05)", snow: true, alt: "#2fa362", gold: "#ffd166" },
      nye: { bg: "#08071a", ink: "#f7f5ff", ink2: "#c4bfdc", ink3: "#6a6580", line: "rgba(220,210,255,.14)", acc: "#e8c46a", accInk: "#15100a", why: "#dcd8ec", plate: "rgba(255,255,255,.05)", confetti: true }
    };
    var C = PALS.navy;
    var DISP = '"Big Shoulders Display", "Arial Narrow", Impact, sans-serif', BODY = '"Archivo", "Segoe UI", Roboto, sans-serif';

    function font(x, w, px, fam, it) { x.font = (it ? "italic " : "") + w + " " + px + "px " + fam; }
    // largest size (<= max) at which text fits in maxW
    function fit(x, text, w, max, min, fam, it, maxW) {
      for (var px = max; px > min; px -= 2) { font(x, w, px, fam, it); if (x.measureText(text).width <= maxW) return px; }
      font(x, w, min, fam, it); return min;
    }
    function spaced(x, text, X, Y, sp, align) {        // letter-spaced text (canvas letterSpacing isn't everywhere)
      var chars = String(text).split(""), wid = 0, ws = chars.map(function (c) { var m = x.measureText(c).width; wid += m; return m; });
      wid += sp * (chars.length - 1);
      var cx = align === "right" ? X - wid : align === "center" ? X - wid / 2 : X, a0 = x.textAlign; x.textAlign = "left";
      chars.forEach(function (c, i) { x.fillText(c, cx, Y); cx += ws[i] + sp; });
      x.textAlign = a0; return wid;
    }
    function lum(hex) { var m = /^#?([0-9a-f]{6})$/i.exec(hex || ""); if (!m) return .5; var n = parseInt(m[1], 16); return (0.2126 * (n >> 16) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255)) / 255; }
    function lift(hex, L0) {                            // team colors too dark to read on navy get lightened
      var m = /^#?([0-9a-f]{6})$/i.exec(hex || ""); if (!m) return "#5d6782"; var n = parseInt(m[1], 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255, L = lum(hex);
      if (L >= L0) return "#" + m[1]; var k = (L0 - L) / (1 - L); r = Math.round(r + (255 - r) * k); g = Math.round(g + (255 - g) * k); b = Math.round(b + (255 - b) * k);
      return "#" + ((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1);
    }
    function rgba(hex, a) { var n = parseInt(String(hex).replace("#", ""), 16); return "rgba(" + (n >> 16) + "," + ((n >> 8) & 255) + "," + (n & 255) + "," + a + ")"; }
    function wrap(x, text, maxW, maxLines) {
      var words = String(text || "").split(/\s+/), lines = [], cur = "";
      words.forEach(function (w) { var t = cur ? cur + " " + w : w; if (x.measureText(t).width > maxW && cur) { lines.push(cur); cur = w; } else cur = t; });
      if (cur) lines.push(cur);
      if (lines.length > maxLines) { lines = lines.slice(0, maxLines); var l = lines[maxLines - 1]; while (x.measureText(l + "…").width > maxW && l.length) l = l.slice(0, -1); lines[maxLines - 1] = l.replace(/[\s,;:]+$/, "") + "…"; }
      return lines;
    }
    function star(x, cx, cy, r) {
      x.beginPath(); for (var i = 0; i < 10; i++) { var a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.45 : r; x.lineTo(cx + rr * Math.cos(a), cy + rr * Math.sin(a)); } x.closePath(); x.fill();
    }
    function para(x, X0, Y0, w, h, sk) { x.beginPath(); x.moveTo(X0 + sk, Y0); x.lineTo(X0 + w + sk, Y0); x.lineTo(X0 + w - sk, Y0 + h); x.lineTo(X0 - sk, Y0 + h); x.closePath(); }

    // Dec 24 2026: the new look (the share-card ticket): the picked team's colour band with the pick, then the numbers on dark.
    // Totals get both teams' colours. A result gets a big WON / LOST / PUSH stamp and the final score.
    function drawV3(cv, d) {
      cv.width = W; cv.height = H;
      var x = cv.getContext("2d"), L = 76, R = W - 76, BG = "#141110", CARD = "#1d1916", LINE = "rgba(255,255,255,.10)", TX = "#f4efe9", TX2 = "#a59c92";
      C = PALS[d.pal] || PALS.navy; var ACC = C.acc;
      var rs = d.result && d.result.res, total = !d.tc && !d.pickAb;
      var tc = d.tc || lift(d.homeCol, 0.18), light = !!d.light && !total, ink = light ? "#13110f" : "#ffffff", ink2 = light ? "rgba(19,17,15,.72)" : "rgba(255,255,255,.80)";
      x.textBaseline = "alphabetic"; x.fillStyle = BG; x.fillRect(0, 0, W, H);
      var bandH = 760;
      // band: the picked team's colour (a total: both teams', split on a slant)
      x.save(); x.beginPath(); x.rect(0, 0, W, bandH); x.clip();
      if (total) {
        x.fillStyle = lift(d.awayCol, 0.16); x.fillRect(0, 0, W, bandH);
        x.fillStyle = lift(d.homeCol, 0.16); x.beginPath(); x.moveTo(W * 0.62, 0); x.lineTo(W, 0); x.lineTo(W, bandH); x.lineTo(W * 0.38, bandH); x.closePath(); x.fill();
        x.fillStyle = "rgba(0,0,0,.28)"; x.fillRect(0, 0, W, bandH);
      } else { x.fillStyle = tc; x.fillRect(0, 0, W, bandH); }
      var lg = !d.noLogo && d.logo ? POTD_LOGO[d.logo] : null, la = !d.noLogo && total && d.alogo ? POTD_LOGO[d.alogo] : null, lh = !d.noLogo && total && d.hlogo ? POTD_LOGO[d.hlogo] : null;
      if (lg) { x.globalAlpha = 0.20; x.drawImage(lg, W - 540, bandH - 500, 580, 580); x.globalAlpha = 1; }          // the team logo, like the share card
      else if (la && lh) { x.globalAlpha = 0.18; x.drawImage(la, W - 760, bandH - 400, 400, 400); x.drawImage(lh, W - 380, bandH - 400, 400, 400); x.globalAlpha = 1; }
      else {                                              // no logo to draw: the letters, as before
        var wm = d.pickAb || (/^under/i.test(d.pick) ? "UNDER" : "OVER");
        x.globalAlpha = 0.15; x.fillStyle = d.c2 && !total ? d.c2 : ink; font(x, 900, wm.length > 4 ? 300 : 400, DISP); x.textAlign = "right"; x.fillText(wm, W + 24, bandH + 70); x.textAlign = "left"; x.globalAlpha = 1;
      }
      if (C.snow) { var seed = 7; function rnd() { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; }
        x.fillStyle = "#ffffff"; for (var f = 0; f < 70; f++) { x.globalAlpha = 0.10 + rnd() * 0.3; x.beginPath(); x.arc(rnd() * W, rnd() * bandH, 1.5 + rnd() * 3, 0, 6.2832); x.fill(); } x.globalAlpha = 1; }
      x.restore();
      // wordmark + date
      font(x, 900, 54, DISP, true); var wx = L;
      function word(t, col) { x.fillStyle = col; x.fillText(t, wx, 108); wx += x.measureText(t).width; }
      word("GAIN", ink); x.save(); x.fillStyle = light ? "#13110f" : ACC; x.transform(1, 0, -0.32, 1, 0, 0); x.fillRect(wx + 14 + 108 * 0.32, 68, 11, 44); x.restore(); wx += 50;
      word("THE ", ink); word("EDGE", ink);
      font(x, 700, 24, BODY); x.fillStyle = ink2; spaced(x, (d.sport + "  \u00b7  " + d.date).toUpperCase(), R, 104, 2.5, "right");
      // the Free Play pill
      var pill = d.result ? "FREE PLAY \u00b7 RESULT" : "FREE PLAY OF THE DAY";
      font(x, 800, 26, BODY); var pw = x.measureText(pill).width + 26 * 0.09 * pill.length + 44;
      x.fillStyle = light ? "#13110f" : "rgba(0,0,0,.30)"; roundRect(x, L, 150, pw, 56, 28); x.fill();
      x.fillStyle = light ? "#ffffff" : "#ffffff"; spaced(x, pill, L + 22, 187, 2.4, "left");
      var y = 290;
      if (d.stars && !rs) { font(x, 700, 44, BODY); var st = ""; for (var k = 0; k < 5; k++) st += k < d.stars ? "\u2605" : "\u2606"; x.fillStyle = light ? "#13110f" : "#ffd35a"; x.fillText(st, L, y); y += 26; }
      // the pick
      var pk = d.pick.toUpperCase(), ppx = fit(x, pk, 900, 230, 96, DISP, false, R - L);
      x.fillStyle = ink; x.fillText(pk, L - 4, y + ppx * 0.86); y += ppx * 0.86 + 64;
      font(x, 600, 38, BODY); x.fillStyle = ink; x.fillText(d.away + (d.neutral ? " vs " : " @ ") + d.home, L, y); y += 54;
      if (d.result) { font(x, 700, 34, BODY); x.fillStyle = ink2; x.fillText("Final " + d.awayAb + " " + d.result.away + ", " + d.homeAb + " " + d.result.home, L, y); }
      else if (d.tip) { font(x, 500, 32, BODY); x.fillStyle = ink2; x.fillText(d.tip, L, y); }
      // result: the same tag as the site's tickets, a WON tag in neon green (LOST / PUSH plain and dark)
      if (rs) {
        var lab = rs === "W" ? "WON" : rs === "L" ? "LOST" : "PUSH", ty0 = y + 34, th0 = 84;
        font(x, 900, 64, DISP); var tw0 = x.measureText(lab).width + 80;
        x.save();
        if (rs === "W") { x.shadowColor = "rgba(57,255,20,.85)"; x.shadowBlur = 36; x.fillStyle = "#39ff14"; }
        else x.fillStyle = rs === "L" ? "rgba(0,0,0,.42)" : "rgba(0,0,0,.30)";
        para(x, L + 10, ty0, tw0, th0, 12); x.fill(); x.restore();
        x.fillStyle = rs === "W" ? "#031a00" : "#ffffff"; x.fillText(lab, L + 44, ty0 + th0 * 0.78);
      }
      // dark half: the numbers
      y = bandH + 74;
      font(x, 800, 24, BODY); x.fillStyle = ACC; spaced(x, d.result ? "HOW IT LANDED" : "OUR NUMBER", L, y, 3, "left"); y += 26;
      var tiles = d.result ? [["FINAL", d.result.final], [d.result.byLabel || (rs === "L" ? "MISSED BY" : rs === "P" ? "LANDED ON" : "COVERED BY"), d.result.by], ["FREE PLAY RECORD", d.result.record]]
        : (d.tiles || [["OUR LINE", d.ours], ["MARKET", d.market], ["EDGE", d.edge]]);
      var gap = 18, cw = (R - L - gap * 2) / 3;
      tiles.forEach(function (c, i) {
        var X = L + i * (cw + gap);
        x.fillStyle = CARD; roundRect(x, X, y, cw, 150, 20); x.fill(); x.strokeStyle = LINE; x.lineWidth = 2; roundRect(x, X, y, cw, 150, 20); x.stroke();
        font(x, 700, 20, BODY); x.fillStyle = TX2; spaced(x, String(c[0] || "").toUpperCase(), X + 22, y + 44, 2.2, "left");
        var v = String(c[1] == null || c[1] === "" ? "\u2014" : c[1]); fit(x, v, 900, 62, 30, DISP, false, cw - 40);
        x.fillStyle = d.result && i === 1 ? (rs === "W" ? "#39ff14" : rs === "L" ? "#ef4444" : TX) : !d.result && i === 2 ? "#43d17a" : TX;
        x.fillText(v, X + 22, y + 118);
      });
      y += 150 + 62;
      if (d.why) {
        font(x, 800, 24, BODY); x.fillStyle = ACC; spaced(x, d.result ? "WHY WE PICKED IT" : "WHY THIS PICK", L, y, 3, "left"); y += 50;
        font(x, 500, 34, BODY); x.fillStyle = TX; wrap(x, d.why, R - L, 3).forEach(function (l, i) { x.fillText(l, L, y + i * 46); });
      }
      // footer
      var fy = H - 56;
      font(x, 900, 40, DISP, true); x.fillStyle = TX; x.fillText("GAINTHEEDGE.IO", L, fy);
      font(x, 600, 19, BODY); x.fillStyle = "#6f665d"; x.textAlign = "right"; x.fillText("21+ \u00b7 Gamble responsibly \u00b7 1-800-GAMBLER", R, fy - 2); x.textAlign = "left";
      x.fillStyle = ACC; x.fillRect(0, H - 14, W * 0.22, 14); x.fillRect(W * 0.23, H - 14, W * 0.01, 14);
      return cv;
    }
    function drawShareCard(cv, d) {                    // the share card, 1080 x 1350, with the result when the game is over
      var sp = Object.assign({}, d.share, { fullH: true });
      if (d.result) {
        var r = d.result;
        sp.result = { t: r.res === "W" ? "WON" : r.res === "L" ? "LOST" : "PUSH", cls: r.res };
        sp.when = "Final " + d.awayAb + " " + r.away + ", " + d.homeAb + " " + r.home;
        sp.price = null; sp.goodTo = ""; sp.stake = "";
        var bl = String(r.byLabel || (r.res === "L" ? "Missed by" : r.res === "P" ? "Landed on" : "Covered by")).toLowerCase(); bl = bl.charAt(0).toUpperCase() + bl.slice(1);
        sp.rec = (r.by ? bl + " " + String(r.by).toLowerCase() : "") + (r.record ? (r.by ? "   \u00b7   " : "") + "Free Play record " + r.record : "");
        sp.eyebrow = String(sp.eyebrow || "").replace(/^Free Play \u00b7/, "Free Play result \u00b7");
      }
      var lg = !d.noLogo && d.logo ? POTD_LOGO[d.logo] : null, c = drawShare3(sp, lg);
      cv.width = c.width; cv.height = c.height; cv.getContext("2d").drawImage(c, 0, 0);
      return cv;
    }
    function draw(cv, d) {
      if (d.share && d.look !== "classic") return drawShareCard(cv, d);
      if (d.look !== "classic") return drawV3(cv, d);
      cv.width = W; cv.height = H;
      var x = cv.getContext("2d"), aC = lift(d.awayCol, 0.30), hC = lift(d.homeCol, 0.30);
      x.textBaseline = "alphabetic";
      // ground: stadium night, each team's color glowing in from its side, broadcast slashes on the right
      C = PALS[d.pal] || PALS.navy;
      x.fillStyle = C.bg; x.fillRect(0, 0, W, H);
      var g1 = x.createRadialGradient(80, 560, 0, 80, 560, 620); g1.addColorStop(0, rgba(aC, .30)); g1.addColorStop(1, rgba(aC, 0)); x.fillStyle = g1; x.fillRect(0, 0, W, H);
      var g2 = x.createRadialGradient(W - 80, 560, 0, W - 80, 560, 620); g2.addColorStop(0, rgba(hC, .30)); g2.addColorStop(1, rgba(hC, 0)); x.fillStyle = g2; x.fillRect(0, 0, W, H);
      x.save(); x.strokeStyle = "rgba(255,255,255,.035)"; x.lineWidth = 2;
      for (var i = -10; i < 30; i++) { x.beginPath(); x.moveTo(i * 54, H); x.lineTo(i * 54 + 620, 0); x.stroke(); }
      x.restore();
      if (C.snow) {
        var seed = 7; function rnd() { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; }
        x.save(); x.fillStyle = "#ffffff";
        for (var f = 0; f < 140; f++) { var fx = rnd() * W, fy = rnd() * H * 0.9, fr = 1.2 + rnd() * 3.2; x.globalAlpha = 0.12 + rnd() * 0.4; x.beginPath(); x.arc(fx, fy, fr, 0, 6.2832); x.fill(); }
        x.restore();
        [[W - 150, 250, 70, 0.16], [W - 300, 120, 34, 0.14], [110, 640, 40, 0.10]].forEach(function (k) {      // a few big snowflakes
          x.save(); x.translate(k[0], k[1]); x.strokeStyle = "#ffffff"; x.globalAlpha = k[3]; x.lineWidth = Math.max(2, k[2] / 14); x.lineCap = "round";
          for (var a = 0; a < 6; a++) { x.rotate(Math.PI / 3); x.beginPath(); x.moveTo(0, 0); x.lineTo(0, -k[2]); x.moveTo(0, -k[2] * 0.55); x.lineTo(-k[2] * 0.22, -k[2] * 0.75); x.moveTo(0, -k[2] * 0.55); x.lineTo(k[2] * 0.22, -k[2] * 0.75); x.stroke(); }
          x.restore();
        });
      }
      if (C.snow) {                                       // Christmas: a string of lights along the top edge
        x.save(); x.strokeStyle = "#1d2a22"; x.lineWidth = 3; x.beginPath(); x.moveTo(0, 18);
        for (var lx = 0; lx < W; lx += 60) x.quadraticCurveTo(lx + 30, 34, lx + 60, 18);
        x.stroke(); var LC = ["#ff4d5e", "#ffd166", "#3ddc84", "#5ab4ff"];
        for (var li = 0, bx = 30; bx < W; bx += 60, li++) { var col = LC[li % 4]; x.fillStyle = rgba(col, .22); x.beginPath(); x.arc(bx, 40, 17, 0, 6.2832); x.fill(); x.fillStyle = col; x.beginPath(); x.ellipse(bx, 42, 8, 11, 0, 0, 6.2832); x.fill(); x.fillStyle = "#1d2a22"; x.fillRect(bx - 5, 25, 10, 8); }
        x.restore();
      }
      if (C.confetti) {                                   // New Year's: confetti and a gold glow up top
        var sd = 11; function rn() { sd = (sd * 9301 + 49297) % 233280; return sd / 233280; }
        var gq = x.createRadialGradient(W * .75, 60, 0, W * .75, 60, 520); gq.addColorStop(0, "rgba(240,199,94,.16)"); gq.addColorStop(1, "rgba(240,199,94,0)"); x.fillStyle = gq; x.fillRect(0, 0, W, H);
        var CC = ["#f3d48a", "#e8c46a", "#e9e6f5", "#ff6fae", "#9b7bff"];
        [[W - 190, 330, 150, "#f3d48a", .5], [W - 400, 175, 82, "#ff6fae", .44], [W - 110, 140, 64, "#e9e6f5", .4]].forEach(function (k) {   // firework bursts behind the title
          x.save(); x.translate(k[0], k[1]); x.strokeStyle = k[3]; x.fillStyle = k[3]; x.globalAlpha = k[4]; x.lineCap = "round"; x.lineWidth = Math.max(2, k[2] / 40);
          for (var ra = 0; ra < 24; ra++) { var an = ra * Math.PI / 12, r1 = k[2] * (.8 + rn() * .2); x.beginPath(); x.moveTo(Math.cos(an) * k[2] * .22, Math.sin(an) * k[2] * .22); x.lineTo(Math.cos(an) * r1, Math.sin(an) * r1); x.stroke(); x.beginPath(); x.arc(Math.cos(an) * (r1 + 8), Math.sin(an) * (r1 + 8), k[2] / 45 + 1.5, 0, 6.2832); x.fill(); }
          x.restore();
        });
        x.save(); for (var q = 0; q < 90; q++) { var qx = rn() * W, qy = rn() * H * .92, qs = 6 + rn() * 10; x.save(); x.translate(qx, qy); x.rotate(rn() * 6.28); x.globalAlpha = .35 + rn() * .45; x.fillStyle = CC[q % 5]; x.fillRect(-qs / 2, -qs / 5, qs, qs / 2.5); x.restore(); } x.restore();
      }
      var vg = x.createLinearGradient(0, 0, 0, H); vg.addColorStop(0, rgba(C.bg, .15)); vg.addColorStop(.55, rgba(C.bg, 0)); vg.addColorStop(1, rgba(C.bg, .85)); x.fillStyle = vg; x.fillRect(0, 0, W, H);

      var L = 72, R = W - 72;
      // header: wordmark, sport and date
      font(x, 900, 46, DISP, true); x.fillStyle = C.ink; x.textAlign = "left";
      var w1 = x.measureText("GAIN ").width; x.fillText("GAIN", L, 104);
      x.fillStyle = C.acc; x.fillText("/", L + w1 - 4, 104); var w2 = x.measureText("/ ").width;
      x.fillStyle = C.ink; x.fillText("THE", L + w1 + w2 - 4, 104); var w3 = x.measureText("THE ").width;
      x.fillStyle = C.acc; x.fillText("EDGE", L + w1 + w2 + w3 - 4, 104);
      font(x, 700, 24, BODY); x.fillStyle = C.ink2; spaced(x, (d.sport + "  ·  " + d.date).toUpperCase(), R, 100, 3.2, "right");

      // title: the brand moment
      font(x, 900, 236, DISP, true); x.fillStyle = C.ink; x.textAlign = "left";
      var tpx = fit(x, "FREE PLAY", 900, 222, 150, DISP, true, R - L + 10); x.fillText("FREE PLAY", L - 8, 150 + tpx * 0.82);
      var ty = 150 + tpx * 0.82 + 88;
      var sub = d.result ? "RESULT" : "OF THE DAY"; font(x, 800, 84, DISP, true); x.fillStyle = C.acc; var od = x.measureText(sub).width; x.fillText(sub, L - 2, ty);
      x.save(); for (var s = 0; s < 3; s++) { x.fillStyle = C.snow ? [C.acc, C.alt, C.gold][s] : C.acc; para(x, L + od + 28 + s * 30, ty - 62, 12, 64, 8); x.globalAlpha = C.snow ? 1 : 1 - s * 0.3; x.fill(); } x.restore();

      // matchup: two team plates and the tip time
      var my = ty + 64, pw = (R - L - 90) / 2, ph = 140;
      function plate(X, col, ab, name, side) {
        x.save(); x.fillStyle = C.plate; x.strokeStyle = C.line; x.lineWidth = 2;
        x.beginPath(); x.roundRect ? x.roundRect(X, my, pw, ph, 18) : x.rect(X, my, pw, ph); x.fill(); x.stroke();
        x.fillStyle = col; x.beginPath(); x.roundRect ? x.roundRect(X, my, 12, ph, [18, 0, 0, 18]) : x.rect(X, my, 12, ph); x.fill();
        x.restore();
        font(x, 700, 20, BODY); x.fillStyle = C.ink2; spaced(x, side, X + 36, my + 44, 3, "left");
        var sc = d.result ? String(side === "AWAY" ? d.result.away : d.result.home) : "", sw = 0;
        if (sc) { font(x, 900, 84, DISP, false); sw = x.measureText(sc).width; var won = (side === "AWAY") === (d.result.away > d.result.home); x.fillStyle = won ? C.ink : C.ink3; x.textAlign = "right"; x.fillText(sc, X + pw - 26, my + ph / 2 + 30); x.textAlign = "left"; }
        var npx = fit(x, name.toUpperCase(), 800, 64, 30, DISP, false, pw - 60 - (sw ? sw + 24 : 0)); x.fillStyle = C.ink; x.fillText(name.toUpperCase(), X + 34, my + 44 + 14 + npx * 0.85);
      }
      plate(L, aC, d.awayAb, d.away, "AWAY");
      plate(R - pw, hC, d.homeAb, d.home, d.neutral ? "NEUTRAL SITE" : "HOME");
      font(x, 900, 64, DISP, true); x.fillStyle = C.ink3; x.textAlign = "center"; x.fillText("@", W / 2, my + ph / 2 + 22); x.textAlign = "left";
      if (d.tip) { font(x, 700, 24, BODY); x.fillStyle = C.ink2; spaced(x, d.tip.toUpperCase(), W / 2, my + ph + 44, 3, "center"); }

      // the pick: one orange slab, the only loud thing on the card
      var sy = my + ph + 80, sh = 232;
      var rs = d.result && d.result.res, slab = rs === "W" ? "#2fd27a" : rs === "L" ? "#2a3146" : rs === "P" ? "#98a3bd" : C.acc,
          sInk = rs === "L" ? C.ink : rs ? "#0b1020" : C.accInk, glow = rs === "W" ? "rgba(47,210,122,.45)" : rs === "L" ? "rgba(0,0,0,0)" : rgba(C.acc, .45);
      x.save(); x.shadowColor = glow; x.shadowBlur = 60; x.fillStyle = slab; para(x, L - 6, sy, R - L + 12, sh, 22); x.fill(); x.restore();
      var lab = rs === "W" ? "WINNER" : rs === "L" ? "LOSS" : rs === "P" ? "PUSH" : "THE PICK";
      font(x, 800, 24, BODY); x.fillStyle = rs === "L" ? "#ff4d5e" : sInk; spaced(x, lab, L + 44, sy + 50, 5, "left");
      if (rs === "W" || rs === "L") {                    // a check or a cross where the stars were
        x.save(); x.strokeStyle = rs === "W" ? "#0b1020" : "#ff4d5e"; x.lineWidth = 9; x.lineCap = "round"; x.lineJoin = "round"; x.beginPath();
        if (rs === "W") { x.moveTo(R - 96, sy + 38); x.lineTo(R - 80, sy + 54); x.lineTo(R - 50, sy + 20); } else { x.moveTo(R - 88, sy + 20); x.lineTo(R - 56, sy + 52); x.moveTo(R - 56, sy + 20); x.lineTo(R - 88, sy + 52); }
        x.stroke(); x.restore();
      } else if (d.stars && !rs) { x.fillStyle = C.accInk; for (var k = 0; k < d.stars; k++) star(x, R - 46 - k * 38, sy + 42, 15); }
      var ppx = fit(x, d.pick.toUpperCase(), 900, rs ? 176 : 190, 56, DISP, true, R - L - (rs ? 190 : 140));
      x.fillStyle = sInk; x.fillText(d.pick.toUpperCase(), L + 34, sy + 70 + (sh - 70) / 2 + ppx * 0.36);

      // the numbers behind it
      var ny = sy + sh + 40, cw = (R - L - 40) / 3;
      (d.result ? [["FINAL", d.result.final], [d.result.byLabel || (d.result.res === "L" ? "MISSED BY" : d.result.res === "P" ? "LANDED ON" : "COVERED BY"), d.result.by], ["FREE PLAY RECORD", d.result.record]] : (d.tiles || [["OUR LINE", d.ours], ["MARKET", d.market], ["EDGE", d.edge]])).forEach(function (c, i) {
        var X = L + i * (cw + 20);
        x.strokeStyle = C.line; x.lineWidth = 2; x.beginPath(); x.moveTo(X, ny); x.lineTo(X + cw, ny); x.stroke();
        font(x, 700, 20, BODY); x.fillStyle = C.ink2; spaced(x, c[0], X, ny + 40, 3, "left");
        fit(x, c[1] || "—", 800, 64, 30, DISP, false, cw - 8); x.fillStyle = i === 2 ? (d.result ? C.ink : (C.gold || C.acc)) : (d.result && i === 1 ? (d.result.res === "W" ? "#2fd27a" : d.result.res === "L" ? "#ff4d5e" : C.ink) : C.ink); x.fillText(c[1] || "—", X, ny + 100);
      });

      // why, in one sentence
      if (d.why) { font(x, 600, 30, BODY); x.fillStyle = C.why; wrap(x, d.why, R - L, 2).forEach(function (l, i) { x.fillText(l, L, ny + 160 + i * 42); }); }

      // footer
      var fy = H - 56;
      font(x, 900, 40, DISP, true); x.fillStyle = C.ink; x.fillText("GAINTHEEDGE.IO", L, fy);
      font(x, 600, 19, BODY); x.fillStyle = C.ink3; x.textAlign = "right"; x.fillText("21+ · Gamble responsibly · 1-800-GAMBLER", R, fy - 2); x.textAlign = "left";
      if (C.snow) {                                       // Christmas: a candy-cane bar instead of the plain one
        x.save(); x.beginPath(); x.rect(0, H - 14, W, 14); x.clip();
        for (var cc = -1; cc < W / 28 + 2; cc++) { x.fillStyle = cc % 2 ? "#f7f3ea" : C.acc; para(x, cc * 28, H - 14, 28, 14, 7); x.fill(); }
        x.restore();
      } else { x.fillStyle = C.acc; x.fillRect(0, H - 14, W * 0.62, 14); x.fillRect(W * 0.62 + 16, H - 14, 14, 14); }
      return cv;
    }
    return draw;
  })();
  // ---------- GTE Free Play of the Day (Dec 14 2026): the owner's studio. Tapping "Free Play" on one of today's bets opens a
  // preview of the post image (1080 x 1350, Instagram's portrait size) with the captions written for Instagram and X.
  // Everything on it can be edited. Publish saves it to free_pick_choice; the social poster (GitHub Actions) posts the same
  // image (drawn by this same code) on both, and posts the result with its own image once the game is final.
  function potdSpec(x) {
    var sp = sportKey(), S = { nfl: "NFL", cfb: "NCAAF", nba: "NBA", cbb: "NCAAB" }[sp], si = x.sig_in || {};
    var parts = String(x.game || "").split(/\s+(?:@|vs\.?|at)\s+/), away = x.away || parts[0] || "", home = x.home || parts[1] || "";
    var p = parseET(x.kickoff), tip = "", date = "";
    if (p) {
      var dt = new Date(p.utc);
      date = dt.toLocaleDateString("en-US", { timeZone: "America/New_York", weekday: "short", month: "short", day: "numeric" }).replace(",", "");
      tip = p.tba ? "Time TBA" : dt.toLocaleTimeString("en-US", { timeZone: "America/New_York", hour: "numeric", minute: "2-digit" }) + " ET tip";
    }
    function ab(n) { var t = teamInfo(n); return ((t && t.a) || abbr(n) || "").toUpperCase(); }
    function col(n) { var c = teamColors(n); return (c && c.d) || "#5d6782"; }
    var r1 = function (v) { return Math.round(v * 10) / 10; }, tiles;
    if (si.kind === "spread" && si.ours != null && si.bet_line != null) {
      var who = si.label && si.label === home ? ab(home) : si.label && si.label === away ? ab(away) : ab(si.label || "");
      tiles = [["OUR LINE", who + " " + lineTxt(r1(si.ours))], ["MARKET", who + " " + lineTxt(+si.bet_line)], ["EDGE", u(r1(Math.abs(si.bet_line - si.ours))) + " PTS"]];
    } else if (si.kind === "total" && si.ours != null && si.bet_line != null) {
      var ov = /^over/i.test(String(x.pick || "")) ? "O " : /^under/i.test(String(x.pick || "")) ? "U " : "";
      tiles = [["OUR TOTAL", u(r1(si.ours))], ["MARKET", ov + u(+si.bet_line)], ["EDGE", u(r1(Math.abs(si.bet_line - si.ours))) + " PTS"]];
    } else {
      var su = (x.setups || [])[0];
      tiles = [["MARKET", String(x.market || "").toUpperCase()], ["SETUP", su ? String(su.name || su).toUpperCase() : "—"], ["TIP", tip ? tip.replace(" tip", "") : "—"]];
    }
    // why: the first angle that points our way, else the signal's own reason
    var d = state.data || {}, rows = (d.slate || []).concat(d.games || []), gid = String(x.gid || String(x.id).split("-")[0]);
    var r = rows.filter(function (g) { return String(g.id) === gid; })[0], rep = r && r.report && r.report.angles, why = "";
    var lab = norm(si.label || (x.pick || "").replace(/\s[-+−]?\d.*$/, ""));
    if (rep) ["spot", "market", "form", "out", "matchup", "number"].some(function (k) { var a = rep[k]; if (a && a.lean && a.text && (norm(a.lean) === lab || norm(ab(a.lean)) === lab)) { why = a.text; return true; } return false; });
    if (!why && x.signal && x.signal.reason) why = x.signal.reason + ".";
    // Dec 24 2026 (owner: the Free Play should match the new look): the picked team's colours for the ticket band
    var pickTeam = si.kind === "total" || /^(over|under)\b/i.test(String(x.pick || "")) ? null :
      (si.label && norm(si.label) === norm(home)) || norm(String(x.pick || "")).indexOf(norm(home)) === 0 ? home :
      (si.label && norm(si.label) === norm(away)) || norm(String(x.pick || "")).indexOf(norm(away)) === 0 ? away : null;
    var th = pickTeam ? teamHex(pickTeam) : null;
    return { sport: S, date: date, away: shortName(away) || away, home: shortName(home) || home, awayAb: ab(away), homeAb: ab(home),
      awayCol: col(away), homeCol: col(home), neutral: !!x.neutral, tip: tip, pick: pretty(x.pick).replace(/-(?=\d)/g, MIN), stars: rated(x).stars || 0, tiles: tiles, why: why,
      share: (function () { try {               // Dec 24 2026 (owner): the Free Play post is the share card, marked Free Play
        var b = betSpec(x), v = b.v3 || {};
        if (!b.v3) return null;
        var o = Object.assign({}, v, { when: b.when, stars: b.stars, setup: b.setup, result: null });
        o.eyebrow = "Free Play \u00b7 " + v.eyebrow; delete o.lines; return JSON.parse(JSON.stringify(o));
      } catch (e) { return null; } })(),
      look: LOOK3 ? "v3" : "classic", pickAb: pickTeam ? ab(pickTeam) : "", tc: th ? th.c : null, c2: th ? th.c2 : null, light: th ? !!th.light : false,
      logo: (function (t) { var ti = t ? teamInfo(t) : null; return ti && ti.l ? ti.l : null; })(pickTeam),
      alogo: (function () { var ti = teamInfo(away); return ti && ti.l ? ti.l : null; })(), hlogo: (function () { var ti = teamInfo(home); return ti && ti.l ? ti.l : null; })() };
  }
  function potdCaptions(s, x) {
    var em = /NBA|NCAAB/.test(s.sport) ? "🏀" : "🏈", t = s.tiles || [], tag = function (n) { return "#" + String(n || "").replace(/[^A-Za-z0-9]/g, ""); };
    var nums = t.filter(function (c) { return c[1] && c[1] !== "—"; }).map(function (c) { return c[0].charAt(0) + c[0].slice(1).toLowerCase() + ": " + c[1]; }).join(" · ");
    var ig = em + " GTE FREE PLAY OF THE DAY\n\n" + s.pick + "\n" + s.away + " @ " + s.home + (s.tip ? " · " + s.tip.replace(" tip", "") : "") + "\n\n" +
      (s.why ? s.why + "\n\n" : "") + (nums ? nums + "\n\n" : "") +
      "Every pick we make is graded in public, wins and losses. The full card is for members: link in bio.\n\n" + POTD_RG + "\n\n" +
      ["#FreePlay", "#GainTheEdge", tag(s.sport), tag(s.away), tag(s.home), "#SportsBetting", "#SportsPicks"].join(" ");
    var head = em + " GTE FREE PLAY · " + s.date + "\n\n" + s.pick + "\n" + s.away + " @ " + s.home + (s.tip ? " · " + s.tip.replace(" tip", "") : "") + "\n\n";
    var tail = "\n\nEvery pick graded in public. 21+ #FreePlay #GainTheEdge", why = s.why || "";
    while (why && xLen(head + why + tail) > 280) why = why.replace(/\s*\S+\s*$/, "") ;
    if (why && why !== s.why) why = why.replace(/[,;:]$/, "") + "…";
    var xx = head + (why || "").trim() + tail;
    if (!why) xx = head.replace(/\n\n$/, "") + tail;
    return { ig: ig, x: xx };
  }
  // Settings > Colors (Dec 14 2026: gold and Christmas added); the Free Play image uses the same one unless you change it there
  var PAL_NAMES = { navy: "Orange on navy", charcoal: "Orange on charcoal", gold: "Black & gold", xmas: "Christmas", nye: "New Year's" };
  function sitePal() { var c = document.documentElement.getAttribute("data-palette"); return PAL_NAMES[c] ? c : "navy"; }
  var POTD_RG = "21+ · Gamble responsibly · 1-800-GAMBLER";
  function xLen(t) { var n = 0; Array.from(String(t)).forEach(function (c) { n += c.codePointAt(0) > 0x10ff ? 2 : 1; }); return n; }     // X counts emoji (and most symbols) as 2
  var POTD_LOGO = {};                                   // Dec 24 2026: team logos for the Free Play image, loaded once
  function potdLogo(url) {
    if (!url || url in POTD_LOGO) return Promise.resolve(url ? POTD_LOGO[url] : null);
    return new Promise(function (res) {
      var im = new Image(); im.crossOrigin = "anonymous";
      var done = function (ok) { if (!(url in POTD_LOGO)) { POTD_LOGO[url] = ok ? im : null; } res(POTD_LOGO[url]); };
      im.onload = function () { done(true); }; im.onerror = function () { done(false); }; setTimeout(function () { done(false); }, 6000);
      im.src = url;
    });
  }
  function potdFonts(spec) {
    var lg = spec ? [potdLogo(spec.logo), potdLogo(spec.alogo), potdLogo(spec.hlogo)] : [];
    return Promise.all(lg.concat(['italic 900 40px "Big Shoulders Display"', '900 40px "Big Shoulders Display"', '800 40px "Big Shoulders Display"', '600 20px Archivo', '700 20px Archivo', '800 20px Archivo']
      .map(function (f) { return document.fonts && document.fonts.load ? document.fonts.load(f).catch(function () {}) : null; })));
  }
  function potdSafe(cv, spec) {                         // draw; if a logo's site won't allow it in an image, draw again without it
    potdDraw(cv, spec);
    try { cv.getContext("2d").getImageData(0, 0, 1, 1); } catch (e) { potdDraw(cv, Object.assign({}, spec, { noLogo: true })); }
    return cv;
  }
  // also used by the social poster: the same picture, as a JPEG (Instagram takes JPEG only)
  window.gtePotdImage = function (spec, type) {
    return potdFonts(spec).then(function () { var cv = document.createElement("canvas"); potdSafe(cv, spec); return cv.toDataURL(type || "image/jpeg", 0.93); });
  };
  // Dec 16 2026: TikTok. TikTok's API only posts publicly after an audit, so the studio makes the video and you post it
  // from your phone: an 8-second vertical (1080 x 1920) clip of the Free Play card, kept clear of TikTok's buttons.
  var POTD_ACC = { navy: "#ff6b2c", charcoal: "#ff6b2c", gold: "#d8ad55", xmas: "#e0303f", nye: "#e8c46a" };
  function potdTikTok(s) {
    var em = /NBA|NCAAB/.test(s.sport) ? "🏀" : "🏈", tag = function (n) { return "#" + String(n || "").replace(/[^A-Za-z0-9]/g, ""); };
    return em + " Free Play of the Day: " + s.pick + "\n" + s.away + " @ " + s.home + (s.tip ? " · " + s.tip.replace(" tip", "") : "") + "\n\n" +
      (s.why ? s.why + "\n\n" : "") + "Our model's read, graded in public, win or lose. Follow to see how it lands. 21+ · for entertainment.\n\n" +
      ["#GainTheEdge", "#FreePlay", tag(s.sport), tag(s.away), tag(s.home), "#sportsanalytics"].join(" ");
  }
  // Dec 16 2026 (v2): the Free Play video as kinetic type, 9 seconds, 1080 x 1920: a hook, the matchup, the market's number
  // against ours, the pick, then the card. Real numbers only (from the image's tiles); TikTok's buttons and caption area
  // (right edge, bottom 320 px) stay clear. frame(ms) draws that moment on the returned canvas.
  var POTD_BG = { navy: "#0b1220", charcoal: "#121212", gold: "#0a0a0a", xmas: "#08150f", nye: "#08071a" };
  function potdScene(s) {
    return potdFonts(s).then(function () {
      var card = document.createElement("canvas"); potdSafe(card, s);
      var W = 1080, H = 1920, D = 9000, L = 90, MW = 840;
      var acc = POTD_ACC[s.pal] || POTD_ACC.navy, bg = POTD_BG[s.pal] || POTD_BG.navy, ink = "#ffffff";
      var accInk = /gold|nye/.test(s.pal) ? "#15100a" : "#ffffff";
      var cv = document.createElement("canvas"); cv.width = W; cv.height = H; var x = cv.getContext("2d");
      var clear = !!s.overFootage;                         // Dec 16 2026: drawn over Higgsfield footage: no backdrop, just a shade for legibility
      var BIG = 'italic 900 %px "Big Shoulders Display", Impact, sans-serif', SANS = '800 %px Archivo, Arial, sans-serif';
      function F(f, px) { return f.replace("%", px); }
      function cl(v) { return Math.max(0, Math.min(1, v)); }
      function seg(t, a, b) { return cl((t - a) / (b - a)); }
      function eo(v) { return 1 - Math.pow(1 - v, 3); }
      function eb(v) { var c = 1.70158; return 1 + (c + 1) * Math.pow(v - 1, 3) + c * Math.pow(v - 1, 2); }
      function fit(str, f, px, mw) { x.font = F(f, px); while (px > 40 && x.measureText(str).width > mw) { px -= 4; x.font = F(f, px); } return px; }
      function say(str, f, px, col, X, Y, a, sc) {
        if (a <= 0) return;
        if (clear && sc && sc > 1.03) {                   // over footage: a short motion trail while it slams in
          for (var gh = 3; gh >= 1; gh--) { x.save(); x.globalAlpha = a * 0.12 * (4 - gh); x.translate(X, Y); var gs = sc + (sc - 1) * gh * 0.6; x.scale(gs, gs);
            x.font = F(f, px); x.fillStyle = col; x.textBaseline = "alphabetic"; x.textAlign = "left"; x.fillText(str, 0, 0); x.restore(); }
        }
        x.save(); x.globalAlpha = a; x.translate(X, Y); if (sc && sc !== 1) x.scale(sc, sc);
        if (clear) { x.shadowColor = "rgba(0,0,0,0.55)"; x.shadowBlur = 24; x.shadowOffsetY = 6; }
        x.font = F(f, px); x.fillStyle = col; x.textBaseline = "alphabetic"; x.textAlign = "left"; x.fillText(str, 0, 0); x.restore();
      }
      var tl = s.tiles || [], tv = function (re) { var t = tl.filter(function (z) { return re.test(z[0]); })[0]; return t && t[1] && t[1] !== "—" ? t[1] : ""; };
      var mkt = tv(/MARKET|LINE NOW|BOOK/i), ours = tv(/OUR/i), edge = tv(/EDGE/i);
      var num = function (v) { var m = /([+−-]?\d+(\.\d+)?)\s*$/.exec(String(v).replace("−", "-")); return m ? parseFloat(m[1]) : null; };
      var tag = function (v) { return String(v).replace(/\s*[+−-]?\d+(\.\d+)?\s*$/, ""); };
      var hasGap = mkt && ours && num(mkt) != null && num(ours) != null;
      var away = String(s.away || "").toUpperCase(), home = String(s.home || "").toUpperCase(), pick = String(s.pick || "").toUpperCase();
      var pAway = fit(away, BIG, 190, MW), pHome = fit(home, BIG, 190, MW), pPick = fit(pick, BIG, 260, MW);
      var pm = /^(.*?)\s+([+−-]?\d+(\.\d+)?|ML|OVER.*|UNDER.*)$/i.exec(pick), pick1 = "", pick2 = pick;   // a long pick goes on two lines
      if (pPick < 170 && pm) { pick1 = pm[1]; pick2 = pm[2]; pPick = fit(pick2, BIG, 300, MW); }
      var pP1 = pick1 ? fit(pick1, BIG, 150, MW) : 0, pBot = 930 + (pick1 ? pP1 * 0.95 + 10 : 0) + pPick * 0.95;
      var pMk = Math.min(fit(String(mkt).toUpperCase(), BIG, 200, MW), fit(String(ours).toUpperCase(), BIG, 200, MW));
      var stripes = document.createElement("canvas"); stripes.width = W; stripes.height = H;   // the moving texture, drawn once
      var sx = stripes.getContext("2d"); sx.strokeStyle = acc; sx.globalAlpha = 0.07; sx.lineWidth = 26;
      for (var k = -H; k < W + H; k += 120) { sx.beginPath(); sx.moveTo(k, 0); sx.lineTo(k - H * 0.55, H); sx.stroke(); }
      var cw = 780, ch = Math.round(cw * card.height / card.width);
      function base(t, col) {
        if (clear) { x.clearRect(0, 0, W, H); var sh = x.createLinearGradient(0, 0, W, 0); sh.addColorStop(0, "rgba(0,0,0,0.55)"); sh.addColorStop(1, "rgba(0,0,0,0.15)"); x.fillStyle = sh; x.fillRect(0, 0, W, H); var sv = x.createLinearGradient(0, H * 0.45, 0, H); sv.addColorStop(0, "rgba(0,0,0,0)"); sv.addColorStop(1, "rgba(0,0,0,0.6)"); x.fillStyle = sv; x.fillRect(0, 0, W, H); return; }
        x.fillStyle = col || bg; x.fillRect(0, 0, W, H);
        x.save(); x.translate(-((t * 40) % 120), 0); x.drawImage(stripes, 0, 0); x.restore();
        var g = x.createRadialGradient(W / 2, H * 0.45, 200, W / 2, H * 0.45, H * 0.8); g.addColorStop(0, "rgba(0,0,0,0)"); g.addColorStop(1, "rgba(0,0,0,0.55)");
        x.fillStyle = g; x.fillRect(0, 0, W, H);
      }
      function flash(t, at) { var a = 1 - seg(t, at, at + 0.18); if (t >= at && a > 0) { x.fillStyle = "rgba(255,255,255," + ((clear ? 0.3 : 0.55) * a) + ")"; x.fillRect(0, 0, W, H); } }
      function shake(t, at, amp) { var q = seg(t, at, at + 0.3); if (q <= 0 || q >= 1) return [0, 0]; var d = amp * (1 - q); return [Math.sin(t * 90) * d, Math.cos(t * 70) * d]; }
      function bar(X, Y, w, h, col, a) { x.save(); x.globalAlpha = a; x.fillStyle = col; x.beginPath(); x.moveTo(X + 24, Y); x.lineTo(X + w, Y); x.lineTo(X + w - 24, Y + h); x.lineTo(X, Y + h); x.closePath(); x.fill(); x.restore(); }
      var T2 = 1.4, T3 = 3.1, T4 = hasGap ? 5.5 : 3.1, T5 = T4 + 2.0;
      function frame(ms) {
        var t = ms / 1000;
        if (t < T2) {                                     // 1. the hook
          base(t);
          bar(L - 30, 700, eo(seg(t, 0.45, 0.8)) * 980, 300, acc, 0.9);
          var sk = shake(t, 0.5, 14), w = [["FREE", 300, 0.0], ["PLAY", 300, 0.14], ["OF THE DAY", 150, 0.3]];
          w.forEach(function (z, n) { var q = seg(t, z[2], z[2] + 0.22); say(z[0], BIG, z[1], ink, L + sk[0], [620, 900, 1060][n] + sk[1], q, 1 + 0.5 * (1 - eo(q))); });
          say("GainTheEdge · " + (s.date || ""), SANS, 40, acc, L, 1160, eo(seg(t, 0.55, 0.8)));
        } else if (t < T3) {                              // 2. the matchup
          base(t);
          var a1 = eo(seg(t, T2, T2 + 0.35)), a2 = eo(seg(t, T2 + 0.15, T2 + 0.5));
          say("AWAY", SANS, 38, acc, L, 520, a1);
          say(away, BIG, pAway, ink, L - (1 - a1) * 900, 520 + pAway * 0.92, 1);
          var pa = eb(seg(t, T2 + 0.25, T2 + 0.5));
          x.save(); x.globalAlpha = cl(pa); x.translate(L + 70, 930); x.scale(pa, pa); x.fillStyle = acc; x.beginPath(); x.arc(0, 0, 70, 0, 6.2832); x.fill();
          x.font = F(BIG, 90); x.fillStyle = accInk; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText("@", 0, 4); x.restore();
          say("HOME", SANS, 38, acc, L, 1100, a2);
          say(home, BIG, pHome, ink, L + (1 - a2) * 900, 1100 + pHome * 0.92, 1);
          say(String(s.tip || "").toUpperCase(), SANS, 40, "rgba(255,255,255,.75)", L, 1460, eo(seg(t, T2 + 0.6, T2 + 0.9)));
          flash(t, T2);
        } else if (t < T4) {                              // 3. their number vs ours
          base(t);
          var m1 = eo(seg(t, T3, T3 + 0.25)), m2 = eo(seg(t, T3 + 0.6, T3 + 0.85)), cnt = eo(seg(t, T3 + 0.7, T3 + 1.3));
          say("THE MARKET SAYS", SANS, 44, "rgba(255,255,255,.7)", L, 740, m1);
          say(String(mkt).toUpperCase(), BIG, pMk, ink, L, 940, m1, 1 + 0.3 * (1 - m1));
          var a = num(mkt), b = num(ours), v = a + (b - a) * cnt, sg = v > 0 ? "+" : v < 0 ? "−" : "";
          say("OUR MODEL SAYS", SANS, 44, acc, L, 1120, m2);
          say((tag(ours) + " " + sg + Math.abs(v).toFixed(1)).toUpperCase(), BIG, pMk, acc, L, 1320, m2, 1 + 0.3 * (1 - m2));
          var g1 = eo(seg(t, T3 + 1.35, T3 + 1.7));
          if (g1 > 0) {
            var y0 = 1470, x0 = L + 10, x1 = L + 10 + 760 * g1;
            x.save(); x.globalAlpha = g1; x.strokeStyle = "rgba(255,255,255,.35)"; x.lineWidth = 6; x.beginPath(); x.moveTo(x0, y0); x.lineTo(x1, y0); x.stroke();
            x.fillStyle = ink; x.beginPath(); x.arc(x0, y0, 16, 0, 6.2832); x.fill(); x.fillStyle = acc; x.beginPath(); x.arc(x1, y0, 22, 0, 6.2832); x.fill(); x.restore();
          }
          var st = eb(seg(t, T3 + 1.6, T3 + 1.9));
          if (st > 0 && edge) { x.save(); x.translate(L + 380, 1620); x.rotate(-0.06); x.scale(st, st); bar(-360, -80, 760, 130, acc, 1);
            x.font = F(BIG, 96); x.fillStyle = accInk; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText(String(edge).toUpperCase() + " EDGE", 0, -14); x.restore(); }
          flash(t, T3);
        } else if (t < T5) {                              // 4. the pick
          var wp = eo(seg(t, T4, T4 + 0.2));
          base(t);
          var pInk = clear ? ink : accInk;
          if (clear) { var bw = eo(seg(t, T4 + 0.05, T4 + 0.3)); bar(L - 40, 930 + (pick1 ? pP1 * 0.95 + 10 : 0) + pPick * 0.12, (MW + 60) * bw, pPick * 0.98, acc, 0.92); }
          else { x.save(); x.fillStyle = acc; x.beginPath(); x.moveTo(0, 0); x.lineTo((W + H * 0.5 + 60) * wp, 0); x.lineTo((W + H * 0.5 + 60) * wp - H * 0.5, H); x.lineTo(0, H); x.closePath(); x.fill(); x.restore(); }
          var pk = seg(t, T4 + 0.12, T4 + 0.4), sk2 = shake(t, T4 + 0.35, 18);
          say("THE PICK", SANS, 52, clear ? acc : accInk, L + sk2[0], 930, eo(seg(t, T4 + 0.05, T4 + 0.25)));
          if (pick1) say(pick1, BIG, pP1, pInk, L + sk2[0], 930 + pP1 * 0.95 + sk2[1], cl(pk * 2), 1 + 0.6 * (1 - eo(pk)));
          say(pick2, BIG, pPick, pInk, L + sk2[0], 930 + (pick1 ? pP1 * 0.95 + 10 : 0) + pPick * 0.95 + sk2[1], cl(pk * 2), 1 + 0.6 * (1 - eo(pk)));
          var n = s.stars || 0;
          for (var q = 0; q < n; q++) { var sp = eb(seg(t, T4 + 0.6 + q * 0.12, T4 + 0.8 + q * 0.12)); if (sp > 0) {
            x.save(); x.translate(L + 40 + q * 92, pBot + 90); x.scale(sp, sp); x.fillStyle = clear ? acc : accInk; x.beginPath();
            for (var r = 0; r < 10; r++) { var rr = r % 2 ? 17 : 40, an = -Math.PI / 2 + r * Math.PI / 5; x.lineTo(Math.cos(an) * rr, Math.sin(an) * rr); }
            x.closePath(); x.fill(); x.restore(); } }
          if (s.why) {                                    // the why, only if it fits whole above TikTok's caption area
            x.save(); x.font = F(SANS, 40); var words = String(s.why).split(" "), line = "", lines = [];
            words.forEach(function (wd) { var tt = line ? line + " " + wd : wd; if (x.measureText(tt).width > MW) { lines.push(line); line = wd; } else line = tt; });
            if (line) lines.push(line);
            var y0w = pBot + (n ? 190 : 100);
            if (y0w + (lines.length - 1) * 54 <= 1620) { x.globalAlpha = eo(seg(t, T4 + 0.9, T4 + 1.2)); x.fillStyle = pInk; lines.forEach(function (ln, li) { x.fillText(ln, L, y0w + li * 54); }); }
            x.restore(); }
          flash(t, T4);
        } else {                                          // 5. the card and the ask
          base(t);
          var c5 = eo(seg(t, T5, T5 + 0.4));
          x.save(); x.globalAlpha = c5; x.shadowColor = "rgba(0,0,0,.6)"; x.shadowBlur = 50; x.shadowOffsetY = 20;
          x.drawImage(card, L + 30, 160 + (1 - c5) * 200, cw, ch); x.restore();
          var c6 = eo(seg(t, T5 + 0.35, T5 + 0.65));
          say("Result posted after the game.", SANS, 46, ink, L, 160 + ch + 110, c6);
          say("Follow so you don't miss it.", SANS, 46, acc, L, 160 + ch + 172, c6);
          flash(t, T5);
        }
      }
      D = Math.round((T5 + 1.6) * 1000);
      frame(0);
      return { cv: cv, frame: frame, D: D };
    });
  }
  window.gtePotdScene = function (spec) {                 // for the social poster: JPEG frames of the video, made on the site itself
    return potdScene(spec).then(function (sc) {
      window.gtePotdFrame = function (ms) { sc.frame(ms); return sc.cv.toDataURL(spec.overFootage ? "image/png" : "image/jpeg", 0.9); };
      return sc.D;
    });
  };
  function potdVideo(s, onTick) {
    var types = ["video/mp4;codecs=avc1.42E01E", "video/mp4", "video/webm;codecs=vp9", "video/webm"];
    var mime = window.MediaRecorder ? types.filter(function (t) { return MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(t); })[0] : null;
    if (!mime) return Promise.reject(new Error("This browser can't record video. Try Chrome or Safari."));
    return potdScene(s).then(function (sc) {
      var cv = sc.cv, frame = sc.frame, D = sc.D;
      return new Promise(function (res, rej) {
        var st = cv.captureStream(30), rec = new MediaRecorder(st, { mimeType: mime, videoBitsPerSecond: 8000000 }), parts = [];
        rec.ondataavailable = function (e) { if (e.data && e.data.size) parts.push(e.data); };
        rec.onerror = function (e) { rej(e.error || new Error("recording failed")); };
        rec.onstop = function () { res({ blob: new Blob(parts, { type: mime.split(";")[0] }), ext: mime.indexOf("mp4") >= 0 ? "mp4" : "webm" }); };
        var t0 = performance.now(); rec.start(250);
        (function loop() {
          var ms = performance.now() - t0; frame(Math.min(ms, D)); if (onTick) onTick(Math.min(1, ms / D));
          if (ms < D) requestAnimationFrame(loop); else setTimeout(function () { rec.stop(); }, 120);
        })();
      });
    });
  }
  function freeStudio(id) {
    if (!SB || !AUTH.admin) return;
    var x = ((state.data && state.data.bets) || []).filter(function (y) { return String(y.id) === String(id); })[0]; if (!x) return;
    var c = FREE.choice, mine = c && c.sport === sportKey() && String(c.bet_id) === String(id);
    var s = mine && c.spec ? c.spec : potdSpec(x);
    if (!s.pal || !(mine && c.spec)) s.pal = (mine && c.spec && c.spec.pal) || sitePal();
    var cap = mine && c.caption_ig ? { ig: c.caption_ig, x: c.caption_x } : potdCaptions(s, x);
    var posted = mine && c.posted_at, queued = mine && c.publish_at && !posted, other = c && !mine && (c.posted_at || c.publish_at);
    function inp(k, lab, v, wide) { return '<label class="ps-f' + (wide ? " wide" : "") + '">' + lab + '<input data-k="' + k + '" value="' + esc(v == null ? "" : v) + '"></label>'; }
    var tl = (s.tiles || []).map(function (t, i) { return inp("t" + i, esc(t[0].charAt(0) + t[0].slice(1).toLowerCase()), t[1]); }).join("");
    modal('<form class="ps" novalidate><h2>Free Play of the Day</h2>' +
      (other ? '<p class="ps-warn">Today’s Free Play (' + esc(c.pick || "") + ") is already " + (c.posted_at ? "posted" : "queued") + ". Publishing this one replaces it only if it hasn’t posted yet.</p>" : "") +
      '<div class="ps-grid"><div class="ps-prev"><canvas aria-label="Preview of the post image"></canvas><small>1080 × 1350 · Instagram portrait, also posted on X</small></div><div class="ps-form">' +
      '<div class="ps-f wide">Colors<div class="seg ps-pal" role="group" aria-label="Image colors">' + Object.keys(PAL_NAMES).map(function (k) { return '<button type="button" data-ppal="' + k + '" aria-pressed="' + (s.pal === k) + '">' + esc(PAL_NAMES[k]) + "</button>"; }).join("") + "</div></div>" +
      inp("pick", "The pick", s.pick, true) + '<div class="ps-row">' + tl + "</div>" +
      '<label class="ps-f wide">Why, one or two short sentences<textarea data-k="why" rows="2">' + esc(s.why || "") + "</textarea></label>" +
      '<label class="ps-chk"><input type="checkbox" data-k="stars"' + (s.stars ? " checked" : "") + "> Show the " + (s.stars || rated(x).stars || 0) + " stars</label>" +
      '<label class="ps-f wide">Instagram caption<textarea data-k="ig" rows="7">' + esc(cap.ig) + '</textarea><small data-cnt="ig"></small></label>' +
      '<label class="ps-f wide">X post<textarea data-k="x" rows="5">' + esc(cap.x) + '</textarea><small data-cnt="x"></small></label>' +
      '<button type="button" class="lnk" data-recap>Rewrite both captions from the image</button>' +
      "</div></div>" +
      '<div class="ps-act"><button type="button" class="btn ghost" data-dl>Download image</button><button type="button" class="btn ghost" data-vid>🎬 TikTok video</button><button type="button" class="btn ghost" data-tt>Copy TikTok caption</button><button type="button" class="btn ghost" data-cp="ig">Copy Instagram caption</button><button type="button" class="btn ghost" data-cp="x">Copy X post</button>' +
      (posted ? '<span class="ps-st ok">✓ Posted ' + esc(new Date(c.posted_at).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })) + (c.note ? " · " + esc(c.note) : "") + "</span>"
        : '<button type="button" class="btn" data-pub>' + (queued ? "Update and publish" : "Publish to socials") + "</button>" + (queued ? '<button type="button" class="btn ghost" data-unpub>Cancel</button>' : "")) +
      '</div><p class="ps-st" data-st>' + (queued ? "⏳ Queued: it posts within a few minutes" + (c.note ? " (" + esc(c.note) + ")" : "") + "." : "") + "</p></form>", function (m, close) {
      var cv = m.querySelector("canvas"), stars0 = s.stars || rated(x).stars || 0, t;
      function read() {
        var g = function (k) { var e = m.querySelector('[data-k="' + k + '"]'); return e ? e.value : ""; };
        s.pick = g("pick").trim(); s.why = g("why").trim(); s.stars = m.querySelector('[data-k="stars"]').checked ? stars0 : 0;
        (s.tiles || []).forEach(function (tt, i) { tt[1] = g("t" + i).trim(); });
      }
      function draw() { read(); potdFonts(s).then(function () { potdSafe(cv, s); }); count(); }
      function count() { ["ig", "x"].forEach(function (k) { var v = m.querySelector('[data-k="' + k + '"]').value, n = k === "x" ? xLen(v) : Array.from(v).length, mx = k === "x" ? 280 : 2200;
        var e = m.querySelector('[data-cnt="' + k + '"]'); e.textContent = n + " / " + mx; e.className = n > mx ? "bad" : ""; }); }
      draw();
      m.addEventListener("input", function (e) { if (e.target.matches("[data-k]")) { clearTimeout(t); t = setTimeout(draw, 120); } });
      m.addEventListener("change", function (e) { if (e.target.matches('[data-k="stars"]')) draw(); });
      function say(h) { m.querySelector("[data-st]").innerHTML = h; }
      m.addEventListener("click", function (e) {
        var b = e.target.closest && e.target.closest("button"); if (!b) return;
        if (b.hasAttribute("data-ppal")) { s.pal = b.getAttribute("data-ppal"); [].forEach.call(m.querySelectorAll("[data-ppal]"), function (y) { y.setAttribute("aria-pressed", String(y === b)); }); draw(); return; }
        if (b.hasAttribute("data-recap")) { read(); var cc = potdCaptions(s, x); m.querySelector('[data-k="ig"]').value = cc.ig; m.querySelector('[data-k="x"]').value = cc.x; count(); return; }
        if (b.hasAttribute("data-dl")) { read(); window.gtePotdImage(s).then(function (u2) { var a = document.createElement("a"); a.href = u2; a.download = "GTE-Free-Play-" + etDay() + ".jpg"; document.body.appendChild(a); a.click(); a.remove(); }); return; }
        if (b.hasAttribute("data-tt")) { read(); var tv = potdTikTok(s);
          (navigator.clipboard ? navigator.clipboard.writeText(tv) : Promise.reject()).then(function () { toast("TikTok caption copied"); }, function () { toast("Couldn’t copy"); }); return; }
        if (b.hasAttribute("data-vid")) {
          read(); b.disabled = true; var lab = b.textContent;
          potdVideo(s, function (p) { b.textContent = "Recording " + Math.round(p * 100) + "%"; }).then(function (v) {
            b.disabled = false; b.textContent = lab;
            var name = "GTE-Free-Play-" + etDay() + "." + v.ext, f = window.File ? new File([v.blob], name, { type: v.blob.type }) : null;
            if (f && navigator.canShare && navigator.canShare({ files: [f] })) {      // on a phone: straight to the share sheet (pick TikTok)
              navigator.share({ files: [f], text: potdTikTok(s) }).catch(function () {}); return;
            }
            var a = document.createElement("a"); a.href = URL.createObjectURL(v.blob); a.download = name; document.body.appendChild(a); a.click(); a.remove();
            toast("Video saved. Post it on TikTok with the TikTok caption.");
          }, function (er) { b.disabled = false; b.textContent = lab; say("Couldn’t make the video: " + esc((er && er.message) || er)); });
          return;
        }
        if (b.hasAttribute("data-cp")) { var v = m.querySelector('[data-k="' + b.getAttribute("data-cp") + '"]').value;
          (navigator.clipboard ? navigator.clipboard.writeText(v) : Promise.reject()).then(function () { toast("Copied"); }, function () { toast("Couldn’t copy: select the text and copy it"); }); return; }
        if (b.hasAttribute("data-unpub")) { b.disabled = true; SB.from("free_pick_choice").delete().eq("day", etDay()).then(function (r) { if (r && r.error) { b.disabled = false; return say("Couldn’t cancel: " + esc(r.error.message)); } FREE.choice = null; close(); render(); toast("Free Play cancelled"); }); return; }
        if (b.hasAttribute("data-pub")) {
          read();
          var ig = m.querySelector('[data-k="ig"]').value.trim(), xp = m.querySelector('[data-k="x"]').value.trim();
          if (!s.pick) return say("Add the pick first.");
          if (xLen(xp) > 280) return say("The X post is over 280 characters.");
          if (Array.from(ig).length > 2200) return say("The Instagram caption is over 2,200 characters.");
          if (started(x.kickoff)) return say("This game has already started.");
          b.disabled = true; say("Saving…");
          SB.from("free_pick_choice").upsert({ day: etDay(), sport: sportKey(), card: String(state.weekId), bet_id: String(x.id), pick: s.pick, game: x.game || "", kickoff: x.kickoff || "",
            chosen_by: AUTH.user.id, chosen_at: new Date().toISOString(), spec: s, caption_ig: ig, caption_x: xp, publish_at: new Date().toISOString(), posted_at: null, note: null }, { onConflict: "day" }).select().maybeSingle().then(function (r) {
            b.disabled = false;
            if (r && r.error) return say("Couldn’t publish: " + esc(r.error.message) + (/column|schema/i.test(r.error.message) ? " (run the Free Play setup SQL in Supabase first)" : ""));
            FREE.choice = (r && r.data) || null; freePoll(); close(); render(); toast("Queued: posting to your socials");
          }, function (er) { b.disabled = false; say("Couldn’t publish: " + esc((er && er.message) || er)); });
        }
      });
    });
  }
  // while a Free Play is queued, check every 20 seconds whether the poster has posted it
  function freePoll() {
    clearTimeout(FREE.poll);
    var c = FREE.choice; if (!c || c.posted_at || !c.publish_at || !SB) return;
    FREE.poll = setTimeout(function () {
      SB.from("free_pick_choice").select("*").eq("day", etDay()).maybeSingle().then(function (q) {
        if (q && !q.error) { var was = FREE.choice; FREE.choice = q.data || null; if (FREE.choice && FREE.choice.posted_at && !(was && was.posted_at)) toast("✓ Free Play posted"); render(); }
        freePoll();
      }, function () { freePoll(); });
    }, 20000);
  }
  function trackBtn(id) {
    if (!AUTH.on || !AUTH.user) return "";
    var t = trackedBy(id);
    return '<button type="button" class="trackbtn' + (t ? " on" : "") + '" data-track="' + esc(id) + '" aria-label="' + (t ? "Tracked in My bets" : "Track this bet in My bets") + '">' + (t ? "✓ Tracked" : "+ Track") + "</button>";
  }
  function isoOfET(k) { var p = parseET(k); return p ? new Date(p.tba ? p.utc + 17 * 3600000 : p.utc).toISOString() : null; }
  // what the Track button on a card opens
  function trackSpec(id) {
    var d = state.data || {}, sp = id.split(":")[0];
    if (sp === "nba") {
      var gid = id.split(":")[1], g = (d.games || []).filter(function (y) { return String(y.id) === gid; })[0]; if (!g) return null;
      var ms = g.mkt_spread, mt = g.mkt_total, ph = g.mkt_home_win;
      var mlH = ph > 0 && ph < 1 ? amerOf(ph) : null, mlA = ph > 0 && ph < 1 ? amerOf(1 - ph) : null;
      var opts = [
        { key: "sa", market: "Spread", side: "away", team: g.away_abbr, line: ms == null ? null : -ms, price: -110 },
        { key: "sh", market: "Spread", side: "home", team: g.home_abbr, line: ms, price: -110 },
        { key: "ov", market: "Total", side: "over", line: mt, price: -110 },
        { key: "un", market: "Total", side: "under", line: mt, price: -110 },
        { key: "ma", market: "Moneyline", side: "away", team: g.away_abbr, line: null, price: mlA },
        { key: "mh", market: "Moneyline", side: "home", team: g.home_abbr, line: null, price: mlH }];
      var def = ms != null && g.our_spread != null && g.our_spread > ms ? "sa" : "sh";
      if (g.combo && g.combo.team) def = g.combo.team === g.away_abbr ? "sa" : "sh";
      var ang = g.angle && String(g.angle.pick || ""); if (ang) def = ang.indexOf(g.away_abbr) === 0 || ang.indexOf(g.away) === 0 ? "sa" : "sh";
      // the bet we actually flagged on this game (Nov 12 2026, outside audit): its own stars, stake, side and line, never a default
      var P = null, PK = [["angle", g.home_abbr], ["combo"], ["bs"], ["hc"], ["re"], ["fs"], ["mk"], ["lh"], ["fm"], ["rm"], ["ft"]];
      for (var pi = 0; pi < PK.length && !P; pi++) { var c = g[PK[pi][0]]; if (c && !c.paper && +c.stake > 0) P = { k: PK[pi][0], x: c, team: c.team || PK[pi][1] }; }
      if (P) {
        var opt = P.k === "ft" ? "ov" : P.k === "mk" ? (P.team === g.away_abbr ? "ma" : "mh") : (P.team === g.away_abbr ? "sa" : "sh");
        def = opt;
        opts.forEach(function (o) { if (o.key === opt) { if (P.x.line != null && o.market !== "Moneyline") o.line = +P.x.line; if (P.x.price != null && o.market === "Moneyline") o.price = +P.x.price; } });
      }
      return { sport: "nba", game: g.away + " @ " + g.home, away: g.away, home: g.home, starts_at: new Date(g.tip).toISOString(), espn_id: String(g.id),
        opts: opts, def: def, stars: P ? (+P.x.stars || 1) : null, units: P ? +P.x.stake : 0, from: "nba:" + g.id };
    }
    var x = (d.bets || []).filter(function (y) { return sportKey() + ":" + y.id === id; })[0]; if (!x) return null;
    var rt = rated(x), mk = x.market, kind = mk.indexOf("Total") >= 0 && mk !== "Team Total" ? "total" : mk.indexOf("Spread") >= 0 ? "spread" : "other";
    var side = kind === "total" ? ouOf(x) : kind === "spread" ? sideOf(x) : null, ln = kind === "other" ? (x.line == null ? null : +x.line) : lineOf(x);
    var team = side === "home" ? x.home : side === "away" ? x.away : null, em = /^(\d{6,})-/.exec(x.id || "");
    var auto = AUTO_MK[mk] && (kind !== "spread" || side) && (kind !== "total" || side);
    return { sport: sportKey(), game: x.game, away: x.away, home: x.home, starts_at: isoOfET(x.kickoff), espn_id: em ? em[1] : null,
      opts: [{ key: "x", market: auto ? mk : (mk || "Other"), side: side, team: team, line: isNaN(ln) ? null : ln, price: x.price == null ? -110 : Math.round(+x.price), pick: pretty(x.pick), fixed: !auto }],
      def: "x", stars: rt.stars || null, units: rt.stake || 0, from: id };
  }
  function modal(html, onReady) {
    var old = document.querySelector(".authm"); if (old) old.remove();
    var m = document.createElement("div"); m.className = "authm trackm"; m.setAttribute("role", "dialog"); m.setAttribute("aria-modal", "true");
    m.innerHTML = html; document.body.appendChild(m);
    function close() { m.remove(); document.removeEventListener("keydown", onKey); }
    function onKey(e) { if (e.key === "Escape") close(); }
    document.addEventListener("keydown", onKey);
    m.addEventListener("click", function (e) { if (e.target === m || (e.target.closest && e.target.closest("[data-close]"))) close(); });
    onReady(m, close);
    var f = m.querySelector("select, input"); if (f) setTimeout(function () { f.focus(); }, 30);
  }
  function stakeHint(units) {
    var ud = unitDollars(), bu = bankUnit();
    return (units ? "Suggested: <b>" + u(units) + "u = " + money(units * ud) + "</b>" : "1 unit = <b>" + money(ud) + "</b>") +
      (bu ? " (" + ((MB.set && MB.set.unit_pct) || 1) + "% of your bankroll)" : ' · <button type="button" class="lnk" data-setbank>set your bankroll</button>');
  }
  function openTrack(spec) {
    if (!isMember()) { modal('<form><h2>Track your bets</h2><p class="fine" style="font-size:14px;color:var(--ink-2)">Tracking is part of the membership. Once yours is active, every pick has a Track button and My bets grades them for you.</p><button type="button" class="btn" data-close>OK</button></form>', function () {}); return; }
    var o0 = spec.opts.filter(function (o) { return o.key === spec.def; })[0] || spec.opts[0];
    var many = spec.opts.length > 1, sug = spec.units ? r2(spec.units * unitDollars()) : "";
    function optLabel(o) { return pickFor(o, o.line) + (o.line == null && /Spread|Total/.test(o.market) ? "(no market line yet)" : "") + (o.market === "Moneyline" && o.price ? " " + price(o.price) : ""); }
    modal('<form novalidate><h2>Track this bet</h2><div class="tm-game">' + esc(spec.game) + "<small>" + esc(SPORT_NM[spec.sport] || "") + (spec.starts_at ? " · " + esc(new Date(spec.starts_at).toLocaleString("en-US", { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })) : "") + "</small></div>" +
      (many ? '<label>Bet<select name="opt">' + spec.opts.map(function (o) { return '<option value="' + o.key + '"' + (o === o0 ? " selected" : "") + ">" + esc(optLabel(o)) + "</option>"; }).join("") + "</select></label>"
        : '<div class="tm-pick">' + esc(o0.pick || pickFor(o0, o0.line)) + "</div>") +
      '<div class="tm-row"><label class="tm-line">Your line<input name="line" inputmode="decimal" value="' + (o0.line == null ? "" : o0.line) + '"' + (o0.market === "Moneyline" || o0.fixed ? " disabled" : "") + '></label>' +
      '<label>Your price<input name="price" inputmode="text" value="' + (o0.price == null ? "" : o0.price) + '" placeholder="−110 or 54c"></label></div>' +
      '<div class="tm-row"><label>Stake ($)<input name="stake" inputmode="decimal" value="' + sug + '"></label><label>Where<input name="book" list="booksDL" value="' + esc(storeGet("gte.book") || "") + '" placeholder="Kalshi, Novig…"></label></div>' +
      '<datalist id="booksDL"><option>Kalshi</option><option>Novig</option><option>Robinhood</option><option>ProphetX</option><option>Polymarket</option><option>DraftKings</option><option>FanDuel</option><option>Other</option></datalist>' +
      '<p class="fine tm-hint">' + stakeHint(spec.units) + ". Exchange prices in cents (54c) are converted; fees aren’t included.</p>" +
      '<div class="msg" hidden></div><button type="submit" class="btn">Save to My bets</button><button type="button" class="lnk" data-close style="justify-self:center;color:var(--ink-3)">Cancel</button></form>',
      function (m, close) {
        var fm = m.querySelector("form"), sel = fm.querySelector('[name="opt"]'), li = fm.querySelector('[name="line"]'), pi = fm.querySelector('[name="price"]');
        function cur() { return sel ? spec.opts.filter(function (o) { return o.key === sel.value; })[0] : o0; }
        if (sel) sel.addEventListener("change", function () { var o = cur(); li.value = o.line == null ? "" : o.line; li.disabled = o.market === "Moneyline" || !!o.fixed; pi.value = o.price == null ? "" : o.price; });
        bindBankLink(m);
        fm.addEventListener("submit", function (e) {
          e.preventDefault();
          var o = cur(), say = function (t) { var el = fm.querySelector(".msg"); el.hidden = false; el.className = "msg err"; el.textContent = t; };
          var ln = li.disabled ? o.line : (li.value.trim() === "" ? null : +li.value.replace(/−/g, "-")), pr = parsePrice(pi.value), st = +String(fm.querySelector('[name="stake"]').value).replace(/[$,]/g, "");
          if (/Spread|Total/.test(o.market) && !o.fixed && (ln == null || isNaN(ln))) return say("Enter the line you got.");
          if (pr == null) return say("Enter a price like −110, +125 or 54c.");
          if (!(st > 0)) return say("Enter how much you bet.");
          var book = fm.querySelector('[name="book"]').value.trim(); if (book) storeSet("gte.book", book);
          var row = { sport: spec.sport, game: spec.game, away: spec.away || null, home: spec.home || null, starts_at: spec.starts_at, espn_id: spec.espn_id || null,
            market: o.market, side: o.side || null, pick: o.fixed ? (o.pick || "") : pickFor(o, ln), line: ln == null || isNaN(ln) ? null : ln, price: pr, stake: r2(st),
            book: book || null, stars: spec.stars || null, from_pick: spec.from ? spec.from + (many ? ":" + o.key : "") : null };
          saveBet(row, fm.querySelector('[type="submit"]'), say, close);
        });
      });
  }
  function saveBet(row, btn, say, close) {
    btn.disabled = true;
    SB.from("bets").insert(row).select().single().then(function (r) {
      btn.disabled = false;
      if (r.error) return say(/row-level|policy|permission/i.test(r.error.message || "") ? "Tracking is for active members." : (r.error.message || "Couldn’t save. Try again."));
      MB.list = [r.data].concat(MB.list || []); close(); toast("Saved to My bets"); render(); gradeBets();
    }, function () { btn.disabled = false; say("Couldn’t reach the server. Try again."); });
  }
  function toast(t) {
    var el = document.createElement("div"); el.className = "toast"; el.setAttribute("role", "status"); el.textContent = t; document.body.appendChild(el);
    setTimeout(function () { el.classList.add("go"); }, 1800); setTimeout(function () { el.remove(); }, 2400);
  }
  // a bet of the member's own (not from a card)
  function openAddBet() {
    var now = new Date(Date.now() + 3600000), pad2 = function (n) { return (n < 10 ? "0" : "") + n; };
    var dflt = now.getFullYear() + "-" + pad2(now.getMonth() + 1) + "-" + pad2(now.getDate()) + "T" + pad2(now.getHours()) + ":00";
    modal('<form novalidate><h2>Add a bet</h2>' +
      '<div class="tm-row"><label>Sport<select name="sport"><option value="nba">NBA</option><option value="nfl">NFL</option><option value="cfb">NCAAF (college football)</option><option value="cbb">NCAAB (college basketball)</option><option value="other">Other</option></select></label>' +
      '<label>Starts<input name="when" type="datetime-local" value="' + dflt + '"></label></div>' +
      '<div class="tm-row"><label>Away team<input name="away" placeholder="e.g. Celtics"></label><label>Home team<input name="home" placeholder="e.g. Hawks"></label></div>' +
      '<div class="tm-row"><label>Bet type<select name="mk"><option value="Spread">Spread</option><option value="Total">Total</option><option value="Moneyline">Moneyline</option><option value="Other">Other (prop, parlay…)</option></select></label>' +
      '<label>Side<select name="side"></select></label></div>' +
      '<label class="tm-desc" hidden>What you bet<input name="desc" placeholder="e.g. Tatum over 27.5 points"></label>' +
      '<div class="tm-row"><label class="tm-line">Line<input name="line" inputmode="decimal" placeholder="e.g. -3.5"></label><label>Price<input name="price" value="-110" placeholder="−110 or 54c"></label></div>' +
      '<div class="tm-row"><label>Stake ($)<input name="stake" inputmode="decimal"></label><label>Where<input name="book" list="booksDL2" value="' + esc(storeGet("gte.book") || "") + '"></label></div>' +
      '<datalist id="booksDL2"><option>Kalshi</option><option>Novig</option><option>Robinhood</option><option>ProphetX</option><option>DraftKings</option><option>FanDuel</option></datalist>' +
      '<p class="fine tm-hint">' + stakeHint(0) + '. Spreads, totals and moneylines on NBA, NFL and college games grade themselves; anything else you mark won or lost yourself.</p>' +
      '<div class="msg" hidden></div><button type="submit" class="btn">Save to My bets</button><button type="button" class="lnk" data-close style="justify-self:center;color:var(--ink-3)">Cancel</button></form>',
      function (m, close) {
        var fm = m.querySelector("form"), q = function (n) { return fm.querySelector('[name="' + n + '"]'); };
        function sides() {
          var mk = q("mk").value, a = q("away").value.trim() || "Away", h = q("home").value.trim() || "Home", keep = q("side").value;
          var op = mk === "Total" ? [["over", "Over"], ["under", "Under"]] : mk === "Other" ? [["", "—"]] : [["away", a], ["home", h]];
          q("side").innerHTML = op.map(function (x) { return '<option value="' + x[0] + '"' + (x[0] === keep ? " selected" : "") + ">" + esc(x[1]) + "</option>"; }).join("");
          q("line").disabled = mk === "Moneyline" || mk === "Other"; fm.querySelector(".tm-desc").hidden = mk !== "Other";
        }
        ["mk", "away", "home"].forEach(function (n) { q(n).addEventListener(n === "mk" ? "change" : "input", sides); }); sides();
        bindBankLink(m);
        fm.addEventListener("submit", function (e) {
          e.preventDefault();
          var say = function (t) { var el = fm.querySelector(".msg"); el.hidden = false; el.className = "msg err"; el.textContent = t; };
          var mk = q("mk").value, a = q("away").value.trim(), h = q("home").value.trim(), side = q("side").value || null;
          var ln = q("line").disabled || q("line").value.trim() === "" ? null : +q("line").value.replace(/−/g, "-"), pr = parsePrice(q("price").value), st = +String(q("stake").value).replace(/[$,]/g, "");
          var when = q("when").value ? new Date(q("when").value) : null;
          if (mk === "Other" ? !q("desc").value.trim() : !(a && h)) return say(mk === "Other" ? "Describe the bet." : "Enter both teams.");
          if ((mk === "Spread" || mk === "Total") && (ln == null || isNaN(ln))) return say("Enter the line.");
          if (pr == null) return say("Enter a price like −110, +125 or 54c.");
          if (!(st > 0)) return say("Enter how much you bet.");
          var team = side === "home" ? h : a, o = { market: mk, side: side, team: team, pick: q("desc").value.trim() };
          var book = q("book").value.trim(); if (book) storeSet("gte.book", book);
          saveBet({ sport: q("sport").value, game: a && h ? a + " @ " + h : (q("desc").value.trim()), away: a || null, home: h || null, starts_at: when && !isNaN(when) ? when.toISOString() : null,
            espn_id: null, market: mk, side: mk === "Other" ? null : side, pick: mk === "Other" ? o.pick : pickFor(o, ln), line: ln == null || isNaN(ln) ? null : ln, price: pr, stake: r2(st),
            book: book || null, stars: null, from_pick: null }, fm.querySelector('[type="submit"]'), say, close);
        });
      });
  }
  function bindBankLink(m) { var b = m.querySelector("[data-setbank]"); if (b) b.addEventListener("click", function () { m.remove(); state.view = "mybets"; render(); setTimeout(function () { var i = document.getElementById("mbBank"); if (i) { i.scrollIntoView({ block: "center" }); i.focus(); } }, 50); }); }

  // ---------- grading: ESPN final scores (and the line it closed at) for every pending bet ----------
  var MB_SB = {};
  function etYmd(iso) { return new Date(iso).toLocaleDateString("en-CA", { timeZone: "America/New_York" }).replace(/-/g, ""); }
  function sbDay(sport, day) {
    var k = sport + day; if (MB_SB[k]) return MB_SB[k];
    var q = sport === "nba" ? "/apis/site/v2/sports/basketball/nba/scoreboard?dates=" + day
      : sport === "cbb" ? "/apis/site/v2/sports/basketball/mens-college-basketball/scoreboard?limit=400&groups=50&dates=" + day
      : "/apis/site/v2/sports/football/" + (sport === "nfl" ? "nfl" : "college-football") + "/scoreboard?limit=400&dates=" + day + (sport === "cfb" ? "&groups=80" : "");
    return (MB_SB[k] = espnGet(q).catch(function () { delete MB_SB[k]; return null; }));
  }
  function teamKey(sport, n) { n = String(n || ""); if (sport === "nfl" && NFL_ALIAS[n.toUpperCase()]) n = NFL_ALIAS[n.toUpperCase()]; return norm(n); }
  function nickKey(n) { var p = String(n || "").trim().split(/\s+/); return norm(p[p.length - 1]); }
  function evFor(j, b) {
    var evs = (j && j.events) || [];
    for (var i = 0; i < evs.length; i++) {
      var ev = evs[i], c = ev.competitions && ev.competitions[0]; if (!c) continue;
      var H = null, A = null; (c.competitors || []).forEach(function (t) { if (t.homeAway === "home") H = t; else A = t; });
      if (!H || !A) continue;
      var flip = false;
      if (b.espn_id) {
        if (String(ev.id) !== String(b.espn_id)) continue;
        var hn0 = namesOf(H.team), an0 = namesOf(A.team), hk0 = teamKey(b.sport, b.home), ak0 = teamKey(b.sport, b.away);
        flip = !!(hn0[ak0] && an0[hk0]);                 // Nov 23 2026: ESPN lists the teams the other way round (neutral site)
      }
      else {
        var hn = namesOf(H.team), an = namesOf(A.team), hk = teamKey(b.sport, b.home), ak = teamKey(b.sport, b.away);
        if (b.sport === "nba" || b.sport === "nfl") { hn[nickKey(H.team && H.team.displayName)] = 1; an[nickKey(A.team && A.team.displayName)] = 1; }
        if (hn[hk] && an[ak]) flip = false; else if (hn[ak] && an[hk]) flip = true; else continue;
      }
      var hT = flip ? A : H, aT = flip ? H : A, st = c.status || ev.status || {}, ty = st.type || {};
      var ln = espnLine(c, H); if (ln && flip) ln = { sp: ln.sp == null ? null : -ln.sp, tot: ln.tot, spClose: ln.spClose, totClose: ln.totClose };
      return { status: ty.state === "post" ? (ty.completed === false || /postpon|cancel|suspend/i.test(ty.name || "") ? "void" : "final") : ty.state === "in" ? "live" : "pre",
        home: +hT.score || 0, away: +aT.score || 0, h1_home: h1of(hT, b.sport), h1_away: h1of(aT, b.sport), ln: ln, c: c, flip: flip };
    }
    return null;
  }
  function h1of(t, sport) {          // college basketball plays two halves (first half = period 1); everything else, quarters 1 + 2
    var ls = t.linescores || [];
    if (sport === "cbb") return ls.length >= 1 ? +(ls[0].value || 0) : null;
    return ls.length >= 2 ? (+(ls[0].value || 0)) + (+(ls[1].value || 0)) : null;
  }
  function gradeOne(b, e) {
    if (!e) return null;
    if (e.status === "void") return { result: "V", profit: 0, graded_at: new Date().toISOString() };
    if (e.status !== "final") return null;
    var half = /^1H/.test(b.market), mk = b.market.replace(/^1H\s*/, ""), A = half ? e.h1_away : e.away, H = half ? e.h1_home : e.home, L = +b.line, diff;
    if (A == null || H == null) return null;
    if (mk === "Spread") { if (b.side !== "home" && b.side !== "away" || isNaN(L)) return null; diff = (b.side === "home" ? H - A : A - H) + L; }
    else if (mk === "Total") { if (b.side !== "over" && b.side !== "under" || isNaN(L)) return null; diff = b.side === "over" ? A + H - L : L - (A + H); }
    else if (mk === "Moneyline") { if (b.side !== "home" && b.side !== "away") return null; diff = b.side === "home" ? H - A : A - H; }
    else return null;
    var r = diff > 0 ? "W" : diff < 0 ? "L" : "P", close = null;
    // only a line ESPN marks as the CLOSE is saved as the close (not the opener or a mid-day number)
    if (!half && e.ln) { if (mk === "Spread" && e.ln.sp != null && e.ln.spClose) close = b.side === "home" ? e.ln.sp : -e.ln.sp; if (mk === "Total" && e.ln.tot != null && e.ln.totClose) close = e.ln.tot; }
    return { result: r, profit: betProfit(r, b.stake, b.price), close_line: close, final: (half ? "1H " : "") + e.away + "–" + e.home, graded_at: new Date().toISOString() };
  }
  var gradingNow = false;
  function gradeBets() {
    if (gradingNow || !SB || !isMember() || !MB.list) return;
    var due = MB.list.filter(function (b) {
      return !b.result && AUTO_MK[b.market] && b.sport !== "other" && b.starts_at && (b.espn_id || (b.home && b.away)) &&
        Date.now() - new Date(b.starts_at).getTime() > (b.sport === "nba" ? 2 : 3) * 3600000 && Date.now() - new Date(b.starts_at).getTime() < 60 * 86400000;
    });
    if (!due.length) return;
    gradingNow = true;
    Promise.all(due.map(function (b) {
      var day = etYmd(b.starts_at), prev = etYmd(new Date(b.starts_at).getTime() - 86400000);
      return sbDay(b.sport, day).then(function (j) {
        var e = evFor(j, b);
        return e ? e : sbDay(b.sport, prev).then(function (j2) { return evFor(j2, b); });       // a late start can sit on the previous ESPN day
      }).then(function (e) {
        var p = gradeOne(b, e); if (!p) return false;
        return SB.from("bets").update(p).eq("id", b.id).then(function (r) { if (r && r.error) return false; for (var k in p) b[k] = p[k]; return true; }, function () { return false; });
      }).catch(function () { return false; });
    })).then(function (rs) { gradingNow = false; if (rs.some(Boolean)) render(); }, function () { gradingNow = false; });
  }
  setInterval(function () { if (!document.hidden && MB.list && state.view === "mybets") gradeBets(); }, 10 * 60000);

  // ---------- the My bets page ----------
  function mbStats(list) {
    var s = { n: 0, w: 0, l: 0, p: 0, v: 0, profit: 0, risked: 0, open: 0, openStake: 0, clvN: 0, clvSum: 0, clvBeat: 0 };
    list.forEach(function (b) {
      if (!b.result) { s.open++; s.openStake += +b.stake; return; }
      if (b.result === "V") { s.v++; return; }
      s.n++; s[b.result.toLowerCase()]++; s.profit += +b.profit || 0; if (b.result !== "P") s.risked += +b.stake;
      var c = clvOf(b); if (c != null) { s.clvN++; s.clvSum += c; if (c > 0) s.clvBeat++; }
    });
    s.roi = s.risked ? s.profit / s.risked : null; return s;
  }
  function mbChart(list) {
    var pts = list.filter(function (b) { return b.result && b.result !== "V"; }).slice().sort(function (a, b) { return new Date(a.starts_at || a.created_at) - new Date(b.starts_at || b.created_at); });
    if (pts.length < 2) return "";
    var cum = 0, ys = [0].concat(pts.map(function (b) { cum += +b.profit || 0; return cum; }));
    var W = 640, H = 150, P = 8, lo = Math.min(0, Math.min.apply(null, ys)), hi = Math.max(0, Math.max.apply(null, ys)), rng = hi - lo || 1;
    var X = function (i) { return P + i * (W - 2 * P) / (ys.length - 1); }, Y = function (v) { return P + (hi - v) * (H - 2 * P) / rng; };
    var d = ys.map(function (v, i) { return (i ? "L" : "M") + X(i).toFixed(1) + " " + Y(v).toFixed(1); }).join(" ");
    var up = cum >= 0;
    return '<div class="panel mb-chart"><h3>Profit over time <small class="' + (up ? "up" : "down") + '">' + (cum >= 0 ? "+" : "") + money(cum) + "</small></h3>" +
      '<svg viewBox="0 0 ' + W + " " + H + '" preserveAspectRatio="none" role="img" aria-label="Running profit after each settled bet, ending at ' + money(cum) + '">' +
      '<line x1="0" x2="' + W + '" y1="' + Y(0).toFixed(1) + '" y2="' + Y(0).toFixed(1) + '" class="zero"/>' +
      '<path d="' + d + " L" + X(ys.length - 1).toFixed(1) + " " + Y(0).toFixed(1) + " L" + X(0).toFixed(1) + " " + Y(0).toFixed(1) + 'Z" class="area ' + (up ? "pos" : "neg") + '"/>' +
      '<path d="' + d + '" class="ln ' + (up ? "pos" : "neg") + '" vector-effect="non-scaling-stroke"/></svg><p class="note">' + pts.length + " settled bets, oldest to newest.</p></div>";
  }
  function mbRowsBy(list, keyFn, labels) {
    var g = {}; list.forEach(function (b) { var k = keyFn(b); if (k == null) return; (g[k] = g[k] || []).push(b); });
    return Object.keys(g).sort(function (a, b) { return labels.indexOf(a) - labels.indexOf(b); }).map(function (k) {
      var s = mbStats(g[k]); if (!s.n && !s.open) return "";
      return '<div class="lrow"><div>' + esc(k) + "<small>" + rec(s.w, s.l, s.p) + (s.open ? " · " + s.open + " open" : "") + (s.clvN ? " · vs close " + signed(s.clvSum / s.clvN, 1) + " pts" : "") + '</small></div><div class="tnum">' +
        (s.roi == null ? "" : signed(s.roi * 100, 1) + "%") + '</div><div class="tnum ' + (s.profit > 0 ? "up" : s.profit < 0 ? "down" : "") + '">' + (s.n ? (s.profit > 0 ? "+" : "") + money(s.profit) : "") + "</div></div>";
    }).join("");
  }
  // ---------- bet size: fractional Kelly on each setup's planned win rate ----------
  // Kelly: the share of the bankroll that grows it fastest = (b*p - (1 - p)) / b, b = profit per 1 risked. Full Kelly swings
  // hard and assumes the win rate is exactly right, so we bet a fraction of it. Planned win rate = the setup's "honest" rate
  // when the card sends one (college basketball), else its proven floor (the rate its backtest cleared with 90% confidence).
  var BK_STYLES = [["0.125", "Cautious (1/8 Kelly)"], ["0.25", "Standard (1/4 Kelly)"], ["0.5", "Aggressive (1/2 Kelly)"]];
  function kellyF(p, pr) { var b = pr == null || isNaN(pr) ? 100 / 110 : pr > 0 ? pr / 100 : 100 / -pr; return Math.max(0, (b * p - (1 - p)) / b); }
  function bkGet() {
    var o = {}; try { o = JSON.parse(storeGet("gte.bank") || "{}") || {}; } catch (e) { o = {}; }
    if (!(o.bank > 0) && MB.set && MB.set.bankroll > 0 && isMember()) o.bank = MB.set.bankroll;
    return { bank: +o.bank > 0 ? +o.bank : 0, k: BK_STYLES.some(function (x) { return x[0] === o.k; }) ? o.k : "0.25", cap: +o.cap > 0 ? +o.cap : 15 };
  }
  function bkSave(o) { storeSet("gte.bank", JSON.stringify(o)); }
  function bkSetups() {
    var d = state.data || {}, out = [];
    if (isNBA()) {
      var seen = {};
      (d.games || []).forEach(function (g) { var a = g.angle; if (a && a.name && !seen[a.name]) { seen[a.name] = 1; out.push({ name: a.name, stars: a.stars || 0, stake: a.stake || 0, p: a.win || null, paper: !a.stake }); } });
      if (!seen["Tired Traveler"]) out.push({ name: "Tired Traveler", stars: 1, stake: 0.5, p: 0.545, paper: false });
      return out;
    }
    var R = ratings();
    (d.setups || []).forEach(function (x) {
      var r = R[x.name] || {}, sheet = state.mode === "sheet", st = x.paper ? 0 : sheet ? (+x.stars || 0) : (r.stars || 0);
      out.push({ name: x.name, stars: st, stake: x.paper ? 0 : sheet ? (x.stake != null ? +x.stake : (STAKE[st] || 0)) : (r.stake || 0),
        p: honestOf(x) || r.lo || null, paper: !!x.paper || !st, n: r.n });
    });
    return out;
  }
  // the unit: the middle of (Kelly share / our stake in units) over the setups we bet
  function bkUnitPct(S, k) {
    var v = S.filter(function (x) { return !x.paper && x.stake > 0 && x.p > 0.524; }).map(function (x) { return kellyF(x.p) * k * 100 / x.stake; }).sort(function (a, b) { return a - b; });
    if (!v.length) return 1;
    var m = v.length % 2 ? v[(v.length - 1) / 2] : (v[v.length / 2 - 1] + v[v.length / 2]) / 2;
    return Math.round(Math.min(5, Math.max(0.25, m)) * 20) / 20;      // 0.05% steps, between 0.25% and 5%
  }
  // what the swings look like: 2,000 simulated runs of 500 bets, each sized as a share of the current bankroll
  function bkSim(p, frac) {
    var seed = 7; function rnd() { seed = (seed + 0x6D2B79F5) | 0; var t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
    var N = 2000, B = 500, fin = [], dd25 = 0, dd40 = 0;
    for (var i = 0; i < N; i++) {
      var w = 1, peak = 1, worst = 0;
      for (var j = 0; j < B; j++) { w *= rnd() < p ? 1 + frac * 100 / 110 : 1 - frac; if (w > peak) peak = w; var dd = 1 - w / peak; if (dd > worst) worst = dd; }
      fin.push(w); if (worst >= .25) dd25++; if (worst >= .40) dd40++;
    }
    fin.sort(function (a, b) { return a - b; });
    return { med: fin[N / 2], lo: fin[Math.floor(N * .1)], dd25: dd25 / N, dd40: dd40 / N, lose: fin.filter(function (x) { return x < 1; }).length / N };
  }
  function renderBank(el) {
    var o = bkGet(), k = +o.k, S = bkSetups(), real = S.filter(function (x) { return !x.paper && x.stake > 0 && x.p; });
    var upct = bkUnitPct(S, k), unit = o.bank * upct / 100, sp = isNBA() ? "NBA" : isCBB() ? "NCAAB" : state.sport === "nfl" ? "NFL" : "NCAAF";
    var styles = '<div class="seg" role="group" aria-label="How hard to bet">' + BK_STYLES.map(function (x) { return '<button type="button" data-bk="' + x[0] + '" aria-pressed="' + (x[0] === o.k) + '">' + x[1] + "</button>"; }).join("") + "</div>";
    var top = '<div class="panel"><h3>Your bet size</h3><p class="note">Enter the money you’ve set aside only for betting. Your unit comes from the edge each ' + sp + " setup has shown, using a fraction of the Kelly formula: bigger edge, bigger bet; small edges, small bets. Standard (1/4 Kelly) is what most professionals use.</p>" +
      '<div class="bk-in"><label>Bankroll ($)<input id="bkBank" inputmode="decimal" placeholder="e.g. 5000" value="' + (o.bank || "") + '"></label>' +
      '<label>Most at risk in one day<select id="bkCap">' + [10, 15, 20, 25].map(function (c) { return '<option value="' + c + '"' + (c === o.cap ? " selected" : "") + ">" + c + "% of bankroll</option>"; }).join("") + "</select></label></div>" +
      '<div class="bk-style">' + styles + "</div>" +
      (o.bank > 0 ? '<div class="bk-big"><div><i>1 unit (' + sp + ")</i><b>" + money(unit) + "</b><small>" + upct.toFixed(2).replace(/0$/, "") + "% of your bankroll</small></div>" +
        "<div><i>Daily limit</i><b>" + money(o.bank * o.cap / 100) + "</b><small>" + o.cap + "% of your bankroll</small></div></div>" +
        '<div class="bk-use"><button type="button" class="btn" id="bkUse">Use ' + money(unit) + " as my unit</button><span>Every pick card then shows its stake in dollars at this size.</span></div>"
        : '<p class="note" style="margin-top:12px">Enter your bankroll to see your unit in dollars.</p>') + "</div>";
    // per setup
    var rows = S.slice().sort(function (a, b) { return (b.stake - a.stake) || (b.stars - a.stars); }).map(function (x) {
      var f = x.p && !x.paper ? kellyF(x.p) : 0, mine = x.paper ? 0 : unit * x.stake;
      return "<tr><td><b>" + esc(x.name) + "</b>" + (x.paper ? ' <span class="badge muted">Paper</span>' : "") + '</td><td class="bk-h">' + (x.stars ? starsHtml(x.stars) : "") + '</td><td class="ra">' + (x.p ? pct(x.p) : "—") +
        '</td><td class="ra bk-h">' + (x.paper ? "tracked only" : f ? (f * 100).toFixed(1) + "%" : "no edge yet") + '</td><td class="ra">' + (x.paper ? "0u" : u(x.stake) + "u") + '</td><td class="ra"><b>' + (o.bank > 0 ? money(mine) : "—") +
        "</b></td></tr>";
    }).join("");
    var table = '<div class="panel"><h3>Stake for each ' + sp + " setup</h3><p class=\"note\">“Win rate we plan on” is deliberately below the backtest: it’s the honest rate on the sheet: each backtest record pulled toward 52.4% by its sample size. Full Kelly is the size the formula calls for with no margin for error; your bet is a fraction of it.</p>" +
      '<div class="scroll" tabindex="0" role="region" aria-label="Table, scrolls sideways"><table class="tt"><thead><tr><th>Setup</th><th class="bk-h">Stars</th><th class="ra">Win rate we plan on</th><th class="ra bk-h">Full Kelly</th><th class="ra">Stake</th><th class="ra">Your bet</th></tr></thead><tbody>' +
      (rows || '<tr><td colspan="6" class="note">No setups on this card.</td></tr>') + "</tbody></table></div></div>";
    // today's card
    var d = state.data || {}, picks = [];
    if (isNBA()) (d.games || []).forEach(function (g) { if (g.angle && g.angle.stake) picks.push({ label: g.angle.pick || g.angle.name, game: g.away + " @ " + g.home, units: g.angle.stake }); });
    else if (!d.members_only) (d.bets || []).forEach(function (x) { var rt = rated(x); if (rt.stake > 0) picks.push({ label: pretty(x.pick), game: x.game, units: rt.stake, stars: rt.stars, done: settled(grade(x).r) }); });
    var tot = 0; picks.forEach(function (x) { tot += x.units * unit; });
    var lim = o.bank * o.cap / 100, scale = o.bank > 0 && tot > lim ? lim / tot : 1;
    var card = '<div class="panel"><h3>' + (isNBA() || isCBB() ? "Today’s card" : "This week’s card") + " at your size</h3>" +
      (d.members_only ? '<p class="note">The picks are for members. Log in to size today’s card.</p>'
        : !picks.length ? '<p class="note">No bets on the card right now.</p>'
        : !(o.bank > 0) ? '<p class="note">Enter your bankroll above to size the card.</p>'
        : '<div class="scroll" tabindex="0" role="region" aria-label="Table, scrolls sideways"><table class="tt"><thead><tr><th>Pick</th><th class="bk-h">Game</th><th class="ra">Units</th><th class="ra">Stake</th>' + (scale < 1 ? '<th class="ra">Within your daily limit</th>' : "") + "</tr></thead><tbody>" +
          picks.map(function (x) { return "<tr><td><b>" + esc(x.label) + "</b>" + (x.stars ? " " + starsHtml(x.stars) : "") + '</td><td class="bk-h">' + esc(x.game) + '</td><td class="ra">' + u(x.units) + 'u</td><td class="ra">' + money(x.units * unit) + "</td>" + (scale < 1 ? '<td class="ra"><b>' + money(x.units * unit * scale) + "</b></td>" : "") + "</tr>"; }).join("") +
          '<tr class="bk-tot"><td>Total at risk</td><td class="bk-h"></td><td class="ra">' + u(Math.round(picks.reduce(function (a, x) { return a + x.units; }, 0) * 100) / 100) + 'u</td><td class="ra">' + money(tot) + "</td>" + (scale < 1 ? '<td class="ra">' + money(lim) + "</td>" : "") + "</tr></tbody></table></div>" +
          (scale < 1 ? '<div class="bk-warn">Today’s card adds up to ' + money(tot) + ", more than your daily limit of " + money(lim) + ". Every bet is trimmed by the same share (" + Math.round((1 - scale) * 100) + "%), so the stronger picks still get more.</div>" : "")) + "</div>";
    // the swings
    var pAvg = real.length ? real.reduce(function (a, x) { return a + x.p; }, 0) / real.length : 0.54, uAvg = real.length ? real.reduce(function (a, x) { return a + x.stake; }, 0) / real.length : 1;
    var pHalf = 0.524 + Math.max(0, pAvg - 0.524) / 2;
    var sims = BK_STYLES.map(function (x) { var sf = bkUnitPct(S, +x[0]) / 100 * uAvg; return { k: x[0], name: x[1], f: sf, r: bkSim(pAvg, sf), h: bkSim(pHalf, sf) }; });
    var simT = '<div class="panel"><h3>What the swings look like</h3><p class="note">2,000 simulated runs of the next 500 ' + sp + " bets at a " + pct(pAvg) + " win rate (the average of the setups above), each bet resized to your bankroll as it goes. Even with a real edge, losing stretches are normal; bigger bets grow faster on paper but fall much further.</p>" +
      '<div class="scroll" tabindex="0" role="region" aria-label="Table, scrolls sideways"><table class="tt bk-sim"><thead><tr><th></th>' + sims.map(function (x) { return '<th class="ra' + (x.k === o.k ? " on" : "") + '">' + esc(x.name.replace(/ \(.*/, "")) + "<br><small>" + (x.f * 100).toFixed(1) + "% a bet</small></th>"; }).join("") + "</tr></thead><tbody>" +
      [["Typical bankroll after 500 bets", function (r) { return "×" + r.med.toFixed(2); }], ["Unlucky (1 run in 10 ends at or below)", function (r) { return "×" + r.lo.toFixed(2); }],
        ["Chance of ending below where you started", function (r) { return pct(r.lose, 0); }], ["Chance of a 25% drop from a high point", function (r) { return pct(r.dd25, 0); }],
        ["Chance of a 40% drop from a high point", function (r) { return pct(r.dd40, 0); }],
        ["If our edge is only half as big (" + pct(pHalf) + "): typical after 500 bets", function (r, h) { return "\u00d7" + h.med.toFixed(2); }],
        ["\u2026and the chance of ending below where you started", function (r, h) { return pct(h.lose, 0); }]].map(function (row) {
        return "<tr><td>" + row[0] + "</td>" + sims.map(function (x) { return '<td class="ra' + (x.k === o.k ? " on" : "") + '">' + row[1](x.r, x.h) + "</td>"; }).join("") + "</tr>";
      }).join("") + "</tbody></table></div>" +
      '<p class="note" style="margin-top:10px">This assumes the planned win rate is right. If the real edge is smaller, every number here gets worse, which is why we plan below the backtest and bet a fraction of Kelly.</p></div>';
    var rules = '<div class="panel"><h3>The rules that keep a bankroll alive</h3><div class="bk-rules">' +
      "<div><b>Resize, don’t chase</b>Recalculate your unit on the 1st of each month, or when your bankroll moves 20%. Never raise stakes to win back a loss.</div>" +
      "<div><b>Respect the daily limit</b>Big slates add up fast. When a day’s card is over your limit, trim every bet by the same share.</div>" +
      "<div><b>Get the number</b>A bet is only as good as its line. If the line has moved past the “good to” number on the card, pass.</div>" +
      "<div><b>Expect 55–58%, not 70%</b>The best bettors in history live in this range. The edge shows up over hundreds of bets, not a week.</div></div></div>";
    el.innerHTML = '<div class="bk"><div class="bk-top">' + top + table + "</div>" + card + simT + rules + "</div>";
    function save(ch) { var n = bkGet(); for (var kk in ch) n[kk] = ch[kk]; bkSave(n); }
    var bi = el.querySelector("#bkBank");
    bi.addEventListener("change", function () { var v = +String(bi.value).replace(/[$,\s]/g, ""); save({ bank: v > 0 ? v : 0 }); render(); });
    el.querySelector("#bkCap").addEventListener("change", function (e) { save({ cap: +e.target.value }); render(); });
    el.querySelectorAll("[data-bk]").forEach(function (b) { b.addEventListener("click", function () { save({ k: b.getAttribute("data-bk") }); render(); }); });
    var ub = el.querySelector("#bkUse");
    if (ub) ub.addEventListener("click", function () {
      var v = Math.round(unit * 100) / 100; if (!(v > 0)) return;
      state.unit = v; unitInput.value = v; storeSet("gte.unit", String(v));
      if (SB && AUTH.user && isMember()) {
        SB.from("member_settings").upsert({ user_id: AUTH.user.id, bankroll: o.bank, unit_pct: upct, updated_at: new Date().toISOString() }).then(function (r) {
          if (!(r && r.error)) MB.set = { bankroll: o.bank, unit_pct: upct };
        }, function () {});
      }
      toast("Your unit is now " + money(v)); render();
    });
  }
  function renderMyBets(el) {
    if (!AUTH.on) { el.innerHTML = '<div class="empty"><h2>My bets</h2><p>Member accounts aren’t set up on this site yet.</p></div>'; return; }
    if (!AUTH.ready || (isMember() && (MB.list == null || MB.loading) && !MB.err)) { el.innerHTML = '<div class="empty"><h2>Loading your bets</h2><p></p></div>'; if (isMember() && MB.list == null && !MB.loading) loadBets(); return; }
    if (!AUTH.user || !isMember()) {
      el.innerHTML = '<div class="lock"><div class="lock-in"><div class="ico">' + LOCK_ICO + "</div><h2>Track every bet you make</h2><p>Tap Track on any pick and it lands here: graded automatically from the final score, with your record, profit, return and whether you beat the closing line, by sport and star rating.</p>" +
        (AUTH.user ? "<p>Your membership isn’t active yet; My bets unlocks as soon as it is.</p>" : '<div class="acts"><button type="button" class="btn" data-auth="signup">Create account</button><button type="button" class="btn ghost" data-auth="login">Log in</button></div>') + "<small>Only you can see your bets.</small></div></div>";
      bindLock(el); return;
    }
    var all = MB.list || [], list = all.filter(function (b) {
      if (MB.sport !== "all" && b.sport !== MB.sport) return false;
      if (MB.filter === "open") return !b.result; if (MB.filter === "settled") return !!b.result; return true;
    }).sort(function (a, b) {            // open bets first (soonest first), then settled bets newest first
      var ta = new Date(a.starts_at || a.created_at).getTime(), tb = new Date(b.starts_at || b.created_at).getTime();
      if (!a.result !== !b.result) return a.result ? 1 : -1;
      return a.result ? tb - ta : ta - tb;
    });
    var s = mbStats(all.filter(function (b) { return MB.sport === "all" || b.sport === MB.sport; })), set = MB.set || {}, bu = bankUnit();
    var tile = function (k, v, sm, cls) { return '<div class="mb-t"><i>' + k + '</i><b class="tnum ' + (cls || "") + '">' + v + "</b><small>" + sm + "</small></div>"; };
    var tiles = tile("Record", s.n ? rec(s.w, s.l, s.p) : "—", s.n ? (s.w + s.l ? Math.round(s.w / (s.w + s.l) * 100) + "% won" : "") : "nothing settled yet") +
      tile("Profit", s.n ? (s.profit > 0 ? "+" : "") + money(s.profit) : "—", s.roi == null ? "on " + money(s.risked) + " risked" : signed(s.roi * 100, 1) + "% return", s.profit > 0 ? "up" : s.profit < 0 ? "down" : "") +
      tile("Vs the close", s.clvN ? signed(s.clvSum / s.clvN, 1) : "—", s.clvN ? "pts per bet · beat it " + s.clvBeat + " of " + s.clvN : "spreads & totals, once graded", s.clvN ? (s.clvSum > 0 ? "up" : s.clvSum < 0 ? "down" : "") : "") +
      tile("Open", String(s.open), s.open ? money(s.openStake) + " at risk" : "nothing pending");
    var bank = '<div class="panel mb-bank"><h3>Bankroll</h3><p class="note">Your bet size comes from your bankroll: 1 unit = a percent of it (1% is standard). Track buttons then suggest the stake for each star rating.</p>' +
      '<div class="mb-bankf"><label>Bankroll ($)<input id="mbBank" inputmode="decimal" value="' + (set.bankroll > 0 ? set.bankroll : "") + '" placeholder="e.g. 5000"></label><label>1 unit =<select id="mbPct">' +
      [0.5, 1, 1.5, 2, 3].map(function (p) { return '<option value="' + p + '"' + (+(set.unit_pct || 1) === p ? " selected" : "") + ">" + p + "% of bankroll</option>"; }).join("") + '</select></label><button type="button" class="btn" id="mbSaveBank">Save</button></div>' +
      (bu ? '<div class="mb-units">' + [[5, 1.5], [4, 1], [3, 1], [2, 0.5], [1, 0.5]].map(function (x) { return "<span>" + "★".repeat(x[0]) + " <b>" + money(x[1] * bu) + "</b></span>"; }).join("") + "</div>" : "") + "</div>";
    var bySport = mbRowsBy(all, function (b) { return SPORT_NM[b.sport] || "Other"; }, ["NBA", "NFL", "NCAAF", "NCAAB", "Other"]);
    var bySrc = mbRowsBy(all, function (b) { return b.from_pick ? (b.stars ? "★".repeat(b.stars) + " our picks" : "Our board, no stars") : "Your own bets"; },
      ["★★★★★ our picks", "★★★★ our picks", "★★★ our picks", "★★ our picks", "★ our picks", "Our board, no stars", "Your own bets"]);
    var rows = list.map(function (b) {
      var c = clvOf(b), auto = AUTO_MK[b.market] && b.sport !== "other", when = b.starts_at ? new Date(b.starts_at) : null;
      var res = b.result ? '<span class="pill ' + esc(b.result) + '">' + ({ W: "Won", L: "Lost", P: "Push", V: "Void" }[b.result]) + "</span>" : '<span class="pill">' + (when && when > new Date() ? "Open" : auto ? "Grading" : "Open") + "</span>";
      return '<tr><td class="nw">' + (when ? esc(when.toLocaleDateString("en-US", { month: "short", day: "numeric" })) : "") + '</td><td><span class="spt">' + esc(SPORT_NM[b.sport] || "") + "</span> " + esc(b.game) + (b.final ? " <small>" + esc(b.final) + "</small>" : "") + "</td>" +
        "<td><b>" + esc(pretty(b.pick)) + "</b>" + (b.stars ? ' <span class="st">' + "★".repeat(b.stars) + "</span>" : "") + '</td><td class="ra">' + esc(price(b.price)) + '</td><td class="ra">' + money(+b.stake) + "</td><td>" + esc(b.book || "") + "</td>" +
        '<td class="ra">' + (b.close_line == null ? "" : (/Spread/.test(b.market) ? lineTxt(+b.close_line) : u(+b.close_line)) + (c != null ? ' <small class="' + (c > 0 ? "up" : c < 0 ? "down" : "") + '">' + signed(c, 1) + "</small>" : "")) + "</td>" +
        "<td>" + (auto ? res : '<select class="mb-res" data-res="' + esc(b.id) + '" aria-label="Result">' + [["", "Open"], ["W", "Won"], ["L", "Lost"], ["P", "Push"], ["V", "Void"]].map(function (o) { return '<option value="' + o[0] + '"' + ((b.result || "") === o[0] ? " selected" : "") + ">" + o[1] + "</option>"; }).join("") + "</select>") + "</td>" +
        '<td class="ra tnum ' + (b.profit > 0 ? "up" : b.profit < 0 ? "down" : "") + '">' + (b.result && b.result !== "V" ? (b.profit > 0 ? "+" : "") + money(+b.profit) : "") + '</td><td><button type="button" class="mb-del" data-del="' + esc(b.id) + '" aria-label="Delete this bet">✕</button></td></tr>';
    }).join("");
    var chips = [["all", "All sports"], ["nba", "NBA"], ["nfl", "NFL"], ["cfb", "NCAAF"], ["cbb", "NCAAB"], ["other", "Other"]].filter(function (x) { return x[0] === "all" || all.some(function (b) { return b.sport === x[0]; }); });
    el.innerHTML = '<div class="mb">' + (MB.err ? '<div class="panel"><p class="msg err">Couldn’t load your bets (' + esc(MB.err) + '). If this is the first time, the site owner still needs to run the My bets setup in Supabase.</p></div>' : "") +
      '<div class="mb-head"><div class="mb-tiles">' + tiles + '</div><div class="mb-acts"><button type="button" class="btn" id="mbAdd">+ Add a bet</button>' + (all.length ? '<button type="button" class="btn ghost" id="mbCsv">' + DL_ICO + " CSV</button>" : "") + "</div></div>" +
      '<div class="mb-mid"><div class="mb-main">' + (mbChart(all.filter(function (b) { return MB.sport === "all" || b.sport === MB.sport; })) || '<div class="panel mb-chart"><h3>Profit over time</h3><p class="note">Your running profit shows here once two bets are settled.</p></div>') +
      '<div class="panel"><div class="mb-bar"><h3>Your bets</h3><div class="chips">' + chips.map(function (x) { return '<button type="button" class="chip" data-mbs="' + x[0] + '" aria-pressed="' + (MB.sport === x[0]) + '">' + x[1] + "</button>"; }).join("") + "</div>" +
      segHtml("mbf", [["all", "All"], ["open", "Open"], ["settled", "Settled"]], MB.filter, "Show") + "</div>" +
      (list.length ? '<div class="scroll" tabindex="0" role="region" aria-label="Table, scrolls sideways"><table class="mbt"><thead><tr><th>Date</th><th>Game</th><th>Bet</th><th class="ra">Price</th><th class="ra">Stake</th><th>Where</th><th class="ra" title="Where the line closed, and how many points better (+) your number was">Close</th><th>Result</th><th class="ra">Profit</th><th></th></tr></thead><tbody>' + rows + "</tbody></table></div>"
        : '<p class="note">' + (all.length ? "Nothing here with these filters." : "No bets yet. Tap <b>+ Track</b> on any pick or game, or add one of your own.") + "</p>") +
      '<p class="note" style="margin-top:10px">Spreads, totals and moneylines grade themselves a couple of hours after the game from ESPN’s final score; “Close” is where ESPN’s line closed. Only you can see your bets.</p></div></div>' +
      '<div class="mb-side">' + bank + mbInsightsHtml(all.filter(function (b) { return MB.sport === "all" || b.sport === MB.sport; })) + (bySport || bySrc ? '<div class="panel"><h3>Where you win</h3>' + (bySport ? '<div class="mb-sub">By sport</div>' + bySport : "") + (bySrc ? '<div class="mb-sub">Our picks vs your own</div>' + bySrc : "") + "</div>" : "") + "</div></div>" + "</div>";
    el.querySelector("#mbAdd").addEventListener("click", openAddBet);
    var csv = el.querySelector("#mbCsv"); if (csv) csv.addEventListener("click", function () {
      var cols = ["starts_at", "sport", "game", "market", "pick", "line", "price", "stake", "book", "stars", "result", "profit", "close_line", "final"];
      var q = function (v) { v = v == null ? "" : String(v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
      saveBlob(new Blob(["﻿" + [cols.join(",")].concat(all.map(function (b) { return cols.map(function (c) { return q(b[c]); }).join(","); })).join("\n")], { type: "text/csv;charset=utf-8" }), "GainTheEdge_My_bets.csv");
    });
    el.querySelectorAll("[data-mbs]").forEach(function (b) { b.addEventListener("click", function () { MB.sport = b.getAttribute("data-mbs"); render(); }); });
    el.querySelectorAll('[data-seg="mbf"]').forEach(function (b) { b.addEventListener("click", function () { MB.filter = b.getAttribute("data-val"); render(); }); });
    el.querySelector("#mbSaveBank").addEventListener("click", function () {
      var v = +String(el.querySelector("#mbBank").value).replace(/[$,]/g, ""), p = +el.querySelector("#mbPct").value, btn = this;
      if (!(v >= 0)) return;
      btn.disabled = true;
      SB.from("member_settings").upsert({ user_id: AUTH.user.id, bankroll: v || null, unit_pct: p, updated_at: new Date().toISOString() }).then(function (r) {
        btn.disabled = false; if (r && r.error) return toast("Couldn’t save: " + (r.error.message || "error"));
        MB.set = { bankroll: v || null, unit_pct: p }; applyBankroll(); toast("Bankroll saved"); render();
      }, function () { btn.disabled = false; toast("Couldn’t reach the server"); });
    });
    el.querySelectorAll("[data-res]").forEach(function (sel) { sel.addEventListener("change", function () {
      var b = all.filter(function (x) { return x.id === sel.getAttribute("data-res"); })[0]; if (!b) return;
      var r = sel.value || null, p = { result: r, profit: r ? betProfit(r, b.stake, b.price) : null, graded_at: r ? new Date().toISOString() : null };
      SB.from("bets").update(p).eq("id", b.id).then(function (x) { if (x && x.error) return toast("Couldn’t save"); for (var k in p) b[k] = p[k]; render(); });
    }); });
    el.querySelectorAll("[data-del]").forEach(function (btn) { btn.addEventListener("click", function () {
      var id = btn.getAttribute("data-del"), b = all.filter(function (x) { return x.id === id; })[0]; if (!b || !confirm("Delete this bet?\n" + b.game + " · " + b.pick)) return;
      SB.from("bets").delete().eq("id", id).then(function (x) { if (x && x.error) return toast("Couldn’t delete"); MB.list = MB.list.filter(function (y) { return y.id !== id; }); render(); });
    }); });
  }

  // ---------- games: our model's numbers for every game on the week's sheet (members only). They're shown as a
  // reference, never as picks: on its own the model didn't beat closing lines in the backtests; only the proven setups did.
  function teamRow0(name) { var R = state.ratings, t = null; if (R && R.teams) R.teams.forEach(function (x) { if (!t && x.team === name) t = x; }); return t; }
  function amerExact(p) { if (!(p > 0 && p < 1)) return null; return Math.round(p >= .5 ? -100 * p / (1 - p) : 100 * (1 - p) / p); }
  // ---------- GAME TILES (Nov 12 2026): the Games tab as scoreboard cards, one design for every sport ----------
  // The bar under each number is a tug-of-war: it runs from the middle toward the side our number leans to, and the
  // highlighted end shows by how many points. It is our number vs the line, not a pick; picks are the orange chips.
  function gtMeter(v, cap, lo, hi, what) {
    if (v == null || isNaN(v)) return "";
    var a = Math.abs(v), flat = a < .5, w = flat ? 0 : Math.max(5, Math.min(1, a / cap) * 50);
    var say = flat ? "Our " + what + " matches the line" : "Our " + what + " leans " + (v > 0 ? hi : lo) + " by " + u(a);
    return '<div class="gt-meter' + (flat ? " flat" : "") + '" role="img" aria-label="' + esc(say) + '" title="' + esc(say) + '">' +
      '<span class="gt-end' + (!flat && v < 0 ? " on" : "") + '">' + esc(lo) + (!flat && v < 0 ? " <b>" + u(a) + "</b>" : "") + "</span>" +
      '<span class="gt-track"><i style="' + (v >= 0 ? "left" : "right") + ":50%;width:" + w.toFixed(1) + '%"></i></span>' +
      '<span class="gt-end r' + (!flat && v > 0 ? " on" : "") + '">' + (!flat && v > 0 ? "<b>" + u(a) + "</b> " : "") + esc(hi) + "</span></div>";
  }
  function gtNum(lbl, lineTxt, oursTxt, meter, tag) {
    return '<div class="gt-num"><div class="gt-line"><span class="gt-k">' + lbl + "</span><span>Line <b>" + esc(lineTxt) + "</b>" + (tag ? " <small>" + esc(tag) + "</small>" : "") + "</span><span>Ours <b>" + esc(oursTxt) + "</b></span></div>" + meter + "</div>";
  }
  // ---------- Betting splits from the owner's VSiN screenshots (DraftKings), members only (Nov 12 2026) ----------
  // Sharp = a side's share of the MONEY is 10+ points above its share of the TICKETS (fewer, bigger bets).
  // Public heavy = 65%+ of the tickets on a side without the money to match. Our tests found neither beats the line on its
  // own (the splits setups went to paper); this is context, not a pick.
  var SPL = { sharp: 10, pub: 65 };
  function splNorm(t) {                     // forgiving team-name match: "San José St" = "San Jose State", "Texas A&M" = "Texas AM"
    return String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/&/g, "and").replace(/\bstate\b/g, "st").replace(/[^a-z0-9]/g, "");
  }
  function splitsAll() {                    // data/splits.json: every sport's latest splits, posted on their own (no model re-run)
    if (!state.splitsReq && SB && isMember()) {
      state.splitsReq = 1;
      getData("data/splits.json").then(function (j) { if (j && typeof j === "object") { state.splitsAll = j; render(); } }).catch(function () {});
    }
    var A = state.splitsAll && state.splitsAll[state.sport];
    return A && typeof A === "object" ? A : {};
  }
  function splitsOf(away, home) {
    var S = {}, A = splitsAll(), D = (state.data || {}).splits || {}, k;
    for (k in D) S[k] = D[k];
    for (k in A) S[k] = A[k];                // the splits file is posted after the screenshot lands, so it's the newest
    if (S[away + " @ " + home]) return S[away + " @ " + home];
    var a = splNorm(away), h = splNorm(home), sa = splNorm(shortName(away)), sh = splNorm(shortName(home));
    for (var k in S) {
      var p = k.split(" @ "); if (p.length !== 2) continue;
      var ka = splNorm(p[0]), kh = splNorm(p[1]);
      if ((ka === a || ka === sa) && (kh === h || kh === sh)) return S[k];
    }
    return null;
  }
  var BOOK = { DK: { n: "DraftKings", c: "dk" }, CIRCA: { n: "Circa", c: "circa" } };
  function splitBooks(S) {                  // [[code, record]] DraftKings first, then Circa
    if (!S) return [];
    if (!S.books) return [[S.book || "DK", S]];
    return ["DK", "CIRCA"].filter(function (b) { return S.books[b]; }).map(function (b) { return [b, S.books[b]]; });
  }
  function bookTag(b) { var x = BOOK[b] || { n: b, c: "" }; return '<span class="bkt ' + x.c + '">' + esc(x.n) + "</span>"; }
  function splitRead(S, mkt) {
    if (!S) return null;
    var x = mkt === "total" ? S.tot : S.sp; if (!x) return null;
    var a = mkt === "total" ? ["over", "under"] : ["away", "home"], out = {};
    a.forEach(function (k) {
      var t = x[k + "_bets"], m = x[k + "_money"];
      out[k] = { t: t, m: m, gap: t != null && m != null ? m - t : null };
    });
    var sharp = null, pub = null;
    a.forEach(function (k) { var o = out[k]; if (o.gap != null && o.gap >= SPL.sharp) sharp = k; if (o.t != null && o.t >= SPL.pub && (o.gap == null || o.gap < 5)) pub = k; });
    out.sharp = sharp; out.pub = pub; out.sides = a;
    return out;
  }
  function splitLabel(S, mkt, side) {          // for a pick: Sharp Confirmed / Public Heavy / Sharps on the other side
    var r = splitRead(S, mkt); if (!r || !side) return null;
    if (r.sharp === side) return { cls: "sharp", txt: "Bigger bets agree", tip: "More of the money than the tickets is on this side: the bets on it are bigger on average. That doesn\u2019t prove they\u2019re professionals." };
    if (r.sharp && r.sharp !== side) return { cls: "against", txt: "Bigger bets on the other side", tip: "The money outweighs the tickets on the other side" };
    if (r.pub === side) return { cls: "public", txt: "Public Heavy", tip: "Most of the tickets are on this side without the money to match" };
    return null;
  }
  function splitChip(S, mkt, side) {
    var L = splitBooks(S).map(function (x) { return [x[0], splitLabel(x[1], mkt, side)]; }).filter(function (x) { return x[1]; });
    if (!L.length) return "";
    if (splitConflict(S, mkt)) return '<span class="spl-chip warn">\u26a0 Books disagree</span>' + L.map(function (x) { return '<span class="spl-chip ' + x[1].cls + '">' + bookTag(x[0]) + esc(x[1].txt) + "</span>"; }).join("");
    if (L.length === 2 && L[0][1].cls === L[1][1].cls) return '<span class="spl-chip ' + L[0][1].cls + '" title="' + esc(L[0][1].tip) + '">' + esc(L[0][1].txt) + " \u00b7 DK + Circa</span>";
    return L.map(function (x) { return '<span class="spl-chip ' + x[1].cls + '" title="' + esc(x[1].tip) + '">' + bookTag(x[0]) + esc(x[1].txt) + "</span>"; }).join("");
  }
  function splitBars(S, mkt, lA, lH) {
    var r = splitRead(S, mkt); if (!r) return "";
    var a = r[r.sides[0]], h = r[r.sides[1]]; if (a.t == null && a.m == null) return "";
    function row(lbl, va, vh) {
      if (va == null || vh == null) return "";
      return '<div class="spl-row"><span class="spl-k">' + lbl + '</span><span class="spl-v">' + Math.round(va) + '%</span><span class="spl-bar"><i style="width:' + Math.max(0, Math.min(100, va)) + '%"></i></span><span class="spl-v r">' + Math.round(vh) + "%</span></div>";
    }
    var tags = [];
    if (r.sharp) tags.push('<span class="spl-chip sharp" title="More of the money than the tickets: bigger bets on average, not proof of professional bettors">Bigger bets: ' + esc(r.sharp === r.sides[0] ? lA : lH) + "</span>");
    if (r.pub) tags.push('<span class="spl-chip public">Public heavy: ' + esc(r.pub === r.sides[0] ? lA : lH) + "</span>");
    return '<div class="spl-m"><div class="spl-h"><span>' + esc(lA) + "</span><b>" + (mkt === "total" ? "Total" : "Spread") + "</b><span>" + esc(lH) + "</span></div>" +
      row("Tickets", a.t, h.t) + row("Money", a.m, h.m) + (tags.length ? '<div class="spl-tags">' + tags.join("") + "</div>" : "") + "</div>";
  }
  function splitsBlock(away, home, aAb, hAb, models) {   // compact block for a Games card
    var S = splitsOf(away, home); if (!S) return "";
    var B = splitBooks(S), dots = [], body = "";
    B.forEach(function (x) {
      var b = x[0], R = x[1], rs = splitRead(R, "spread"), rt = splitRead(R, "total"), notes = [];
      if (rs && rs.sharp && !splitConflict(S, "spread")) dots.push('<span class="spl-dot sharp">' + bookTag(b) + "Bigger bets: " + esc(rs.sharp === "home" ? hAb : aAb) + "</span>");
      else if (rs && rs.pub) dots.push('<span class="spl-dot public">' + bookTag(b) + "Public: " + esc(rs.pub === "home" ? hAb : aAb) + "</span>");
      if (models && models.s && rs && rs.sharp) notes.push(rs.sharp === (models.s > 0 ? "home" : "away") ? '<span class="spl-chip sharp">Models + bigger bets agree</span>' : '<span class="spl-chip against">Models vs bigger bets</span>');
      if (models && models.t && rt && rt.sharp) notes.push(rt.sharp === (models.t > 0 ? "over" : "under") ? '<span class="spl-chip sharp">Total: models + bigger bets agree</span>' : '<span class="spl-chip against">Total: models vs bigger bets</span>');
      body += '<div class="spl-book">' + bookTag(b) + "<small>" + esc(R.taken || "") + "</small></div>" + splitBars(R, "spread", aAb, hAb) + splitBars(R, "total", "Over", "Under") +
        (notes.length ? '<div class="spl-tags">' + notes.join("") + "</div>" : "");
    });
    var cf = ["spread", "total"].map(function (m) { var c = splitConflict(S, m); return c ? '<span class="spl-dot warn">\u26a0 Books disagree' + (m === "total" ? " (total)" : "") + "</span>" : ""; }).join("");
    return '<details class="gt-spl"><summary>Splits &amp; handle ' + cf + dots.join("") + "</summary>" + body + "</details>";
  }
  function splitsPanel(away, home, aAb, hAb, mv) {      // the game page (mv: the line box's data, for Book holding)
    var S = splitsOf(away, home);
    if (!S) return '<div class="panel spl-panel"><h3>Betting splits &amp; handle</h3><p class="note">No betting splits for this game yet. DraftKings and Circa splits are added on game days when they\u2019re available.</p></div>';
    var cols = splitBooks(S).map(function (x) {
      return '<div class="spl-col"><div class="spl-book">' + bookTag(x[0]) + "<small>" + esc(x[1].taken || "") + "</small></div>" + splitBars(x[1], "spread", aAb, hAb) + splitBars(x[1], "total", "Over", "Under") + "</div>";
    }).join("");
    var cfl = ["spread", "total"].map(function (m) { var c = splitConflict(S, m); return c ? '<div class="spl-warn">\u26a0 <b>The books disagree on the ' + m + ":</b> DraftKings\u2019 bigger bets are on " + esc(sideName(c.dk, aAb, hAb)) + ", Circa\u2019s on " + esc(sideName(c.circa, aAb, hAb)) + ".</div>" : ""; }).join("");
    return '<div class="panel spl-panel"><h3>Betting splits &amp; handle</h3>' + (mv ? holdPanel(S, mv, away, home) : "") + cfl + '<div class="spl-cols">' + cols + "</div>" + trackerLine() +
      '<p class="note"><b>Tickets</b> = share of bets placed; <b>Money</b> = share of dollars (the handle). <b>Bigger bets</b> = the money share is 10+ points above the ticket share: fewer, bigger bets on that side. It doesn\u2019t tell us who placed them; people call it \u201csharp money,\u201d but it isn\u2019t proof of professional bettors. <b>Public heavy</b> = 65%+ of tickets without the money. Circa takes bigger, sharper bets than DraftKings, so a Circa bigger-bets signal may carry more weight; small Circa games can show 100%/0% from a handful of bets. Context, not a pick: our tests found splits alone don\u2019t beat the line.</p></div>';
  }
  // ---------- Book holding (Dec 23 2026, owner's idea; information only until it has a graded record) ----------
  // 70%+ of DraftKings' tickets on one side, and neither DraftKings nor Pinnacle has moved half a point off its opening line:
  // the book is taking the public's money at its number instead of moving. Circa is left out (its splits are a handful of bets).
  var HOLD = { tix: 70, line: 0.5 };
  function holdRead(S, mv, mkt) {
    var R = S && (S.books ? S.books.DK : ((S.book || "DK") === "DK" ? S : null)); if (!R || !mv) return null;
    var r = splitRead(R, mkt); if (!r) return null;
    var side = null; r.sides.forEach(function (k) { if (r[k].t != null && r[k].t >= HOLD.tix) side = k; });
    if (!side) return null;
    var pin = mv.pin || {}, pairs = mkt === "total" ? [mv.tot, pin.tot] : [mv.sp && mv.sp[1], pin.sp && pin.sp[1]];
    var have = pairs.filter(function (p) { return p && p[0] != null && p[1] != null; });
    if (!have.length) return null;
    if (have.some(function (p) { return Math.abs(p[1] - p[0]) >= HOLD.line; })) return null;
    var open = have[0][0];
    return { side: side, t: r[side].t, m: r[side].m, open: open, books: have.length === 2 ? "DraftKings and Pinnacle" : (pin.sp || pin.tot) && have[0] === pairs[1] ? "Pinnacle" : "DraftKings" };
  }
  function holdText(h, mkt, aAb, hAb) {
    var who = sideName(h.side, aAb, hAb), ln = mkt === "total" ? u(h.open) : (h.side === "home" ? sp1(h.open) : sp1(-h.open));
    return { who: who, line: ln, money: h.m != null ? Math.round(h.m) : null };
  }
  function sp1(v) { return v == null ? "" : Math.abs(v) < .05 ? "PK" : (v > 0 ? "+" : MIN) + u(Math.abs(v)); }
  var HOLD_ICO = '<svg viewBox="0 0 16 16" aria-hidden="true"><rect x="3" y="7" width="10" height="7" rx="1.6" fill="currentColor"/><path d="M5.2 7V5.2a2.8 2.8 0 0 1 5.6 0V7" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>';
  function holdCard(h, mkt, aAb, hAb, full) {
    var t = holdText(h, mkt, aAb, hAb), tot = mkt === "total";
    var ln = tot ? t.who + " " + t.line : abbrOf(t.who) + " " + t.line;
    function stat(k, v, w, sub) {
      return '<div class="hold-s"><i>' + k + "</i><b>" + v + "</b>" + (w != null ? '<span class="hold-bar"><em style="width:' + Math.max(0, Math.min(100, w)) + '%"></em></span>' : '<span class="hold-sub">' + sub + "</span>") + "</div>";
    }
    var head = '<div class="hold-h"><span class="hold-ico">' + HOLD_ICO + '</span><b>Book holding' + (tot ? " \u00b7 total" : "") + '</b><span class="hold-tag">Tracking</span></div>';
    var lead = '<p class="hold-lead">' + (tot ? "The public is on the " + esc(t.who) : "The public is on " + esc(t.who)) + ". The book won\u2019t move.</p>";
    var stats = '<div class="hold-g">' + stat("Tickets", Math.round(h.t) + "%", h.t) + (t.money != null ? stat("Money", t.money + "%", t.money) : "") +
      stat("Line", esc(ln), null, "no move since the open").replace('class="hold-s"', 'class="hold-s ln"') + "</div>";
    var foot = full ? '<p class="hold-f">' + esc(h.books) + (h.books.indexOf(" and ") > 0 ? " are both" : " is") + " still at the opening number. When the tickets pile up and the line stays put, the book is happy taking that money. " +
      "Information only: we\u2019re grading every flagged game before it becomes a bet signal.</p>" : "";
    return '<div class="hold' + (full ? " full" : "") + '" title="70%+ of DraftKings tickets on one side, and the line hasn\u2019t moved half a point since the open">' + head + lead + stats + foot + "</div>";
  }
  function holdChip(S, mv, mkt, aAb, hAb) {          // pick card (compact)
    var h = holdRead(S, mv, mkt); return h ? holdCard(h, mkt, aAb, hAb, false) : "";
  }
  function holdPanel(S, mv, aAb, hAb) {               // the game page's splits panel (full)
    return ["spread", "total"].map(function (mkt) { var h = holdRead(S, mv, mkt); return h ? holdCard(h, mkt, aAb, hAb, true) : ""; }).join("");
  }
  function mvGame(m) {                     // the game page: the game's own line data, else the line data on one of its picks
    var r = null; try { r = mvFor(m); } catch (e) { r = null; }
    if (r && (r.sp || r.tot || r.pin)) return r;
    var B = ((state.data || {}).bets || []).filter(function (b) { return b.away === m.away && b.home === m.home && b.mv; });
    return B.length ? mvFor(B[0]) : r;
  }
  function abbrOf(nm) { try { return abbr(nm) || nm; } catch (e) { return nm; } }

  function splitConflict(S, mkt) {         // DraftKings and Circa sharp on OPPOSITE sides
    var B = {}; splitBooks(S).forEach(function (x) { var r = splitRead(x[1], mkt); B[x[0]] = r && r.sharp; });
    return B.DK && B.CIRCA && B.DK !== B.CIRCA ? { dk: B.DK, circa: B.CIRCA } : null;
  }
  function sideName(side, aAb, hAb) { return side === "home" ? hAb : side === "away" ? aAb : side === "over" ? "Over" : side === "under" ? "Under" : side; }
  function sharpMini(away, home, aAb, hAb) {  // one-line sharp summary (NBA Detailed and List views, Table view)
    var S = splitsOf(away, home); if (!S) return "";
    var out = [];
    ["spread", "total"].forEach(function (mkt) {
      var c = splitConflict(S, mkt);
      if (c) { out.push('<span class="spl-chip warn" title="DraftKings\u2019 bigger bets on ' + esc(sideName(c.dk, aAb, hAb)) + ", Circa on " + esc(sideName(c.circa, aAb, hAb)) + '">\u26a0 Books disagree' + (mkt === "total" ? " (total)" : "") + ": DK " + esc(sideName(c.dk, aAb, hAb)) + " / Circa " + esc(sideName(c.circa, aAb, hAb)) + "</span>"); return; }
      var seen = {};
      splitBooks(S).forEach(function (x) { var r = splitRead(x[1], mkt); if (r && r.sharp) (seen[r.sharp] = seen[r.sharp] || []).push(x[0]); });
      Object.keys(seen).forEach(function (sd) { out.push('<span class="spl-chip sharp">Bigger bets: ' + esc(sideName(sd, aAb, hAb)) + " <small>" + seen[sd].map(function (b) { return b === "DK" ? "DK" : "Circa"; }).join(" + ") + "</small></span>"); });
    });
    return out.join(" ");
  }
  function trackerLine() {                 // the record when the two books disagree
    var T = state.splitsAll && state.splitsAll.tracker, d = T && T.disagree; if (!d) return "";
    var c = d.circa || {}, k = d.dk || {}, n = (c.w || 0) + (c.l || 0);
    return '<p class="spl-track"><b>When DraftKings and Circa disagree</b> (all sports, graded at the screenshot line): ' +
      (n ? "Circa\u2019s bigger-bets side " + c.w + "\u2013" + c.l + ", DraftKings\u2019 " + (k.w || 0) + "\u2013" + (k.l || 0) + "." : "no graded games yet.") +
      (d.open ? " " + d.open + " still to play." : "") + " We\u2019re tracking it; it\u2019s not a bet signal until it has hundreds of games.</p>";
  }
  // ---------- Betting splits page: every game's splits for this sport, members only (Nov 17 2026) ----------
  function splitsLockHtml() {
    var acts = "";
    if (AUTH.on && !AUTH.ready) acts = "<p>Checking your membership…</p>";
    else if (AUTH.user && payOn()) acts = '<div class="acts">' + trialBtn() + "</div><small>" + priceLine() + "</small>";
    else if (payOn()) acts = '<div class="acts">' + trialBtn() + '<button type="button" class="btn ghost" data-auth="login">Log in</button></div><small>' + priceLine() + "</small>";
    else if (AUTH.on) acts = '<div class="acts"><button type="button" class="btn" data-auth="signup">Create account</button><button type="button" class="btn ghost" data-auth="login">Log in</button></div>';
    return '<div class="lock"><div class="lock-in"><div class="ico">' + LOCK_ICO + "</div><h2>Betting splits are for members</h2>" +
      "<p>Every game’s share of tickets and money at DraftKings and Circa, with the games where the bigger bets or the public are lopsided picked out.</p>" + acts + "</div></div>";
  }
  function splPct(v) { return v == null ? "–" : Math.round(v) + "%"; }
  function splLine(v, plus) { if (v == null) return "–"; var t = (Math.round(v * 10) / 10).toString(); return plus && v > 0 ? "+" + t : v === 0 ? "PK" : t; }
  function splCell(r, side, kind) {                       // one number; marked when it's the bigger-bets or public-heavy side
    var o = r && r[side]; if (!o) return '<span class="sp-n">–</span>';
    var v = kind === "m" ? o.m : o.t, cls = "";
    if (kind === "m" && r.sharp === side) cls = " sharp";
    if (kind === "t" && r.pub === side) cls = " public";
    return '<span class="sp-n' + cls + '">' + splPct(v) + "</span>";
  }
  var NBA_NM = { ATL: "Hawks", BOS: "Celtics", BKN: "Nets", CHA: "Hornets", CHI: "Bulls", CLE: "Cavaliers", DAL: "Mavericks", DEN: "Nuggets", DET: "Pistons", GS: "Warriors", HOU: "Rockets", IND: "Pacers", LAC: "Clippers", LAL: "Lakers", MEM: "Grizzlies", MIA: "Heat", MIL: "Bucks", MIN: "Timberwolves", NO: "Pelicans", NY: "Knicks", OKC: "Thunder", ORL: "Magic", PHI: "76ers", PHX: "Suns", POR: "Trail Blazers", SAC: "Kings", SA: "Spurs", TOR: "Raptors", UTAH: "Jazz", WSH: "Wizards" };
  function spName(t) { return state.sport === "nba" && NBA_NM[t] ? NBA_NM[t] : shortName(t); }
  function renderSplitsPage(el) {
    var spn = { nba: "NBA", cbb: "College basketball", cfb: "College football", nfl: "NFL" }[state.sport] || "";
    if (!isMember()) { el.innerHTML = splitsLockHtml(); bindLock(el); return; }
    var A = splitsAll();
    if (!state.splitsAll) { el.innerHTML = '<div class="panel"><p class="note">Loading the betting splits…</p></div>'; return; }
    var Q = state.splQ || (state.splQ = { f: "all", sort: "board" });
    var keys = Object.keys(A).filter(function (k) { return A[k] && typeof A[k] === "object" && k.indexOf(" @ ") > 0; });
    var football = state.sport === "nfl" || state.sport === "cfb";
    if (!keys.length) {
      el.innerHTML = '<div class="panel sp-top"><h3>' + esc(spn) + " betting splits</h3><p class=\"note\">No splits posted yet " + (football ? "this week" : "today") +
        ". They’re added on game days, usually by mid-afternoon Pacific.</p></div>"; return;
    }
    var have = {}; keys.forEach(function (k) { splitBooks(A[k]).forEach(function (x) { have[x[0]] = (have[x[0]] || 0) + 1; }); });
    var bks = ["DK", "CIRCA"].filter(function (b) { return have[b]; });
    if (!Q.book || !have[Q.book]) Q.book = bks.slice().sort(function (a, b) { return have[b] - have[a]; })[0];
    var rows = keys.map(function (k) {
      var S = A[k], R = (S.books && S.books[Q.book]) || (!S.books && (S.book || "DK") === Q.book ? S : null), p = k.split(" @ ");
      if (!R) return null;
      var rs = splitRead(R, "spread"), rt = splitRead(R, "total");
      function thin(r) {                                   // every number 0, 50 or 100: a handful of bets (small Circa markets), so no read
        if (!r) return false; var v = [r[r.sides[0]].t, r[r.sides[0]].m, r[r.sides[1]].t, r[r.sides[1]].m];
        return v.every(function (n) { return n == null || n === 0 || n === 50 || n === 100; });
      }
      if (thin(rs)) { rs.sharp = rs.pub = null; rs.thin = 1; }
      if (thin(rt)) { rt.sharp = rt.pub = null; rt.thin = 1; }
      var gap = Math.max.apply(null, [rs, rt].map(function (r) { return r ? Math.max(Math.abs((r[r.sides[0]] || {}).gap || 0), Math.abs((r[r.sides[1]] || {}).gap || 0)) : 0; }));
      return { k: k, a: p[0], h: p[1], S: S, R: R, rs: rs, rt: rt, gap: gap, cf: bks.length > 1 && (splitConflict(S, "spread") || splitConflict(S, "total")) };
    }).filter(Boolean);
    var nSharp = rows.filter(function (x) { return (x.rs && x.rs.sharp) || (x.rt && x.rt.sharp); }).length;
    var nPub = rows.filter(function (x) { return (x.rs && x.rs.pub) || (x.rt && x.rt.pub); }).length;
    var nCf = rows.filter(function (x) { return x.cf; }).length;
    var show = rows.filter(function (x) {
      return Q.f === "sharp" ? (x.rs && x.rs.sharp) || (x.rt && x.rt.sharp) : Q.f === "pub" ? (x.rs && x.rs.pub) || (x.rt && x.rt.pub) : Q.f === "cf" ? x.cf : true;
    });
    if (Q.sort === "gap") show.sort(function (a, b) { return b.gap - a.gap; });
    var takens = {}; rows.forEach(function (x) { if (x.R.taken) takens[x.R.taken] = 1; });
    var tk = Object.keys(takens), oneTaken = tk.length === 1 ? tk[0] : "";
    function seg(name, opts, cur) { return '<div class="seg" role="group" aria-label="' + name + '">' + opts.map(function (o) { return '<button type="button" data-spq="' + o[0] + '" aria-pressed="' + (o[0] === cur) + '">' + o[1] + "</button>"; }).join("") + "</div>"; }
    var fopts = [["all", "All " + rows.length], ["sharp", "Bigger bets " + nSharp], ["pub", "Public heavy " + nPub]].concat(nCf ? [["cf", "Books disagree " + nCf]] : []);
    var top = '<div class="panel sp-top"><div class="sp-hd"><div><h3>' + esc(spn) + " betting splits</h3><p class=\"note\">" +
      esc((BOOK[Q.book] || { n: Q.book }).n) + (oneTaken ? " · as of " + esc(oneTaken) : "") + " · " + rows.length + " game" + (rows.length === 1 ? "" : "s") + "</p></div>" +
      (bks.length > 1 ? seg("Book", bks.map(function (b) { return ["b:" + b, BOOK[b].n + " " + have[b]]; }), "b:" + Q.book) : "") + "</div>" +
      '<div class="sp-ctl">' + seg("Show", fopts.map(function (o) { return ["f:" + o[0], o[1]]; }), "f:" + Q.f) +
      seg("Order", [["s:board", "Board order"], ["s:gap", "Biggest gap"]], "s:" + Q.sort) +
      '<input type="search" class="sp-find" placeholder="Find a team" aria-label="Find a team"></div>' +
      '<p class="sp-key"><span><span class="sp-n sharp">62%</span> money 10+ points above tickets (bigger bets)</span><span><span class="sp-n public">71%</span> 65%+ of tickets without the money (public heavy)</span></p></div>';
    function chips(x) {
      var c = [];
      if (x.rs && x.rs.sharp) c.push('<span class="spl-chip sharp">Bigger bets: ' + esc(spName(x.rs.sharp === "home" ? x.h : x.a)) + "</span>");
      if (x.rs && x.rs.pub) c.push('<span class="spl-chip public">Public: ' + esc(spName(x.rs.pub === "home" ? x.h : x.a)) + "</span>");
      if (x.rt && x.rt.sharp) c.push('<span class="spl-chip sharp">Bigger bets: ' + (x.rt.sharp === "over" ? "Over" : "Under") + "</span>");
      if (x.rt && x.rt.pub) c.push('<span class="spl-chip public">Public: ' + (x.rt.pub === "over" ? "Over" : "Under") + "</span>");
      if (x.cf) c.push('<span class="spl-chip warn">⚠ Books disagree</span>');
      if ((x.rs && x.rs.thin) || (x.rt && x.rt.thin)) c.push('<span class="sp-few" title="Every number is 0%, 50% or 100%: only a handful of bets, so we don\u2019t read it">Few bets' + (x.rs && x.rs.thin && x.rt && x.rt.thin ? "" : x.rs && x.rs.thin ? " (spread)" : " (total)") + "</span>");
      return c.join("");
    }
    var head = '<div class="sp-r sp-head" aria-hidden="true"><span>Game</span><span>Spread</span><span>Tickets</span><span>Money</span><span>Total</span><span>Tickets</span><span>Money</span><span>Read</span></div>';
    var body = show.map(function (x) {
      var sp = x.R.sp || {}, to = x.R.tot || {}, hl = sp.home_line;
      return '<div class="sp-r" data-q="' + esc((x.a + " " + x.h + " " + spName(x.a) + " " + spName(x.h)).toLowerCase()) + '">' +
        '<div class="sp-g"><span class="sp-t">' + badge(x.a) + "<b>" + esc(spName(x.a)) + '</b></span><span class="sp-at">@</span><span class="sp-t">' + badge(x.h) + "<b>" + esc(spName(x.h)) + "</b></span>" +
        (!oneTaken && x.R.taken ? "<small>" + esc(x.R.taken) + "</small>" : "") + "</div>" +
        '<div class="sp-c sp-ln" data-l="Spread"><span>' + splLine(hl == null ? null : -hl, true) + "</span><span>" + splLine(hl, true) + "</span></div>" +
        '<div class="sp-c" data-l="Tickets">' + splCell(x.rs, "away", "t") + splCell(x.rs, "home", "t") + "</div>" +
        '<div class="sp-c" data-l="Money">' + splCell(x.rs, "away", "m") + splCell(x.rs, "home", "m") + "</div>" +
        '<div class="sp-c sp-ln" data-l="Total"><span>o' + splLine(to.line) + "</span><span>u" + splLine(to.line) + "</span></div>" +
        '<div class="sp-c" data-l="Tickets">' + splCell(x.rt, "over", "t") + splCell(x.rt, "under", "t") + "</div>" +
        '<div class="sp-c" data-l="Money">' + splCell(x.rt, "over", "m") + splCell(x.rt, "under", "m") + "</div>" +
        '<div class="sp-read">' + (chips(x) || '<span class="sp-none">Balanced</span>') + "</div></div>";
    }).join("");
    var tbl = '<div class="panel sp-list">' + (show.length ? head + body : '<p class="note">No games match this filter.</p>') + '<p class="note sp-nomatch" hidden>No team matches that search.</p></div>';
    var foot = '<div class="panel"><p class="note"><b>Tickets</b> = share of bets placed; <b>Money</b> = share of dollars (the handle). <b>Bigger bets</b> = the money share is 10+ points above the ticket share: fewer, bigger bets on that side. People call it “sharp money,” but it doesn’t prove professionals placed them. <b>Public heavy</b> = 65%+ of the tickets without the money to match. Circa takes bigger bets than DraftKings, so its splits may say more; small Circa games can show 100%/0% from a handful of bets, so a market where every number is 0%, 50% or 100% is marked <b>Few bets</b> and not read. Splits are context, not picks: our tests found they don’t beat the line on their own.</p>' + trackerLine() + "</div>";
    el.innerHTML = top + tbl + foot;
    el.querySelectorAll("[data-spq]").forEach(function (b) {
      b.addEventListener("click", function () {
        var v = b.getAttribute("data-spq"), k = v.slice(0, 1), val = v.slice(2);
        if (k === "b") Q.book = val; else if (k === "f") Q.f = val; else if (k === "s") Q.sort = val;
        render();
      });
    });
    var fi = el.querySelector(".sp-find");
    if (fi) fi.addEventListener("input", function () {
      var q = fi.value.trim().toLowerCase(), n = 0;
      el.querySelectorAll(".sp-list .sp-r[data-q]").forEach(function (r) { var on = !q || r.getAttribute("data-q").indexOf(q) >= 0; r.hidden = !on; if (on) n++; });
      var nm = el.querySelector(".sp-nomatch"); if (nm) nm.hidden = n > 0;
    });
  }
  function pickSide(x) {
    var p = String(x.pick || "").trim();
    if (/^over\b/i.test(p)) return { mkt: "total", side: "over" };
    if (/^under\b/i.test(p)) return { mkt: "total", side: "under" };
    var h = String(x.home || ""), a = String(x.away || ""), sh = shortName(h) || h, sa = shortName(a) || a;
    if (h && (p.indexOf(h) === 0 || (sh && p.indexOf(sh) === 0))) return { mkt: "spread", side: "home" };
    if (a && (p.indexOf(a) === 0 || (sa && p.indexOf(sa) === 0))) return { mkt: "spread", side: "away" };
    return null;
  }
  // ---------- Games tab v2 (Nov 12 2026): every game, Vegas next to each of our models, green when both models agree ----------
  function v2Agree(ls, lt, M) {          // +1 / -1 when every model (2+) is 1+ point the same way from Vegas; 0 otherwise
    function side(vals) {
      if (vals.length < 2) return 0;
      if (vals.every(function (x) { return x >= 1; })) return 1;
      if (vals.every(function (x) { return x <= -1; })) return -1;
      return 0;
    }
    M = M.filter(function (m) { return !m.ref; });            // our line is built from our stats: not a second opinion
    var dS = ls == null ? [] : M.filter(function (m) { return m.s != null && !isNaN(m.s); }).map(function (m) { return ls - m.s; });   // + = likes home more
    var dT = lt == null ? [] : M.filter(function (m) { return m.t != null && !isNaN(m.t); }).map(function (m) { return m.t - lt; });   // + = higher total
    return { s: side(dS), t: side(dT) };
  }
  function v2Preview(o, ag) {
    if (o.preview) return o.preview;
    var bits = [], M = o.models || [];
    if (o.picks && o.picks.length) bits.push("Our pick is on this game.");
    if (ag.s) bits.push("Both models like " + (ag.s > 0 ? o.hName : o.aName) + " more than Vegas does.");
    else if (M.length > 1 && o.ls != null && M[0].s != null && M[1].s != null && (o.ls - M[0].s) * (o.ls - M[1].s) < 0 && Math.abs(M[0].s - M[1].s) >= 1.5) bits.push("Our models split on the side.");
    if (ag.t) bits.push("Both models lean " + (ag.t > 0 ? "over" : "under") + ".");
    (o.notes || []).slice(0, 2).forEach(function (t) { bits.push(t); });
    if (!bits.length) {
      var near = M.length && M.every(function (m) { return (m.s == null || o.ls == null || Math.abs(m.s - o.ls) < 1) && (m.t == null || o.lt == null || Math.abs(m.t - o.lt) < 1.5); });
      bits.push(near ? "Our models are close to Vegas on this one: no edge either way." : "Our model differs from Vegas here, but not by enough to bet on its own.");
    }
    return bits.join(" ");
  }
  function gameTile(o) {
    var live = o.status === "live", fin = o.status === "final" && o.sh != null && o.sa != null && !isNaN(+o.sh), started = live || fin;
    var M = (o.models && o.models.length ? o.models : [{ n: "Ours", s: o.ms, t: o.mt }]).filter(function (m) { return m.s != null || m.t != null; });
    var ag = v2Agree(o.ls, o.lt, M);
    var wA = fin ? (+o.sa > +o.sh ? " w" : +o.sa < +o.sh ? " l" : "") : "", wH = fin ? (+o.sh > +o.sa ? " w" : +o.sh < +o.sa ? " l" : "") : "";
    function team(bd, rank, name, home, cls, score) {
      return '<div class="gt-team' + cls + '">' + bd + '<span class="gt-name">' + esc(name) + (rank ? ' <i class="rk2">#' + esc(rank) + "</i>" : "") + (home && !o.neutral ? "<small>home</small>" : "") + "</span>" +
        (started ? '<b class="gt-val">' + esc(score == null ? "" : score) + "</b>" : "") + "</div>";
    }
    var teams = team(o.aBadge, o.aRank, o.aName, false, wA, o.sa) + team(o.hBadge, o.hRank, o.hName, true, wH, o.sh);
    var spot = [o.neutral ? "Neutral site" : "Home court: " + o.hName].concat(o.spot || []);
    function cell(txt, on) { return '<span class="c' + (on ? " ag" : "") + '">' + esc(txt == null || txt === "" ? "—" : txt) + "</span>"; }
    var cols = M.length + 1, tbl = '<div class="gt-tbl" style="grid-template-columns:58px repeat(' + cols + ',minmax(0,1fr))"><span></span><span class="h">Vegas</span>' +
      M.map(function (m) { return '<span class="h">' + esc(m.n) + "</span>"; }).join("");
    if (o.ls != null || M.some(function (m) { return m.s != null; }))
      tbl += '<span class="k">Spread</span>' + cell(o.ls == null ? null : fmtSpread(o.hAb, o.aAb, o.ls)) + M.map(function (m) { return cell(m.s == null ? null : fmtSpread(o.hAb, o.aAb, m.s), !!ag.s); }).join("");
    if (o.lt != null || M.some(function (m) { return m.t != null; }))
      tbl += '<span class="k">Total</span>' + cell(o.lt == null ? null : u(o.lt)) + M.map(function (m) { return cell(m.t == null ? null : u(m.t), !!ag.t); }).join("");
    tbl += "</div>" + (o.move || "");
    var agree = ag.s || ag.t ? '<span class="gt-agree">● Both models agree: ' + [ag.s ? (ag.s > 0 ? o.hAb : o.aAb) + " spread" : "", ag.t ? (ag.t > 0 ? "Over" : "Under") : ""].filter(Boolean).join(" + ") + "</span>" : "";
    var res = "";
    if (fin && o.ls != null) {
      var m = +o.sh - +o.sa, cov = m + o.ls, T = +o.sh + +o.sa;
      var who = cov > 0 ? o.hAb + " covered by " + u(cov) : cov < 0 ? o.aAb + " covered by " + u(-cov) : "Push on the spread";
      var tot = o.lt == null ? "" : T > o.lt ? "Over hit (" + T + ")" : T < o.lt ? "Under hit (" + T + ")" : "Total pushed";
      var rows = M.map(function (mm) {
        var sp = mm.s == null || cov === 0 ? "" : ((o.ls - mm.s > 0) === (cov > 0) ? '<i class="ok">✓ side</i>' : '<i class="no">✗ side</i>');
        var tt = mm.t == null || o.lt == null || T === o.lt ? "" : ((mm.t > o.lt) === (T > o.lt) ? '<i class="ok">✓ total</i>' : '<i class="no">✗ total</i>');
        return "<span>" + esc(mm.n) + " " + sp + " " + tt + "</span>";
      }).join("");
      res = '<div class="gt-res"><b>' + esc(who) + "</b>" + (tot ? " · " + esc(tot) : "") + '<div class="gt-resm">' + rows + "</div></div>";
    } else if (live && o.ls != null && o.sh != null) {
      var mL = +o.sh - +o.sa, favHome = o.ls <= 0, fav = favHome ? o.hAb : o.aAb, by = (favHome ? mL : -mL) - Math.abs(o.ls);
      res = '<div class="gt-res live">' + esc(fav + " " + (o.ls === 0 ? "PK" : MIN + u(Math.abs(o.ls)))) + ": " + (by > 0 ? "covering by " + u(by) : by < 0 ? "not covering (short " + u(-by) + ")" : "right on the number") +
        (o.lt != null ? " · total on pace " + esc(String(+o.sh + +o.sa)) + " so far" : "") + "</div>";
    }
    var when = '<span class="gt-when' + (live ? " live" : fin ? " fin" : "") + '">' + esc(live ? "Live" + (o.liveTxt ? " · " + o.liveTxt : "") : fin ? "Final" : o.when) + "</span>";
    return '<article class="gt v2' + (o.picks && o.picks.length ? " haspick" : "") + (live ? " live" : "") + (ag.s || ag.t ? " agreed" : "") + '">' +
      '<div class="gt-top">' + when + '<span class="gt-flags">' + (o.clo || "") + (o.flags || []).join("") + "</span></div>" +
      (o.href ? '<a class="gt-teams" href="' + esc(o.href) + '">' : '<div class="gt-teams"' + (o.mu || "") + ">") + teams + (o.href ? "</a>" : "</div>") +
      '<p class="gt-prev">' + esc(v2Preview(o, ag)) + "</p>" +
      '<div class="gt-spot">' + spot.map(function (t) { return "<span>" + esc(t) + "</span>"; }).join("") + "</div>" +
      tbl + agree + (o.splits || "") + res +
      '<div class="gt-foot"><span class="gt-picks">' + (o.picks || []).join("") + "</span>" + (o.go || "") + "</div></article>";
  }
  function gtDayLabel(day) { var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(day || ""); return m ? new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], 12)).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", timeZone: "UTC" }) : "Date to be announced"; }
  function slateModels(g) {                // each of our models for this game, by sport
    if (isCBB()) return g.model_kind === "market" ? [{ n: "Market", s: g.model_spread, t: g.model_total }, { n: "Ratings", s: g.ratings_spread, t: g.ratings_total }]
      : [{ n: "Ratings", s: g.ratings_spread != null ? g.ratings_spread : g.model_spread, t: g.ratings_total != null ? g.ratings_total : g.model_total }];
    var M = [{ n: "Model", s: g.model_spread, t: g.model_total }];
    if (g.mkt_spread != null || g.mkt_total != null) M.push({ n: "Market", s: g.mkt_spread, t: g.mkt_total });
    return M;
  }
  function slateModelsR(r) {               // college football: our line (the mix) first, our stats alone second
    if (!r.tl) return slateModels(r.g);
    var g = r.g, M = [{ n: "Our stats", s: g.model_spread, t: g.model_total }, { n: "Our line", s: r.ms, t: r.mt, ref: true }];
    if (g.mkt_spread != null || g.mkt_total != null) M.push({ n: "Market", s: g.mkt_spread, t: g.mkt_total });
    return M;
  }
  function slateNotes(g, aa, ha) {
    var n = [];
    if (g.qb) n.push("QB watch: " + String(g.qb).replace(/^\W*QB CHECK:\s*/i, "") + ".");
    if (g.wind != null && g.wind >= 12 && g.roof !== "dome" && g.roof !== "closed") n.push("Wind " + g.wind + " mph in the forecast.");
    else if (g.wind_flag) n.push("Wind 12+ mph in the forecast.");
    if (isCBB() && g.taller && g.taller_by >= 2) n.push(shortName(g.taller) + " is taller by " + g.taller_by + " inches.");
    return n;
  }
  function slateSpot(g) {                  // rest and travel, when the card sends them
    var o = [];
    (g.spot || []).forEach(function (t) { o.push(t); });
    if (g.roof === "dome" || g.roof === "closed") o.push("Dome");
    return o;
  }
  // College football's TRUE line (Nov 13 2026): our stats number mixed with the line, with the weights the sheet uses
  // (fitted on 2015-2025, each season only on earlier ones; tested Nov 13: no other mix beat it). Early = the opener hasn't
  // moved (stats count ~24%); Late = it has (stats ~13%). Recomputed with the line on screen, so it stays current.
  var CFB_BLEND = { s: { early: [-0.09423, 0.23969, 0.7905], late: [-0.06739, 0.1308, 0.88354] },
                    t: { early: [2.65506, 0.28318, 0.65933], late: [5.6863, 0.00116, 0.9006] } };
  function trueLine(g, ls, lt) {
    if (state.sport !== "cfb") return null;
    var moved = ls != null && g.open_spread != null && Math.abs(ls - g.open_spread) >= .5;
    var when = moved || g.timing === "late" ? "late" : "early";
    var B = g.blend && g.blend.s && g.blend.s[when] ? g.blend : CFB_BLEND;
    var bs = B.s[when] || CFB_BLEND.s[when], bt = (B.t && B.t[when]) || CFB_BLEND.t[when];
    var sp = g.model_spread == null || ls == null ? null : -(bs[0] + bs[1] * -g.model_spread + bs[2] * -ls);
    var tt = g.model_total == null || lt == null ? null : bt[0] + bt[1] * g.model_total + bt[2] * lt;
    return { s: sp == null ? null : Math.round(sp * 10) / 10, t: tt == null ? null : Math.round(tt * 10) / 10, when: when };
  }
  function slateRows() {
    var d = state.data || {}, sd = rkCfg().sd, picks = {};
    (d.bets || []).forEach(function (x) { legGames(x).forEach(function (gm) { (picks[gm.game] = picks[gm.game] || []).push(x); }); });
    return (d.slate || []).map(function (g) {
      var key = g.away + " @ " + g.home, sc = state.scores && state.scores.games && (state.scores.games[key] || (g.id != null && state.scores.games[String(g.id)]));
      var liveS = sc && sc.ln && sc.ln.sp != null && sc.status === "pre" ? sc.ln.sp : null, liveT = sc && sc.ln && sc.ln.tot != null && sc.status === "pre" ? sc.ln.tot : null;
      if (liveS != null && g.line_spread != null && Math.abs(liveS - g.line_spread) >= 10) liveS = null;   // a flipped or broken live line: keep the sheet's
      var ls = liveS != null ? liveS : g.line_spread, lt = liveT != null ? liveT : g.line_total;
      // college football (Nov 13 2026, owner's call): our STATS number stays the headline and the gap to Vegas is the tell;
      // our line (stats mixed with the market) is shown under it and drives win chance / fair price
      var tl = trueLine(g, ls, lt), ms = tl ? tl.s : g.model_spread, mt = tl ? tl.t : g.model_total;
      var pH = ms == null ? null : normCdf(-ms / sd), ta = teamRow0(g.away), th = teamRow0(g.home);
      return { g: g, key: key, sc: sc, ls: ls, lt: lt, live: liveS != null || liveT != null, pH: pH, tl: tl, ms: ms, mt: mt,
        dS: ls == null || g.model_spread == null ? null : r2(ls - g.model_spread),       // + = our stats like the home team more than the line
        dT: lt == null || g.model_total == null ? null : r2(g.model_total - lt),          // + = our stats total is higher than the line
        ra: ta, rh: th, conf: [ta && ta.conf, th && th.conf].filter(Boolean), picks: (picks[key] || []).filter(function (x) { return rated(x).stake > 0; }),
        t: (parseET(g.kickoff) || {}).utc || 0 };
    });
  }
  function renderSlate(el) {
    var d = state.data;
    if (d.members_only) { el.innerHTML = lockPanel(); bindLock(el); return; }
    var all = slateRows(), nfl = state.sport === "nfl";
    if (!all.length) { el.innerHTML = '<div class="empty"><h2>No games list yet</h2><p>It posts with the week’s sheet, starting with the next notebook run.</p></div>'; return; }
    var q = (state.gq || "").trim().toLowerCase(), gf = state.gf || "all", gs = state.gs || "time", gc = state.gc || "all";
    var gv = state.gv || storeGet("gte.gv") || "cards";
    var confs = {}; all.forEach(function (r) { r.conf.forEach(function (c) { confs[c] = 1; }); });
    var list = all.filter(function (r) {
      if (gf === "picks" && !r.picks.length) return false;
      if (gf === "open" && r.sc && r.sc.status !== "pre") return false;
      if (gc !== "all" && r.conf.indexOf(gc) < 0) return false;
      if (q && (r.key + " " + shortName(r.g.away) + " " + shortName(r.g.home) + " " + (r.g.away_qb || "") + " " + (r.g.home_qb || "")).toLowerCase().indexOf(q) < 0) return false;
      return true;
    }).sort(function (a, b) {
      if (gs === "diff") return Math.abs(b.dS || 0) - Math.abs(a.dS || 0);
      if (gs === "close") return Math.abs((a.pH == null ? .5 : a.pH) - .5) - Math.abs((b.pH == null ? .5 : b.pH) - .5);
      return a.t - b.t || (a.key < b.key ? -1 : 1);
    });
    function nm(team, row, wl, pts) {          // one scoreboard row: logo, rank and name, score on the right; the winner bold, the loser quieter (Nov 16 2026)
      return '<span class="sg-r' + (wl ? " " + wl : "") + '">' + badge(team, nfl ? team : null, "sm") + '<span class="sg-n">' + (row && !nfl ? '<i class="rk">' + row.rank + "</i>" : "") + esc(nfl ? team : shortName(team) || team) + "</span>" +
        (pts != null && pts !== "" ? '<b class="sg-pts">' + esc(pts) + "</b>" : "") + "</span>"; }
    var CL = [];
    function ml(p) { var a = amerExact(p); return a == null ? "" : (a > 0 ? "+" : MIN) + Math.abs(a); }
    var rows = list.map(function (r) {
      var g = r.g, ha = abbr(g.home), aa = abbr(g.away), sc = r.sc, st = sc && sc.status !== "pre" ? (sc.status === "final" ? "Final" : "Live") : "";
      var fin = sc && sc.status === "final" && sc.home != null && sc.away != null && !isNaN(+sc.home), fm = fin ? +sc.home - +sc.away : null;
      var wH = fin ? (fm > 0 ? "sg-w" : fm < 0 ? "sg-l" : "") : "", wA = fin ? (fm < 0 ? "sg-w" : fm > 0 ? "sg-l" : "") : "";
      var clo = fin ? closerOf(fm, g.model_spread, r.ls) : null, cfbT = !!r.tl;
      var fav = r.pH == null ? null : r.pH >= .5 ? [ha, r.pH] : [aa, 1 - r.pH];
      var notes = r.picks.map(function (x) { return '<button type="button" class="sg-pick" data-gopick="' + esc(x.home || "") + '">' + starsHtml(rated(x).stars) + " " + esc(pretty(x.pick)) + "</button>"; });
      if (clo) notes.unshift(closerTag(clo));
      var nFix = notes.length;
      if (cfbT && r.dS != null && Math.abs(r.dS) >= 6) {     // the tell: our stats and Vegas far apart
        var lk = r.dS > 0 ? ha : aa, mv = g.open_spread != null && r.ls != null ? r.ls - g.open_spread : 0;   // mv < 0: line moved toward home
        var with_ = Math.abs(mv) >= .5 ? ((mv < 0) === (r.dS > 0) ? 1 : -1) : 0;
        notes.push('<span class="sg-flag gap' + (with_ < 0 ? " against" : "") + '" title="' + esc("Our stats like " + lk + " by " + u(Math.abs(r.dS)) + " more than Vegas. " +
          (with_ > 0 ? "The line has moved toward " + lk + " since it opened: the market is coming our way." : with_ < 0 ? "The line has moved AWAY from " + lk + " since it opened: the market may know something (injury, QB) or doesn't buy our numbers." : "The line hasn't moved since it opened.") +
          " Check QB and injury news, and whether " + lk + "'s numbers come from blowouts of weak or FCS teams. Over 2020-25, our side covered 55-60% when the gap was 3-15 points; that's what the bet card's mix is built on.") + '">\u2691 ' + u(Math.abs(r.dS)) + "-pt gap" +
          (with_ > 0 ? " \u00b7 line moving our way" : with_ < 0 ? " \u00b7 line moving against" : "") + "</span>");
      }
      if (g.qb) notes.push('<span class="sg-flag" title="' + esc(g.qb) + '">⚠ QB</span>');
      if (g.wind_flag || (g.wind != null && g.wind >= 12 && g.roof !== "dome" && g.roof !== "closed")) notes.push('<span class="sg-flag">Wind' + (g.wind != null ? " " + g.wind + " mph" : " 12+ mph") + "</span>");
      if (g.roof === "dome" || g.roof === "closed") notes.push('<span class="sg-flag mute">Dome</span>');
      if (g.neutral) notes.push('<span class="sg-flag mute">Neutral site</span>');
      if (isCBB() && g.model_kind === "market" && g.ratings_spread != null && state.gv === "table") notes.push('<span class="sg-flag mute" title="Our box-score ratings alone, before the market model">Ratings ' + esc(fmtSpread(ha, aa, g.ratings_spread)) + "</span>");
      if (isCBB() && g.event) notes.push('<span class="sg-flag mute">' + esc(g.event) + "</span>");
      if (isCBB() && g.taller) notes.push('<span class="sg-flag' + (g.taller_by >= 2 ? " ht2" : " mute") + '" title="' + esc("Average height, weighted by minutes: " + shortName(g.away) + " " + (g.away_ht_txt || "") + " \u00b7 " + shortName(g.home) + " " + (g.home_ht_txt || "") + ". Taller teams rebound and score inside better, but the line already prices it (tested: no betting edge).") + '">\u2195 ' + esc(abbr(g.taller)) + " taller by " + u(g.taller_by) + '\u2033</span>');
      if (nfl) { var mm = bigMismatch(g.away, g.home); if (mm) notes.push('<button type="button" class="sg-flag mute tbtn" data-tpage="' + esc(mm[0]) + '" title="' + esc(mm[0] + "’s " + mm[1] + " offense vs a defense ranked " + mm[2] + " spots worse. A matchup, not a pick.") + '">' + esc(mm[0]) + " " + mm[1] + " mismatch</button>"); }
      var muAttr = ' data-mu-a="' + esc(g.away) + '" data-mu-h="' + esc(g.home) + '" data-mu-k="' + esc(r.key) + '" data-mu-id="' + esc(g.id != null ? g.id : "") + '" data-mu-t="' + esc(g.kickoff || "") + '" data-mu-n="' + (g.neutral ? 1 : 0) + '"';
      var fcol = teamColors(r.pH != null && r.pH < .5 ? g.away : g.home);
      var tile = gameTile({ aAb: aa, hAb: ha, aName: nfl ? g.away : shortName(g.away) || g.away, hName: nfl ? g.home : shortName(g.home) || g.home,
        aRank: r.ra && !nfl ? r.ra.rank : null, hRank: r.rh && !nfl ? r.rh.rank : null, aBadge: badge(g.away, nfl ? g.away : null, "sm"), hBadge: badge(g.home, nfl ? g.home : null, "sm"),
        when: kickText(g.kickoff), status: sc ? sc.status : "pre", sa: sc && sc.status !== "pre" ? sc.away : null, sh: sc && sc.status !== "pre" ? sc.home : null,
        pH: r.pH, ls: r.ls, ms: g.model_spread, lt: r.lt, mt: g.model_total, dS: r.dS, dT: r.dT, neutral: g.neutral, fc: fcol && fcol.d, fcl: fcol && fcol.l,
        models: slateModelsR(r), notes: slateNotes(g, aa, ha), spot: slateSpot(g), move: moveBox(mvFor(g), nfl ? g.away : shortName(g.away) || g.away, nfl ? g.home : shortName(g.home) || g.home, null),
        splits: splitsBlock(g.away, g.home, aa, ha, v2Agree(r.ls, r.lt, slateModelsR(r))),
        lineTag: r.live || r.ls == null ? "" : (isCBB() ? "morning" : "sheet"), clo: clo ? closerTag(clo) : "", flags: notes.slice(nFix), picks: notes.slice(clo ? 1 : 0, nFix),
        mu: muAttr + ' title="Open the matchup: head to head and projected starters"', go: '<button type="button" class="gt-go"' + muAttr + ">Matchup \u203a</button>" });
      return { day: String(g.kickoff || "").slice(0, 10), tile: tile, tr: '<tr><td class="nw">' + esc(kickText(g.kickoff)) + (st ? '<small class="' + (sc.status === "live" ? "live" : "") + '">' + esc(st) + "</small>" : "") + "</td>" +
        '<td class="sg-mu" data-mu-a="' + esc(g.away) + '" data-mu-h="' + esc(g.home) + '" data-mu-k="' + esc(r.key) + '" data-mu-id="' + esc(g.id != null ? g.id : "") + '" data-mu-t="' + esc(g.kickoff || "") + '" data-mu-n="' + (g.neutral ? 1 : 0) + '" title="Open the matchup: head to head and projected starters"><div class="sg-g" aria-label="' + esc((nfl ? g.away : shortName(g.away) || g.away) + (g.neutral ? " vs " : " at ") + (nfl ? g.home : shortName(g.home) || g.home)) + '">' + nm(g.away, r.ra, wA, sc && sc.status !== "pre" ? sc.away : null) + nm(g.home, r.rh, wH, sc && sc.status !== "pre" ? sc.home : null) + "</div>" + (function () { if (!nfl && state.sport !== "cfb") return ""; var h = historyFor(g.away, g.home); if (!h || !(h.facts || []).length) return "";
          return '<small class="sg-hist" title="' + esc((h.facts || []).concat(h.last ? [h.last] : []).join("\n")) + '">\ud83d\udcdc ' + esc(h.facts[0]) + "</small>"; })() + "</td>" +
        '<td class="ra nw">' + esc(fmtSpread(ha, aa, r.ls)) + (r.live || r.ls == null ? "" : ' <small title="The line when the sheet was built">' + (isCBB() ? "morning" : "sheet") + "</small>") +
          (g.open_spread != null && r.ls != null && Math.abs(g.open_spread - r.ls) >= .5 ? '<small class="opn">opened ' + esc(fmtSpread(ha, aa, g.open_spread)) + " (" + u(Math.abs(r.ls - g.open_spread)) + " toward " + esc(r.ls < g.open_spread ? ha : aa) + ")</small>" : "") + "</td>" +
        '<td class="ra nw"><b>' + esc(fmtSpread(ha, aa, g.model_spread)) + "</b>" + (cfbT && r.ms != null ? '<small class="opn so" title="Our stats mixed with the market, weighted the way that predicted best over 2015-2025: the number bets come from">our line ' + esc(fmtSpread(ha, aa, r.ms)) + "</small>" : "") + "</td>" +
        '<td class="ra nw sg-d">' + (r.dS == null ? "" : Math.abs(r.dS) < .5 ? "—" : u(Math.abs(r.dS)) + " on " + esc(r.dS > 0 ? ha : aa)) + "</td>" +
        '<td class="ra nw">' + (r.lt == null ? "—" : u(r.lt)) + "</td>" +
        '<td class="ra nw"><b>' + (g.model_total == null ? "—" : u(g.model_total)) + "</b>" + (cfbT && r.mt != null ? '<small class="opn so" title="Our stats mixed with the market: the number bets come from">our line ' + u(r.mt) + "</small>" : "") + "</td>" +
        '<td class="ra nw sg-d">' + (r.dT == null ? "" : Math.abs(r.dT) < .5 ? "—" : (r.dT > 0 ? "Over " : "Under ") + u(Math.abs(r.dT))) + "</td>" +
        '<td class="ra nw">' + (fav ? esc(fav[0]) + " " + Math.round(fav[1] * 100) + "%" : "") + "</td>" +
        '<td class="ra nw sg-ml">' + (r.pH == null ? "" : '<span>' + esc(aa) + " " + ml(1 - r.pH) + " <small>" + Math.round((1 - r.pH) * 100) + "¢</small></span><span>" + esc(ha) + " " + ml(r.pH) + " <small>" + Math.round(r.pH * 100) + "¢</small></span>") + "</td>" +
        '<td class="sg-notes">' + sharpMini(g.away, g.home, aa, ha) + " " + notes.join(" ") + "</td></tr>" };
    });
    var tiles = "", rowsHtml = rows.map(function (x) { return x.tr; }).join("");
    if (gs === "time") {                                   // cards grouped by day, in kickoff order
      var dayN = {}, lastDay = null, opened = false;
      rows.forEach(function (x) { dayN[x.day] = (dayN[x.day] || 0) + 1; });
      var multi = Object.keys(dayN).length > 1;
      rows.forEach(function (x) {
        if (x.day !== lastDay) { if (opened) tiles += "</div>"; if (multi) tiles += '<h3 class="gt-day">' + esc(gtDayLabel(x.day)) + "<small>" + dayN[x.day] + " game" + (dayN[x.day] === 1 ? "" : "s") + "</small></h3>"; tiles += '<div class="gt-grid">'; opened = true; lastDay = x.day; }
        tiles += x.tile;
      });
      if (opened) tiles += "</div>";
    } else tiles = rows.length ? '<div class="gt-grid">' + rows.map(function (x) { return x.tile; }).join("") + "</div>" : "";
    var nPicks = all.filter(function (r) { return r.picks.length; }).length;
    all.forEach(function (r) { var sc = r.sc; if (sc && sc.status === "final" && !isNaN(+sc.home)) { var c = closerOf(+sc.home - +sc.away, r.g.model_spread, r.ls); if (c) CL.push(c); } });
    var cfbTL = state.sport === "cfb";
    el.innerHTML = '<div class="sg-warn" role="note"><b>Our numbers, not picks.</b> This is our model’s spread, total and win chance for every game on the board. ' +
      "Just because we have a game at a number doesn’t mean you should bet it: on its own, the model didn’t beat closing lines in our backtests. " +
      'Only the setups on the <button type="button" class="lnk" data-gopick="">Picks</button> tab did, and those are the bets.</div>' +
      '<div class="tbar">' + segHtml("gf", [["all", "All games"], ["picks", "With a pick (" + nPicks + ")"], ["open", "Not started"]], gf, "Show") +
      segHtml("gs", [["time", isCBB() ? "Tip time" : "Kickoff"], ["diff", "Biggest difference"], ["close", "Closest"]], gs, "Sort") +
      segHtml("gv", [["cards", "Cards"], ["table", "Table"]], gv, "View") +
      (Object.keys(confs).length > 1 ? '<select id="gconf" class="search" style="max-width:200px" aria-label="Conference"><option value="all">All conferences</option>' + Object.keys(confs).sort().map(function (c) { return '<option' + (c === gc ? " selected" : "") + ">" + esc(c) + "</option>"; }).join("") + "</select>" : "") +
      '<input class="search" id="gq" type="search" placeholder="Search team' + (nfl ? " or QB" : "") + '" value="' + esc(state.gq || "") + '" aria-label="Search team"></div>' +
      tallyHtml(CL, isCBB() ? "today" : "this week") +
      (gv !== "table" ? (tiles || '<div class="empty"><h2>No games match</h2><p>Clear the search or choose All games.</p></div>') +
        '<p class="note" style="margin-top:14px">The bar under each number runs toward the side our number leans to; the highlighted end shows by how many points. Win chance comes from our spread alone. ' +
        "Line = ESPN\u2019s current line before " + (isCBB() ? "tip (\u201cmorning\u201d = the line when the card was built)" : "kickoff (\u201csheet\u201d = the line when the sheet was built)") + ". Orange chips are our picks. " + all.length + " games.</p>" : "") +
      '<div class="panel sg-panel"' + (gv !== "table" ? " hidden" : "") + '><div class="scroll" tabindex="0" role="region" aria-label="Table, scrolls sideways"><table class="slt"><thead><tr><th>' + (isCBB() ? "Tip" : "Kickoff") + '</th><th>Game</th><th class="ra">Line</th><th class="ra">Our spread</th><th class="ra">Difference</th><th class="ra">Total</th><th class="ra">Our total</th><th class="ra">Difference</th><th class="ra">Win chance</th><th class="ra" title="What each side is worth at our win chance: American odds, and cents on an exchange">Fair price</th><th>Notes</th></tr></thead><tbody>' +
      (rowsHtml || '<tr><td colspan="11" class="note">No games match.</td></tr>') + "</tbody></table></div>" +
      '<p class="note" style="margin-top:10px">Spreads are shown as the favorite and its number. ' + (isCBB() ? "Line = ESPN’s current line before tip (“morning” = the line when the card was built). " : "Line = ESPN’s current line before kickoff (“sheet” = the line when the sheet was built). ") +
      (isCBB() ? "Our spread and total = the market model\u2019s fair number (our ratings plus luck, schedule, travel and what the market itself is doing); \u201cRatings\u201d in the notes = the box-score ratings alone. " : "") +
      (cfbTL ? "Our spread and total = our stats alone. Difference = how far our stats are from the line: a big one (6+ points, flagged \u2691) is the tell worth checking. Our line (small, under our spread) = our stats mixed with the market, weighted the way that predicted final scores best over 2015-2025: bets come from that number, and win chance and fair price use it (fees not included). " :
        "Win chance and fair price come from our spread alone (fees not included). Difference = how far our number is from the line, and which side it leans to. ") + all.length + " games.</p></div>";
    el.querySelectorAll('[data-seg="gf"],[data-seg="gs"],[data-seg="gv"]').forEach(function (b) { b.addEventListener("click", function () { var k = b.getAttribute("data-seg"); state[k] = b.getAttribute("data-val"); if (k === "gv") storeSet("gte.gv", state[k]); render(); }); });
    var cs = document.getElementById("gconf"); if (cs) cs.addEventListener("change", function () { state.gc = cs.value; render(); });
    var gq = document.getElementById("gq");
    gq.addEventListener("input", function () { state.gq = gq.value; var pos = gq.selectionStart; render(); var n = document.getElementById("gq"); n.focus(); try { n.setSelectionRange(pos, pos); } catch (e) {} });
    el.querySelectorAll("[data-gopick]").forEach(function (b) { b.addEventListener("click", function () { state.view = "week"; state.q = b.getAttribute("data-gopick") || ""; state.status = "all"; state.stars = 0; state.market = "all"; storeSet("gte.view", "week"); render(); window.scrollTo(0, 0); }); });
    if (nfl) el.querySelectorAll("[data-tpage]").forEach(function (b) { b.addEventListener("click", function () { state.view = "teams"; storeSet("gte.view", "teams"); state.tpage = b.getAttribute("data-tpage"); render(); window.scrollTo(0, 0); }); });
  }

  // ---------- line movement: the market's number through the day (every odds snapshot), ours, and the news in between ----------
  function mktSeries(g, key) {          // key "s" (home spread) or "tot"
    var m = (g.mkt_hist || []).filter(function (p) { return p[key] != null; }).map(function (p) { return { t: new Date(p.t).getTime(), v: +p[key] }; });
    if (m.length) return m;
    return (g.history || []).filter(function (p) { return p[key === "s" ? "mkt" : "mkt_t"] != null; }).map(function (p) { return { t: new Date(p.t).getTime(), v: +p[key === "s" ? "mkt" : "mkt_t"] }; });
  }
  function ourSeries(g, key) { return (g.history || []).filter(function (p) { return p[key === "s" ? "ours" : "our_t"] != null; }).map(function (p) { return { t: new Date(p.t).getTime(), v: +p[key === "s" ? "ours" : "our_t"] }; }); }
  function moveNote(g) {
    var m = mktSeries(g, "s"); if (m.length < 2) return "";
    var a = m[0].v, b = m[m.length - 1].v, mv = b - a; if (Math.abs(mv) < 0.5) return "";
    return '<div class="mvnote">Market moved <b>' + Math.abs(mv).toFixed(1) + " toward " + esc(mv < 0 ? g.home_abbr : g.away_abbr) + "</b> today: " + esc(favTxt(g, a)) + " → " + esc(favTxt(g, b)) + "</div>";
  }
  function moveChart(g) {
    var key = state.mvk === "tot" ? "tot" : "s", tot = key === "tot";
    var mk = mktSeries(g, key), ours = ourSeries(g, key);
    var tog = '<div class="seg mvseg" role="group" aria-label="Spread or total"><button type="button" data-mvk="s" aria-pressed="' + !tot + '">Spread</button><button type="button" data-mvk="tot" aria-pressed="' + tot + '">Total</button></div>';
    if (mk.length + ours.length < 2) return tog + '<p class="note">The chart fills in through the day: every market snapshot (cell 3 takes one every 30 minutes until 4:30 PM) and every update of our line.</p>';
    var tip = new Date(g.tip).getTime(), all = mk.concat(ours);
    var t0 = Math.min.apply(null, all.map(function (p) { return p.t; })), t1 = Math.max.apply(null, all.map(function (p) { return p.t; }));
    if (t1 - t0 < 3600000) t1 = t0 + 3600000;
    var vals = all.map(function (p) { return p.v; }), lo = Math.floor(Math.min.apply(null, vals) - 1), hi = Math.ceil(Math.max.apply(null, vals) + 1);
    var W = 640, H = 190, L = 78, R = 14, T = 14, B = 30;
    function X(t) { return L + (t - t0) / Math.max(1, t1 - t0) * (W - L - R); }
    function Y(v) { return tot ? T + (hi - v) / (hi - lo) * (H - T - B) : T + (v - lo) / (hi - lo) * (H - T - B); }   // spread: up = better for home
    function stepPath(arr) {                  // a line holds until it changes: draw it as steps, extended to the last point in time
      if (!arr.length) return "";
      var d = "M" + X(arr[0].t).toFixed(1) + "," + Y(arr[0].v).toFixed(1);
      for (var i = 1; i < arr.length; i++) d += " H" + X(arr[i].t).toFixed(1) + " V" + Y(arr[i].v).toFixed(1);
      return d + " H" + X(t1).toFixed(1);
    }
    var step = Math.max(1, Math.round((hi - lo) / 4)), grid = "";
    for (var v = lo; v <= hi; v += step) grid += '<line class="grid" x1="' + L + '" x2="' + (W - R) + '" y1="' + Y(v).toFixed(1) + '" y2="' + Y(v).toFixed(1) + '"/><text x="' + (L - 6) + '" y="' + (Y(v) + 4).toFixed(1) + '" text-anchor="end">' + esc(tot ? String(v) : favTxt(g, v)) + "</text>";
    var fmtT = function (t) { return new Date(t).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }); };
    var tl = [t0, t1].map(function (t, i) { return '<text x="' + X(t).toFixed(1) + '" y="' + (H - 8) + '" text-anchor="' + (i ? "end" : "start") + '">' + fmtT(t) + "</text>"; }).join("");
    // the news, numbered on the chart and listed underneath
    var news = (g.changes || []).filter(function (c) { return c.ts; }).map(function (c) { return { t: new Date(c.ts).getTime(), text: c.text }; })
      .filter(function (c) { return c.t >= t0 - 60000 && c.t <= t1 + 60000; }).sort(function (a, b) { return a.t - b.t; });
    var marks = news.map(function (c, i) { var x = X(c.t).toFixed(1); return '<line class="nl" x1="' + x + '" x2="' + x + '" y1="' + T + '" y2="' + (H - B) + '"/><circle class="nd" cx="' + x + '" cy="' + (T + 7) + '" r="8"><title>' + esc(fmtT(c.t) + ": " + c.text) + '</title></circle><text class="nn" x="' + x + '" y="' + (T + 11) + '" text-anchor="middle">' + (i + 1) + "</text>"; }).join("");
    var last = function (arr) { return arr.length ? arr[arr.length - 1] : null; }, lm = last(mk), lo_ = last(ours);
    var endLbl = (lm ? '<text class="el mk" x="' + (W - R) + '" y="' + (Y(lm.v) - 6).toFixed(1) + '" text-anchor="end">' + esc(tot ? u(lm.v) : favTxt(g, lm.v)) + "</text>" : "") +
      (lo_ ? '<text class="el" x="' + (W - R) + '" y="' + (Y(lo_.v) + (lm && Math.abs(Y(lm.v) - Y(lo_.v)) < 14 ? 16 : -6)).toFixed(1) + '" text-anchor="end">' + esc(tot ? u(lo_.v) : favTxt(g, lo_.v)) + "</text>" : "");
    var mv = mk.length >= 2 ? mk[mk.length - 1].v - mk[0].v : 0;
    var sum = mk.length >= 2 ? (Math.abs(mv) < 0.5 ? "The market hasn’t really moved today (" + (tot ? u(mk[0].v) : esc(favTxt(g, mk[0].v))) + ")." :
      "The market moved <b>" + Math.abs(mv).toFixed(1) + (tot ? (mv > 0 ? " up" : " down") : " toward " + esc(mv < 0 ? g.home_abbr : g.away_abbr)) + "</b> today, from " + (tot ? u(mk[0].v) : esc(favTxt(g, mk[0].v))) + " to " + (tot ? u(mk[mk.length - 1].v) : esc(favTxt(g, mk[mk.length - 1].v))) + ".") : "";
    return tog + (sum ? '<p class="note" style="margin:6px 0 4px">' + sum + "</p>" : "") +
      '<svg class="chart mvc" viewBox="0 0 ' + W + " " + H + '" style="width:100%;height:auto" role="img" aria-label="' + (tot ? "Total" : "Home spread") + ' through the day, the market’s and ours">' + grid + tl + marks +
      '<path d="' + stepPath(mk) + '" fill="none" stroke="var(--accent)" stroke-width="2.5"/><path d="' + stepPath(ours) + '" fill="none" stroke="var(--ink)" stroke-width="2" stroke-dasharray="5 4"/>' + endLbl + "</svg>" +
      '<div class="legend"><span><i style="background:var(--accent)"></i>Market</span><span><i style="background:var(--ink)"></i>Ours</span><span>' + (tot ? "Higher = more points" : "Higher = better for " + esc(g.home_abbr)) + "</span>" + (t1 >= tip ? "" : "") + "</div>" +
      (news.length ? '<ol class="mvnews">' + news.map(function (c) { return "<li><span>" + esc(fmtT(c.t)) + "</span>" + esc(c.text) + "</li>"; }).join("") + "</ol>" : "");
  }

  // ---------- previews: a few plain sentences built only from the numbers we have ----------
  function nbaPreview(g) {
    if (g.our_spread == null) return "";
    var w = g.why || {}, ph = g.our_home_win, fav = g.our_spread <= 0 ? g.home : g.away, favA = g.our_spread <= 0 ? g.home_abbr : g.away_abbr, pf = ph == null ? null : (g.our_spread <= 0 ? ph : 1 - ph);
    var S = [];
    S.push("We make it <b>" + esc(favTxt(g, g.our_spread)) + "</b>" + (pf != null ? ": " + esc(nbaNick(fav)) + " win " + Math.round(pf * 100) + "% of 10,000 simulations" : "") + (g.our_total != null ? ", with about " + Math.round(g.our_total) + " total points" : "") + ".");
    var parts = (w.parts || []).filter(function (p) { return Math.abs(p.v) >= 0.5 && p.key !== "home"; }).sort(function (a, b) { return Math.abs(b.v) - Math.abs(a.v); }).slice(0, 2);
    parts.forEach(function (p) {
      var to = p.v > 0 ? g.home_abbr : g.away_abbr, other = p.v > 0 ? g.away_abbr : g.home_abbr, x = Math.abs(p.v).toFixed(1);
      if (p.key === "strength") S.push("At full strength " + esc(to) + " is the better team by " + x + " points.");
      else if (p.key === "injuries") {
        var names = (w.outs || []).filter(function (o) { return o.team === other; }).map(function (o) { return o.name; }).slice(0, 2);
        S.push("Absences cost " + esc(other) + " " + x + " points" + (names.length ? " (" + esc(names.join(" and ")) + " out)" : "") + ".");
      } else if (p.key === "rest") {
        var fl = (w.flags || []).filter(function (f) { return /back-to-back|4th game|rested/.test(f.text); }).map(function (f) { return f.text; })[0];
        S.push((fl ? esc(fl[0].toUpperCase() + fl.slice(1)) + ": the" : "The") + " schedule is worth " + x + " points to " + esc(to) + ".");
      } else if (p.key === "other") S.push("Tonight’s rotation and pace add " + x + " for " + esc(to) + ".");
    });
    (w.q || []).slice(0, 1).forEach(function (q) { S.push(esc(q.name) + " is questionable and counted as playing; if he sits, " + esc(q.team) + " is " + Math.abs(q.pts).toFixed(1) + " points worse."); });
    if (g.mkt_spread != null) {
      var gap = g.our_spread - g.mkt_spread;
      S.push("The market is at " + esc(favTxt(g, g.mkt_spread)) + (Math.abs(gap) < 1 ? ", close to ours." : ": " + Math.abs(gap).toFixed(1) + " points more on " + esc(gap > 0 ? g.home_abbr : g.away_abbr) + " than we are."));
    }
    if (g.angle) S.push("★ Tired Traveler: " + esc(g.away_abbr) + " are on a back-to-back after crossing a time zone; the play is " + esc(g.angle.pick || g.home_abbr) + ".");
    if (g.combo) S.push("◎ Combo watch leans " + esc(g.combo.pick) + (g.combo.p != null ? " (" + Math.round(g.combo.p * 100) + "% to cover)" : "") + ". A 0.5u bet.");
    if (g.mk) S.push("\u25c6 Model Knows: we pick " + esc(g.mk.team) + " to win and Vegas picks the other side; " + (g.mk.paper ? "paper, tracked not bet" : "a " + g.mk.stake + "u moneyline bet") + " (" + esc(g.mk.pick) + ").");
    if (g.vk) S.push("\u26a0 Vegas Knows: we have this one close but Vegas has " + esc(g.vk.team) + " as a clear favorite (" + esc(g.vk.pick) + "). A 1u moneyline bet: favorites like this won 62% in our backtest, but at these prices it lost money, so it\u2019s a live test.");
    if (g.dist && g.dist.close != null) S.push(Math.round(g.dist.close * 100) + "% of our simulations finish within 5 points.");
    return '<p class="preview">' + S.join(" ") + "</p>";
  }
  function clip(t, n) { t = String(t || ""); if (t.length <= n) return t; var c = t.slice(0, n), d = c.lastIndexOf(". "); return d > n * .5 ? c.slice(0, d + 1) : c.slice(0, c.lastIndexOf(" ")) + "\u2026"; }
  function fbPreview(x) {
    var rt = rated(x), R = state.ratings || {}, rg = (R.games || {})[x.game], S = [];
    var lead = (x.setups || []).filter(function (s) { return (ratings()[s.name] || {}).n; })[0] || (x.setups || [])[0];
    var r = lead ? ratings()[lead.name] || {} : {};
    if (lead) S.push("<b>" + esc(pretty(x.pick)) + "</b> comes from <b>" + esc(lead.name) + "</b>" + (lead.why ? ": " + esc(clip(String(lead.why).replace(/\s+/g, " "), 190).replace(/([^.…])$/, "$1.")) : "."));
    if (r.n) S.push("In the backtest that setup went " + r.w + "–" + r.l + " (" + pct(r.rate) + ") over " + r.n + (r.leg ? " legs" : " games") + (rt.stars ? ", which is why it’s " + rt.stars + "★." : "."));
    function tr(n) { var t = null; (R.teams || []).forEach(function (y) { if (!t && y.team === n) t = y; }); return t; }
    var ta = tr(x.away), th = tr(x.home);
    if (ta && th && x.market !== "Teaser") S.push(esc(shortName(x.away) || x.away) + " ranks #" + ta.rank + " in our ratings; " + esc(shortName(x.home) || x.home) + " is #" + th.rank + ".");
    if (!x.plain && rg && rg.model_spread != null && /Spread/.test(x.market) && x.market.indexOf("1H") < 0) S.push("Our model alone has it " + esc(fmtSpread(abbr(x.home), abbr(x.away), rg.model_spread)) + (rg.line_spread != null ? " against a line of " + esc(fmtSpread(abbr(x.home), abbr(x.away), rg.line_spread)) : "") + ".");
    if (rg && rg.model_total != null && x.market === "Total") S.push("Our model alone has the total at " + u(rg.model_total) + (rg.line_total != null ? " against " + u(rg.line_total) : "") + ".");
    if (x.qb) S.push("QB check: " + esc(String(x.qb).split("⚠").map(function (t) { return t.replace(/^\s*QB CHECK:\s*/i, "").replace(/\s+/g, " ").trim(); }).filter(Boolean).join("; ").replace(/\.?$/, ".")));
    return S.length ? '<p class="preview">' + S.join(" ") + "</p>" : "";
  }

  // ---------- my bets: what a member's own record says about them (only patterns with enough bets behind them) ----------
  function mbInsights(all) {
    var S = all.filter(function (b) { return b.result && b.result !== "V"; }), out = [];
    if (S.length < 10) return { n: S.length, items: [] };
    function roi(arr) { var p = 0, r = 0; arr.forEach(function (b) { p += +b.profit || 0; if (b.result !== "P") r += +b.stake; }); return r ? p / r : null; }
    function kind(b) {
      var mk = String(b.market || ""), t = /Total/.test(mk) ? (b.side === "over" ? "Overs" : b.side === "under" ? "Unders" : null)
        : /Spread/.test(mk) ? (b.line == null ? null : +b.line < 0 ? "Spread favorites" : "Spread underdogs") : mk === "Moneyline" ? (b.price > 0 ? "Moneyline underdogs" : "Moneyline favorites") : null;
      return t;
    }
    var groups = {};
    function add(k, b) { if (!k) return; (groups[k] = groups[k] || []).push(b); }
    S.forEach(function (b) { add(kind(b), b); add((SPORT_NM[b.sport] || "Other") + " bets", b); add(b.from_pick ? "Our picks" : "Your own picks", b); });
    var base = roi(S), cand = Object.keys(groups).filter(function (k) { return k !== "Our picks" && k !== "Your own picks"; }).map(function (k) { var a = groups[k]; return { k: k, n: a.length, roi: roi(a) }; })
      .filter(function (g) { return g.n >= 12 && g.n < S.length && g.roi != null; });
    var best = cand.slice().sort(function (a, b) { return b.roi - a.roi; })[0], worst = cand.slice().sort(function (a, b) { return a.roi - b.roi; })[0];
    function pc(x) { return signed(x * 100, 1) + "%"; }
    if (best && best.roi > (base || 0) + .03) out.push({ ico: "↑", cls: "up", t: "<b>" + esc(best.k) + "</b> are your best spot: " + pc(best.roi) + " return over " + best.n + " bets (all your bets: " + pc(base) + ")." });
    if (worst && worst !== best && worst.roi < (base || 0) - .03) out.push({ ico: "↓", cls: worst.roi < 0 ? "down" : "", t: "<b>" + esc(worst.k) + "</b> " + (worst.roi < 0 ? "are costing you: " : "lag the rest of your bets: ") + pc(worst.roi) + " over " + worst.n + " bets." });
    // sizing after a losing day
    var days = {}; S.forEach(function (b) { var d = String(b.starts_at || b.created_at).slice(0, 10); days[d] = (days[d] || 0) + (+b.profit || 0); });
    var dk = Object.keys(days).sort(), after = [], other = [];
    all.forEach(function (b) {
      var d = String(b.starts_at || b.created_at).slice(0, 10), i = dk.indexOf(d), prev = null;
      for (var j = dk.length - 1; j >= 0; j--) if (dk[j] < d) { prev = dk[j]; break; }
      if (prev == null) return; (days[prev] < 0 ? after : other).push(+b.stake);
      void i;
    });
    var avg = function (a) { return a.reduce(function (x, y) { return x + y; }, 0) / a.length; };
    if (after.length >= 5 && other.length >= 5 && avg(after) >= 1.3 * avg(other)) out.push({ ico: "!", cls: "warn", t: "After a losing day your bets average <b>" + money(avg(after)) + "</b> vs " + money(avg(other)) + " otherwise (" + (avg(after) / avg(other)).toFixed(1) + "×). Chasing losses is the most common way bankrolls go; a loss shouldn’t change your unit size." });
    // early vs late: who gets the better number
    var early = [], late = [];
    S.forEach(function (b) { var c = clvOf(b); if (c == null || !b.starts_at || !b.created_at) return; var h = (new Date(b.starts_at) - new Date(b.created_at)) / 3600000; (h >= 6 ? early : h >= 0 ? late : []).push(c); });
    if (early.length >= 6 && late.length >= 6) {
      var e = avg(early), l = avg(late);
      if (Math.abs(e - l) >= .3) out.push({ ico: "⏱", cls: "", t: "Bets placed 6+ hours before the game averaged <b>" + signed(e, 1) + "</b> pts vs the closing line; bets in the last 6 hours, <b>" + signed(l, 1) + "</b>. " + (e > l ? "Getting in earlier is getting you better numbers." : "Waiting is getting you better numbers.") });
    }
    // what extra juice costs
    var juice = 0, nj = 0, pay = [];
    S.forEach(function (b) { if (!/Spread|Total/.test(b.market) || b.price == null) return; pay.push(+b.price); if (b.result === "W" && b.price < -110) { juice += winUnits(+b.stake, -110) - winUnits(+b.stake, +b.price); nj++; } });
    if (pay.length >= 10) { var ap = avg(pay); if (ap < -111.5 && juice >= 10) out.push({ ico: "$", cls: "", t: "Your spreads and totals average <b>" + price(Math.round(ap)) + "</b>. At −110 you’d have won <b>" + money(juice) + "</b> more on the same bets. Shopping the price (or an exchange) is free money." }); }
    var op = groups["Our picks"], yo = groups["Your own picks"];
    if (op && yo && op.length >= 12 && yo.length >= 12) { var a1 = roi(op), a2 = roi(yo); if (Math.abs(a1 - a2) >= .03) out.push({ ico: "★", cls: a1 > a2 ? "up" : "", t: "Our picks: <b>" + pc(a1) + "</b> over " + op.length + " bets. Your own: <b>" + pc(a2) + "</b> over " + yo.length + "." }); }
    return { n: S.length, items: out.slice(0, 5) };
  }
  function mbInsightsHtml(all) {
    var I = mbInsights(all);
    if (I.n < 10) return '<div class="panel mb-ins"><h3>What your bets say</h3><p class="note">Patterns in your own betting show up here after 10 settled bets (you have ' + I.n + ").</p></div>";
    return '<div class="panel mb-ins"><h3>What your bets say</h3>' + (I.items.length ? '<ul class="ins-list">' + I.items.map(function (x) { return '<li><span class="ii ' + x.cls + '">' + x.ico + "</span><span>" + x.t + "</span></li>"; }).join("") + "</ul>"
      : '<p class="note">Nothing stands out yet: no sport, bet type or habit is far from your overall results.</p>') +
      '<p class="note" style="margin-top:8px">From your ' + I.n + " settled bets. Patterns under about 50 bets can still be luck.</p></div>";
  }

  // ---------- NBA news desk: every change today, and how far the market and our line moved around it ----------
  function valAt(arr, t) { var v = null; arr.forEach(function (p) { if (p.t <= t) v = p.v; }); return v; }
  function newsItems() {
    var out = [];
    ((state.data && state.data.games) || []).forEach(function (g) {
      var mk = mktSeries(g, "s"), ours = ourSeries(g, "s"), tip = new Date(g.tip).getTime();
      (g.changes || []).forEach(function (c) {
        if (!c.ts) return;
        var t = new Date(c.ts).getTime(), mkt = /^Market/.test(c.text);
        var after = Math.min(tip, t + 3600000);                                       // the market's reaction: the hour after (or until tip)
        var m0 = valAt(mk, t - 60000), m1 = valAt(mk, after), o0 = valAt(ours, t - 60000), o1 = valAt(ours, t + 60000);
        out.push({ g: g, t: t, text: c.text, mkt: mkt, dm: m0 != null && m1 != null ? m1 - m0 : null, dO: o0 != null && o1 != null ? o1 - o0 : null, settled: Date.now() >= after });
      });
    });
    return out.sort(function (a, b) { return b.t - a.t; });
  }
  function mvTxt(g, d) { return d == null ? "—" : Math.abs(d) < .25 ? "no move" : Math.abs(d).toFixed(1) + " toward " + (d < 0 ? g.home_abbr : g.away_abbr); }
  function renderNbaNews(el) {
    var d = state.data;
    if (d.members_only) { el.innerHTML = lockPanel(); bindLock(el); return; }
    var items = newsItems();
    var rows = items.map(function (x) {
      var g = x.g, both = !x.mkt && x.dm != null && x.dO != null && (Math.abs(x.dm) >= .25 || Math.abs(x.dO) >= .25);
      var diff = both ? x.dm - x.dO : null, note = "";
      if (both && Math.abs(diff) >= 1) note = Math.abs(x.dm) > Math.abs(x.dO) ? "The market moved more than our model did" : "Our model moved more than the market did";
      else if (both) note = "The market and our model moved about the same";
      return '<div class="nd-row"><div class="nd-t">' + esc(new Date(x.t).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })) + '</div><div class="nd-b"><a class="nd-g" href="' + gameHref(g) + '">' +
        badge(g.away_abbr, g.away_abbr, "sm", tc(g.away_abbr, g.away)) + " @ " + badge(g.home_abbr, g.home_abbr, "sm", tc(g.home_abbr, g.home)) + " <small>" + esc(nbaStatus(g)) + "</small></a>" +
        '<div class="nd-x">' + esc(x.text) + "</div>" +
        (x.mkt ? "" : '<div class="nd-m"><span>Market' + (x.settled ? "" : " so far") + ": <b>" + esc(mvTxt(g, x.dm)) + "</b></span><span>Our line: <b>" + esc(mvTxt(g, x.dO)) + "</b></span>" + (note ? '<span class="nd-n">' + esc(note) + "</span>" : "") + "</div>") + "</div></div>";
    }).join("");
    el.innerHTML = '<div class="panel nd"><h3>News desk</h3><p class="note">Everything that changed today, newest first: injury news, lineups and line moves. For news, “market” is how far the line moved in the hour after it (or until tip); “our line” is how far our simulator moved when it re-ran. A difference isn’t a bet by itself; often the market knows something we don’t yet.</p>' +
      (rows || '<p class="note" style="margin-top:10px"><b>Nothing yet today.</b> News shows up here as the board updates (keep cell 3 running for updates every 10–30 minutes).</p>') + "</div>";
    bindCommon(el);
  }

  // ---------- NBA: the next 7 days of schedule spots, before lines are posted ----------
  function renderNbaAhead(el) {
    var d = state.data, L = d.lookahead || [];
    if (d.members_only) { el.innerHTML = lockPanel(); bindLock(el); return; }
    if (!L.length) { el.innerHTML = '<div class="empty"><h2>No lookahead yet</h2><p>It fills in with the next daily board.</p></div>'; return; }
    var only = state.aheadAll ? false : true, days = {};
    L.forEach(function (x) { if (only && !x.tired && !(x.away_spots || []).length && !(x.home_spots || []).length) return; (days[x.date] = days[x.date] || []).push(x); });
    var nT = L.filter(function (x) { return x.tired; }).length;
    function side(ab, nm, sp) { return '<div class="ah-s">' + badge(ab, ab, "sm", tc(ab, nm)) + "<b>" + esc(nbaNick(nm)) + "</b>" + (sp && sp.length ? '<span class="ah-f">' + sp.map(esc).join(" · ") + "</span>" : '<span class="ah-f mute">normal rest</span>') + "</div>"; }
    var html = '<div class="panel"><h3>Next 7 days</h3><p class="note">Schedule spots before the lines are posted: back-to-backs, 3 games in 4 nights, time zones, long road trips and altitude. ' +
      "“Schedule” is what our rest-and-travel adjustment is worth in that game today (the full line comes once rosters are known). " +
      (nT ? "<b>★ Tired Traveler</b> marks the " + nT + " games that fit our tracked rule if nothing changes; the pick posts on game day." : "No Tired Traveler spots this week.") + "</p>" +
      '<div class="filters" style="margin:10px 0 4px"><button type="button" class="chip" id="ahAll" aria-pressed="' + !!state.aheadAll + '">Show every game</button></div>' +
      Object.keys(days).sort().map(function (dd) {
        return '<div class="ah-day"><h4>' + esc(nbaDay(dd, true)) + "</h4>" + days[dd].map(function (x) {
          var adj = x.adj == null || Math.abs(x.adj) < .3 ? "" : '<span class="ah-adj">Schedule ' + Math.abs(x.adj).toFixed(1) + " pts to " + esc(x.adj > 0 ? x.home_abbr : x.away_abbr) + "</span>";
          return '<div class="ah-g' + (x.tired ? " tt" : "") + '"><div class="ah-tm">' + esc(new Date(x.tip).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })) + "</div>" + side(x.away_abbr, x.away, x.away_spots) + side(x.home_abbr, x.home, (x.home_spots || []).concat(x.altitude ? ["altitude at home"] : [])) +
            '<div class="ah-r">' + (x.tired ? '<span class="badge">★ Tired Traveler: ' + esc(x.home_abbr) + "</span>" : "") + adj + "</div></div>";
        }).join("") + "</div>";
      }).join("") + "</div>";
    el.innerHTML = html;
    var b = document.getElementById("ahAll"); if (b) b.addEventListener("click", function () { state.aheadAll = !state.aheadAll; render(); });
  }

  // ---------- season outlook (projections) + team pages ----------
  function projData() { var d = state.data || {}; return d.proj && d.proj.teams ? d.proj : null; }
  function projOf(team) { var P = projData(); if (!P) return null; for (var i = 0; i < P.teams.length; i++) if (P.teams[i].team === team) return P.teams[i]; return null; }
  function fairOk(p) { return p != null && p >= .01 && p <= .99; }
  function cents(p) { return fairOk(p) ? Math.round(p * 100) + "¢" : ""; }
  function amer(p) { var a = fairOk(p) ? amerExact(p) : null; return a == null ? "" : (a > 0 ? "+" : MIN) + Math.abs(a); }
  function pc1(p) { return p == null ? "" : p >= .995 ? ">99%" : p > 0 && p < .005 ? "<1%" : Math.round(p * 100) + "%"; }
  var OL_COLS = {
    nba: [["wins", "Proj. wins"], ["seed1", "#1 seed"], ["top6", "Top 6"], ["playin", "Play-in"], ["playoffs", "Playoffs"], ["conf", "Conf. title"], ["title", "Title"]],
    nfl: [["wins", "Proj. wins"], ["div", "Division"], ["playoffs", "Playoffs"], ["seed1", "#1 seed"], ["conf", "Conf. title"], ["title", "Super Bowl"]],
    cfb: [["wins", "Proj. wins"], ["bowl", "Bowl (6+ wins)"], ["ccg", "Title game"], ["conf", "Conf. title"]]
  };
  var OL_WARN = "<b>Our numbers, not bets.</b> The rest of the season played out 10,000 times from our team ratings and the real schedule. " +
    "Fair price = what that chance is worth (cents on an exchange like Kalshi, or American odds). None of this has been backtested as a way to bet futures, so treat a difference from the market as something to look into, not a pick.";
  function outlookLock() { return '<div class="lock"><div class="lock-in"><div class="ico">' + LOCK_ICO + "</div><h2>Season outlook is for members</h2><p>Every team’s projected wins and its chances at the playoffs and titles, from 10,000 simulated seasons, with fair prices.</p>" + (AUTH.on && !AUTH.user ? '<div class="acts"><button type="button" class="btn" data-auth="signup">Create account</button><button type="button" class="btn ghost" data-auth="login">Log in</button></div>' : "") + "</div></div>"; }
  function renderOutlook(el, P, nba, R) {
    var sk = nba ? "nba" : state.sport === "nfl" ? "nfl" : "cfb", PR = projData(), d = state.data || {};
    var head = rkModeSeg();
    if (d.members_only || (!PR && d.teaser && d.teaser.proj)) { el.innerHTML = head + outlookLock(); bindLock(el); bindRkMode(el); return; }
    if (!PR) { el.innerHTML = head + '<div class="empty"><h2>No season outlook yet</h2><p>It posts with the next ' + (nba ? "daily board" : "weekly sheet") + ".</p></div>"; bindRkMode(el); return; }
    var cols = OL_COLS[sk], grpKey = sk === "nfl" ? "div_name" : "conf_name", groups = {};
    PR.teams.forEach(function (t) { if (t[grpKey]) groups[t[grpKey]] = 1; });
    var srt = state["osort_" + sk] || { k: cols[cols.length - 1][0], dir: -1 }, q = (state.oq || "").trim().toLowerCase(), og = state["og_" + sk] || "all";
    var rk = {}; (R && R.teams || []).forEach(function (t) { rk[t.team] = t; });
    var list = PR.teams.filter(function (t) { return (og === "all" || t[grpKey] === og) && (!q || (t.team + " " + (rk[t.team] && rk[t.team].full || "") + " " + (shortName(t.team) || "")).toLowerCase().indexOf(q) >= 0); })
      .sort(function (a, b) { return ((a[srt.k] || 0) - (b[srt.k] || 0)) * srt.dir || (b.wins - a.wins); });
    var last = cols[cols.length - 1][0];
    function th(c) { var on = srt.k === c[0]; return '<th class="ra"><button type="button" class="ths' + (on ? " on" : "") + '" data-osort="' + c[0] + '">' + esc(c[1]) + (on ? (srt.dir > 0 ? " ▴" : " ▾") : "") + "</button></th>"; }
    var rows = list.map(function (t) {
      var r = rk[t.team], nm = nba ? (r && r.full) || t.team : t.team;
      var rec = t.w + "–" + t.l + (t.t ? "–" + t.t : "");
      return '<tr><td><button type="button" class="tbtn" data-tpage="' + esc(t.team) + '"><div class="tcell1">' + (nba ? badge(t.team, t.team, "sm", tc(t.team, nm)) : badge(t.team, sk === "nfl" ? t.team : null, "sm")) + "<b>" + esc(nba ? nbaNick(nm) : t.team) + '</b><small class="nick">' + esc(t[grpKey] || "") + "</small></div></button></td>" +
        '<td class="ra">' + rec + "</td>" +
        cols.map(function (c) {
          if (c[0] === "wins") return '<td class="ra"><b>' + t.wins.toFixed(1) + "</b><small> " + t.wins_lo + "–" + t.wins_hi + "</small></td>";
          var p = t[c[0]], hot = p >= .5 ? " hi" : p >= .15 ? " md" : "";
          return '<td class="ra ol-p' + hot + '" title="' + (fairOk(p) ? "Fair price " + esc(cents(p) + " / " + amer(p)) : "") + '">' + pc1(p) + "</td>";
        }).join("") +
        '<td class="ra ol-f">' + (fairOk(t[last]) ? cents(t[last]) + " <small>" + amer(t[last]) + "</small>" : "") + "</td></tr>";
    }).join("");
    el.innerHTML = head + '<div class="sg-warn" role="note">' + OL_WARN + "</div>" +
      '<div class="panel tablep"><div class="tbar"><input class="search" id="oq" type="search" placeholder="Search team" value="' + esc(state.oq || "") + '" aria-label="Search team">' +
      '<select class="sel" id="og" aria-label="' + (sk === "nfl" ? "Division" : "Conference") + '"><option value="all">' + (sk === "nfl" ? "All divisions" : "All conferences") + "</option>" + Object.keys(groups).sort().map(function (g) { return "<option" + (g === og ? " selected" : "") + ">" + esc(g) + "</option>"; }).join("") + "</select>" +
      '<span class="note" style="margin:0 0 0 auto">' + (PR.games_left || 0) + " games left · " + (PR.sims || 10000).toLocaleString("en-US") + " seasons</span></div>" +
      '<div class="scroll" tabindex="0" role="region" aria-label="Table, scrolls sideways"><table class="tt olt"><thead><tr><th>Team</th><th class="ra">Record</th>' + cols.map(th).join("") + '<th class="ra" title="What the last column is worth">Fair price</th></tr></thead><tbody>' + rows + "</tbody></table></div>" +
      '<p class="note" style="margin-top:10px">Proj. wins = the average across simulations, with the middle 80% range. ' + (sk === "cfb" ? "Title game = finishing top two in the conference (tiebreakers are approximated); playoff selection isn’t projected because a committee picks it. " : "") +
      (nba ? "Games in the next week use tonight’s rosters; later games, full strength. " : "") + "Each simulated season also varies every team’s rating, since ours could be off.</p></div>";
    bindRkMode(el);
    el.querySelectorAll("[data-osort]").forEach(function (b) { b.addEventListener("click", function () { var k = b.getAttribute("data-osort"); state["osort_" + sk] = srt.k === k ? { k: k, dir: -srt.dir } : { k: k, dir: -1 }; render(); }); });
    var oq = document.getElementById("oq"); oq.addEventListener("input", function () { state.oq = oq.value; var pos = oq.selectionStart; render(); var n = document.getElementById("oq"); n.focus(); try { n.setSelectionRange(pos, pos); } catch (e) {} });
    document.getElementById("og").addEventListener("change", function (e) { state["og_" + sk] = e.target.value; render(); });
    bindTeamLinks(el);
  }
  function rkModeSeg() { var m = state["rkmode_" + state.sport] || "power", sty = state.sport === "nfl" && styleData(); return '<div class="rkmode">' + segHtml("rkmode", [["power", "Power rankings"], ["outlook", "Season outlook"]].concat(sty ? [["style", "How they play"]] : []), m, "Rankings view") + "</div>"; }
  // ---------- NFL: how each team plays (run/pass offense and defense, tendencies, pressure, blitz), and matchups ----------
  var STY_KEYS = [["run_off", "Run offense"], ["pass_off", "Pass offense"], ["run_def", "Run defense"], ["pass_def", "Pass defense"], ["run_rate", "Run rate"],
    ["pres_allowed", "Pressure allowed"], ["pres_made", "Pressure created"], ["blitz", "Blitz rate"], ["expl_off", "Big plays"], ["expl_def", "Big plays allowed"]];
  var STY_NOTE = "From this season’s play-by-play (EPA per play) and FTN charting, before this week. Matchups explain a line; in our tests (2016-25) none of them beat the closing line on its own, so they aren’t picks.";
  function isFootball() { return state.sport === "cfb" || state.sport === "nfl"; }
  function histLine(x) {
    if (!isFootball() || !x.away || !x.home || x.market === "Teaser") return "";
    var h = historyFor(x.away, x.home); if (!h || !(h.facts || []).length) return "";
    return '<div class="hist1" title="' + esc((h.facts || []).concat(h.last ? [h.last] : []).join("\n")) + '"><span>\ud83d\udcdc</span>' + esc(h.facts[0]) + "</div>";
  }
  function historyFor(a, b) {
    var H = (state.ratings || {}).history; if (!H) return null;
    var out = null; Object.keys(H).forEach(function (k) { var x = H[k]; if ((x.home === a && x.away === b) || (x.home === b && x.away === a)) out = x; });
    return out;
  }
  function historyHtml(h) {
    if (!h) return "";
    return '<div class="hist"><div class="mb-sub">History <small>(' + h.meetings + " meeting" + (h.meetings === 1 ? "" : "s") + " since " + (h.since || 1999) + ")</small></div><ul>" + (h.facts || []).map(function (f) { return "<li>" + esc(f) + "</li>"; }).join("") +
      (h.last ? "<li>" + esc(h.last) + "</li>" : "") + '</ul><p class="note">' + (h.since ? "History, not a pick: these notes aren\u2019t part of how picks are made." : "History, not a pick: in our tests (2006-25) head-to-head streaks and records didn’t beat the closing line.") + "</p></div>";
  }
  function styleData() { var r = state.ratings || {}; return r.style && r.style.teams && Object.keys(r.style.teams).length ? r.style : null; }
  function styRank(n, tendency) { if (n == null) return '<span class="sty-rk">—</span>'; var cls = tendency ? "" : n <= 8 ? " top" : n >= 25 ? " bot" : ""; return '<span class="sty-rk' + cls + '" title="#' + n + ' of 32">#' + n + "</span>"; }
  function styVal(k, v) { if (v == null) return "—"; return /^(run_off|pass_off|run_def|pass_def)$/.test(k) ? signed(v, 2) : Math.round(v * 100) + "%"; }
  function styTags(t) {
    var out = [];
    if (t.run_rate_rank != null) out.push(t.run_rate_rank <= 8 ? "Run-heavy" : t.run_rate_rank >= 25 ? "Pass-heavy" : "Balanced");
    if (t.blitz_rank != null && t.blitz_rank <= 8) out.push("Blitzes a lot");
    if (t.blitz_rank != null && t.blitz_rank >= 25) out.push("Rarely blitzes");
    if (t.pres_allowed_rank != null && t.pres_allowed_rank >= 25) out.push("Leaky protection");
    if (t.pres_made_rank != null && t.pres_made_rank <= 8) out.push("Strong pass rush");
    if (t.expl_off_rank != null && t.expl_off_rank <= 8) out.push("Big-play offense");
    return out;
  }
  function matchupPanel(a, b, title) {
    var S = styleData(); if (!S) return "";
    var A = S.teams[a], B = S.teams[b]; if (!A || !B) return "";
    function half(x, y, X, Y) {
      function row(lbl, r1, l1, r2, l2) {
        if (r1 == null || r2 == null) return "";
        var gap = r2 - r1, w = gap > 0 ? x : y, e = Math.abs(gap) < 8 ? '<span class="even">Even</span>' : '<b class="e ' + (w === a ? "up" : "down") + '">Edge ' + esc(w) + "</b>";
        return '<div class="mu-row"><span>' + esc(lbl) + "</span><span>" + esc(l1) + " " + styRank(r1) + "</span><span>" + esc(l2) + " " + styRank(r2) + "</span><span>" + e + "</span></div>";
      }
      return row("When " + x + " runs", X.run_off_rank, x + " run O", Y.run_def_rank, y + " run D") +
        row("When " + x + " passes", X.pass_off_rank, x + " pass O", Y.pass_def_rank, y + " pass D") +
        row(x + " line vs " + y + " pass rush", X.pres_allowed_rank, x + " protection", Y.pres_made_rank, y + " rush") +
        row(x + " big plays", X.expl_off_rank, x + " offense", Y.expl_def_rank, y + " defense");
    }
    var tags = function (k, T) { var t = styTags(T); return t.length ? "<div><b>" + esc(k) + ":</b> " + t.map(function (x) { return '<span class="sty-tag">' + esc(x) + "</span>"; }).join("") + "</div>" : ""; };
    return '<div class="panel"><h3>' + esc(title || "Matchup: " + a + " vs " + b) + '</h3><div style="margin:4px 0 8px">' + tags(a, A) + tags(b, B) + "</div>" + half(a, b, A, B) + half(b, a, B, A) + historyHtml(historyFor(a, b)) +
      '<p class="note" style="margin-top:8px">Ranks are out of 32 (#1 = best; for run rate and blitz rate, #1 = the most). “Edge” when the ranks are 8+ apart. ' + esc(STY_NOTE) + "</p></div>";
  }
  function bigMismatch(a, b) {
    var S = styleData(); if (!S || !S.teams[a] || !S.teams[b]) return null;
    var A = S.teams[a], B = S.teams[b], best = null;
    [[a, "run", A.run_off_rank, B.run_def_rank], [a, "pass", A.pass_off_rank, B.pass_def_rank], [b, "run", B.run_off_rank, A.run_def_rank], [b, "pass", B.pass_off_rank, A.pass_def_rank]].forEach(function (m) {
      if (m[2] == null || m[3] == null) return; var gap = m[3] - m[2];
      if (gap >= 20 && (!best || gap > best[2])) best = [m[0], m[1], gap];
    });
    return best;
  }
  function renderStyle(el, P, R) {
    var S = styleData(), head = rkModeSeg();
    if (!S) { el.innerHTML = head + '<div class="empty"><h2>No style data yet</h2><p>It posts with the next weekly NFL card.</p></div>'; bindRkMode(el); return; }
    var srt = state.ssort || { k: "pass_off", dir: 1 };
    var rk = {}; (R && R.teams || []).forEach(function (t) { rk[t.team] = t; });
    var list = Object.keys(S.teams).map(function (k) { return Object.assign({ team: k }, S.teams[k]); }).sort(function (a, b) { return ((a[srt.k + "_rank"] || 99) - (b[srt.k + "_rank"] || 99)) * srt.dir; });
    function th(c) { var on = srt.k === c[0]; return '<th class="ra"><button type="button" class="ths' + (on ? " on" : "") + '" data-ssort="' + c[0] + '">' + esc(c[1]) + (on ? (srt.dir > 0 ? " ▴" : " ▾") : "") + "</button></th>"; }
    el.innerHTML = head + '<div class="panel"><h3>How they play</h3><p class="note">Every team’s rank in each part of the game, through Week ' + (S.week - 1) + ". Click a column to sort; click a team for its page. " + esc(STY_NOTE) + '</p><div class="scroll" tabindex="0" role="region" aria-label="Table, scrolls sideways"><table class="tt sty-t"><thead><tr><th>Team</th><th>Style</th>' + STY_KEYS.map(th).join("") + "</tr></thead><tbody>" +
      list.map(function (t) {
        return '<tr><td><button type="button" class="tbtn" data-tpage="' + esc(t.team) + '"><span class="tcell1">' + badge(t.team, t.team, "sm") + "<b>" + esc(t.team) + "</b>" + (rk[t.team] ? ' <small class="nick">#' + rk[t.team].rank + "</small>" : "") + "</span></button></td><td><small>" + esc(styTags(t).slice(0, 2).join(" · ")) + "</small></td>" +
          STY_KEYS.map(function (c) { return '<td class="ra" title="' + esc(styVal(c[0], t[c[0]])) + '">' + styRank(t[c[0] + "_rank"], c[0] === "run_rate" || c[0] === "blitz") + "</td>"; }).join("") + "</tr>";
      }).join("") + "</tbody></table></div></div>";
    el.querySelectorAll("[data-ssort]").forEach(function (b) { b.addEventListener("click", function () { var k = b.getAttribute("data-ssort"); state.ssort = { k: k, dir: srt.k === k ? -srt.dir : 1 }; render(); }); });
    bindRkMode(el); bindTeamLinks(el);
  }
  function stylePanel(key) {
    var S = styleData(); if (!S || !S.teams[key]) return "";
    var t = S.teams[key], tags = styTags(t);
    return '<div class="panel"><h3>How they play</h3>' + (tags.length ? '<div style="margin:2px 0 8px">' + tags.map(function (x) { return '<span class="sty-tag">' + esc(x) + "</span>"; }).join("") + "</div>" : "") +
      STY_KEYS.map(function (c) {
        return '<div class="sty-row"><span title="' + esc((S.labels && S.labels[c[0]]) || c[1]) + '">' + esc(c[1]) + '</span><span class="tnum">' + esc(styVal(c[0], t[c[0]])) + "</span>" + styRank(t[c[0] + "_rank"], c[0] === "run_rate" || c[0] === "blitz") + "</div>";
      }).join("") + '<p class="note" style="margin-top:8px">Through Week ' + (S.week - 1) + " (" + (t.games || 0) + " games). #1 = best of 32 (for run rate and blitz rate, #1 = the most).</p></div>";
  }
  function bindRkMode(el) { el.querySelectorAll('[data-seg="rkmode"]').forEach(function (b) { b.addEventListener("click", function () { state["rkmode_" + state.sport] = b.getAttribute("data-val"); render(); }); }); }
  function bindTeamLinks(el) { el.querySelectorAll("[data-tpage]").forEach(function (b) { b.addEventListener("click", function () { state.tpage = b.getAttribute("data-tpage"); render(); window.scrollTo(0, 0); }); }); }

  function histChart(pts, labels, title) {
    if (!pts || pts.filter(function (v) { return v != null; }).length < 2) return '<p class="note">The chart fills in as the season goes.</p>';
    var W = 640, H = 170, L = 40, Rr = 12, T = 12, B = 26, vals = pts.filter(function (v) { return v != null; });
    var lo = Math.floor(Math.min.apply(null, vals) - 1), hi = Math.ceil(Math.max.apply(null, vals) + 1), n = pts.length;
    function X(i) { return L + i / Math.max(1, n - 1) * (W - L - Rr); } function Y(v) { return T + (hi - v) / (hi - lo) * (H - T - B); }
    var d = "", started = false; pts.forEach(function (v, i) { if (v == null) return; d += (started ? "L" : "M") + X(i).toFixed(1) + "," + Y(v).toFixed(1) + " "; started = true; });
    var step = Math.max(1, Math.round((hi - lo) / 4)), grid = "";
    for (var v = lo; v <= hi; v += step) grid += '<line class="grid" x1="' + L + '" x2="' + (W - Rr) + '" y1="' + Y(v).toFixed(1) + '" y2="' + Y(v).toFixed(1) + '"/><text x="' + (L - 6) + '" y="' + (Y(v) + 4).toFixed(1) + '" text-anchor="end">' + (v > 0 ? "+" : v < 0 ? MIN : "") + Math.abs(v) + "</text>";
    var zero = lo < 0 && hi > 0 ? '<line class="zero" x1="' + L + '" x2="' + (W - Rr) + '" y1="' + Y(0).toFixed(1) + '" y2="' + Y(0).toFixed(1) + '"/>' : "";
    var lv = vals[vals.length - 1];
    return '<svg class="chart" viewBox="0 0 ' + W + " " + H + '" style="width:100%;height:auto" role="img" aria-label="' + esc(title) + '">' + grid + zero +
      '<text x="' + L + '" y="' + (H - 7) + '">' + esc(labels[0] || "") + '</text><text x="' + (W - Rr) + '" y="' + (H - 7) + '" text-anchor="end">' + esc(labels[labels.length - 1] || "") + "</text>" +
      '<path d="' + d + '" class="line"/><circle class="dotp" cx="' + X(n - 1).toFixed(1) + '" cy="' + Y(lv).toFixed(1) + '" r="4.5"/></svg>';
  }
  function renderTeamPage(el, P, nba, R, key) {
    var t = null; (R.teams || []).forEach(function (x) { if (x.team === key) t = x; });
    var back = '<button type="button" class="back lnk" id="tpBack">‹ All teams</button>';
    if (!t) { el.innerHTML = back + '<div class="empty"><h2>Team not found</h2></div>'; document.getElementById("tpBack").addEventListener("click", function () { state.tpage = null; render(); }); return; }
    var sk = nba ? "nba" : state.sport === "nfl" ? "nfl" : "cfb", full = nba ? t.full : t.team, pj = projOf(key), PR = projData(), d = state.data || {};
    function tile(k, v, sm, cls) { return v == null || v === "" ? "" : '<div class="mb-t"><i>' + k + '</i><b class="tnum ' + (cls || "") + '">' + v + "</b><small>" + (sm || "") + "</small></div>"; }
    var tiles = isCBB() ? tile("Rating", signed(t.net, 1), "#" + t.rank + " of " + R.teams.length + " \u00b7 per 100 poss") +
      tile("Offense", t.adj_o == null ? null : t.adj_o.toFixed(1), "#" + t.o_rank + " \u00b7 scored per 100") + tile("Defense", t.adj_d == null ? null : t.adj_d.toFixed(1), "#" + t.d_rank + " \u00b7 allowed per 100") +
      tile("Tempo", t.tempo == null ? null : t.tempo.toFixed(1), "#" + t.t_rank + " \u00b7 poss per 40") + tile("Record", t.record || null, t.conf_rec ? "conference " + t.conf_rec : "") +
      tile("Schedule so far", t.sos == null ? null : signed(t.sos, 1), t.sos_rank ? "#" + Math.round(t.sos_rank) + " toughest" : "") + tile("Luck", t.luck == null ? null : signed(t.luck, 1), "pts per game from opponents\u2019 shooting") +
      tile("Preseason", t.pre == null ? null : signed(t.pre, 1), t.since != null ? "since then " + signed(t.since, 1) : "")
      : tile(nba ? "Rating now" : "Rating", signed(t.net, 1), "#" + t.rank + " of " + R.teams.length) + tile("Offense", t.off == null ? null : signed(t.off, 1), "pts per game") + tile("Defense", t.def == null ? null : signed(t.def, 1), "pts per game") +
      (nba ? tile("Healthy", t.healthy == null ? null : signed(t.healthy, 1), t.missing_pts ? "missing " + signed(t.missing_pts, 1) : "everyone back") : "") +
      tile("Record", t.record || null, t.ats ? "ATS " + t.ats : "") + tile("Schedule so far", t.sos == null ? null : signed(t.sos, 1), t.sos_rank ? "#" + Math.round(t.sos_rank) + " toughest" : "") +
      tile("Market rating", t.market == null ? null : signed(t.market, 1), t.gap != null ? "us vs market " + signed(t.gap, 1) : "");
    var hp = [], hl = [];
    if (nba) { (d.team_hist && d.team_hist[key] || []).forEach(function (x) { hp.push(x[1]); hl.push(nbaDay(x[0])); }); }
    else if (R.hist && R.hist.teams && R.hist.teams[key]) { hp = R.hist.teams[key]; hl = R.hist.weeks; }
    var outl = "";
    if (isCBB() && t.next_game && t.next_game.opp) {
      var ng = t.next_game, oT = null; (R.teams || []).forEach(function (x) { if (x.team === ng.opp) oT = x; });
      if (oT) {
        var aw = ng.home || ng.neutral ? oT : t, hm = ng.home || ng.neutral ? t : oT, NX = cbbProj(R, aw, hm, ng.neutral), me = hm === t ? NX.sh : NX.sa, them = hm === t ? NX.sa : NX.sh, pme = hm === t ? NX.pw : 1 - NX.pw;
        outl = '<div class="panel"><h3>Next game · ' + esc(ng.when) + '</h3><p class="note">' + (ng.neutral ? "Neutral court" : ng.home ? "At home" : "On the road") + " vs #" + oT.rank + " " + esc(oT.team) + ". Projected from the ratings; not a pick.</p>" +
          '<div class="kp-score" style="margin-top:10px"><div class="kp-side' + (pme >= .5 ? " kfav" : "") + '">' + badge(t.team, null, "") + '<div class="kp-nm"><b>' + esc(t.team) + '</b></div><div class="kp-pts tnum">' + Math.round(me) + '</div><div class="kp-wp tnum">' + Math.round(pme * 100) + "% to win</div></div>" +
          '<div class="kp-mid"><i>Projected</i><b>' + (Math.abs(NX.sp) < .05 ? "Pick’em" : esc(abbr((NX.sp >= 0 ? hm : aw).team)) + " " + MIN + Math.abs(NX.sp).toFixed(1)) + "</b><small>Total " + u(NX.tot) + "</small></div>" +
          '<div class="kp-side' + (pme < .5 ? " kfav" : "") + '">' + badge(oT.team, null, "") + '<div class="kp-nm"><b>' + esc(oT.team) + '</b></div><div class="kp-pts tnum">' + Math.round(them) + '</div><div class="kp-wp tnum">' + Math.round((1 - pme) * 100) + "% to win</div></div></div>" +
          '<button type="button" class="tp-calc" id="tpCalc" data-a="' + esc(aw.team) + '" data-h="' + esc(hm.team) + '" data-n="' + (ng.neutral ? 1 : 0) + '">Open in the matchup calculator ›</button></div>';
      }
    }
    if (pj) {
      var cols = OL_COLS[sk].filter(function (c) { return c[0] !== "wins"; });
      outl = '<div class="panel"><h3>Season outlook</h3><p class="note">From 10,000 simulated seasons. Our numbers, not bets.</p><div class="tp-ol"><div><i>Projected wins</i><b>' + pj.wins.toFixed(1) + "</b><small>" + pj.wins_lo + "–" + pj.wins_hi + " (middle 80%)</small></div>" +
        cols.map(function (c) { var p = pj[c[0]]; return "<div><i>" + esc(c[1]) + "</i><b>" + pc1(p) + "</b><small>" + (fairOk(p) ? "fair " + cents(p) + " · " + amer(p) : "") + "</small></div>"; }).join("") + "</div></div>";
    } else if (d.members_only || (d.teaser && d.teaser.proj)) outl = '<div class="panel"><h3>Season outlook</h3><p class="note">Projected wins and playoff and title chances are for members.</p></div>';
    var nxt = PR && PR.next && PR.next[key] || [];
    var nx = nxt.length ? '<div class="panel"><h3>Next games</h3><div class="scroll" tabindex="0" role="region" aria-label="Table, scrolls sideways"><table class="tt"><thead><tr><th>' + (nba ? "Date" : "Week") + '</th><th>Opponent</th><th class="ra">Our spread</th><th class="ra">Win chance</th><th class="ra">Fair price</th></tr></thead><tbody>' +
      nxt.map(function (g) {
        var oppRow = null; (R.teams || []).forEach(function (x) { if (x.team === g.opp) oppRow = x; });
        var on = nba ? (oppRow && oppRow.full) || g.opp : g.opp;
        return "<tr><td>" + (nba ? esc(nbaDay(g.date)) : "Wk " + g.week) + '</td><td><button type="button" class="tbtn" data-tpage="' + esc(g.opp) + '"><span class="tcell1">' + (g.home ? "vs " : "@ ") + (nba ? badge(g.opp, g.opp, "sm", tc(g.opp, on)) : badge(g.opp, sk === "nfl" ? g.opp : null, "sm")) + "<b>" + esc(nba ? nbaNick(on) : g.opp) + "</b>" + (oppRow ? ' <small class="nick">#' + oppRow.rank + "</small>" : "") + "</span></button></td>" +
          '<td class="ra"><b>' + (Math.abs(g.spread) < .05 ? "Pick’em" : (g.spread < 0 ? esc(nba ? key : abbr(key)) + " " + MIN + Math.abs(g.spread).toFixed(1) : esc(nba ? g.opp : abbr(g.opp)) + " " + MIN + Math.abs(g.spread).toFixed(1))) + '</b></td><td class="ra">' + pc1(g.win) + '</td><td class="ra">' + cents(g.win) + " <small>" + amer(g.win) + "</small></td></tr>";
      }).join("") + '</tbody></table></div><p class="note" style="margin-top:8px">From today’s ratings, before injuries and lines for those games are known.</p></div>' : "";
    var today = "";
    if (nba) { var gm = (d.games || []).filter(function (g) { return g.home_abbr === key || g.away_abbr === key; })[0]; if (gm) today = '<a class="open" href="' + gameHref(gm) + '" style="margin:0 0 16px">Tonight: ' + esc(gm.away_abbr + " @ " + gm.home_abbr) + " · " + esc(favTxt(gm, gm.our_spread)) + "<span>›</span></a>"; }
    else { var pk = (d.bets || []).filter(function (x) { return (x.home === key || x.away === key) && rated(x).stake; }); if (pk.length) today = '<div class="panel" style="margin-bottom:16px"><h3>' + wkCard() + "</h3>" + pk.map(function (x) { return "<div>" + starsHtml(rated(x).stars) + " <b>" + esc(pretty(x.pick)) + "</b> <small>" + esc(x.game) + "</small></div>"; }).join("") + "</div>"; }
    el.innerHTML = back + '<div class="tp-head">' + (nba ? badge(key, key, "", tc(key, full)) : badge(key, sk === "nfl" ? key : null, "")) + "<div><h2>" + esc(full) + "</h2><small>" + (t.conf ? esc(t.conf) + " · " : "") + "#" + t.rank + " in our " + esc(P.name) + " rankings" + (t.qb ? " · QB " + esc(t.qb) : "") + "</small></div></div>" + today +
      '<div class="mb-tiles tp-tiles">' + tiles + "</div>" +
      '<div class="two" style="margin-top:16px"><div class="panel"><h3>Rating through the season</h3><p class="note">Points better (+) or worse (−) than ' + esc(P.avg) + (nba ? " with tonight’s roster, on each daily board." : isCBB() ? " per 100 possessions, through the season (preseason = the roster rating)." : ", going into each week.") + "</p>" + histChart(hp, hl, full + " rating through the season") + "</div>" + (outl || "<div></div>") + "</div>" +
      (nx ? '<div style="margin-top:16px">' + nx + "</div>" : "") +
      (sk === "nfl" && styleData() ? (function () {
        var opp = null, wk = null;
        (d.slate || []).forEach(function (g) { if (!opp && (g.home === key || g.away === key)) { opp = g.home === key ? g.away : g.home; } });
        if (!opp && nxt.length) { opp = nxt[0].opp; wk = nxt[0].week; }
        return '<div class="two" style="margin-top:16px">' + stylePanel(key) + (opp ? matchupPanel(key, opp, "Matchup: " + key + " vs " + opp + (wk ? " (Week " + wk + ")" : " (this week)")) : "<div></div>") + "</div>";
      })() : "") +
      (nba && (t.players || []).length ? '<div class="panel" style="margin-top:16px"><h3>Players</h3>' + teamRoster(t) + "</div>" : "");
    document.getElementById("tpBack").addEventListener("click", function () { state.tpage = null; render(); });
    var tpc = document.getElementById("tpCalc");
    if (tpc) tpc.addEventListener("click", function () { state.calc_cbb = { away: tpc.getAttribute("data-a"), home: tpc.getAttribute("data-h"), neu: tpc.getAttribute("data-n") === "1" }; state.tpage = null; render(); var k = document.querySelector(".kpc-panel"); if (k) k.scrollIntoView({ behavior: "smooth", block: "start" }); });
    bindTeamLinks(el);
  }

  // ---------- shell ----------
  function updateMini() {
    var el = document.getElementById("miniIn"); if (!el) return;
    var wk = document.getElementById("wk").textContent.replace(/\s+/g, " ").trim();
    var parts = Array.prototype.map.call(document.querySelectorAll("#board > div"), function (d, i) {
      var k = d.querySelector(".k"), v = d.querySelector(".v"), sm = d.querySelector(".s");
      return k && v ? "<span>" + esc(k.textContent) + " <b>" + esc(v.textContent) + "</b>" + (i === 0 && sm && /u\b/.test(sm.textContent) ? " " + esc(sm.textContent.split("\u00b7")[0].trim()) : "") + "</span>" : "";
    });
    el.innerHTML = '<span class="t">' + esc(wk) + "</span>" + parts.join("");
  }
  // ---------- owner-only: visitors and conversions (Supabase admin_stats, which refuses anyone not in site_admins) ----------
  var STATS = { days: 30, v: null, busy: false, err: "" };
  function renderStats(el) {
    if (!AUTH.admin || !SB) { el.innerHTML = '<div class="empty"><h2>Owner only</h2><p>Log in with the owner account to see site stats.</p></div>'; return; }
    if (!STATS.v && !STATS.busy && !STATS.err) {
      STATS.busy = true;
      SB.rpc("admin_stats", { days: STATS.days }).then(function (r) { STATS.busy = false; if (r.error) STATS.err = r.error.message; else STATS.v = r.data; render(); }, function (e) { STATS.busy = false; STATS.err = String(e && e.message || e); render(); });
    }
    var v = STATS.v;
    var head = '<div class="panel"><h3>Site stats <small>· last ' + STATS.days + ' days</small></h3><div class="seg st-days">' + [7, 30, 90].map(function (d) { return '<button type="button" data-days="' + d + '"' + (d === STATS.days ? ' class="on"' : "") + ">" + d + " days</button>"; }).join("") +
      '</div><p class="note">Visitors who aren’t members. Counted without cookies or personal data; people with “Do Not Track” on aren’t counted, so real traffic is a little higher.</p>';
    if (STATS.err) { el.innerHTML = head + '<p class="note"><b>Couldn’t load the numbers:</b> ' + esc(STATS.err) + ". Has supabase_stats.sql been run?</p></div>"; bindStats(el); return; }
    if (!v) { el.innerHTML = head + '<p class="note">Loading…</p></div>'; bindStats(el); return; }
    function tile(k, val, sub, cls) { return '<div class="st-t"><i>' + k + '</i><b class="' + (cls || "") + '">' + val + "</b><small>" + (sub || "") + "</small></div>"; }
    function rate(a, b) { return b ? Math.round(100 * a / b) + "%" : "\u2014"; }
    var funnel = '<div class="st-tiles">' +
      tile("Visitors", v.visitors, (v.visits || 0) + " visits · " + (v.views || 0) + " page views") +
      tile("Clicked “Start free trial”", v.checkout, rate(v.checkout, v.visitors) + " of visitors") +
      tile("Accounts created", v.signups, (v.signup_open || 0) + " opened the sign-up form") +
      tile("Trials started", v.trials, rate(v.trials, v.checkout) + " of trial clicks") +
      tile("Trials \u2192 paying", v.converted, (v.canceled || 0) + " canceled", v.converted ? "up" : "") +
      tile("Paying now", v.paying_now, (v.trialing_now || 0) + " in a free trial · " + (v.free_members || 0) + " free members") + "</div>";
    var days = (v.by_day || []).slice(-31), mx = Math.max.apply(null, days.map(function (d) { return d.visitors; }).concat([1]));
    var chart = days.length ? '<div class="st-bars">' + days.map(function (d) { return '<div class="st-b" title="' + esc(d.day) + ": " + d.visitors + " visitors, " + d.views + " views, " + d.checkout + ' trial clicks"><i style="height:' + Math.max(3, Math.round(100 * d.visitors / mx)) + '%"></i>' + (d.checkout ? "<em></em>" : "") + "</div>"; }).join("") + '</div><p class="note">Visitors per day (orange dot = someone clicked the free-trial button that day).</p>' : "";
    function tbl(title, rows, cols) {
      return '<div class="panel"><h3>' + title + '</h3>' + (rows && rows.length ? '<div class="scroll" tabindex="0" role="region" aria-label="Table, scrolls sideways"><table class="st-tbl"><thead><tr>' + cols.map(function (c) { return "<th" + (c[2] ? ' class="ra"' : "") + ">" + c[0] + "</th>"; }).join("") + "</tr></thead><tbody>" +
        rows.map(function (r) { return "<tr>" + cols.map(function (c) { return "<td" + (c[2] ? ' class="ra tnum"' : "") + ">" + esc(r[c[1]] == null ? "" : r[c[1]]) + "</td>"; }).join("") + "</tr>"; }).join("") + "</tbody></table></div>" : '<p class="note">Nothing yet.</p>') + "</div>";
    }
    el.innerHTML = '<div class="cards">' + head + funnel + chart + "</div>" +
      '<div class="cards two-up">' + tbl("Where visitors came from", v.sources, [["Source", "src"], ["Visitors", "visitors", 1], ["Trial clicks", "checkout", 1]]) +
      tbl("Most viewed pages", v.pages, [["Page", "page"], ["Sport", "sport"], ["Views", "views", 1]]) + "</div>" +
      '<p class="note">Tip: links you post use <b>?utm_source=</b> so they show up here by name (the X posts already do; set your Instagram bio link to gaintheedge.io/?utm_source=instagram).</p></div>';
    bindStats(el);
  }
  function bindStats(el) {
    el.querySelectorAll("[data-days]").forEach(function (b) { b.addEventListener("click", function () { STATS.days = +b.getAttribute("data-days"); STATS.v = null; STATS.err = ""; render(); }); });
  }
  // ---------- Post splits (owner only, Dec 1 2026) ----------
  // The owner drops VSiN screenshots here. The page reads them in this browser (GTESplitsOCR + onnxruntime-web, model in
  // ocr/ on this site), matches each game to ESPN's schedule, shows every number for checking, and publishes through the
  // owner-only post_splits() in Supabase (supabase_splits.sql), which rebuilds the members-only data/splits.json the
  // Splits tab and game pages already read. Then it reads that file back so the owner sees exactly what's live.
  var PS = { msg: "", files: [], ver: 0, rd: null, rdP: null, live: null, liveErr: "", liveBusy: false, slate: {} };
  var ORT_CDN = "https://cdn.jsdelivr.net/npm/onnxruntime-web@1.20.1/dist/";
  var PS_SPORT = { nba: "NBA", cbb: "College basketball", cfb: "College football", nfl: "NFL" };
  var PS_BOOK = { DK: "DraftKings", CIRCA: "Circa" };
  function psBump() { PS.ver++; render(); }
  function psScript(src) {
    return new Promise(function (ok, no) {
      if (document.querySelector('script[data-src="' + src + '"]')) { ok(); return; }
      var s = document.createElement("script"); s.src = src; s.async = true; s.setAttribute("data-src", src);
      s.onload = function () { ok(); }; s.onerror = function () { s.remove(); no(new Error("Couldn’t load the reader from " + src.split("/")[2] + ". Check the connection and try again.")); };
      document.head.appendChild(s);
    });
  }
  function psReader() {
    if (PS.rd) return Promise.resolve(PS.rd);
    if (!PS.rdP) {
      PS.rdP = psScript(ORT_CDN + "ort.wasm.min.js").then(function () {
        var ort = window.ort; ort.env.wasm.wasmPaths = ORT_CDN; ort.env.wasm.numThreads = 1;
        return Promise.all([
          fetch("ocr/rec.onnx").then(function (r) { if (!r.ok) throw new Error("The reader’s model file (ocr/rec.onnx) isn’t on the site yet. Run the college notebook’s publish once (it uploads it)."); return r.arrayBuffer(); }),
          fetch("ocr/rec_chars.json").then(function (r) { if (!r.ok) throw new Error("ocr/rec_chars.json is missing. Run the college notebook’s publish once."); return r.json(); })
        ]);
      }).then(function (x) {
        return window.ort.InferenceSession.create(new Uint8Array(x[0]), { executionProviders: ["wasm"] }).then(function (s) { PS.rd = new window.GTESplitsOCR.Reader(window.ort, s, x[1]); return PS.rd; });
      });
      PS.rdP.catch(function () { PS.rdP = null; });
    }
    return PS.rdP;
  }
  function psPixels(file) {                     // drawn in strips: phones cap a single canvas's size
    return createImageBitmap(file).then(function (bm) {
      var W = bm.width, H = bm.height, out = new Uint8ClampedArray(W * H * 4), c = document.createElement("canvas");
      var step = Math.max(200, Math.min(H, Math.floor(4e6 / W))); c.width = W; c.height = step;
      var g = c.getContext("2d", { willReadFrequently: true });
      for (var y = 0; y < H; y += step) {
        var h = Math.min(step, H - y); g.fillStyle = "#fff"; g.fillRect(0, 0, W, step);
        g.drawImage(bm, 0, y, W, h, 0, 0, W, h); out.set(g.getImageData(0, 0, W, h).data, y * W * 4);
      }
      if (bm.close) bm.close();
      return { width: W, height: H, data: out };
    });
  }
  function psET(ms) {                           // "2026-12-01 13:05" in Eastern time
    var p = {}; new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
      .formatToParts(new Date(ms)).forEach(function (x) { p[x.type] = x.value; });
    return p.year + "-" + p.month + "-" + p.day + " " + p.hour + ":" + p.minute;
  }
  function psNice(et) { var d = new Date(et.replace(" ", "T") + ":00"); return isNaN(d) ? et : d.toLocaleString("en-US", { weekday: "short", hour: "numeric", minute: "2-digit" }) + " ET"; }
  // ---- the schedule, from ESPN (the site already reads ESPN in the browser), with the team names the site and models use
  var PS_ESPN = { nba: ["basketball/nba", [""]], cbb: ["basketball/mens-college-basketball", ["&groups=50&limit=400"]],
                  cfb: ["football/college-football", ["&groups=80&limit=400", "&groups=81&limit=400"]], nfl: ["football/nfl", [""]] };
  var PS_NFL = { WSH: "WAS", LAR: "LA" };       // ESPN -> nflverse codes (the NFL model's)
  function psSlate(sport, day) {
    var k = sport + day; if (PS.slate[k]) return PS.slate[k];
    var cfg = PS_ESPN[sport], d = day.replace(/-/g, "");
    var reqs = cfg[1].map(function (q) {
      return fetch("https://site.api.espn.com/apis/site/v2/sports/" + cfg[0] + "/scoreboard?dates=" + d + q, { cache: "no-store" })
        .then(function (r) { if (!r.ok) throw new Error("ESPN " + r.status); return r.json(); });
    });
    var siteNames = sport === "cbb" ? psCbbNames(day) : Promise.resolve({});
    PS.slate[k] = Promise.all([Promise.all(reqs), siteNames]).then(function (x) {
      var seen = {}, games = [], names = x[1];
      x[0].forEach(function (j) {
        (j.events || []).forEach(function (ev) {
          if (seen[ev.id]) return; seen[ev.id] = 1;
          var c = ((ev.competitions || [])[0] || {}).competitors || [], A = {}, H = {};
          c.forEach(function (t) { var tm = t.team || {}, o = { names: [tm.displayName, tm.location, tm.shortDisplayName, tm.abbreviation].filter(Boolean), mascot: tm.name, abbr: tm.abbreviation, loc: tm.location, short: tm.shortDisplayName || tm.location }; if (t.homeAway === "home") H = o; else A = o; });
          if (!A.names || !H.names) return;
          var sn = names[ev.id];
          var code = function (o, side) {
            if (sport === "nba") return o.abbr;
            if (sport === "nfl") return PS_NFL[o.abbr] || o.abbr;
            if (sn) return sn[side];
            return o.loc;
          };
          games.push({ id: ev.id, kickoff: ev.date, away: A, home: H, code: { away: code(A, "away"), home: code(H, "home") } });
        });
      });
      return games;
    });
    PS.slate[k].catch(function () { delete PS.slate[k]; });
    return PS.slate[k];
  }
  function psCbbNames(day) {                    // the CBB model's own names for that day's games, by ESPN event id
    return getJSON("data/cbb/index.json").then(function (ix) {
      var d = ((ix && ix.days) || []).filter(function (x) { return String(x.id).indexOf(day) === 0; })[0];
      return d ? getData("data/cbb/" + d.id + ".json") : null;
    }).then(function (j) {
      var o = {}; ((j && j.slate) || []).forEach(function (g) { if (g.id) o[String(g.id)] = { away: g.away, home: g.home }; }); return o;
    }).catch(function () { return {}; });
  }
  // ---- reading one screenshot
  function psAdd(files) {
    Array.prototype.forEach.call(files, function (f) {
      if (!/^image\//.test(f.type)) return;
      var it = { name: f.name || "Pasted screenshot", file: f, status: "queued", done: 0, total: 0, err: "", sections: [], taken: psET(Math.min(Date.now(), f.lastModified || Date.now())) };
      PS.files.push(it);
    });
    psBump(); psNext();
  }
  // Pasting: the "Paste screenshot" button reads the clipboard (the browser asks permission the first time), and Ctrl+V / Cmd+V
  // anywhere on this page works too. A pasted screenshot's time is the moment it's pasted.
  function psFromBlobs(blobs) {
    var n = 0, t = Date.now();
    var files = blobs.map(function (b) { n++; return new File([b], "Pasted screenshot " + n + "." + ((b.type.split("/")[1] || "png").replace("jpeg", "jpg")), { type: b.type, lastModified: t }); });
    if (files.length) { PS.msg = ""; psAdd(files); }
    return files.length;
  }
  function psPasteButton() {
    var kb = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent) ? "\u2318V" : "Ctrl+V";
    if (!navigator.clipboard || !navigator.clipboard.read) { PS.msg = "This browser can\u2019t read the clipboard from a button. Press " + kb + " on this page to paste instead."; psBump(); return; }
    navigator.clipboard.read().then(function (items) {
      var want = [];
      items.forEach(function (it) { var ty = (it.types || []).filter(function (x) { return /^image\//.test(x); })[0]; if (ty) want.push(it.getType(ty)); });
      return Promise.all(want);
    }).then(function (blobs) {
      if (!psFromBlobs(blobs)) { PS.msg = "There\u2019s no picture on the clipboard. Copy the screenshot first (on a phone: open it and tap Copy), then paste."; psBump(); }
    }, function () { PS.msg = "The browser didn\u2019t allow reading the clipboard. Press " + kb + " on this page to paste instead."; psBump(); });
  }
  document.addEventListener("paste", function (e) {
    if (state.view !== "postsplits" || !AUTH.admin) return;
    var items = (e.clipboardData && e.clipboardData.items) || [], blobs = [];
    for (var i = 0; i < items.length; i++) if (items[i].kind === "file" && /^image\//.test(items[i].type)) { var f = items[i].getAsFile(); if (f) blobs.push(f); }
    if (blobs.length) { e.preventDefault(); psFromBlobs(blobs); }
  });
  function psNext() {
    if (PS.files.some(function (x) { return x.status === "reading" || x.status === "loading"; })) return;
    var it = PS.files.filter(function (x) { return x.status === "queued"; })[0]; if (!it) return;
    it.status = "loading"; psBump();
    psReader().then(function (rd) {
      it.status = "reading"; psBump();
      return psPixels(it.file).then(function (img) {
        return window.GTESplitsOCR.readBoard(img, rd, { onProgress: function (d, n) { it.done = d; it.total = n; psProgress(it); } });
      });
    }).then(function (b) {
      it.book = b.book;
      if (!b.sections.length) throw new Error("No DraftKings or Circa splits table found. Use a full-page screenshot of VSiN’s Betting Splits page (NBA, college basketball, college football or NFL).");
      it.sections = b.sections.map(function (s) { return { sport: s.sport, label: s.label, date: s.date || psET(Date.now()).slice(0, 10), book: s.book || b.book, games: s.games, warn: s.warn, rows: null, state: "matching" }; });
      it.status = "done"; psBump();
      it.sections.forEach(function (s) { psMatch(s); });
    }).catch(function (e) { it.status = "error"; it.err = String(e && e.message || e); psBump(); })
      .then(function () { it.file = null; psNext(); });
  }
  function psProgress(it) {
    var el = document.querySelector('[data-psprog="' + PS.files.indexOf(it) + '"]');
    if (el) { el.value = it.done; el.max = it.total || 1; var t = el.nextElementSibling; if (t) t.textContent = it.done + " of " + it.total + " numbers"; }
  }
  function psMatch(s) {
    psSlate(s.sport, s.date).then(function (sched) {
      s.sched = sched;
      var M = window.GTESplitsOCR.matchGames(s.games, sched);
      s.rows = s.games.map(function (g, i) {
        var m = M[i], r = { g: g, m: m.game ? m : null, pick: m.game ? m.game.id + (m.flipped ? "|f" : "") : "", on: false };
        r.v = psVals(g, m.flipped);
        r.flags = g.issues.slice();
        if (!m.game) r.flags.unshift("no game on ESPN’s " + s.date + " schedule matched these names: pick it or leave it out");
        else if (!m.sure) r.flags.unshift("check the game: the names were hard to read");
        r.on = !!m.game && !r.flags.length;
        return r;
      });
      s.state = "ready"; psBump();
    }, function (e) { s.state = "error"; s.err = "Couldn’t load ESPN’s schedule (" + (e && e.message || e) + ")."; psBump(); });
  }
  var PS_F = ["sp_away_bets", "sp_home_bets", "sp_away_money", "sp_home_money", "tot_over_bets", "tot_under_bets", "tot_over_money", "tot_under_money", "sp_home_line", "total_line"];
  var PS_PAIR = { sp_away_bets: "sp_home_bets", sp_home_bets: "sp_away_bets", sp_away_money: "sp_home_money", sp_home_money: "sp_away_money",
                  tot_over_bets: "tot_under_bets", tot_under_bets: "tot_over_bets", tot_over_money: "tot_under_money", tot_under_money: "tot_over_money" };
  function psVals(g, flip) {                    // VSiN's top row is the away team; if ESPN has them the other way, swap
    var v = {}; PS_F.forEach(function (k) { v[k] = g[k]; });
    if (flip) {
      ["bets", "money"].forEach(function (w) { var a = v["sp_away_" + w]; v["sp_away_" + w] = v["sp_home_" + w]; v["sp_home_" + w] = a; });
      if (v.sp_home_line != null) v.sp_home_line = -v.sp_home_line || 0;
    }
    return v;
  }
  function psGame(s, r) { if (!r.pick || !s.sched) return null; var id = r.pick.split("|")[0]; return s.sched.filter(function (g) { return g.id === id; })[0] || null; }
  function psRowOK(s, r) { return !!psGame(s, r) && ["sp_away_bets", "sp_away_money", "tot_over_bets", "tot_over_money"].every(function (k) { return r.v[k] != null && r.v[PS_PAIR[k]] != null; }); }
  // ---- publishing
  function psPublish(fi, si) {
    var s = PS.files[fi].sections[si], it = PS.files[fi];
    var rows = s.rows.filter(function (r) { return r.on && psRowOK(s, r); }).map(function (r) {
      var g = psGame(s, r), o = { away: g.code.away, home: g.code.home }; PS_F.forEach(function (k) { o[k] = r.v[k] == null ? null : +r.v[k]; }); return o;
    });
    if (!rows.length || s.busy) return;
    s.busy = true; s.pubErr = ""; psBump();
    SB.rpc("post_splits", { p_sport: s.sport, p_book: s.book, p_day: s.date, p_taken_et: it.taken.replace(" ", "T") + ":00", p_rows: rows }).then(function (r) {
      s.busy = false;
      if (r.error) { s.pubErr = r.error.message; psBump(); return; }
      s.posted = { n: rows.length, keys: rows.map(function (x) { return x.away + " @ " + x.home; }), at: Date.now() };
      state.splitsReq = 0; state.splitsAll = null;           // the Splits tab re-reads the new file
      psLive(s);
    }, function (e) { s.busy = false; s.pubErr = String(e && e.message || e); psBump(); });
  }
  function psLive(sec) {                       // read data/splits.json back from Supabase: what members get right now
    PS.liveBusy = true; psBump();
    SB.rpc("admin_splits").then(function (r) {
      PS.liveBusy = false;
      if (r.error) { PS.liveErr = r.error.message; psBump(); return; }
      PS.live = r.data || {}; PS.liveErr = "";
      if (sec && sec.posted) {
        var part = ((PS.live.body || {})[sec.sport]) || {};
        sec.posted.missing = sec.posted.keys.filter(function (k) { var g = part[k]; return !(g && g.books && g.books[sec.book]); });
      }
      psBump();
    }, function (e) { PS.liveBusy = false; PS.liveErr = String(e && e.message || e); psBump(); });
  }
  // ---- the page
  function psNum(fi, si, ri, k, v, w) {
    return '<input class="ps-in' + (w ? " w" : "") + '" inputmode="decimal" aria-label="' + k.replace(/_/g, " ") + '" data-ps="' + fi + "," + si + "," + ri + "," + k + '" value="' + (v == null ? "" : esc(String(v))) + '">';
  }
  function psSection(fi, si) {
    var it = PS.files[fi], s = it.sections[si], head = '<h3>' + esc(PS_SPORT[s.sport] || s.sport) + " · " + esc(PS_BOOK[s.book] || s.book) + " <small>· " + esc(s.label || "") + "</small></h3>";
    if (s.state === "matching") return '<div class="panel">' + head + '<p class="note">Matching games to ESPN’s schedule…</p></div>';
    if (s.state === "error") return '<div class="panel">' + head + '<p class="note"><b>' + esc(s.err) + "</b></p></div>";
    var nOn = s.rows.filter(function (r) { return r.on && psRowOK(s, r); }).length, nFlag = s.rows.filter(function (r) { return r.flags.length; }).length;
    var opts = function (r) {
      var cur = r.pick, list = (r.m && r.m.options ? r.m.options : []).concat(s.sched).filter(function (g, i, a) { return a.indexOf(g) === i; });
      return '<select class="ps-sel" data-pspick="' + fi + "," + si + "," + s.rows.indexOf(r) + '" aria-label="Which game"><option value="">Not on the schedule (leave out)</option>' + list.map(function (g) {
        return '<option value="' + esc(g.id) + '"' + (cur.split("|")[0] === g.id ? " selected" : "") + ">" + esc(g.away.short + " @ " + g.home.short) + "</option>";
      }).join("") + "</select>";
    };
    var body = s.rows.map(function (r, ri) {
      var g = psGame(s, r), ok = psRowOK(s, r), v = r.v;
      return '<tr class="' + (r.flags.length ? "ps-flag" : "") + (r.on && ok ? "" : " ps-off") + '">' +
        '<td><input type="checkbox" data-pson="' + fi + "," + si + "," + ri + '"' + (r.on && ok ? " checked" : "") + (ok ? "" : " disabled") + ' aria-label="Publish this game"></td>' +
        '<td class="ps-game">' + opts(r) + '<small>Read: ' + esc(r.g.away) + " / " + esc(r.g.home) + "</small>" + (r.flags.length ? '<em>⚠ ' + esc(r.flags.join("; ")) + "</em>" : "") + "</td>" +
        "<td>" + psNum(fi, si, ri, "sp_home_line", v.sp_home_line, 1) + "</td><td>" + psNum(fi, si, ri, "total_line", v.total_line, 1) + "</td>" +
        "<td>" + psNum(fi, si, ri, "sp_away_bets", v.sp_away_bets) + psNum(fi, si, ri, "sp_home_bets", v.sp_home_bets) + "</td>" +
        "<td>" + psNum(fi, si, ri, "sp_away_money", v.sp_away_money) + psNum(fi, si, ri, "sp_home_money", v.sp_home_money) + "</td>" +
        "<td>" + psNum(fi, si, ri, "tot_over_bets", v.tot_over_bets) + psNum(fi, si, ri, "tot_under_bets", v.tot_under_bets) + "</td>" +
        "<td>" + psNum(fi, si, ri, "tot_over_money", v.tot_over_money) + psNum(fi, si, ri, "tot_under_money", v.tot_under_money) + "</td></tr>";
    }).join("");
    var res = "";
    if (s.pubErr) res = '<p class="ps-res bad"><b>Not published:</b> ' + esc(s.pubErr) + (/not allowed|function .* does not exist|post_splits/.test(s.pubErr) ? " (has supabase_splits.sql been run in Supabase, and is this the owner account?)" : "") + "</p>";
    else if (s.posted && s.posted.missing) res = s.posted.missing.length
      ? '<p class="ps-res bad"><b>Published, but ' + s.posted.missing.length + " game" + (s.posted.missing.length > 1 ? "s aren’t" : " isn’t") + " in the live file:</b> " + esc(s.posted.missing.join(", ")) + "</p>"
      : '<p class="ps-res good"><b>✓ Live for members:</b> all ' + s.posted.n + " games, checked in the site’s splits file just now.</p>";
    else if (s.posted) res = '<p class="ps-res">Published ' + s.posted.n + " games. Checking the live file…</p>";
    return '<div class="panel ps-sec">' + head +
      '<p class="note">Slate date <b>' + esc(s.date) + "</b> · screenshot taken <b>" + esc(psNice(it.taken)) + "</b> · " + s.rows.length + " games read" +
      (nFlag ? " · <b>" + nFlag + " flagged</b>: they’re highlighted and left unticked; check the numbers against the screenshot, fix any, then tick them." : " · nothing flagged.") +
      (s.warn ? " <b>" + esc(s.warn) + "</b>" : "") + "</p>" +
      '<div class="scroll" tabindex="0" role="region" aria-label="Splits read from the screenshot, scrolls sideways"><table class="st-tbl ps-tbl"><thead><tr><th></th><th>Game (away @ home)</th><th>Home spread</th><th>Total</th><th>Spread tickets<br><small>away / home</small></th><th>Spread money<br><small>away / home</small></th><th>Total tickets<br><small>over / under</small></th><th>Total money<br><small>over / under</small></th></tr></thead><tbody>' + body + "</tbody></table></div>" +
      '<div class="ps-act"><button type="button" class="btn" data-pspub="' + fi + "," + si + '"' + (nOn && !s.busy ? "" : " disabled") + ">" + (s.busy ? "Publishing…" : "Publish " + nOn + " " + esc(PS_SPORT[s.sport] || s.sport) + " game" + (nOn === 1 ? "" : "s") + " (" + esc(PS_BOOK[s.book] || s.book) + ")") + "</button>" + res + "</div></div>";
  }
  function psLiveHtml() {
    var L = PS.live, b = L && L.body;
    if (PS.liveErr) return '<p class="note"><b>Couldn’t read what’s live:</b> ' + esc(PS.liveErr) + (/admin_splits|does not exist/.test(PS.liveErr) ? " Run supabase_splits.sql in Supabase (SQL Editor) once." : "") + "</p>";
    if (!L) return '<p class="note">' + (PS.liveBusy ? "Checking…" : "") + "</p>";
    if (!b) return '<p class="note">No splits file on the site yet.</p>';
    return '<div class="st-tiles">' + ["nba", "cbb", "cfb", "nfl"].map(function (sp) {
      var part = b[sp] || {}, keys = Object.keys(part), last = "";
      keys.forEach(function (k) { var t = part[k] && part[k].taken; if (t) last = t; });
      return '<div class="st-t"><i>' + esc(PS_SPORT[sp]) + "</i><b>" + keys.length + "</b><small>" + (keys.length ? "games live" + (last ? " · latest " + esc(last) : "") : "none live") + "</small></div>";
    }).join("") + '</div><p class="note">File last updated ' + esc(L.updated_at ? new Date(L.updated_at).toLocaleString("en-US", { weekday: "short", hour: "numeric", minute: "2-digit" }) : "?") + ".</p>";
  }
  function renderPostSplits(el) {
    if (!AUTH.admin || !SB) { el.innerHTML = '<div class="empty"><h2>Owner only</h2><p>Log in with the owner account to post splits.</p></div>'; return; }
    if (el.__psVer === PS.ver && el.querySelector(".ps-root")) return;   // keep what's being typed when the page re-renders
    if (!PS.live && !PS.liveBusy && !PS.liveErr) psLive();
    var files = PS.files.map(function (it, fi) {
      var head = '<b>' + esc(it.name) + "</b>" + (it.book ? " · " + esc(PS_BOOK[it.book]) : "");
      if (it.status === "queued") return '<div class="panel"><p class="note">' + head + " · waiting…</p></div>";
      if (it.status === "loading") return '<div class="panel"><p class="note">' + head + " · loading the reader (about 20 MB the first time, then it’s saved in this browser)…</p></div>";
      if (it.status === "reading") return '<div class="panel"><p class="note">' + head + ' · reading… <progress data-psprog="' + fi + '" value="' + it.done + '" max="' + (it.total || 1) + '"></progress> <span>' + it.done + " of " + (it.total || "?") + " numbers</span></p><p class=\"note\">About a minute or two for a full page. Keep this tab open.</p></div>";
      if (it.status === "error") return '<div class="panel"><p class="note">' + head + " · <b>" + esc(it.err) + "</b></p></div>";
      return it.sections.map(function (s, si) { return psSection(fi, si); }).join("");
    }).join("");
    el.innerHTML = '<div class="ps-root"><div class="cards"><div class="panel"><h3>Post betting splits</h3>' +
      '<p class="note">Add full-page screenshots of VSiN’s Betting Splits (DraftKings or Circa). They’re read here in your browser, matched to ESPN’s schedule, and shown below for checking. Nothing goes on the site until you press Publish.</p>' +
      '<div class="ps-add"><button type="button" class="btn" id="psPaste">Paste screenshot</button>' +
      '<label class="ps-drop" tabindex="0"><input type="file" accept="image/*" multiple hidden id="psFile"><b>Choose screenshots</b><span>or drop them here \u00b7 or press ' + (/Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent) ? "\u2318V" : "Ctrl+V") + " anywhere on this page to paste</span></label></div>" +
      (PS.msg ? '<p class="note ps-msg">' + esc(PS.msg) + "</p>" : "") +
      '<h3 class="ps-h">Live on the site now <button type="button" class="linkish" id="psRe">Check again</button></h3>' + psLiveHtml() + "</div></div>" +
      '<div class="cards">' + files + "</div></div>";
    el.__psVer = PS.ver;
    bindPostSplits(el);
  }
  function bindPostSplits(el) {
    var inp = el.querySelector("#psFile"), drop = el.querySelector(".ps-drop");
    if (inp) inp.addEventListener("change", function () { psAdd(inp.files); inp.value = ""; });
    if (drop) {
      drop.addEventListener("keydown", function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); inp.click(); } });
      drop.addEventListener("dragover", function (e) { e.preventDefault(); drop.classList.add("on"); });
      drop.addEventListener("dragleave", function () { drop.classList.remove("on"); });
      drop.addEventListener("drop", function (e) { e.preventDefault(); drop.classList.remove("on"); psAdd(e.dataTransfer.files); });
    }
    var re = el.querySelector("#psRe"); if (re) re.addEventListener("click", function () { psLive(); });
    var pb = el.querySelector("#psPaste"); if (pb) pb.addEventListener("click", psPasteButton);
    el.querySelectorAll("[data-ps]").forEach(function (x) {
      x.addEventListener("change", function () {
        var p = x.getAttribute("data-ps").split(","), s = PS.files[+p[0]].sections[+p[1]], r = s.rows[+p[2]], k = p[3];
        var t = x.value.trim(), v = t === "" ? null : +t.replace(/[^0-9.+-]/g, "");
        if (v != null && isNaN(v)) v = null;
        if (PS_PAIR[k]) { if (v != null) v = Math.max(0, Math.min(100, Math.round(v))); r.v[k] = v; r.v[PS_PAIR[k]] = v == null ? null : 100 - v; }
        else r.v[k] = v;
        r.edited = true; psBump();
      });
    });
    el.querySelectorAll("[data-pson]").forEach(function (x) {
      x.addEventListener("change", function () { var p = x.getAttribute("data-pson").split(","); PS.files[+p[0]].sections[+p[1]].rows[+p[2]].on = x.checked; psBump(); });
    });
    el.querySelectorAll("[data-pspick]").forEach(function (x) {
      x.addEventListener("change", function () {
        var p = x.getAttribute("data-pspick").split(","), s = PS.files[+p[0]].sections[+p[1]], r = s.rows[+p[2]];
        var g = s.sched.filter(function (y) { return y.id === x.value; })[0];
        if (!g) { r.pick = ""; r.on = false; psBump(); return; }
        var sc = function (a, h) { return window.GTESplitsOCR.teamScore(r.g.away, a) + window.GTESplitsOCR.teamScore(r.g.home, h); };
        var flip = sc(g.home, g.away) > sc(g.away, g.home) + 0.05;
        if (!r.edited) r.v = psVals(r.g, flip);
        r.pick = g.id + (flip ? "|f" : ""); r.on = true; psBump();
      });
    });
    el.querySelectorAll("[data-pspub]").forEach(function (x) {
      x.addEventListener("click", function () { var p = x.getAttribute("data-pspub").split(","); psPublish(+p[0], +p[1]); });
    });
  }
  // ---- new look: four places to go (Picks, Games, Record, More); every other section sits under More ----
  var T3MAIN = [["week", "Picks", '<path d="M4 7h16M4 12h16M4 17h10"/>'], ["games", "Games", '<rect x="3.5" y="4.5" width="17" height="15" rx="3"/><path d="M12 4.5v15M3.5 12h17"/>'],
                ["record", "Record", '<path d="M5 19V10M11 19V5M17 19v-6M3 19h18"/>'], ["more", "More", '<circle cx="6" cy="12" r="1.6" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.6" fill="currentColor" stroke="none"/><circle cx="18" cy="12" r="1.6" fill="currentColor" stroke="none"/>']];
  function t3Init() {
    var gp = document.getElementById("gearPop");
    if (gp && !gp.querySelector("[data-look]")) gp.insertAdjacentHTML("afterbegin", '<span class="lbl">Look</span><div class="seg" role="group" aria-label="Look"><button type="button" data-look="classic" aria-pressed="' + !LOOK3 + '">Classic</button><button type="button" data-look="new" aria-pressed="' + LOOK3 + '">New</button></div>');
    if (gp) gp.addEventListener("click", function (e) { var b = e.target.closest && e.target.closest("[data-look]"); if (b) setLook(b.getAttribute("data-look")); });
    if (!LOOK3) {
      var nv0 = document.querySelector("nav.tabs");
      if (false && nv0 && storeGet("gte.lookTry") !== "x") {      // Dec 22 2026: new look is the default; no nudge needed
        nv0.insertAdjacentHTML("afterend", '<div class="trylook"><button type="button" data-look="new">See the new look ›</button><button type="button" class="x" aria-label="Hide">×</button></div>');
        var tl = document.querySelector(".trylook");
        tl.addEventListener("click", function (e) { if (e.target.closest(".x")) { storeSet("gte.lookTry", "x"); tl.remove(); return; } if (e.target.closest("[data-look]")) setLook("new"); });
      }
      return;
    }
    var nav = document.createElement("nav"); nav.className = "t3-tab"; nav.setAttribute("aria-label", "Main");
    nav.innerHTML = T3MAIN.map(function (t) { return '<button type="button" data-t3go="' + t[0] + '"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + t[2] + "</svg><span>" + t[1] + "</span></button>"; }).join("");
    var mn = document.querySelector("main"); document.body.insertBefore(nav, mn || null);   // not in the header: its blur would trap a fixed bar
    var sheet = document.createElement("div"); sheet.className = "t3-sheet"; sheet.hidden = true; document.body.appendChild(sheet);
    function go(v) { var t = document.getElementById("tab-" + v) || document.querySelector('[role=tab][data-view="' + v + '"]'); if (t) t.click(); }
    nav.addEventListener("click", function (e) {
      var b = e.target.closest("[data-t3go]"); if (!b) return; var v = b.getAttribute("data-t3go");
      if (v !== "more") { sheet.hidden = true; if (isNBA()) v = v === "week" ? "picks" : v === "games" ? "week" : v; go(v); return; }
      var tabs = [].slice.call(document.querySelectorAll("nav.tabs [role=tab]")).filter(function (t) { return !t.hidden && ["week", "games", "record", "picks"].indexOf(t.getAttribute("data-view")) < 0; });
      sheet.innerHTML = '<div class="t3-sh"><h3>More</h3>' + tabs.map(function (t) { return '<button type="button" data-t3tab="' + esc(t.getAttribute("data-view")) + '">' + esc(t.textContent.replace(/\d+$/, "").trim()) + "<span>›</span></button>"; }).join("") +
        '<button type="button" data-look="classic" class="cl">Switch to the classic look<span>›</span></button></div>';
      sheet.hidden = !sheet.hidden;
    });
    sheet.addEventListener("click", function (e) {
      var b = e.target.closest("[data-t3tab]"); if (b) { sheet.hidden = true; go(b.getAttribute("data-t3tab")); return; }
      if (e.target.closest("[data-look]")) { setLook("classic"); return; }
      if (e.target === sheet) sheet.hidden = true;
    });
  }
  function t3Sync() {
    if (!LOOK3) return;
    document.querySelectorAll("table.t3-log").forEach(function (t) {     // long bet logs: first 30, then a button for the rest
      var n = t.tBodies[0] ? t.tBodies[0].rows.length : 0, w = t.closest(".scroll") || t;
      if (n <= 30 || t.classList.contains("t3-cut") || t.classList.contains("t3-all")) return;
      t.classList.add("t3-cut");
      var b = document.createElement("button"); b.type = "button"; b.className = "btn ghost t3-showall"; b.textContent = "Show all " + n + " bets";
      b.addEventListener("click", function () { t.classList.remove("t3-cut"); t.classList.add("t3-all"); b.remove(); });
      w.insertAdjacentElement("afterend", b);
    });
    var v = state.home ? "home" : state.view; if (isNBA() && !state.home) v = v === "week" ? "games" : v === "picks" ? "week" : v;
    var cur = v === "week" || v === "picks" ? "week" : v === "games" || v === "matchup" ? "games" : v === "record" ? "record" : "more";
    document.querySelectorAll(".t3-tab [data-t3go]").forEach(function (b) { b.setAttribute("aria-current", String(b.getAttribute("data-t3go") === cur)); });
  }
  function render() {
    document.body.classList.remove("on-game");
    renderMain();
    t3Sync();
    trkView();
    var el = document.getElementById("view");
    if (!state.home && (state.view === "week" || state.view === "picks") && state.data && state.data.unlocked && !isMember() && !el.querySelector(".pastb")) {
      el.insertAdjacentHTML("afterbegin", pastBanner()); bindLock(el.querySelector(".pastb"));
    }
  }
  function renderMain() {
    document.body.classList.toggle("wide", true);
    if (state.home) renderHome();
    renderHero(); updateMini();
    var el = document.getElementById("view");
    document.querySelectorAll("[role=tab]").forEach(function (t) { t.setAttribute("aria-selected", String(t.getAttribute("data-view") === state.view)); });
    el.setAttribute("aria-labelledby", "tab-" + state.view);
    if (state.view === "mybets") { renderMyBets(el); return; }
    if (state.view === "stats") { renderStats(el); return; }
    if (state.view === "postsplits") { renderPostSplits(el); return; }
    if (state.view === "bank") { renderBank(el); return; }
    if (state.view === "splits") { renderSplitsPage(el); return; }
    if (!state.data && state.load === "loading") {
      var sk = '<div class="sk"><i style="width:40%"></i><i style="width:85%;height:28px"></i><i style="width:85%;height:28px"></i><i style="height:70px"></i><i style="width:70%"></i></div>';
      el.innerHTML = '<div class="grid">' + sk + sk + sk + "</div>"; return;
    }
    if (!state.data) {
      var msg = isCBB() ? ({ loading: ["Loading today’s card", "Pulling today’s college lines."], nodata: ["The card didn’t load", "Refresh in a minute."], empty: ["No college basketball card posted yet", "It posts when the daily college basketball notebook runs."] }[state.load] || ["Loading", ""])
        : isNBA() ? ({ loading: ["Loading the board", "Pulling today’s NBA lines."], nodata: ["The board didn’t load", "Refresh in a minute."], empty: ["No NBA board posted yet", "It posts when the daily NBA notebook runs."] }[state.load] || ["Loading the board", ""])
        : ({ loading: ["Loading the card", "Pulling this week’s picks."], nodata: ["Picks didn’t load", "Refresh in a minute. If it keeps happening, this week’s card may still be posting."], empty: ["No " + (state.sport === "nfl" ? "NFL " : "") + "picks posted yet", "Check back once this week’s card is posted."] }[state.load] || ["Loading the card", ""]);
      el.innerHTML = '<div class="empty"><h2>' + msg[0] + "</h2><p>" + msg[1] + "</p></div>"; return;
    }
    if (isCBB() && !cbbNew()) { if (state.view === "teams") renderCbbTeams(el); else if (state.view === "record") renderCbbRecord(el); else renderCbbBoard(el); return; }
    if (isNBA()) { var cp = document.getElementById("cntPicks"); if (cp) cp.textContent = state.data.members_only ? ((state.data.teaser || {}).bets || "") : ((state.data.bets ? state.data.bets.length : nbaPickList(state.data).length) || ""); }
    if (isNBA()) { if (state.view === "teams") renderRankings(el); else if (state.view === "record") renderNbaTracking(el); else if (state.view === "news") renderNbaNews(el); else if (state.view === "ahead") renderNbaAhead(el); else if (state.view === "picks") (state.data.bets ? renderWeek(el) : renderNbaPicks(el)); else if (state.view === "ratings" && state.data.setups) renderRatings(el); else renderNbaBoard(el); return; }
    if (state.view === "matchup") renderMatchup(el); else if (state.view === "games") renderSlate(el); else if (state.view === "record") renderRecord(el); else if (state.view === "ratings") (isCBB() ? renderCbbStars(el) : renderRatings(el)); else if (state.view === "teams") renderTeams(el); else renderWeek(el);
  }
  document.querySelectorAll("[role=tab]").forEach(function (t) { t.addEventListener("click", function () { if (t.getAttribute("data-view") === "home") { showHome(true); window.scrollTo(0, 0); return; } state.tpage = null; if (state.game) { state.game = null; try { history.replaceState(null, "", "#nba"); } catch (e) {} } state.view = t.getAttribute("data-view"); storeSet("gte.view", state.view); render(); }); });
  var sv = storeGet("gte.view"); if (sv === "record" || sv === "ratings" || sv === "teams" || sv === "mybets" || sv === "bank" || sv === "games" || sv === "news" || sv === "ahead" || sv === "picks" || sv === "splits") state.view = sv;
  if (/^#(week|picks|games|news|ahead|teams|record|ratings|mybets|bank|splits)$/.test(location.hash)) state.view = location.hash.slice(1);
  // college defaults to proven ratings; the NFL sheet already sets honest stars, so it defaults to the stars as posted
  var modePick = document.getElementById("modePick");
  function loadMode() { state.mode = "sheet"; modePick.value = "sheet"; }      // the site always shows the stars and stakes on the sheet
  modePick.addEventListener("change", function () { state.mode = modePick.value; storeSet("gte.mode." + state.sport, state.mode); render(); });
  var unitInput = document.getElementById("unitInput"), su = parseFloat(storeGet("gte.unit")); if (su > 0) state.unit = su;
  unitInput.value = state.unit || 125;
  unitInput.addEventListener("change", function () { var v = parseFloat(unitInput.value); if (v > 0) { state.unit = v; storeSet("gte.unit", String(v)); } else unitInput.value = unitDollars(); render(); });
  setInterval(function () { if (state.data && !document.hidden && !document.querySelector("details[open]")) render(); }, 60000);
  (function () { var nv = document.querySelector("nav.tabs"); if (!nv) return;          // fade the phone menu's edge while more tabs sit off screen
    function f() { nv.classList.toggle("more", nv.scrollWidth - nv.clientWidth - nv.scrollLeft > 6); }
    nv.addEventListener("scroll", f, { passive: true }); window.addEventListener("resize", f); setTimeout(f, 300); setInterval(f, 2000); })();
  document.getElementById("view").addEventListener("click", function (e) {
    var t3v = e.target.closest && e.target.closest("[data-t3v]");
    if (t3v) { state.t3compact = t3v.getAttribute("data-t3v") === "1"; storeSet("gte.t3compact", state.t3compact ? "1" : "0"); state.t3show = {}; render(); return; }
    var t3o = e.target.closest && e.target.closest("[data-open]");
    if (t3o) { state.t3show = state.t3show || {}; state.t3show[t3o.getAttribute("data-open")] = true; render(); return; }
    var fb = e.target.closest && e.target.closest("[data-free]");
    if (fb) { e.preventDefault(); e.stopPropagation(); if (!fb.disabled) freeStudio(fb.getAttribute("data-free")); return; }
    var tb = e.target.closest && e.target.closest("[data-track]");
    if (tb) { e.preventDefault(); e.stopPropagation(); var sp = trackSpec(tb.getAttribute("data-track")); if (sp) openTrack(sp); return; }
    var b = e.target.closest && e.target.closest("[data-share],[data-share-nba]"); if (!b || !state.data) return;
    trk("share", state.view);
    e.preventDefault(); e.stopPropagation();
    if (b.hasAttribute("data-share")) {
      var id = b.getAttribute("data-share"), x = (state.data.bets || []).filter(function (y) { return String(y.id) === id; })[0];
      if (x) openShare(betSpec(x), "gaintheedge-" + String(x.pick || "pick").toLowerCase().replace(/[^a-z0-9]+/g, "-") + ".png");
    } else {
      var gid = b.getAttribute("data-share-nba"), g = (state.data.games || []).filter(function (y) { return String(y.id) === gid; })[0];
      if (g) openShare(nbaSpec(g), "gaintheedge-" + g.away_abbr.toLowerCase() + "-" + g.home_abbr.toLowerCase() + ".png");
    }
  });
  // the slim scoreboard pinned under the top bar once the big one scrolls away
  (function () {
    var mb = document.getElementById("minibar"), hero = document.querySelector(".hero");
    if (!mb || !hero || !("IntersectionObserver" in window)) return;
    new IntersectionObserver(function (es) { var off = !es[0].isIntersecting; mb.classList.toggle("on", off); mb.setAttribute("aria-hidden", String(!off)); }, { rootMargin: "-60px 0px 0px 0px" }).observe(hero);
  })();

  // ---------- college basketball: a daily board (data/cbb/<date>.json) ----------
  function isCBB() { return state.sport === "cbb"; }
  function cbbScore(id) { return state.scores && state.scores.games && state.scores.games[String(id)]; }
  function cbbTip(iso) { var d = new Date(iso); return isNaN(d) ? "" : d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }); }
  function cbbLine(home, sp) {         // sp: home team's line, + = home favored
    if (sp == null) return "—";
    return Math.abs(sp) < .05 ? "Pick’em" : esc(home) + " " + (sp > 0 ? MIN : "+") + Math.abs(sp).toFixed(1).replace(/\.0$/, "");
  }
  function cbbGrade(p) {               // live / final result of a pick from ESPN's scoreboard
    if (p.result) return { r: p.result, live: false };
    var s = cbbScore(p.game_id); if (!s || s.status === "pre") return { r: null, live: false };
    var v = p.kind === "total" ? p.side * (s.home + s.away - p.line) : p.side * (s.home - s.away - p.line);
    if (s.status !== "final") return { r: v > 0 ? "up" : v < 0 ? "down" : "even", live: true, s: s };
    return { r: v > 0 ? "W" : v < 0 ? "L" : "P", live: false, s: s };
  }
  function cbbStatus(p) {
    var g = cbbGrade(p), s = g.s || cbbScore(p.game_id);
    var sc = s && s.status !== "pre" ? '<small class="tnum">' + esc(p.away_abbr || "") + " " + s.away + " – " + s.home + " " + esc(p.home_abbr || "") + (s.status === "live" ? (s.period > 2 ? " · OT" : s.period ? " · H" + s.period : "") : " · Final") + "</small>" : "";
    var pill = g.r === "W" || g.r === "L" || g.r === "P" ? '<span class="pill ' + g.r + '">' + (g.r === "W" ? "Won" : g.r === "L" ? "Lost" : "Push") + "</span>"
      : g.live ? '<span class="pill">' + (g.r === "up" ? "Covering" : g.r === "down" ? "Trailing" : "Even") + "</span>" : '<span class="pill">' + esc(cbbTip(p.tip)) + "</span>";
    return pill + sc;
  }
  function cbbHero() {
    var d = state.data, board = document.getElementById("board"), sub = document.getElementById("sub"), tick = document.getElementById("ticker");
    document.getElementById("eyebrow").textContent = (d ? d.season + " · " : "") + "College basketball";
    if (!d) { board.innerHTML = ""; sub.textContent = ""; tick.innerHTML = ""; document.getElementById("wk").innerHTML = "NCAAB <span>&mdash;</span>"; document.getElementById("cnt").textContent = ""; return; }
    var dt = new Date(d.date + "T12:00:00Z"), tz = d.members_only && d.teaser ? d.teaser : null;
    document.getElementById("wk").innerHTML = esc(dt.toLocaleDateString("en-US", { month: "short", timeZone: "UTC" })) + " <span>" + dt.getUTCDate() + "</span>";
    var bets = (d.picks || []).filter(function (p) { return !p.paper; }), nb = tz ? tz.bets || 0 : bets.length, units = tz ? tz.units || 0 : bets.reduce(function (a, p) { return a + (p.stake || 0); }, 0);
    var tw = { w: 0, l: 0, p: 0, u: 0 }, live = 0;
    bets.forEach(function (p) { var g = cbbGrade(p); if (g.live) live++; if (g.r === "W") { tw.w++; tw.u += p.stake * (p.pay || .909); } else if (g.r === "L") { tw.l++; tw.u -= p.stake; } else if (g.r === "P") tw.p++; });
    var R = (d.record && d.record.all) || { w: 0, l: 0, p: 0, units: 0, risked: 0 }, up = d.updated ? new Date(d.updated) : null;
    document.getElementById("cnt").textContent = nb;
    sub.innerHTML = "<span>" + nb + " pick" + (nb === 1 ? "" : "s") + " today" + (tz ? " · members only" : "") + " · " + (tz ? tz.games : (d.games || []).length) + " games rated</span>" +
      '<span class="pulse' + (live ? "" : " idle") + '">' + (state.scoreErr ? "Live scores unavailable right now — retrying" : up ? "Updated " + esc(up.toLocaleString("en-US", { weekday: "short", hour: "numeric", minute: "2-digit" })) : "") + "</span>";
    var roi = R.risked ? R.units / R.risked : 0;
    board.innerHTML =
      '<div><div class="k">Today</div><div class="v">' + (tz || !(tw.w + tw.l + tw.p) ? nb : rec(tw.w, tw.l, tw.p)) + '</div><div class="s">' + (tz || !(tw.w + tw.l + tw.p) ? u(units) + "u on the card" : signed(tw.u) + "u") + "</div></div>" +
      '<div><div class="k">Season</div><div class="v">' + rec(R.w || 0, R.l || 0, R.p || 0) + '</div><div class="s ' + (R.units > 0 ? "h-up" : R.units < 0 ? "h-down" : "") + '">' + signed(R.units || 0) + "u · ROI " + signed(roi * 100, 1) + "%</div></div>" +
      '<div><div class="k">Beat the close</div><div class="v">' + (R.clv_n ? Math.round(100 * R.clv_beat / R.clv_n) + "%" : "—") + '</div><div class="s">' + (R.clv_n ? "of " + R.clv_n + " picks" : "tracking starts today") + "</div></div>";
    var items = (d.games || []).map(function (g) { return { g: g, s: cbbScore(g.id) }; }).filter(function (x) { return x.s && x.s.status !== "pre"; }).slice(0, 30);
    tick.innerHTML = items.map(function (it) {
      var a = +it.s.away, h = +it.s.home, f = it.s.status === "final";
      return '<div class="tk"><span class="t' + (f && a < h ? " lose" : "") + '">' + esc(it.g.away_abbr) + '</span><span class="sc' + (f && a < h ? " lose" : "") + '">' + a + "</span>" +
        '<span class="t' + (f && h < a ? " lose" : "") + '">' + esc(it.g.home_abbr) + '</span><span class="sc' + (f && h < a ? " lose" : "") + '">' + h + "</span>" +
        '<span class="fin">' + (f ? "Final" : it.s.period > 2 ? "OT" : it.s.period ? "H" + it.s.period : "Live") + "</span></div>";
    }).join("");
  }
  function cbbPickCards(list) {
    return '<div class="cbbp-grid">' + list.map(function (p) {
      return '<div class="cbbp"><div class="cbbp-h">' + (p.paper ? '<span class="pill">Paper</span> ' : '<b class="st">' + "★".repeat(p.stars || 0) + "</b> ") + "<span>" + esc(p.setup) + "</span>" +
        '<span class="cbbp-st">' + cbbStatus(p) + "</span></div>" +
        '<div class="cbbp-g"><span class="tcell1">' + badge(p.away, null, "sm") + esc(p.away) + '</span><span class="vs">' + (p.neutral ? "vs" : "@") + '</span><span class="tcell1">' + badge(p.home, null, "sm") + esc(p.home) + "</span></div>" +
        '<div class="cbbp-b"><b>' + esc(p.bet) + "</b><span>" + esc(p.price || "−110") + (p.paper ? "" : " · " + u(p.stake) + "u") + (p.edge == null ? "" : " · edge " + p.edge.toFixed(1)) + "</span></div>" +
        '<p class="note">' + esc(p.note || "") + "</p></div>";
    }).join("") + "</div>";
  }
  function renderCbbBoard(el) {
    var d = state.data;
    if (d.members_only) { el.innerHTML = lockPanel(); bindLock(el); return; }
    var picks = d.picks || [], bets = picks.filter(function (p) { return !p.paper; }), paper = picks.filter(function (p) { return p.paper; });
    var html = '<div class="panel"><h3>Today’s picks</h3><p class="note">The market model: where our luck-adjusted ratings and the market’s own signals say the line is off. ★★★★★ 3+ pts (1.5u), ★★★★ 2–3 (1.25u), ★★★ 1.5–2 (1u). Bet the morning number; pass if the line has moved a point or more against the pick.</p>' +
      (bets.length ? cbbPickCards(bets) : '<p class="note">No picks today: nothing cleared the bar.</p>') + "</div>";
    if (paper.length) html += '<div class="panel" style="margin-top:16px"><h3>Tracked on paper (0 units)</h3><p class="note">Ideas we grade before staking anything: the totals model (only when the referee crew is posted) and ratings-only edges.</p>' + cbbPickCards(paper) + "</div>";
    var gs = (d.games || []).slice().sort(function (a, b) { return new Date(a.tip) - new Date(b.tip); });
    if (gs.length) html += '<div class="panel" style="margin-top:16px"><h3>Every game</h3><p class="note">The market line, our ratings’ line, and the market model’s lean (points it expects the home team to beat the line by; + = home). Totals: the line and our number.</p><div class="scroll" tabindex="0" role="region" aria-label="Table, scrolls sideways"><table class="tt"><thead><tr><th>Tip</th><th>Game</th><th class="ra">Line</th><th class="ra">Our ratings</th><th class="ra">Lean</th><th class="ra">Total</th><th class="ra">Ours</th><th>Score</th></tr></thead><tbody>' +
      gs.map(function (g) {
        var s = cbbScore(g.id), lean = g.lean == null ? "" : (g.lean > 0 ? "+" : "") + g.lean.toFixed(1);
        return "<tr><td>" + esc(cbbTip(g.tip)) + '</td><td><span class="tcell1">' + badge(g.away, null, "sm") + esc(g.away) + (g.neutral ? " vs " : " @ ") + "</span>" + '<span class="tcell1">' + badge(g.home, null, "sm") + esc(g.home) + "</span></td>" +
          '<td class="ra">' + cbbLine(g.home_abbr || g.home, g.line) + '</td><td class="ra">' + cbbLine(g.home_abbr || g.home, g.ours) + '</td><td class="ra tnum ' + (Math.abs(g.lean || 0) >= 1.5 ? "up" : "") + '">' + lean +
          '</td><td class="ra">' + (g.total == null ? "—" : g.total) + '</td><td class="ra">' + (g.our_total == null ? "—" : g.our_total.toFixed(1)) + "</td><td>" +
          (s && s.status !== "pre" ? '<small class="tnum">' + s.away + "–" + s.home + (s.status === "final" ? " F" : "") + "</small>" : "") + "</td></tr>";
      }).join("") + "</tbody></table></div></div>";
    el.innerHTML = html;
  }
  function renderCbbRecord(el) {
    var d = state.data, R = d.record || {}, S = R.by_setup || [], P = R.picks || [];
    function r2(x) { return rec(x.w || 0, x.l || 0, x.p || 0); }
    el.innerHTML = '<div class="cards two-up"><div class="panel"><h3>Record by setup</h3><p class="note">Every pick is locked at the number when it posted and graded from the final score. “vs close” = points our number beat the closing line by (+ is good).</p>' +
      (S.length ? S.map(function (x) {
        return '<div class="lrow"><div>' + (x.paper ? "Paper · " : '<b class="st">' + "★".repeat(x.stars || 0) + "</b> ") + esc(x.setup) + "<small>" + (x.n || 0) + " graded</small></div><div class=\"tnum\">" + r2(x) + (x.w + x.l ? " · " + Math.round(100 * x.w / (x.w + x.l)) + "%" : "") +
          '</div><div class="tnum ' + (x.units > 0 ? "up" : x.units < 0 ? "down" : "") + '">' + (x.paper ? signed(x.units1 || 0) + "u at 1u" : signed(x.units || 0) + "u") + (x.clv != null ? " · close " + signed(x.clv, 2) : "") + "</div></div>";
      }).join("") : '<p class="note">Nothing graded yet. The first games grade the morning after they’re played.</p>') + "</div>" +
      '<div class="panel"><h3>The backtest</h3><p class="note">Market model, every season scored by a model trained only on earlier seasons. 2016-23: 1.5+ pts 56.8% (2,569 bets), 2+ pts 58.0%, 3+ pts 64.2%. Held-out 2024-26 at the 10am line: 60.8% / 61.8% / 64.3%; the line moved our way by tip. Break-even at −110 is 52.4%.</p></div>' +
      (P.length ? '<div class="panel span2"><h3>Every graded pick</h3><div class="scroll" tabindex="0" role="region" aria-label="Table, scrolls sideways"><table class="tt"><thead><tr><th>Date</th><th>Setup</th><th>Game</th><th>Bet</th><th class="ra">vs close</th><th>Result</th><th class="ra">Units</th></tr></thead><tbody>' +
        P.map(function (p) {
          return "<tr><td>" + esc(nbaDay(p.date)) + "</td><td>" + (p.paper ? "Paper · " : "") + esc(p.setup) + "</td><td>" + esc(p.game) + "</td><td><b>" + esc(p.bet) + '</b></td><td class="ra">' + (p.clv == null ? "" : signed(p.clv, 1)) +
            '</td><td><span class="pill ' + esc(p.result) + '">' + (p.result === "W" ? "Won" : p.result === "L" ? "Lost" : "Push") + '</span></td><td class="ra ' + (p.units > 0 ? "up" : p.units < 0 ? "down" : "") + '">' + signed(p.units || 0) + "</td></tr>";
        }).join("") + "</tbody></table></div></div>" : "") + "</div>";
  }
  function renderCbbTeams(el) {
    var T = (state.data.teams || []), q = (state.cbbq || "").toLowerCase();
    var rows = T.filter(function (t) { return !q || String(t.team).toLowerCase().indexOf(q) >= 0; });
    el.innerHTML = '<div class="panel tablep"><div class="tbar"><input class="search" id="cbbq" type="search" placeholder="Search team" value="' + esc(state.cbbq || "") + '"></div>' +
      '<p class="note">Our power ratings from box scores only, luck taken out: points per 100 possessions better (+) or worse than an average Division I team, adjusted for every opponent. Preseason they start from each roster’s player values (transfers count).</p>' +
      '<div class="scroll" tabindex="0" role="region" aria-label="Table, scrolls sideways"><table class="tt"><thead><tr><th class="ra">#</th><th>Team</th><th>Record</th><th class="ra">Rating</th><th class="ra">Offense</th><th class="ra">Defense</th><th class="ra">Tempo</th></tr></thead><tbody>' +
      rows.slice(0, 400).map(function (t) {
        return '<tr><td class="ra">' + t.rank + '</td><td><span class="tcell1">' + badge(t.team, null, "sm") + "<b>" + esc(t.team) + "</b></span></td><td>" + esc(t.record || "") + '</td><td class="ra tnum"><b>' + signed(t.net, 1) +
          '</b></td><td class="ra tnum">' + signed(t.off, 1) + '</td><td class="ra tnum">' + signed(t.def, 1) + '</td><td class="ra tnum">' + (t.tempo == null ? "" : t.tempo.toFixed(1)) + "</td></tr>";
      }).join("") + "</tbody></table></div></div>";
    var i = document.getElementById("cbbq");
    if (i) i.addEventListener("input", function () { state.cbbq = i.value; var pos = i.selectionStart; renderCbbTeams(el); var j = document.getElementById("cbbq"); if (j) { j.focus(); try { j.setSelectionRange(pos, pos); } catch (e) {} } });
  }
  function fetchScoresCBB() {
    var d = state.data; if (!d || !d.date) return Promise.resolve(null);
    return espnGet("/apis/site/v2/sports/basketball/mens-college-basketball/scoreboard?groups=50&limit=500&dates=" + d.date.replace(/-/g, "")).then(function (j) {
      var games = {};
      (j.events || []).forEach(function (ev) {
        var c = ev.competitions && ev.competitions[0]; if (!c) return;
        var H = null, A = null; (c.competitors || []).forEach(function (t) { if (t.homeAway === "home") H = t; else A = t; });
        if (!H || !A) return;
        var st = c.status || ev.status || {}, ty = st.type || {};
        games[String(ev.id)] = { home: +H.score || 0, away: +A.score || 0, period: st.period || 0, status: ty.state === "post" ? "final" : ty.state === "in" ? "live" : "pre" };
      });
      return { games: games, updated: new Date().toISOString() };
    });
  }

  // ---------- data (static files on the site: data/ for college, data/nfl/ for the NFL) ----------
  function pad(n) { return (n < 10 ? "0" : "") + n; }
  function base() { return state.sport === "nfl" ? "data/nfl/" : state.sport === "nba" ? "data/nba/" : state.sport === "cbb" ? "data/cbb/" : "data/"; }
  function getJSON(path) {
    return fetch(path + "?t=" + Date.now(), { cache: "no-store" }).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); });
  }
  function renderWeekPick() {
    var sel = document.getElementById("weekPick"), weeks = (state.index && state.index.weeks) || [];
    if (isNBA() || isCBB()) {
      var days = (state.index && state.index.days) || [];
      sel.hidden = days.length < 2;
      sel.innerHTML = days.map(function (w) { return '<option value="' + esc(w.id) + '"' + (w.id === state.weekId ? " selected" : "") + ">" + esc(nbaDay(w.id)) + (w.id === state.index.current ? " · latest" : (state.index.unlocked || []).indexOf(w.id) >= 0 && !isMember() ? " · free" : "") + "</option>"; }).join("");
      return;
    }
    sel.hidden = weeks.length < 2;
    sel.innerHTML = weeks.map(function (w) { return '<option value="' + esc(w.id) + '"' + (w.id === state.weekId ? " selected" : "") + ">" + esc(w.season) + " · Week " + esc(w.week) + (w.id === state.index.current ? " · current" : (state.index.unlocked || []).indexOf(w.id) >= 0 && !isMember() ? " · free" : "") + "</option>"; }).join("");
  }
  var loadSeq = 0;
  function watchWeek(id) {
    var seq = ++loadSeq, b = base();
    state.weekId = id; state.scores = null; state.ratings = null; state.prevRatings = null; SEEN = {}; seenReady = false; FLASH = {};
    if (!id) { state.data = null; state.load = "empty"; render(); return; }
    getData(b + id + ".json").then(function (d) {
      if (seq !== loadSeq) return;
      nbaBlendAll(d); state.data = d; state.load = "ok"; if (!state.unit) unitInput.value = unitDollars(); render(); pollScores(seq);
    }).catch(function () { if (seq !== loadSeq) return; state.data = null; state.load = "nodata"; render(); });
    if (isNBA()) return;
    getJSON(b + "ratings-" + id + ".json").then(function (r) { if (seq === loadSeq) { state.ratings = r; render(); } }).catch(function () { /* ratings are optional */ });
    if (isCBB()) {                       // yesterday's rankings, for the Move column
      var ds = ((state.index && state.index.days) || []).map(function (x) { return x.id; }).filter(function (x) { return x < id; }).sort();
      if (ds.length) getJSON(b + "ratings-" + ds[ds.length - 1] + ".json").then(function (r) { if (seq === loadSeq) { state.prevRatings = r; if (state.view === "teams") render(); } }).catch(function () {});
      return;
    }
    var m = /^(\d{4})-w(\d+)$/.exec(id);
    if (m && +m[2] > 1) getJSON(b + "ratings-" + m[1] + "-w" + pad(+m[2] - 1) + ".json").then(function (r) { if (seq === loadSeq) { state.prevRatings = r; if (state.view === "teams") render(); } }).catch(function () {});
  }
  document.getElementById("weekPick").addEventListener("change", function (e) { watchWeek(e.target.value); renderWeekPick(); });

  // ---------- live scores from ESPN's public scoreboard ----------
  var NFL_ALIAS = { LA: "LAR", WAS: "WSH", OAK: "LV", SD: "LAC", STL: "LAR", JAC: "JAX" };
  function norm(s) {
    s = String(s || "");
    try { s = s.normalize("NFD").replace(/[̀-ͯ]/g, ""); } catch (e) {}
    return s.toLowerCase().replace(/&/g, "and").replace(/\bstate\b/g, "st").replace(/\bsaint\b/g, "st").replace(/[^a-z0-9]/g, "");
  }
  function namesOf(t) {
    t = t || {}; var out = {};
    [t.location, t.displayName, t.shortDisplayName, t.name, t.abbreviation, t.nickname].forEach(function (x) { if (x) out[norm(x)] = 1; });
    return out;
  }
  function ourKey(n) { n = String(n || ""); if (state.sport === "nfl" && NFL_ALIAS[n.toUpperCase()]) n = NFL_ALIAS[n.toUpperCase()]; return norm(n); }
  function ymd(ms) { var d = new Date(ms); return d.getUTCFullYear() + pad(d.getUTCMonth() + 1) + pad(d.getUTCDate()); }
  function legGames(x) {
    if (x.market !== "Teaser") return [{ game: x.game, away: x.away, home: x.home }];
    return String(x.game || "").split(/\s*\/\s*/).map(function (g) { var p = g.split(/\s+@\s+/); return { game: g, away: p[0], home: p[1] }; });
  }
  // the new college basketball card: ESPN's scoreboard by game id, keyed like the football cards ("Away @ Home")
  function fetchScoresCBB2() {
    var d = state.data, ids = {}, days = {};
    function day(iso) { var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || "")); if (m) days[m[1] + m[2] + m[3]] = 1; }
    (d.slate || []).forEach(function (g) { if (g.id) ids[String(g.id)] = g.away + " @ " + g.home; day(g.kickoff); });
    (d.bets || []).forEach(function (x) { var em = /^(\d{6,})-/.exec(x.id || ""); if (em) ids[em[1]] = x.game; day(x.kickoff); });
    if (!Object.keys(ids).length) return Promise.resolve(null);
    var qs = Object.keys(days).sort().map(function (dd) { return "/apis/site/v2/sports/basketball/mens-college-basketball/scoreboard?groups=50&limit=500&dates=" + dd; });
    return Promise.all(qs.map(function (q) { return espnGet(q).catch(function () { return null; }); })).then(function (all) {
      if (all.every(function (j) { return !j; })) throw new Error("scores unavailable");
      var games = {};
      all.forEach(function (j) {
        ((j && j.events) || []).forEach(function (ev) {
          var key = ids[String(ev.id)], c = ev.competitions && ev.competitions[0]; if (!key || !c) return;
          var H = null, A = null; (c.competitors || []).forEach(function (t) { if (t.homeAway === "home") H = t; else A = t; });
          if (!H || !A) return;
          // Nov 23 2026: at neutral sites ESPN can list the teams the other way round from our card (Southern Utah "home",
          // ESPN Arkansas State): match the teams by name and keep OUR home/away, or the scores show swapped
          var kp = String(key).split(/\s+(?:@|vs\.?)\s+/), flip = false;
          if (kp.length === 2) { var hn_ = namesOf(H.team), an_ = namesOf(A.team), oa = norm(kp[0]), oh = norm(kp[1]); flip = !!(hn_[oa] && an_[oh]); }
          var hT = flip ? A : H, aT = flip ? H : A, ln_ = espnLine(c, H);
          if (ln_ && flip) ln_ = { sp: ln_.sp == null ? null : -ln_.sp, tot: ln_.tot, spClose: ln_.spClose, totClose: ln_.totClose, by: ln_.by };
          var st = c.status || ev.status || {}, ty = st.type || {}, s_ = ty.state === "post" ? "final" : ty.state === "in" ? "live" : "pre", per = st.period || 0;
          function h1(t) { var ls = t.linescores || []; return ls.length ? +(ls[0].value || 0) : null; }
          games[key] = { away: +aT.score || 0, home: +hT.score || 0, status: s_, period: per,
            h1_away: per >= 2 || s_ === "final" ? h1(aT) : null, h1_home: per >= 2 || s_ === "final" ? h1(hT) : null,
            half_done: /halftime/i.test(ty.name || ""), ln: ln_, eid: String(ev.id) };
        });
      });
      return { games: games, updated: new Date().toISOString() };
    });
  }
  function fetchScores() {
    if (isNBA()) return fetchScoresNBA();
    if (isCBB()) return cbbNew() ? fetchScoresCBB2() : fetchScoresCBB();
    var d = state.data; if (!d || !((d.bets && d.bets.length) || (d.slate && d.slate.length))) return Promise.resolve(null);
    var lo = Infinity, hi = -Infinity, want = {};
    (d.slate || []).forEach(function (g) { var k = parseET(g.kickoff); if (k) { lo = Math.min(lo, k.utc); hi = Math.max(hi, k.utc); } want[g.away + " @ " + g.home] = { game: g.away + " @ " + g.home, away: g.away, home: g.home }; });
    d.bets.forEach(function (x) {
      var k = parseET(x.kickoff); if (k) { lo = Math.min(lo, k.utc); hi = Math.max(hi, k.utc); }
      legGames(x).forEach(function (g) { if (g.away && g.home) want[g.game] = g; });
    });
    if (!isFinite(lo)) return Promise.resolve(null);
    var path = state.sport === "nfl" ? "nfl" : "college-football";
    // one request per game day (ESPN's single-day query is the reliable form), each tried on two ESPN hosts
    var days = {};
    d.bets.forEach(function (x) { var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(x.kickoff || "")); if (m) days[m[1] + m[2] + m[3]] = 1; });
    (d.slate || []).forEach(function (x) { var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(x.kickoff || "")); if (m) days[m[1] + m[2] + m[3]] = 1; });
    var qs = Object.keys(days).sort().map(function (dd) { return "/apis/site/v2/sports/football/" + path + "/scoreboard?limit=300&dates=" + dd + (state.sport === "nfl" ? "" : "&groups=80"); });
    return Promise.all(qs.map(function (q) { return espnGet(q).catch(function () { return null; }); })).then(function (all) {
      if (all.every(function (j) { return !j; })) throw new Error("scores unavailable");
      var j = { events: [] }; all.forEach(function (x) { if (x && x.events) j.events = j.events.concat(x.events); });
      var games = {};
      (j.events || []).forEach(function (ev) {
        var c = ev.competitions && ev.competitions[0]; if (!c) return;
        var H = null, A = null;
        (c.competitors || []).forEach(function (t) { if (t.homeAway === "home") H = t; else A = t; });
        if (!H || !A) return;
        var hn = namesOf(H.team), an = namesOf(A.team), st = (c.status || ev.status || {}), ty = st.type || {};
        Object.keys(want).forEach(function (key) {
          var g = want[key], ha = ourKey(g.home), aa = ourKey(g.away);
          if (!(hn[ha] && an[aa]) && !(hn[aa] && an[ha])) return;
          var flip = !(hn[ha] && an[aa]), hT = flip ? A : H, aT = flip ? H : A;
          function h1(t) { var ls = t.linescores || []; return ls.length >= 2 ? (+(ls[0].value || 0)) + (+(ls[1].value || 0)) : null; }
          var period = st.period || 0, state_ = ty.state === "post" ? "final" : ty.state === "in" ? "live" : "pre", ln = espnLine(c, H);
          if (ln && flip) ln = { sp: ln.sp == null ? null : -ln.sp, tot: ln.tot, by: ln.by };
          games[key] = { away: +aT.score || 0, home: +hT.score || 0, status: state_, period: period,
            h1_away: period >= 3 || state_ === "final" || /half/i.test(ty.name || "") ? h1(aT) : null,
            h1_home: period >= 3 || state_ === "final" || /half/i.test(ty.name || "") ? h1(hT) : null,
            half_done: /halftime/i.test(ty.name || ""), ln: ln, eid: String(ev.id) };
        });
      });
      return { games: games, updated: new Date().toISOString() };
    });
  }
  var scoreTimer = null, FLASH = {}, SEEN = {}, seenReady = false;
  function scoreSig(g) { return g ? g.away + "-" + g.home + "-" + g.status : ""; }
  function pollScores(seq) {
    if (scoreTimer) { clearTimeout(scoreTimer); scoreTimer = null; }
    fetchScores().then(function (sc) {
      if (seq !== loadSeq || !sc) return;
      var old = state.scores && state.scores.games, now = Date.now();
      if (old) Object.keys(sc.games).forEach(function (k) { if (old[k] && scoreSig(old[k]) !== scoreSig(sc.games[k]) && (+old[k].away !== +sc.games[k].away || +old[k].home !== +sc.games[k].home)) FLASH[k] = now; });
      state.scoreErr = false; state.scores = sc; render(); seenReady = true;
      fetchBoxes(sc).then(function (got) { if (got && seq === loadSeq) render(); });
      if (isCBB() && !cbbNew()) {
        var nw = Date.now(), go2 = (state.data.games || []).some(function (g) { var s = sc.games[g.id], t = new Date(g.tip).getTime(); return (s && s.status === "live") || (!(s && s.status === "final") && t - nw < 3600000); });
        if (go2) scoreTimer = setTimeout(function () { pollScores(seq); }, 2 * 60000);
        return;
      }
      if (isNBA()) {
        var now = Date.now(), going = state.data.games.some(function (g) { var s = sc.games[g.id], t = new Date(g.tip).getTime(); return (s && s.status === "live") || (!(s && s.status === "final") && t - now < 3600000); });
        if (going) scoreTimer = setTimeout(function () { pollScores(seq); }, 2 * 60000);
        return;
      }
      var pending = state.data.bets.some(function (x) { var g = grade(x); return !settled(g.r) && started(x.kickoff); });
      var soon = state.data.bets.some(function (x) { var k = parseET(x.kickoff); return k && !k.tba && k.utc - Date.now() < 3600000 && !settled(grade(x).r); });
      if (pending || soon) scoreTimer = setTimeout(function () { pollScores(seq); }, 3 * 60000);
    }).catch(function () { if (seq !== loadSeq) return; state.scoreErr = true; render(); scoreTimer = setTimeout(function () { pollScores(seq); }, 2 * 60000); });
  }

  function boot() {
    if (!boot.authed) { boot.authed = true; initAuth(); }
    loadSeq++; state.data = null; state.index = null; state.weekId = null; state.scores = null; state.ratings = null; state.load = "loading";
    render();
    var seq = loadSeq;
    getJSON(base() + "index.json").then(function (idx) {
      if (seq !== loadSeq) return;
      state.index = idx;
      var h = isNBA() ? parseHash() : null, days = (idx.days || []).map(function (x) { return x.id; });
      state.game = h && h.game || null; if (state.game) state.view = "week";
      watchWeek(h && h.date && days.indexOf(h.date) >= 0 ? h.date : idx.current || null); renderWeekPick();
    }).catch(function () { if (seq !== loadSeq) return; state.load = "empty"; render(); renderWeekPick(); });
  }
  var FOOT = {
    nba: "Our NBA line is our market model, shown next to the market and our 10,000-game simulator; they are predictions, not bets. Scores come from ESPN and refresh every few minutes while games are on. For entertainment and research, not financial advice.",
    cfb: "Lines are the numbers the sheet saw when it was built, so confirm yours at the book. Bets grade at \u2212110 unless a price is shown; 52.4% breaks even. Scores come from ESPN and refresh every few minutes while games are on; first-half bets settle at halftime. Stars come from each setup\u2019s backtest record; see the How stars work tab. For entertainment and research, not financial advice.",
    cbb: "Lines are the morning numbers the card was built on, so confirm yours at the book and pass if it has moved past the \u201cgood to\u201d number. Bets grade at the price shown (\u2212110 if none); 52.4% breaks even at \u2212110. Scores come from ESPN and refresh every few minutes while games are on. Stars come from the size of the market model\u2019s edge; see the How stars work tab. For entertainment and research, not financial advice." };
  FOOT.nfl = FOOT.cfb;
  function setSport(sp) {
    state.sport = sp; state.tpage = null;
    ["cfb", "nfl", "nba", "cbb"].forEach(function (k) { document.body.classList.toggle("lg-" + k, k === sp); });
    var ft = document.getElementById("foot"); if (ft && FOOT[sp]) { ft.textContent = FOOT[sp] + " 21+. If gambling stops being fun, call 1-800-GAMBLER."; ft.insertAdjacentHTML("beforeend", legalLinks()); }
    document.querySelectorAll("[data-sport]").forEach(function (x) { x.setAttribute("aria-pressed", String(x.getAttribute("data-sport") === sp)); });
    var nba = sp === "nba", daily = nba;          // college basketball is daily but uses the full card pages
    document.getElementById("tabWeekLbl").textContent = nba ? "Games" : "Picks";
    document.getElementById("tab-record").textContent = nba ? "Tracking" : "Record";
    document.getElementById("tab-ratings").hidden = false;
    document.getElementById("tab-games").hidden = daily;
    document.getElementById("tab-news").hidden = !nba;
    document.getElementById("tab-ahead").hidden = !nba;
    document.getElementById("tab-picks").hidden = !nba;
    if (!nba && (state.view === "news" || state.view === "ahead" || state.view === "picks")) state.view = "week";
    document.getElementById("gearWrap").hidden = daily;
    document.querySelector(".hero").classList.toggle("compact", daily);
    if (daily && state.view === "games") state.view = "week";
    state.market = "all";
    loadTeams(sportKey());
  }
  document.addEventListener("click", function (e) {
    var b = e.target.closest && e.target.closest("[data-mu-a]"); if (!b || e.target.closest("button:not([data-mu-a]), a")) return;
    var k = b.getAttribute("data-mu-k"), sc = state.scores && state.scores.games, id = b.getAttribute("data-mu-id");
    var g = sc && (sc[k] || (id && sc[id]));
    openMatchup({ away: b.getAttribute("data-mu-a"), home: b.getAttribute("data-mu-h"), eid: (g && g.eid) || (isCBB() && id) || "", kickoff: b.getAttribute("data-mu-t"), neutral: b.getAttribute("data-mu-n") === "1" });
  });
  document.querySelectorAll("[data-sport]").forEach(function (b) {
    b.addEventListener("click", function () {
      var sp = b.getAttribute("data-sport"); if (state.home) { showHome(false); window.scrollTo(0, 0); } if (state.sport === sp) return;
      setSport(sp); storeSet("gte.sport", sp); loadMode(); rateCache = null; boot();
    });
  });
  (function () {
    var b = document.getElementById("acctBtn"), pop = document.getElementById("acctPop");
    b.addEventListener("click", function (e) { e.stopPropagation(); if (!AUTH.user) return openAuth("login"); var open = pop.hidden; pop.hidden = !open; b.setAttribute("aria-expanded", String(open)); });
    document.addEventListener("click", function (e) { if (!pop.hidden && !pop.contains(e.target) && !b.contains(e.target)) { pop.hidden = true; b.setAttribute("aria-expanded", "false"); } });
  })();
  // light / dark mode: follows the device until the visitor picks one, then remembered on this device
  (function () {
    var b = document.getElementById("themeBtn"), root = document.documentElement;
    var SUN = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4.2"/><path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M5.3 18.7l1.6-1.6M17.1 6.9l1.6-1.6"/></svg>';
    var MOON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20.5 14.2A8.5 8.5 0 1 1 9.8 3.5a6.8 6.8 0 0 0 10.7 10.7z"/></svg>';
    function cur() { var t = root.getAttribute("data-theme"); if (t === "light" || t === "dark") return t; return window.matchMedia && matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark"; }
    function paint() { var t = cur(); b.innerHTML = t === "dark" ? SUN : MOON; b.setAttribute("aria-label", t === "dark" ? "Switch to light mode" : "Switch to dark mode"); }
    b.addEventListener("click", function () { var t = cur() === "dark" ? "light" : "dark"; root.setAttribute("data-theme", t); storeSet("gte.theme", t); paint(); });
    (function () {                                       // Settings > Colors: orange on navy or orange on charcoal, remembered in this browser
      var P = document.querySelectorAll("[data-pal]");
      function mark() { var c = sitePal(); [].forEach.call(P, function (x) { x.setAttribute("aria-pressed", String(x.getAttribute("data-pal") === c)); }); }
      [].forEach.call(P, function (x) { x.addEventListener("click", function () { var c = x.getAttribute("data-pal"); if (c !== "navy" && PAL_NAMES[c]) root.setAttribute("data-palette", c); else root.removeAttribute("data-palette"); storeSet("gte.palette", c); mark(); }); });
      mark();
    })();
    if (window.matchMedia) { try { matchMedia("(prefers-color-scheme: light)").addEventListener("change", paint); } catch (e) {} }
    paint();
  })();
  // Dec 15 2026: falling snow with the Christmas colors, confetti with New Year's (stops for other colors, a hidden tab, or reduced motion)
  (function () {
    var root = document.documentElement, cv = null, raf = 0, flakes = [], W = 0, H = 0, last = 0;
    function mode() { var p = root.getAttribute("data-palette"); return p === "xmas" || p === "nye" ? p : ""; }
    function want() { return !!mode() && !(window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches); }
    function size() { var d = Math.min(window.devicePixelRatio || 1, 2); W = innerWidth; H = innerHeight; cv.width = W * d; cv.height = H * d; cv.getContext("2d").setTransform(d, 0, 0, d, 0, 0); }
    var CONF = ["#f3d48a", "#e8c46a", "#e9e6f5", "#ff6fae", "#9b7bff"], kind = "";
    function seed() { kind = mode(); var n = W < 720 ? 30 : 55; flakes = []; for (var i = 0; i < n; i++) flakes.push({ x: Math.random() * W, y: Math.random() * H, r: .8 + Math.random() * 2.2, v: .25 + Math.random() * .55, s: Math.random() * 6.28, a: .3 + Math.random() * .45, c: CONF[i % 5], t: Math.random() * 6.28, w: .02 + Math.random() * .05 }); }
    function frame(t) {
      raf = requestAnimationFrame(frame);
      var dt = Math.min(50, t - (last || t)) / 16.7; last = t;
      var c = cv.getContext("2d"); c.clearRect(0, 0, W, H);
      for (var i = 0; i < flakes.length; i++) {
        var f = flakes[i]; f.y += f.v * (1 + f.r * .35) * dt; f.s += .012 * dt; f.x += Math.sin(f.s) * .35 * dt;
        if (f.y > H + 4) { f.y = -4; f.x = Math.random() * W; }
        if (kind === "nye") { f.t += f.w * dt; c.save(); c.translate(f.x, f.y); c.rotate(f.t); c.scale(1, Math.cos(f.t * 1.7)); c.globalAlpha = .55 + f.a * .5; c.fillStyle = f.c; c.fillRect(-f.r * 1.6, -f.r * .8, f.r * 3.2, f.r * 1.6); c.restore(); }
        else { c.beginPath(); c.arc(f.x, f.y, f.r, 0, 6.2832); c.fillStyle = "rgba(255,255,255," + f.a + ")"; c.fill(); }
      }
    }
    function sync() {
      var on = want() && !document.hidden;
      if (on && raf && kind !== mode()) seed();
      if (on && !raf) { if (!cv) { cv = document.createElement("canvas"); cv.id = "xmSnow"; cv.setAttribute("aria-hidden", "true"); document.body.appendChild(cv); addEventListener("resize", function () { if (raf) { size(); seed(); } }); } cv.hidden = false; size(); seed(); last = 0; raf = requestAnimationFrame(frame); }
      else if (!on && raf) { cancelAnimationFrame(raf); raf = 0; if (cv) { cv.getContext("2d").clearRect(0, 0, W, H); cv.hidden = true; } }
    }
    try { new MutationObserver(sync).observe(root, { attributes: true, attributeFilter: ["data-palette"] }); } catch (e) {}
    document.addEventListener("visibilitychange", sync);
    sync();
  })();
  var gearBtn = document.getElementById("gearBtn"), gearPop = document.getElementById("gearPop");
  gearBtn.addEventListener("click", function (e) { e.stopPropagation(); var open = gearPop.hidden; gearPop.hidden = !open; gearBtn.setAttribute("aria-expanded", String(open)); });
  document.addEventListener("click", function (e) { if (!gearPop.hidden && !gearPop.contains(e.target) && e.target !== gearBtn) { gearPop.hidden = true; gearBtn.setAttribute("aria-expanded", "false"); } });
  state.nsort = storeGet("gte.nsort") || "time"; state.nview = storeGet("gte.nview") || "cards";
  function parseHash() { var m = /^#nba(?:\/(\d{4}-\d{2}-\d{2})(?:\/(\d+))?)?$/.exec(location.hash); return m ? { date: m[1] || null, game: m[2] || null } : null; }
  window.addEventListener("hashchange", function () {
    if (location.hash === "#home") { if (!state.home) showHome(true); return; }
    var h = parseHash(); if (!h) return;
    if (state.sport !== "nba") { setSport("nba"); storeSet("gte.sport", "nba"); boot(); return; }
    state.game = h.game; state.view = "week";
    if (h.date && h.date !== state.weekId && state.index) { watchWeek(h.date); renderWeekPick(); return; }
    render();
  });
  // ---------- read-only hook for the social poster (GitHub Actions opens the site headless and reads the graded card) ----------
  window.gteGrades = function () {
    var d = state.data; if (!d || !d.bets) return null;
    return { sport: state.sport, id: state.weekId, scores: !!state.scores, bets: d.bets.map(function (x) {
      var g = grade(x), rt = rated(x), done = settled(g.r);
      return { id: x.id, game: x.game, pick: pretty(x.pick), market: x.market, kickoff: x.kickoff, stars: rt.stars, stake: rt.stake, price: x.price,
        setups: (x.setups || []).map(function (s) { return s.name; }), r: g.r, units: done ? (g.units || 0) : 0, final: done ? finalTxt(g) : "",
        away: x.away || "", home: x.home || "", A: done && g.A != null ? g.A : null, H: done && g.H != null ? g.H : null, diff: done && g.diff != null ? g.diff : null };
    }) };
  };
  // ---------- home: the landing page (what we do, every model's record, become a member) ----------
  var HOME = { data: {}, err: {}, started: false };
  var HSPORTS = [
    { k: "cfb", tag: "NCAAF", name: "College football", when: "Weekly card", base: "data/",
      what: "Rates every FBS team on opponent-adjusted efficiency, rebuilt each week, and compares its number with the market’s." },
    { k: "nfl", tag: "NFL", name: "NFL", when: "Weekly card", base: "data/nfl/",
      what: "Sides, totals, teasers and player props, including setups built from the official injury report." },
    { k: "nba", tag: "NBA", name: "NBA", when: "Daily board", base: "data/nba/",
      what: "Simulates every game 10,000 times with the expected lineups and posts our line next to the market." },
    { k: "cbb", tag: "NCAAB", name: "College basketball", when: "Daily card", base: "data/cbb/",
      what: "Prices every Division I game each morning and bets only when our number is far enough off the line." }
  ];
  function loadHome() {
    if (HOME.started) return; HOME.started = true;
    getJSON("data/social/free_picks.json").then(function (L) { HOME.free = Array.isArray(L) ? L : []; if (state.home) renderHome(); }).catch(function () { HOME.free = []; });
    HSPORTS.forEach(function (S) {
      getJSON(S.base + "index.json").then(function (idx) {
        var id = idx && idx.current; if (!id) throw new Error("none");
        return getJSON(S.base + id + ".json");
      }).then(function (d) { HOME.data[S.k] = d; if (state.home) renderHome(); })
        .catch(function () { HOME.err[S.k] = true; if (state.home) renderHome(); });
    });
  }
  // the setups a sport rates with stars (not paper, not information-only), best first
  function homeSetups(d) {
    return ((d && d.setups) || []).filter(function (s) { return (+s.stars || 0) > 0 && !s.paper && !/information only|paper/i.test(s.where || ""); })
      .map(function (s) { var r = parseRecord(s.record); return { s: s, r: r, n: r ? r.w + r.l : 0, ex: s.exam ? parseRecord(s.exam) : null }; })
      .filter(function (o) { return o.n > 0; })
      .sort(function (a, b) { return (+b.s.stars) - (+a.s.stars) || b.n - a.n; });
  }
  // this season's real-money bets: football and college basketball from the record, NBA from its one live setup
  function homeLive(k, d) {
    if (!d) return null;
    if (k === "nba") { var sm = (d.tracking || {}).summary || {}, t = sm.bets || sm.tired; return t ? { w: t.w || 0, l: t.l || 0, p: 0, units: t.units || 0, what: sm.bets ? "" : "Tired Traveler" } : null; }
    var r = d.record || {}; if (r.all && r.w == null) r = r.all;
    return r.w == null ? null : { w: r.w || 0, l: r.l || 0, p: r.p || 0, units: r.units || 0 };
  }
  function recTxt(w, l, p) { return w + "–" + l + (p ? "–" + p : ""); }
  function homeCta(where) {
    if (isMember()) return '<div class="hm-cta"><button type="button" class="btn" data-hgo="week">Go to the picks</button></div>' +
      (where === "top" ? '<p class="hm-note">You’re a member, signed in as <b>' + esc(acctName()) + "</b>.</p>" : "");
    if (AUTH.user && payOn()) return '<div class="hm-cta">' + trialBtn() + '<button type="button" class="btn ghost" data-hgo="record">See the record</button></div><p class="hm-note">' + priceLine() + "</p>";
    if (AUTH.user) return '<div class="hm-cta"><button type="button" class="btn ghost" data-hgo="record">See the record</button></div><p class="hm-note">You’re signed in as <b>' + esc(acctName()) + "</b>. Your membership isn’t active yet; the picks unlock as soon as it is.</p>";
    if (payOn()) return '<div class="hm-cta">' + trialBtn() + '<button type="button" class="btn ghost" data-auth="login">Log in</button></div><p class="hm-note">' + priceLine() + "</p>";
    if (AUTH.on) return '<div class="hm-cta"><button type="button" class="btn" data-auth="signup">Become a member</button><button type="button" class="btn ghost" data-auth="login">Log in</button></div>' +
      (where === "top" ? '<p class="hm-note">Create your account in a minute. The picks unlock as soon as your membership is active.</p>' : "");
    return '<div class="hm-cta"><button type="button" class="btn" data-hgo="week">See the picks</button><button type="button" class="btn ghost" data-hgo="record">See the record</button></div>';
  }
  // the free pick of the day (posted on X and Instagram) and every free pick's result so far
  function freeBox() {
    var L = HOME.free || []; if (!L.length) return "";
    var now = etDay(), today = L.filter(function (x) { return x.date === now; })[0];
    var last = L.filter(function (x) { return x.result; }).slice(-1)[0], w = 0, l = 0, un = 0;
    L.forEach(function (x) { if (x.result === "W") w++; if (x.result === "L") l++; un += +x.units || 0; });
    var nm = { cfb: "NCAAF", nfl: "NFL", nba: "NBA", cbb: "NCAAB" };
    function line(x) { return esc(x.pick) + (x.market === "Moneyline" && x.price != null && String(x.pick).indexOf(String(x.price)) < 0 ? " (" + (x.price > 0 ? "+" : MIN) + Math.abs(x.price) + ")" : ""); }
    var main = today ? "<i>Today’s Free Play</i><b>" + line(today) + "</b><small>" + esc(nm[today.sport] || "") + " · " + esc(today.game) + (kickText(today.kickoff) ? " · " + esc(kickText(today.kickoff)) : "") + " · " + "★".repeat(+today.stars || 0) + "</small>"
      : last ? "<i>Last Free Play</i><b>" + line(last) + ' <span class="' + (last.result === "W" ? "up" : last.result === "L" ? "down" : "") + '">' + (last.result === "W" ? "Won" : last.result === "L" ? "Lost" : "Push") + "</span></b><small>" + esc(last.game) + (last.final ? " · " + esc(last.final) : "") + "</small>" : "";
    if (!main) return "";
    return '<div class="hm-free">' + main + (w + l ? "<small>Free Play record: <b>" + w + "\u2013" + l + "</b> (" + signed(un) + "u), every one counted</small>" : "") + "</div>";
  }
  function homeSport(S) {
    var d = HOME.data[S.k], L = homeSetups(d), lv = homeLive(S.k, d);
    var head = '<div class="hm-sh"><span class="tag">' + S.tag + "</span><h3>" + S.name + "</h3><small>" + S.when + "</small></div><p>" + S.what + "</p>";
    if (!d) return '<article class="hm-sport">' + head + '<p class="hm-wait">' + (HOME.err[S.k] ? "This model’s record didn’t load. Refresh in a minute." : "Loading the record…") + "</p></article>";
    var live = lv && lv.w + lv.l + lv.p ? "<b>" + recTxt(lv.w, lv.l, lv.p) + '</b><small class="' + (lv.units > 0 ? "up" : lv.units < 0 ? "down" : "") + '">' + signed(lv.units) + "u" + (lv.what ? " · " + esc(lv.what) : "") + "</small>"
      : "<b>—</b><small>No settled bets yet</small>";
    var exYrs = (L.filter(function (o) { return o.ex; })[0] || {}).s;
    var rows = L.slice(0, 5).map(function (o) {
      var h = honestOf(o.s), sub = [];
      if (/teaser/i.test(o.s.name)) sub.push("record is per teaser leg: both legs must win");
      if (/\(ML\)/.test(o.s.record || "")) sub.push("moneyline wins at around \u2212230: the backtest lost money at those prices");
      if (o.ex) sub.push("Held out " + esc(o.s.exam_years || "") + ": " + recTxt(o.ex.w, o.ex.l));
      if (h && S.k !== "cbb") sub.push("we expect " + pct(h));
      else if (o.s.honest) sub.push("we expect " + pct(+o.s.honest));
      return "<tr><td><b>" + esc(o.s.name) + "</b> " + starsHtml(+o.s.stars) + (sub.length ? "<small>" + sub.join(" · ") + "</small>" : "") + '</td><td class="ra num">' + recTxt(o.r.w, o.r.l) + '</td><td class="ra num">' + pct(o.r.w / o.n) + "</td></tr>";
    }).join("");
    var more = L.length > 5 ? L.length - 5 : 0;
    return '<article class="hm-sport">' + head +
      '<div class="hm-live"><div><i>This season, live</i>' + live + "</div><div><i>Rated setups</i><b>" + L.length + "</b><small>" + (exYrs ? "checked on " + esc(exYrs.exam_years) + " held out" : "each with a backtest record") + "</small></div></div>" +
      (rows ? '<table class="hm-tbl"><thead><tr><th>Setup · backtest</th><th class="ra">Record</th><th class="ra">Win</th></tr></thead><tbody>' + rows + "</tbody></table>" : '<p class="hm-wait">Setups post with the next card.</p>') +
      '<div class="hm-links"><button type="button" data-hsport="' + S.k + '" data-hview="ratings">' + (more ? "All " + L.length + " setups" : "How the stars work") + ' ›</button><button type="button" data-hsport="' + S.k + '" data-hview="record">Every live bet ›</button></div></article>';
  }
  // ---- home hero picture (Nov 15 2026): the Picks page, built with the Stageshow kit, in hero.js. It loads after the page
  // has painted (about 41 KB), so it never slows the first view; reduced-motion visitors get its still frame.
  var HERO = (function () {
    var el = document.createElement("div"), asked = false;
    el.className = "hm-demo"; el.setAttribute("aria-hidden", "true");
    function go() { if (window.GTEHero) window.GTEHero.mount(el); }
    return { el: el, load: function () {
      if (asked) return go(); asked = true;
      var start = function () { var sc = document.createElement("script"); sc.src = "hero.js?v=1"; sc.async = true; sc.onload = go; document.head.appendChild(sc); };
      if (window.requestIdleCallback) requestIdleCallback(start, { timeout: 1500 }); else setTimeout(start, 300);
    } };
  })();
  function renderHome() {
    var el = document.getElementById("homeView"); if (!el) return;
    var nSet = 0, lw = 0, ll = 0, lp = 0, lu = 0, loaded = 0;
    HSPORTS.forEach(function (S) { var d = HOME.data[S.k]; if (!d) return; loaded++; nSet += homeSetups(d).length; var lv = homeLive(S.k, d); if (lv) { lw += lv.w; ll += lv.l; lp += lv.p; lu += lv.units; } });
    var dots = loaded ? null : "…";
    el.innerHTML =
      '<section class="hm-hero"><div class="wrap"><div><div class="eyebrow">NCAAF · NFL · NBA · NCAAB</div>' +
      "<h1>Four betting models. <em>Every setup tested first.</em></h1>" +
      '<p class="lede">We build our own number for every game and compare it with the line. We only bet the spots that won on past seasons, including recent seasons the models never saw while being built. Every bet is graded in public, the losing weeks included.</p>' +
      homeCta("top") + freeBox() +
      '<div class="hm-board row" aria-label="At a glance"><div><i>Models</i><b>4</b><small>College and pro, football and basketball</small></div>' +
      "<div><i>Rated setups</i><b>" + (dots || nSet) + "</b><small>Each with its own backtest record</small></div>" +
      "<div><i>Live bets graded</i><b>" + (dots || (lw + ll + lp).toLocaleString("en-US")) + "</b><small>This season, every one counted</small></div>" +
      "<div><i>Live record</i><b>" + (dots || recTxt(lw, ll, lp)) + "</b><small>" + (dots ? "&nbsp;" : '<span style="color:' + (lu >= 0 ? "var(--h-win)" : "var(--h-loss)") + '">' + signed(lu) + "u</span> so far") + "</small></div></div></div>" +
      "</div>" + '<div id="gteHeroSlot"></div>' + "</section>" +
      '<div class="wrap">' +
      '<section class="hm-sec"><h2>How it works</h2><p class="note">No hunches and no “locks.” A short list of tested spots, sized by how much we trust them.</p><div class="hm-steps">' +
      "<div><b>We make our own line</b><span>Each model rates every team from play-by-play data and the market, then predicts the margin and total of every game.</span></div>" +
      "<div><b>We find where we disagree</b><span>When our number and the line are far enough apart, or a situation has beaten the line for years, it becomes a candidate.</span></div>" +
      "<div><b>We test it on the past</b><span>A setup has to win on older seasons and then again on recent seasons held back for the final check. Most ideas fail and never reach the site.</span></div>" +
      "<div><b>We rate and size it</b><span>Stars come from a cautious estimate of each setup’s win rate, and the stake follows the stars. 52.4% breaks even at −110.</span></div>" +
      "</div></section>" +
      '<section class="hm-sec"><h2>The record</h2><p class="note">For each model: this season’s live bets, and the best-rated setups with their backtest on past seasons. “We expect” is our cautious forecast, lower than the backtest on purpose.</p><div class="hm-sports">' +
      HSPORTS.map(homeSport).join("") + "</div></section>" +
      '<section class="hm-sec"><h2>How we keep it honest</h2><div class="hm-trust">' +
      "<div><b>Held-out seasons</b><span>Every setup is built on older seasons, then checked once on recent seasons it never saw. If it fails there, it doesn’t go on the card.</span></div>" +
      "<div><b>Cautious win rates</b><span>Backtests flatter. We pull every record toward break-even, more for small samples, and rate the setup on that lower number.</span></div>" +
      "<div><b>Every bet in public</b><span>The Record tab lists every bet we posted this season with its result, free for everyone. Losing weeks stay up.</span></div>" +
      "<div><b>Beating the closing line</b><span>We track whether our number beat the final line, the earliest sign an edge is real. It shows up over dozens of bets; win–loss takes hundreds.</span></div>" +
      "</div></section>" +
      '<section class="hm-sec"><h2>What members get</h2><div class="hm-get">' +
      '<div class="mem"><h3>Members <span class="chip2">Full access</span></h3><ul>' +
      "<li>Every pick in all four sports, with its star rating and stake</li>" +
      "<li>The number each bet is still good to, so you know when to pass</li>" +
      "<li>Our line on every game, not just the picks, plus the NBA 10,000-sim board</li>" +
      "<li>Live grading as games finish, and My bets to track your own</li>" +
      "</ul></div>" +
      '<div class="free"><h3>Free for everyone</h3><ul>' +
      "<li>Every past card in full, once its games are done</li><li>The full record of every bet, week by week</li><li>Team rankings for every sport</li><li>How each setup is rated, with its backtest</li>" +
      "</ul></div></div></section>" +
      '<section class="hm-final"><div><h2>Bet with a tested edge</h2><p>Expect 55–58% over hundreds of bets, not 70% in a week. That’s where the best bettors live.</p></div>' + homeCta("end") + "</section>" +
      '<p class="hm-foot">Past results don’t promise future ones. Backtests use the lines that were available at the time. Bets grade at −110 unless a price is shown. For entertainment and research, not financial advice. 21+. If gambling stops being fun, call 1-800-GAMBLER.' + legalLinks() + "</p>" +
      "</div>";
    var slot = el.querySelector("#gteHeroSlot"); if (slot) { slot.replaceWith(HERO.el); HERO.load(); }
    bindLock(el);
  }
  function showHome(on, auto) {
    state.home = !!on; state.homeAuto = !!(on && auto);
    document.body.classList.toggle("on-home", state.home);
    var el = document.getElementById("homeView"); if (el) el.hidden = !state.home;
    try {
      if (state.home && location.hash !== "#home") history.replaceState(null, "", "#home");
      else if (!state.home && location.hash === "#home") history.replaceState(null, "", location.pathname + location.search);
    } catch (e) { /* file:// */ }
    if (state.home) { loadHome(); renderHome(); }
    else render();
  }
  document.getElementById("homeView").addEventListener("click", function (e) {
    var b = e.target.closest && e.target.closest("[data-hgo],[data-hsport]"); if (!b) return;
    var sp = b.getAttribute("data-hsport"), v = b.getAttribute("data-hview") || b.getAttribute("data-hgo") || "week";
    if (v === "week" && state.sport === "nba") v = "picks";
    if (sp === "nba" && v === "week") v = "picks";
    state.view = v; state.game = null; showHome(false);
    if (sp && sp !== state.sport) { setSport(sp); storeSet("gte.sport", sp); loadMode(); rateCache = null; boot(); }
    window.scrollTo(0, 0);
  });
  document.getElementById("logoLink").addEventListener("click", function (e) { e.preventDefault(); showHome(true); window.scrollTo(0, 0); });
  var ss = storeGet("gte.sport");
  setSport(/nba/.test(location.hash) || ss === "nba" ? "nba" : /nfl/.test(location.hash) || ss === "nfl" ? "nfl" : /cbb/.test(location.hash) || ss === "cbb" ? "cbb" : "cfb");
  loadMode();

  try { t3Init(); } catch (e) { /* the new look must never stop the page */ }
  boot();
  afterCheckout();
  if (/^#(terms|privacy|refunds|contact)$/.test(location.hash)) setTimeout(function () { openLegal(location.hash.slice(1)); }, 0);
  if (location.hash === "#home") showHome(true);
  else if (!location.hash && storeGet("gte.member") !== "1") showHome(true, true);
})();
/* GainTheEdge: read VSiN betting-splits screenshots in the browser (Dec 1 2026).
 * Layout: each sport section starts with a header band (black label on the left, then a colored bar split into 9 equal
 * columns: SPREAD HANDLE BETS | TOTAL HANDLE BETS | MONEY HANDLE BETS). Green bar = DraftKings, blue bar = Circa.
 * Each team row has light-gray number boxes in the SPREAD / TOTAL / MONEY columns; two rows make a game (away on top).
 * Text is read cell by cell with the PP-OCRv3 recognition model (onnxruntime-web), restricted to plain ASCII.
 * Works the same in Node (tests) and the browser: images are {width, height, data: RGBA bytes}.
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.GTESplitsOCR = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  var COLS = ["sp", "sh", "sb", "t", "th", "tb", "ml", "mh", "mb"];

  function lum(d, i) { return 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]; }
  function sat(d, i) {
    var r = d[i], g = d[i + 1], b = d[i + 2], mx = Math.max(r, g, b), mn = Math.min(r, g, b);
    return mx < 70 ? 0 : (mx - mn) / mx;
  }
  // "Box gray": the fill of the SPREAD/TOTAL/MONEY boxes, about (220-235, 221-236, 225-240), not white, not colored.
  function boxGray(d, i) {
    var r = d[i], g = d[i + 1], b = d[i + 2], mx = Math.max(r, g, b), mn = Math.min(r, g, b);
    return mn >= 205 && mx <= 242 && mx - mn <= 16;
  }

  // ------------------------------------------------------------------ layout
  function findBands(img) {
    var W = img.width, H = img.height, d = img.data, rows = [];
    for (var y = 0; y < H; y++) {
      var n = 0, gsum = 0, bsum = 0, rsum = 0, xs = -1, xe = -1, o = y * W * 4;
      for (var x = 0; x < W; x += 2) {
        var i = o + x * 4;
        if (sat(d, i) > 0.33) { n++; rsum += d[i]; gsum += d[i + 1]; bsum += d[i + 2]; if (xs < 0) xs = x; xe = x; }
      }
      rows.push(n * 2 > W * 0.28 ? { y: y, xs: xs, xe: xe, hue: gsum > bsum && gsum > rsum ? "g" : bsum > gsum && bsum > rsum ? "b" : "r" } : null);
    }
    var bands = [], cur = null;
    for (y = 0; y < H; y++) {
      var r = rows[y];
      if (r && cur && y - cur.y1 <= 2 && r.hue === cur.hue) { cur.y1 = y; cur.xsL.push(r.xs); cur.xeL.push(r.xe); }
      else if (r) { cur = { y0: y, y1: y, hue: r.hue, xsL: [r.xs], xeL: [r.xe] }; bands.push(cur); }
    }
    var med = function (a) { a = a.slice().sort(function (p, q) { return p - q; }); return a[a.length >> 1]; };
    var out = [];
    bands.forEach(function (b) {
      var h = b.y1 - b.y0 + 1;
      if (h < 8 || h > 90 || b.hue === "r") return;
      // The colored bar's true edges: walk the band's middle row from its median extent.
      var ym = (b.y0 + b.y1) >> 1, o = ym * W * 4, xs = med(b.xsL), xe = med(b.xeL);
      while (xs > 0 && sat(d, o + (xs - 1) * 4) > 0.33) xs--;
      while (xe < W - 1 && sat(d, o + (xe + 1) * 4) > 0.33) xe++;
      // ...but the bar has white words in it: take the outermost colored pixels of the middle row.
      var cnt = 0; for (var x = xs; x <= xe; x++) if (sat(d, o + x * 4) > 0.33) cnt++;
      if (cnt < (xe - xs) * 0.55) return;
      // A black label area must sit just left of the bar (that's what makes it a splits header, not an ad).
      var dark = 0, tot = 0, lw = Math.round((xe - xs) * 0.25);
      for (x = Math.max(0, xs - lw); x < xs - 3; x++) { tot++; if (lum(d, o + x * 4) < 70) dark++; }
      if (!tot || dark / tot < 0.6) return;
      // the label's left edge: walk left along a row near the band's top (above the white label text), allowing small gaps
      var ot = (b.y0 + 2) * W * 4, left = xs - 3, miss = 0;
      while (left > 0 && miss < 4) { if (lum(d, ot + (left - 1) * 4) < 90) miss = 0; else miss++; left--; }
      left += miss;
      out.push({ y0: b.y0, y1: b.y1, xs: xs, xe: xe, left: left, book: b.hue === "g" ? "DK" : "CIRCA" });
    });
    return out;
  }

  // Team rows under one band: runs of "box gray" in the SPREAD, TOTAL and MONEY columns at once.
  function findRows(img, band, yEnd) {
    var W = img.width, d = img.data, cw = (band.xe - band.xs) / 9, bh = band.y1 - band.y0 + 1;
    var cols = [0, 3, 6].map(function (k) { var c = band.xs + cw * (k + 0.5); return [Math.round(c - cw * 0.28), Math.round(c + cw * 0.28)]; });
    var on = [];
    for (var y = band.y1 + 1; y < yEnd; y++) {
      var ok = 0, o = y * W * 4;
      for (var k = 0; k < 3; k++) {
        var n = 0, t = 0;
        for (var x = cols[k][0]; x <= cols[k][1]; x++) { t++; if (boxGray(d, o + x * 4)) n++; }
        if (n / t > 0.35) ok++;
      }
      on.push(ok >= 2 ? 1 : 0);
    }
    var rows = [], s = -1, gapRows = 0;
    for (var i = 0; i <= on.length; i++) {
      if (i < on.length && on[i]) { if (s < 0) s = i; gapRows = 0; continue; }
      if (s >= 0) {
        var y0 = band.y1 + 1 + s, y1 = band.y1 + i, h = y1 - y0 + 1;
        // a box is roughly the band's height (0.45x-1.6x); thin full-width separators are much shorter
        if (h >= bh * 0.45 && h <= bh * 1.8) rows.push({ y0: y0, y1: y1 });
        s = -1;
      }
      gapRows++;
      if (rows.length && gapRows > bh * 3.5) break;          // end of the table
    }
    return rows;
  }

  function layout(img) {
    var bands = findBands(img), secs = [];
    for (var i = 0; i < bands.length; i++) {
      var b = bands[i], end = i + 1 < bands.length ? bands[i + 1].y0 : img.height;
      secs.push({ band: b, rows: findRows(img, b, end) });
    }
    var books = {}; bands.forEach(function (b) { books[b.book] = (books[b.book] || 0) + 1; });
    var book = Object.keys(books).sort(function (a, c) { return books[c] - books[a]; })[0] || null;
    return { book: book, sections: secs };
  }

  // ------------------------------------------------------------------ crops
  function crop(img, x0, y0, x1, y1) {
    x0 = Math.max(0, Math.round(x0)); y0 = Math.max(0, Math.round(y0));
    x1 = Math.min(img.width, Math.round(x1)); y1 = Math.min(img.height, Math.round(y1));
    var w = Math.max(1, x1 - x0), h = Math.max(1, y1 - y0), out = new Uint8ClampedArray(w * h * 4);
    for (var y = 0; y < h; y++) out.set(img.data.subarray(((y0 + y) * img.width + x0) * 4, ((y0 + y) * img.width + x0 + w) * 4), y * w * 4);
    return { width: w, height: h, data: out };
  }
  // The dark text inside a region (box fills, white, light borders excluded): {x0,y0,x1,y1} or null.
  function textBox(img, x0, y0, x1, y1, thr, noColor) {
    x0 = Math.max(0, Math.round(x0)); y0 = Math.max(0, Math.round(y0)); x1 = Math.min(img.width, Math.round(x1)); y1 = Math.min(img.height, Math.round(y1));
    var d = img.data, W = img.width, bx0 = 1e9, by0 = 1e9, bx1 = -1, by1 = -1, colN = [];
    for (var y = y0; y < y1; y++) for (var x = x0; x < x1; x++) {
      var ii = (y * W + x) * 4;
      if (lum(d, ii) < thr && !(noColor && sat(d, ii) > 0.3)) { if (x < bx0) bx0 = x; if (x > bx1) bx1 = x; if (y < by0) by0 = y; if (y > by1) by1 = y; }
    }
    return bx1 < 0 ? null : { x0: bx0, y0: by0, x1: bx1 + 1, y1: by1 + 1 };
  }
  // The sign of a number from the shape of its first glyph: "-" is a short flat bar, "+" a cross about half the digit
  // height, a digit is full height. The recognizer often drops these tiny signs; the shape is reliable.
  function signOf(img, tb) {
    if (!tb) return null;
    var d = img.data, W = img.width, T = 205, x, y, start = -1, end = -1;
    var dark = function (x, y) { var i = (y * W + x) * 4; return lum(d, i) < T && sat(d, i) <= 0.3; };
    var y0 = tb.y0 - 1, y1 = tb.y1 + 1;
    for (x = tb.x0 - 1; x < tb.x1 + 1; x++) {
      var any = false; for (y = y0; y < y1; y++) if (dark(x, y)) { any = true; break; }
      if (any && start < 0) start = x;
      if (!any && start >= 0) { end = x; break; }
    }
    if (start < 0) return null; if (end < 0) end = tb.x1;
    var gy0 = 1e9, gy1 = -1, ty0 = 1e9, ty1 = -1;
    for (x = start; x < end; x++) for (y = y0; y < y1; y++) if (dark(x, y)) { if (y < gy0) gy0 = y; if (y > gy1) gy1 = y; }
    for (x = tb.x0; x < tb.x1; x++) for (y = y0; y < y1; y++) if (dark(x, y)) { if (y < ty0) ty0 = y; if (y > ty1) ty1 = y; }
    var gh = gy1 - gy0 + 1, gw = end - start, r = gh / Math.max(1, ty1 - ty0 + 1);
    if (gw > (ty1 - ty0 + 1) * 1.1) return "";            // glyphs ran together: no call
    if (r <= 0.36) return "-";
    if (r < 0.8) return "+";
    return "";
  }
  // Every cell to read: the band label, then each row's name and the numbers we use (money handle/bets are skipped).
  var READ = { sp: 1, sh: 1, sb: 1, t: 1, th: 1, tb: 1, ml: 1 };
  function cells(img, L, only) {
    var list = [];
    L.sections.forEach(function (S, si) {
      var b = S.band, cw = (b.xe - b.xs) / 9, lw = b.xs - b.left;
      if (only === "labels") { list.push({ si: si, ri: -1, key: "label", img: invertIf(crop(img, b.left + 2, b.y0, b.xs - 2, b.y1 + 1)) }); return; }
      if (only && !only[si]) return;
      S.rows.forEach(function (r, ri) {
        var h = r.y1 - r.y0 + 1, pad = Math.round(h * 0.3);
        var nb = textBox(img, b.left + lw * 0.2, r.y0 - pad, b.xs - 2, r.y1 + pad + 1, 175);
        if (nb) { var m = (nb.y1 - nb.y0) * 0.35; list.push({ si: si, ri: ri, key: "name", img: crop(img, nb.x0 - m, nb.y0 - m, nb.x1 + m, nb.y1 + m) }); }
        for (var k = 0; k < 9; k++) {
          if (!READ[COLS[k]]) continue;
          var c = b.xs + cw * (k + 0.5), tb = textBox(img, c - cw * 0.45, r.y0 - 1, c + cw * 0.45, r.y1 + 2, 150, true);
          if (!tb) continue;
          var th = tb.y1 - tb.y0, mx = th * 0.45, my = th * 0.4;
          var cell = { si: si, ri: ri, key: COLS[k], img: decolor(crop(img, tb.x0 - mx, tb.y0 - my, tb.x1 + mx, tb.y1 + my)) };
          if (k === 0 || k === 6) cell.sign = signOf(img, tb);
          list.push(cell);
        }
      });
    });
    return list;
  }
  function decolor(c) {                                  // the little red/green arrows next to numbers -> white
    var d = c.data; for (var i = 0; i < d.length; i += 4) if (sat(d, i) > 0.3) { d[i] = d[i + 1] = d[i + 2] = 255; }
    return c;
  }
  function invertIf(c) {                                  // white-on-black label -> black-on-white (reads better)
    var d = c.data, s = 0; for (var i = 0; i < d.length; i += 4) s += lum(d, i);
    if (s / (d.length / 4) < 128) for (i = 0; i < d.length; i += 4) { d[i] = 255 - d[i]; d[i + 1] = 255 - d[i + 1]; d[i + 2] = 255 - d[i + 2]; }
    return c;
  }

  // ------------------------------------------------------------------ recognition (PP-OCRv3 rec, CTC)
  var ALLOWED = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789%+-.,()&'/: ";
  function Reader(ort, session, chars) {
    this.ort = ort; this.s = session;
    this.chars = ["blank"].concat(chars, [" "]);
    var ok = {}; for (var i = 0; i < ALLOWED.length; i++) ok[ALLOWED[i]] = 1;
    this.allow = []; for (i = 0; i < this.chars.length; i++) if (i === 0 || ok[this.chars[i]]) this.allow.push(i);
  }
  Reader.prototype.tensor = function (batch, W) {
    var H = 48, n = batch.length, f = new Float32Array(n * 3 * H * W);
    batch.forEach(function (c, bi) {
      var w = Math.min(W, Math.max(1, Math.ceil(H * c.width / c.height))), sx = c.width / w, sy = c.height / H, d = c.data;
      for (var y = 0; y < H; y++) {
        var fy = (y + 0.5) * sy - 0.5, y0 = Math.max(0, Math.floor(fy)), y1 = Math.min(c.height - 1, y0 + 1), wy = Math.max(0, fy - y0);
        for (var x = 0; x < w; x++) {
          var fx = (x + 0.5) * sx - 0.5, x0 = Math.max(0, Math.floor(fx)), x1 = Math.min(c.width - 1, x0 + 1), wx = Math.max(0, fx - x0);
          for (var ch = 0; ch < 3; ch++) {
            var a = d[(y0 * c.width + x0) * 4 + ch], b2 = d[(y0 * c.width + x1) * 4 + ch], c2 = d[(y1 * c.width + x0) * 4 + ch], e = d[(y1 * c.width + x1) * 4 + ch];
            var v = (a * (1 - wx) + b2 * wx) * (1 - wy) + (c2 * (1 - wx) + e * wx) * wy;
            f[((bi * 3 + (2 - ch)) * H + y) * W + x] = (v / 255 - 0.5) / 0.5;      // model expects BGR
          }
        }
      }
      // rapidocr pads with zeros (= mid gray after normalizing): leave the rest of the row at 0
    });
    return new this.ort.Tensor("float32", f, [n, 3, H, W]);
  };
  Reader.prototype.decode = function (out, n) {
    var dims = out.dims, T = dims[1], C = dims[2], data = out.data, res = [];
    for (var b = 0; b < n; b++) {
      var s = "", last = -1, ps = 0, pn = 0;
      for (var t = 0; t < T; t++) {
        var o = (b * T + t) * C, best = 0, bv = -1e9;
        for (var k = 0; k < this.allow.length; k++) { var j = this.allow[k], v = data[o + j]; if (v > bv) { bv = v; best = j; } }
        if (best !== 0 && best !== last) { s += this.chars[best]; ps += bv; pn++; }
        last = best;
      }
      res.push({ text: s.trim(), score: pn ? ps / pn : 0 });
    }
    return res;
  };
  Reader.prototype.read = async function (crops, onProgress) {
    var idx = crops.map(function (c, i) { return i; }), self = this, out = new Array(crops.length), done = 0;
    idx.sort(function (a, b) { return crops[a].width / crops[a].height - crops[b].width / crops[b].height; });
    var B = 16;
    for (var i = 0; i < idx.length; i += B) {
      var part = idx.slice(i, i + B), batch = part.map(function (k) { return crops[k]; });
      var mr = Math.max.apply(null, batch.map(function (c) { return c.width / c.height; }).concat([3.2]));
      var W = Math.min(1600, Math.ceil(48 * mr / 8) * 8);
      var feeds = {}; feeds[self.s.inputNames[0]] = self.tensor(batch, W);
      var r = await self.s.run(feeds), o = r[self.s.outputNames[0]];
      self.decode(o, batch.length).forEach(function (v, j) { out[part[j]] = v; });
      done += part.length; if (onProgress) onProgress(done, crops.length);
      await new Promise(function (r) { setTimeout(r, 0); });     // let the page breathe between batches
    }
    return out;
  };

  // ------------------------------------------------------------------ turning text into numbers
  function pct(t) {
    var m = String(t || "").replace(/\s/g, "").match(/^(\d{1,3})%/);
    if (!m) { m = String(t || "").replace(/\s/g, "").match(/^(\d{1,3})$/); if (!m) return null; }
    var v = +m[1]; return v <= 100 ? v : null;
  }
  function line(t) {                                     // a spread or total: "-3.5", "+10", "0", "PK"
    var s = String(t || "").replace(/\s/g, "").replace(/,/g, "").replace(/^[^0-9+\-.P]+/, "");
    if (/^PK/i.test(s)) return { sign: "", v: 0 };
    var m = s.match(/^([+-]?)(\d{1,3}(?:\.5)?)(?![0-9])/);
    return m ? { sign: m[1], v: +m[2] } : null;
  }
  function money(t, shape) {
    var s = String(t || "").replace(/\s/g, "").replace(/[,.]/g, ""), m = s.match(/^([+-]?)(\d{3,5})$/);
    if (!m) return null;
    var sign = shape === "-" || shape === "+" ? shape : m[1];
    if (!sign) return null;
    var v = +m[2]; if (shape && !m[1] && v >= 1000 && /^[14]/.test(m[2]) && v > 3000) v = +m[2].slice(1);   // "+" read as a digit
    return (sign === "-" ? -1 : 1) * v;
  }
  // Possible spread magnitudes for one cell: what was read, and, when the shape says there's a sign but the text starts
  // with a digit, the same number without its first digit (the sign read as "4", "1" or "7").
  function mags(t, shape) {
    var s = String(t || "").replace(/\s/g, "").replace(/,/g, ""), out = [];
    if (/^PK/i.test(s)) return [0];
    var m = s.match(/^([+-]?)(\d{1,3}(?:\.5)?)(?![0-9])/); if (!m) return out;
    var v = +m[2]; if (v <= 60) out.push(v);
    if ((shape === "+" || shape === "-") && !m[1] && m[2].length >= 2) {
      var w = +m[2].slice(1); if (!isNaN(w) && w <= 60 && m[2].slice(1)[0] !== ".") out.push(w);
    }
    return out;
  }
  function pair(ta, tb, what, issues, sa, sb) {
    var a = pct(ta), b = pct(tb);
    if (a != null && b != null && Math.abs(a + b - 100) <= 1) return [a, b];
    if (a != null && b != null) {                        // one of them is misread: keep the clearer read, flag it
      issues.push(what + " didn't add to 100 (" + a + " + " + b + "), check");
      return (sa || 0) >= (sb || 0) ? [a, 100 - a] : [100 - b, b];
    }
    if (a != null) return [a, 100 - a];
    if (b != null) return [100 - b, b];
    issues.push(what + " not read"); return [null, null];
  }
  function sportOf(label) {
    var u = String(label || "").toUpperCase().replace(/\s/g, "");
    if (/^NFL/.test(u)) return "nfl";
    if (/^(CFB|NCAAF)/.test(u)) return "cfb";
    if (/^NBA/.test(u)) return "nba";
    if (/^(CBB|NCAAB|NCAAM|CBK)/.test(u)) return "cbb";
    return null;
  }
  function dateOf(label, now) {                          // "CFB - SATURDAY, NOV 28" -> "2026-11-28"
    var m = String(label || "").toUpperCase().match(/(JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC)[A-Z]*\.?\s*(\d{1,2})/);
    if (!m) return null;
    var mo = "JANFEBMARAPRMAYJUNJULAUGSEPOCTNOVDEC".indexOf(m[1]) / 3, now2 = now || new Date(), y = now2.getFullYear();
    if (mo === 0 && now2.getMonth() === 11) y++; if (mo === 11 && now2.getMonth() === 0) y--;
    return y + "-" + String(mo + 1).padStart(2, "0") + "-" + String(+m[2]).padStart(2, "0");
  }
  // One game from its two rows (top = away on VSiN). Home spread: - = home favored.
  function probit(p) {                                   // inverse normal CDF (Acklam), enough for this
    var a = [-39.69683028665376, 220.9460984245205, -275.9285104469687, 138.357751867269, -30.66479806614716, 2.506628277459239],
        b = [-54.47609879822406, 161.5858368580409, -155.6989798598866, 66.80131188771972, -13.28068155288572],
        c = [-0.007784894002430293, -0.3223964580411365, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783],
        e = [0.007784695709041462, 0.3224671290700398, 2.445134137142996, 3.754408661907416], q, r;
    p = Math.min(0.995, Math.max(0.005, p));
    if (p < 0.02425) { q = Math.sqrt(-2 * Math.log(p)); return (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((e[0] * q + e[1]) * q + e[2]) * q + e[3]) * q + 1); }
    if (p > 1 - 0.02425) return -probit(1 - p);
    q = p - 0.5; r = q * q;
    return (((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
  }
  function altMags(m) {                                  // readings one glyph away: 1<->7, a lost or extra leading digit
    var s = String(m), out = [m], sw = { "1": "7", "7": "1" };
    for (var i = 0; i < s.length; i++) if (sw[s[i]]) out.push(+(s.slice(0, i) + sw[s[i]] + s.slice(i + 1)));
    if (s.length >= 2 && s[1] !== ".") out.push(+s.slice(1));
    return out.filter(function (v) { return !isNaN(v) && v <= 60; });
  }
  function game(A, B, sport) {
    var issues = [], g = { away: A.name, home: B.name, issues: issues };
    var sb = pair(A.sb, B.sb, "spread bets", issues, A.sb_score, B.sb_score), sh = pair(A.sh, B.sh, "spread money", issues, A.sh_score, B.sh_score);
    var tb = pair(A.tb, B.tb, "total bets", issues, A.tb_score, B.tb_score), th = pair(A.th, B.th, "total money", issues, A.th_score, B.th_score);
    g.sp_away_bets = sb[0]; g.sp_home_bets = sb[1]; g.sp_away_money = sh[0]; g.sp_home_money = sh[1];
    g.tot_over_bets = tb[0]; g.tot_under_bets = tb[1]; g.tot_over_money = th[0]; g.tot_under_money = th[1];
    // Spread: the magnitude both rows agree on, the sign from the glyph shapes (then the moneyline).
    var ca = mags(A.sp, A.sp_sign), cb = mags(B.sp, B.sp_sign), mag = null;
    var common = ca.filter(function (v) { return cb.indexOf(v) >= 0; });
    if (common.length) mag = common[0];
    else if (ca.length || cb.length) { mag = (ca.length ? ca : cb)[0]; issues.push("the two spreads differ (" + (A.sp || "?") + " / " + (B.sp || "?") + ")"); }
    // Who's favored: every clue votes (glyph shapes, the signs the model read, both moneylines). + = home favored.
    var vote = 0, against = 0, votes = [];
    function v(sign, homeRow, w) { if (sign !== "-" && sign !== "+") return; var x = ((sign === "-") === homeRow ? 1 : -1) * w; votes.push(x); vote += x; }
    var lead = function (t) { t = String(t || "").trim(); return t[0] === "-" || t[0] === "+" ? t[0] : null; };
    v(A.sp_sign, false, 1); v(B.sp_sign, true, 1); v(lead(A.sp), false, 0.7); v(lead(B.sp), true, 0.7);
    v(A.ml_sign, false, 0.8); v(B.ml_sign, true, 0.8); v(lead(A.ml), false, 0.6); v(lead(B.ml), true, 0.6);
    votes.forEach(function (x) { if (vote && (x > 0) !== (vote > 0)) against += Math.abs(x); });
    var tot = votes.reduce(function (a, x) { return a + Math.abs(x); }, 0);
    var sg = vote > 0 ? -1 : vote < 0 ? 1 : null;          // +1: home spread positive (away favored)
    if (sg != null && mag && against >= tot / 3) issues.push("check who's favored (the signs disagree)");
    var ma = money(A.ml, A.ml_sign), mb = money(B.ml, B.ml_sign);
    // The moneyline implies a spread (football ~14 pts per standard deviation, basketball ~11-12). A read far from it is
    // probably a misread digit (this font's 7 looks like a 1): offer the closest reading and flag it.
    if (ma != null && mb != null && (ma < 0) !== (mb < 0) && mag != null && mag !== 0) {
      var ip = function (m) { return m < 0 ? -m / (-m + 100) : 100 / (m + 100); };
      var pf = Math.max(ip(ma), ip(mb)) / (ip(ma) + ip(mb)), sd = sport === "nba" ? 12 : sport === "cbb" ? 11 : 14;
      var imp = sd * probit(pf), cand = altMags(mag);
      if (Math.abs(mag - imp) > Math.max(3, imp * 0.4)) {
        var best = cand.reduce(function (p, q) { return Math.abs(q - imp) < Math.abs(p - imp) ? q : p; }, mag);
        issues.push("spread read as " + mag + (best !== mag ? ", using " + best : "") + " (the moneyline suggests about " + Math.round(imp) + "), check");
        mag = best;
      }
    }
    if (mag === 0) g.sp_home_line = 0;
    else if (mag != null && sg != null) {
      g.sp_home_line = sg * mag;
    } else { g.sp_home_line = null; issues.push("spread not read"); }
    var ta = line(A.t), tb2 = line(B.t);
    g.total_line = ta && tb2 && ta.v === tb2.v ? ta.v : ta && !tb2 ? ta.v : tb2 && !ta ? tb2.v : ta && tb2 ? null : null;
    if (ta && tb2 && ta.v !== tb2.v) issues.push("the two totals differ (" + A.t + " / " + B.t + ")");
    if (g.total_line == null && !(ta && tb2 && ta.v !== tb2.v)) issues.push("total not read");
    if (g.total_line != null && (g.total_line < 20 || g.total_line > 300)) { issues.push("total looks wrong (" + g.total_line + ")"); }
    g.ml_away = ma; g.ml_home = mb;
    return g;
  }
  function cleanName(t) {
    return String(t || "").replace(/\(\s*\d+\s*\)?/g, " ").replace(/^[^A-Za-z]+/, "").replace(/\s+/g, " ").trim();
  }
  function assemble(L, texts, cellList, now) {
    var by = {};
    cellList.forEach(function (c, i) { (by[c.si] = by[c.si] || {})[c.ri] = by[c.si][c.ri] || {}; by[c.si][c.ri][c.key] = texts[i].text; by[c.si][c.ri][c.key + "_score"] = texts[i].score; if (c.sign != null) by[c.si][c.ri][c.key + "_sign"] = c.sign; });
    return L.sections.map(function (S, si) {
      var label = (by[si] && by[si][-1] && by[si][-1].label) || "", rows = S.rows.map(function (r, ri) {
        var o = (by[si] && by[si][ri]) || {}; o.name = cleanName(o.name); o.y = r.y0; return o;
      });
      var games = [];
      for (var i = 0; i + 1 < rows.length; i += 2) { var g = game(rows[i], rows[i + 1], sportOf(label)); g.y = rows[i].y; games.push(g); }
      var sec = { label: label, sport: sportOf(label), date: dateOf(label, now), book: S.band.book, games: games };
      if (rows.length % 2) sec.warn = "odd number of team rows (" + rows.length + "): one row may be missing";
      return sec;
    });
  }


  // ------------------------------------------------------------------ matching VSiN names to a schedule
  // VSiN writes "C Michigan Chippewas", "Ball ST Cardinals", "LA Monroe Warhawks"; ESPN has location, displayName,
  // shortDisplayName, abbreviation. Teams: [{id, names: [strings], mascot}]; games: [{id, away: team, home: team}].
  function nrm(t) {
    return String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/&/g, " and ").replace(/['.]/g, "")
      .replace(/\s+/g, " ").trim();
  }
  var EXP = { c: "central", n: "northern", s: "southern", e: "eastern", w: "western", st: "state", so: "southern", no: "northern",
              ark: "arkansas", fla: "florida", fl: "florida", la: "louisiana", ga: "georgia", tenn: "tennessee", miss: "mississippi",
              mich: "michigan", ill: "illinois", ky: "kentucky", wash: "washington", ariz: "arizona", colo: "colorado", okla: "oklahoma",
              conn: "connecticut", mass: "massachusetts", ind: "indiana", int: "international", intl: "international", univ: "university" };
  function forms(t) {
    var n = nrm(t), toks = n.split(/[^a-z0-9]+/).filter(Boolean);
    var ex = toks.map(function (w) { return EXP[w] || w; }).join("");
    return [toks.join(""), ex, ex.replace(/state/g, "st"), toks.join("").replace(/state/g, "st")];
  }
  function bigrams(s) { var o = {}; for (var i = 0; i < s.length - 1; i++) { var b = s.substr(i, 2); o[b] = (o[b] || 0) + 1; } return o; }
  function dice(a, b) {
    if (!a || !b) return 0; if (a === b) return 1;
    var A = bigrams(a), B = bigrams(b), n = 0, na = 0, nb = 0, k;
    for (k in A) { na += A[k]; if (B[k]) n += Math.min(A[k], B[k]); } for (k in B) nb += B[k];
    return na + nb ? 2 * n / (na + nb) : 0;
  }
  function teamScore(vs, team) {
    var V = forms(vs), best = 0;
    (team.names || []).forEach(function (c) {
      forms(c).forEach(function (cf) {
        V.forEach(function (vf) {
          best = Math.max(best, dice(vf, cf), dice(vf.slice(0, cf.length + 1), cf) * (cf.length >= 4 ? 0.97 : 0.8));
          if (cf.length >= 4 && vf.indexOf(cf) === 0) best = Math.max(best, 0.97);
        });
      });
    });
    if (team.mascot) { var m = forms(team.mascot)[0]; if (m.length >= 4 && forms(vs)[0].indexOf(m) >= 0) best = Math.min(1.2, best + 0.25); }
    return best;
  }
  // Best schedule game for each VSiN game: {game, flipped, score, sure}. sure = clearly better than the next best.
  function matchGames(vgames, sched) {
    return vgames.map(function (v) {
      var scored = sched.map(function (g) {
        var a = teamScore(v.away, g.away), h = teamScore(v.home, g.home), a2 = teamScore(v.away, g.home), h2 = teamScore(v.home, g.away);
        return (a + h >= a2 + h2 - 0.05) ? { game: g, flipped: false, score: a + h, lo: Math.min(a, h) }
                                         : { game: g, flipped: true, score: a2 + h2 - 0.05, lo: Math.min(a2, h2) };
      }).sort(function (x, y) { return y.score - x.score; });
      var b = scored[0], n2 = scored[1];
      if (!b) return { game: null, score: 0, sure: false, options: [] };
      b.sure = b.score >= 1.15 && b.lo >= 0.5 && (!n2 || b.score - n2.score >= 0.25);
      b.options = scored.slice(0, 6).map(function (x) { return x.game; });
      return b;
    });
  }
  // ------------------------------------------------------------------ the whole thing
  async function readBoard(img, reader, opts) {
    opts = opts || {};
    var L = layout(img);
    // 1) the section labels, to skip sports we don't post (NHL, soccer...)
    var labels = cells(img, L, "labels");
    var lt = await reader.read(labels.map(function (c) { return c.img; }));
    var only = {}; labels.forEach(function (c, i) { if (sportOf(lt[i].text)) only[c.si] = 1; });
    // 2) every cell of those sections
    var list = cells(img, L, only);
    var texts = await reader.read(list.map(function (c) { return c.img; }), opts.onProgress);
    var all = labels.concat(list), allT = lt.concat(texts);
    var secs = assemble(L, allT, all, opts.now).filter(function (s, i) { return only[i]; });
    return { book: L.book, sections: secs, raw: opts.keepRaw ? { list: all, texts: allT } : null };
  }

  return { layout: layout, findBands: findBands, cells: cells, Reader: Reader, readBoard: readBoard, assemble: assemble,
           game: game, matchGames: matchGames, teamScore: teamScore, pct: pct, line: line, money: money, sportOf: sportOf, dateOf: dateOf, cleanName: cleanName };
});
