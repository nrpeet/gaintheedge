"""GainTheEdge social poster: the GTE Free Play of the Day and its result, on X and Instagram.

Runs on GitHub Actions (.github/workflows/social.yml) from a checkout of the website repository.

    python social_post.py run      # what the workflow runs: posts a Free Play you published, and the result of any finished one
    python social_post.py need     # quick check (no browser): is there anything to post right now? prints yes / no
    python social_post.py recap    # (optional, not scheduled) yesterday's results in every sport
    python social_post.py test     # builds the images and the post text, posts nothing

How it works (Dec 14 2026)
  * On the site (logged in as the owner, listed in the Supabase table site_admins) tap "Free Play" on one of today's bets.
    The studio shows the post image and captions; Publish saves them to the Supabase table free_pick_choice. Supabase then
    pings this workflow (see free_play_setup.sql), so it posts within a minute or two; the 15-minute schedule is the backup.
  * The image is drawn by the website's own code (window.gtePotdImage in gte.js), so it is exactly the preview you saw.
  * Once the game is final (the site grades it from ESPN, as members see it), the result is posted with its own image and
    caption: wins, losses and pushes alike. Every Free Play and its result go into data/social/free_picks.json (public: the
    home page shows the Free Play record).
  * If you don't choose one, nothing is posted (GitHub variable SOCIAL_FALLBACK=random brings back an automatic 3-star+ pick
    at 5pm ET).
  * Images are saved under social/img/ in the repo; Instagram fetches them from the public repo (JPEG, as Instagram requires).

Secrets (GitHub repo -> Settings -> Secrets and variables -> Actions). Each one is only ever sent to its own service:
  SUPABASE_URL, SUPABASE_SERVICE_KEY            -> your Supabase project only
  X_CLIENT_ID, X_CLIENT_SECRET, X_REFRESH_TOKEN  -> api.x.com only (OAuth 2.0; leave out to skip X)
    (older X apps can use X_API_KEY, X_API_SECRET, X_ACCESS_TOKEN, X_ACCESS_SECRET instead)
  IG_USER_ID, IG_ACCESS_TOKEN                   -> graph.instagram.com / graph.facebook.com only (leave out to skip Instagram)
The Instagram token is kept fresh automatically in the Supabase table social_tokens, and so is X's refresh token
(X hands out a new one every time it's used).
"""
import datetime as dt
import functools
import http.server
import json
import hashlib
import os
import random
import shutil
import socketserver
import subprocess
import sys
import tempfile
import threading
import time
import urllib.parse

import requests

ROOT = os.getcwd()
SOCIAL = os.path.join(ROOT, "data", "social")
IMG = os.path.join(ROOT, "social", "img")
SITE_URL = os.environ.get("SITE_URL", "https://gaintheedge.io").rstrip("/")
SITE_HOST = urllib.parse.urlparse(SITE_URL).netloc or "gaintheedge.io"
SPORTS = {"cfb": ("NCAAF", "data"), "nfl": ("NFL", "data/nfl"), "nba": ("NBA", "data/nba"), "cbb": ("NCAAB", "data/cbb")}
ORDER = ["nfl", "cfb", "nba", "cbb"]
MIN_STARS = 3
LEAD_MIN = 30                         # an automatic free pick must start at least this many minutes after it's posted
CHOSEN_LEAD_MIN = 5                   # the pick you choose is posted as long as it hasn't started (5-minute margin)
FALLBACK_HOUR = 17                    # ET hour after which, with no pick chosen, a random 3-star+ pick is posted
FALLBACK = os.environ.get("SOCIAL_FALLBACK", "none").strip().lower() or "none"         # "none" (default) or "random"
RG = "21+ · Gamble responsibly · 1-800-GAMBLER"


# ------------------------------------------------------------------ time (US Eastern, like the site)
def now_utc():
    return dt.datetime.now(dt.timezone.utc)


def et_offset(d):
    y = d.year
    mar = dt.datetime(y, 3, 8, 7, tzinfo=dt.timezone.utc)
    start = mar + dt.timedelta(days=(6 - mar.weekday()) % 7)
    nov = dt.datetime(y, 11, 1, 6, tzinfo=dt.timezone.utc)
    end = nov + dt.timedelta(days=(6 - nov.weekday()) % 7)
    return -4 if start <= d < end else -5


def now_et():
    n = now_utc()
    return (n + dt.timedelta(hours=et_offset(n))).replace(tzinfo=None)


def kick_et(k):
    """The ET wall clock in a kickoff string ('2026-11-09T19:30' or with an offset); None when missing / time TBA."""
    try:
        t = dt.datetime.strptime(str(k)[:16], "%Y-%m-%dT%H:%M")
    except ValueError:
        return None
    return None if (t.hour, t.minute) == (0, 0) else t


def day_name(d, short=False):
    x = dt.date.fromisoformat(d)
    return x.strftime("%a %b %-d") if short else x.strftime("%A, %B %-d")


# ------------------------------------------------------------------ data
def supa_get(path):
    url, key = os.environ.get("SUPABASE_URL", "").rstrip("/"), os.environ.get("SUPABASE_SERVICE_KEY", "")
    if not (url.startswith("https://") and key):
        return None
    hdr = {"apikey": key}
    if key.count(".") == 2:
        hdr["Authorization"] = f"Bearer {key}"
    r = requests.get(f"{url}/rest/v1/member_files", params={"select": "body", "path": f"eq.{path}"}, headers=hdr, timeout=60)
    r.raise_for_status()
    rows = r.json()
    return rows[0]["body"] if rows else None


def _supa():
    url, key = os.environ.get("SUPABASE_URL", "").rstrip("/"), os.environ.get("SUPABASE_SERVICE_KEY", "")
    if not (url.startswith("https://") and key):
        return None, None
    hdr = {"apikey": key, "Content-Type": "application/json"}
    if key.count(".") == 2:
        hdr["Authorization"] = f"Bearer {key}"
    return url, hdr


def chosen(day):
    """The free pick you picked on the site for this ET day (Supabase free_pick_choice), or None."""
    url, hdr = _supa()
    if not url:
        return None
    r = requests.get(f"{url}/rest/v1/free_pick_choice", params={"select": "*", "day": f"eq.{day}"}, headers=hdr, timeout=30)
    if not r.ok:
        print(f"   (couldn't read free_pick_choice: {r.status_code}; has supabase_freepick.sql been run?)")
        return None
    rows = r.json()
    return rows[0] if rows else None


def mark_note(day, note):
    """A short status the studio on the site shows (e.g. why a post failed). Never holds a key or token."""
    url, hdr = _supa()
    if url:
        requests.patch(f"{url}/rest/v1/free_pick_choice", params={"day": f"eq.{day}"}, headers=hdr, json={"note": note[:300]}, timeout=30)


def mark_posted(day, note=""):
    url, hdr = _supa()
    if url:
        requests.patch(f"{url}/rest/v1/free_pick_choice", params={"day": f"eq.{day}"}, headers=hdr,
                       json={"posted_at": now_utc().isoformat(), "note": note}, timeout=30)


def card(path):
    """A card's full data: the members copy when there is one, else the repo copy if it isn't a locked preview."""
    full = supa_get(path)
    if full:
        return full
    p = os.path.join(ROOT, path)
    if os.path.exists(p):
        d = json.load(open(p))
        if not d.get("members_only"):
            return d
    return None


def index_of(sp):
    p = os.path.join(ROOT, SPORTS[sp][1], "index.json")
    return json.load(open(p)) if os.path.exists(p) else None


def cards_for(day):
    """(sport, card id, path) for every card that can hold bets on this ET day."""
    out = []
    for sp in ORDER:
        idx = index_of(sp)
        if not idx:
            continue
        base = SPORTS[sp][1]
        if sp in ("nba", "cbb"):
            if any(x.get("id") == day for x in idx.get("days", [])):
                out.append((sp, day, f"{base}/{day}.json"))
        else:                                     # football: the newest two weeks; bets are filtered by kickoff day later
            for w in sorted(idx.get("weeks", []), key=lambda w: w["id"], reverse=True)[:2]:
                out.append((sp, w["id"], f"{base}/{w['id']}.json"))
    return out


def load_json(path, default):
    try:
        return json.load(open(path))
    except (OSError, ValueError):
        return default


def save_json(path, obj):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    json.dump(obj, open(path, "w"), indent=1)


# ------------------------------------------------------------------ grading with the site itself
class _Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


def graded(jobs, wait_day=None, timeout=120):
    """jobs: [(sport, card id, full data)]. Opens the site on a local copy holding those cards and returns
    {(sport, card id): [bet dicts from window.gteGrades()]}. With wait_day, waits until that day's bets are settled."""
    from playwright.sync_api import sync_playwright
    tmp = tempfile.mkdtemp()
    for f in os.listdir(ROOT):          # Dec 14 2026: the page needs its scripts and styles too (gte.js wasn't copied before)
        if os.path.isfile(os.path.join(ROOT, f)) and f.endswith((".html", ".js", ".css", ".png", ".webmanifest")):
            shutil.copy(os.path.join(ROOT, f), tmp)
    out = {}
    with sync_playwright() as pw:
        br = pw.chromium.launch()
        for sp, cid, d in jobs:
            base = os.path.join(tmp, SPORTS[sp][1])
            os.makedirs(base, exist_ok=True)
            json.dump(d, open(os.path.join(base, f"{cid}.json"), "w"))
            key = "days" if sp in ("nba", "cbb") else "weeks"
            json.dump({"current": cid, key: [{"id": cid}]}, open(os.path.join(base, "index.json"), "w"))
            handler = functools.partial(_Quiet, directory=tmp)
            with socketserver.TCPServer(("127.0.0.1", 0), handler) as srv:
                threading.Thread(target=srv.serve_forever, daemon=True).start()
                ctx = br.new_context()
                ctx.add_init_script(f"try {{ localStorage.setItem('gte.sport', '{sp}'); localStorage.setItem('gte.view', 'week'); }} catch (e) {{}}")
                ctx.route("**/*supabase*", lambda r: r.abort())        # no log-in needed: the page reads the local cards
                fx = os.environ.get("SOCIAL_ESPN_FIXTURE")              # tests only: canned ESPN scores
                if fx:
                    ctx.route(lambda u: "espn.com" in u, lambda r: r.fulfill(content_type="application/json", body=open(fx).read()))
                pg = ctx.new_page()
                pg.goto(f"http://127.0.0.1:{srv.server_address[1]}/index.html", wait_until="domcontentloaded")
                t0, res = time.time(), None
                while time.time() - t0 < timeout:
                    time.sleep(3)
                    res = pg.evaluate("window.gteGrades && window.gteGrades()")
                    if not res or res.get("id") != cid:
                        continue
                    todo = [b for b in res["bets"] if (not wait_day or str(b.get("kickoff", ""))[:10] == wait_day)
                            and b.get("stake") and b["r"] not in ("W", "L", "P")]
                    if res.get("scores") and not todo:
                        break
                    if not wait_day and res.get("bets") is not None and time.time() - t0 > 12:
                        break
                ctx.close()
                srv.shutdown()
            out[(sp, cid)] = (res or {}).get("bets", [])
        br.close()
    shutil.rmtree(tmp, ignore_errors=True)
    return out


# ------------------------------------------------------------------ images
FONTS = ("https://fonts.googleapis.com/css2?family=Big+Shoulders+Display:wght@800;900&family=Archivo:wght@500;700;800"
         "&family=JetBrains+Mono:wght@700&display=swap")


def esc(s):
    return str(s).replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")


def frame(body):
    return f"""<!doctype html><html><head><meta charset="utf-8"><link rel="stylesheet" href="{FONTS}"><style>
*{{box-sizing:border-box;margin:0}} body{{width:1080px;height:1350px;background:#090d18;color:#f2f4fa;font-family:Archivo,'Helvetica Neue',Arial,sans-serif;overflow:hidden;position:relative}}
.str{{position:absolute;inset:0 0 0 45%;background:repeating-linear-gradient(115deg,rgba(255,255,255,.045) 0 3px,transparent 3px 30px);-webkit-mask-image:linear-gradient(90deg,transparent,#000 40%)}}
.wrap{{position:relative;padding:84px 80px;height:100%;display:flex;flex-direction:column}}
.logo{{font-family:'Big Shoulders Display','Arial Narrow','Helvetica Neue',Arial,sans-serif;font-weight:900;font-style:italic;text-transform:uppercase;font-size:46px;display:flex;align-items:center}}
.logo i{{display:inline-block;width:12px;height:36px;background:#ff6b2c;transform:skewX(-18deg);margin:0 12px 0 8px}} .logo em{{color:#ff6b2c}}
.eb{{margin-top:70px;font-weight:800;letter-spacing:.16em;text-transform:uppercase;color:#ff6b2c;font-size:26px}}
h1{{font-family:'Big Shoulders Display','Arial Narrow','Helvetica Neue',Arial,sans-serif;font-weight:900;font-style:italic;text-transform:uppercase;font-size:112px;line-height:.9;margin-top:14px}}
.card{{margin-top:44px;background:#121a2d;border:2px solid rgba(255,255,255,.08);border-radius:28px;padding:40px 44px}}
.k{{font-size:22px;font-weight:800;letter-spacing:.14em;text-transform:uppercase;color:#98a3bd}}
.pick{{font-family:'Big Shoulders Display','Arial Narrow','Helvetica Neue',Arial,sans-serif;font-weight:900;text-transform:uppercase;font-size:92px;line-height:.95;margin:12px 0 8px}}
.game{{font-size:30px;color:#98a3bd}} .stars{{color:#ffc53d;font-size:40px;letter-spacing:4px}} .off{{color:#2a3550}}
.row{{display:flex;gap:18px;margin-top:26px;flex-wrap:wrap}} .chip{{background:#18223a;border-radius:14px;padding:14px 20px;font-size:26px;font-weight:700}}
.mono{{font-family:'JetBrains Mono',monospace;font-weight:700;letter-spacing:-.02em}}
.tbl{{margin-top:36px;display:grid;gap:14px}} .tr{{display:grid;grid-template-columns:1fr auto auto;gap:30px;align-items:baseline;background:#121a2d;border-radius:20px;padding:26px 32px;font-size:34px}}
.tr b{{font-family:'Big Shoulders Display','Arial Narrow','Helvetica Neue',Arial,sans-serif;font-weight:900;font-size:44px;letter-spacing:.04em}} .up{{color:#2fd27a}} .down{{color:#ff4d5e}} .mut{{color:#98a3bd}}
.foot{{margin-top:auto;display:flex;justify-content:space-between;align-items:flex-end;font-size:26px;color:#98a3bd}} .foot b{{color:#f2f4fa;font-size:34px}}
.bar{{position:absolute;left:0;right:0;bottom:0;height:10px;background:linear-gradient(90deg,#ff6b2c 0 22%,transparent 22% 23%,#ff6b2c 23% 24%,transparent 24%)}}
</style></head><body><div class="str"></div><div class="wrap"><div class="logo">Gain<i></i>The<em>Edge</em></div>{body}
<div class="foot"><div><b>{esc(SITE_HOST)}</b><br>Every bet graded in public</div><div>{esc(RG)}</div></div></div><div class="bar"></div></body></html>"""


def stars_html(n):
    n = max(0, min(5, int(n or 0)))
    return "★" * n + f'<span class="off">{"★" * (5 - n)}</span>'


def recap_html(day, rows, fp):
    tr = "".join(f'<div class="tr"><b>{esc(SPORTS[sp][0])}</b><span class="mono">{r["w"]}–{r["l"]}{"–" + str(r["p"]) if r["p"] else ""}</span>'
                 f'<span class="mono {"up" if r["u"] > 0 else "down" if r["u"] < 0 else "mut"}">{r["u"]:+.2f}u</span></div>' for sp, r in rows)
    tw, tl, tp, tu = (sum(r[k] for _, r in rows) for k in ("w", "l", "p", "u"))
    tot = (f'<div class="tr" style="background:#18223a"><b>All</b><span class="mono">{tw}–{tl}{"–" + str(tp) if tp else ""}</span>'
           f'<span class="mono {"up" if tu > 0 else "down" if tu < 0 else "mut"}">{tu:+.2f}u</span></div>') if len(rows) > 1 else ""
    f = ""
    if fp and fp.get("result") in ("W", "L", "P"):
        lab = {"W": '<span class="up">Won</span>', "L": '<span class="down">Lost</span>', "P": '<span class="mut">Push</span>'}[fp["result"]]
        f = f'<div class="card" style="margin-top:30px;padding:28px 36px"><div class="k">Free pick</div><div class="game" style="color:#f2f4fa;font-size:36px;margin-top:8px">{esc(fp["pick"])} · {lab}{(" · " + esc(fp["final"])) if fp.get("final") else ""}</div></div>'
    return frame(f"""<div class="eb">{esc(day_name(day))}</div><h1>Daily<br>recap</h1><div class="tbl">{tr}{tot}</div>{f}""")


def render(html, path):
    from playwright.sync_api import sync_playwright
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with sync_playwright() as pw:
        br = pw.chromium.launch()
        pg = br.new_page(viewport={"width": 1080, "height": 1350})
        pg.set_content(html, wait_until="networkidle")
        pg.evaluate("document.fonts.ready.then(() => document.fonts.status)")
        pg.wait_for_timeout(300)
        pg.screenshot(path=path)
        br.close()
    return path


# ------------------------------------------------------------------ the Free Play image, drawn by the website itself
TAG = {"cfb": "NCAAF", "nfl": "NFL", "nba": "NBA", "cbb": "NCAAB"}


def site_page(fn, timeout=60):
    """Opens the website from this checkout in a headless browser (no log-in: Supabase is blocked) and returns fn(page)."""
    from playwright.sync_api import sync_playwright
    handler = functools.partial(_Quiet, directory=ROOT)
    with socketserver.TCPServer(("127.0.0.1", 0), handler) as srv:
        threading.Thread(target=srv.serve_forever, daemon=True).start()
        try:
            with sync_playwright() as pw:
                br = pw.chromium.launch()
                ctx = br.new_context()
                ctx.route("**/*supabase*", lambda r: r.abort())
                pg = ctx.new_page()
                pg.goto(f"http://127.0.0.1:{srv.server_address[1]}/index.html", wait_until="domcontentloaded")
                pg.wait_for_function("typeof window.gtePotdImage === 'function'", timeout=timeout * 1000)
                out = fn(pg)
                br.close()
        finally:
            srv.shutdown()
    return out


def potd_image(spec, path):
    """The Free Play image (1080 x 1350 JPEG), drawn by gte.js exactly as the studio preview."""
    import base64
    js = """async s => { const u = await window.gtePotdImage(s, 'image/jpeg');
      return { u, ok: document.fonts.check('italic 900 40px "Big Shoulders Display"') && document.fonts.check('700 20px Archivo') }; }"""

    def draw(pg):
        r = pg.evaluate(js, spec)
        if not r["ok"]:                               # the web fonts were slow: give them a moment and draw again
            pg.wait_for_timeout(4000)
            r = pg.evaluate(js, spec)
        return r
    r = site_page(draw)
    url = r["u"]
    if not str(url).startswith("data:image/jpeg"):
        raise RuntimeError("the site couldn't draw the Free Play image")
    if not r["ok"]:                                   # never post it in the wrong typeface
        raise RuntimeError("the site's fonts didn't load, so the image wasn't made; the next run tries again")
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "wb") as f:
        f.write(base64.b64decode(url.split(",", 1)[1]))
    return path


def _abbr(name):
    w = [x for x in str(name or "").replace("(", " ").split() if x.lower() not in ("of", "the")]
    return ("".join(x[0] for x in w[:3]) if len(w) > 1 else str(name or "")[:4]).upper()


def spec_from_bet(p, day):
    """A plain Free Play image for a pick that wasn't set up in the studio (the automatic fallback, or an older entry)."""
    parts = str(p.get("game") or "").replace(" vs. ", " @ ").replace(" vs ", " @ ").split(" @ ")
    away, home = (p.get("away") or parts[0]), (p.get("home") or (parts[1] if len(parts) > 1 else ""))
    k = kick_et(p.get("kickoff"))
    tip = k.strftime("%-I:%M %p ET tip") if k else ""
    su = (p.get("setups") or [""])[0]
    return {"sport": TAG.get(p.get("sport"), ""), "date": day_name(day, True), "away": away, "home": home, "awayAb": _abbr(away),
            "homeAb": _abbr(home), "awayCol": "#5d6782", "homeCol": "#5d6782", "tip": tip, "pick": str(p.get("pick", "")).replace("-", "\u2212"),
            "stars": int(p.get("stars") or 0), "tiles": [["MARKET", str(p.get("market") or "").upper()], ["SETUP", str(su).upper() or "\u2014"],
                                                        ["TIP", tip.replace(" tip", "") or "\u2014"]], "why": ""}


def _num(v):
    v = abs(float(v))
    return f"{v:.1f}".rstrip("0").rstrip(".")


def result_parts(e, b, w, l_):
    """The result image (the Free Play image turned into its result) and the X / Instagram text."""
    r, mk = b["r"], str(e.get("market") or "")
    spec = json.loads(json.dumps(e.get("spec") or spec_from_bet(e, e["date"])))
    A, H, diff = b.get("A"), b.get("H"), b.get("diff")
    away, home, pick = spec.get("away", ""), spec.get("home", ""), spec.get("pick") or e.get("pick", "")
    if A is not None and H is not None:
        lead = spec.get("awayAb") if A > H else spec.get("homeAb")
        final = f"{lead} {max(A, H)}\u2013{min(A, H)}" if A != H else f"{A}\u2013{H}"
        score = f"{away} {A}, {home} {H}"
    else:
        final, score = e.get("final") or "", e.get("final") or ""
    if mk == "Moneyline":
        lab = {"W": "WON BY", "L": "LOST BY", "P": "TIED"}[r]
    elif "Total" in mk:
        lab = {"W": "CLEARED BY", "L": "MISSED BY", "P": "LANDED ON"}[r]
    else:
        lab = {"W": "COVERED BY", "L": "MISSED BY", "P": "LANDED ON"}[r]
    by = "PUSH" if r == "P" or diff is None else ("+" if r == "W" else "\u2212") + _num(diff)
    if r == "W":
        verdict = f"{pick} " + ("won" if mk == "Moneyline" else f"{'cleared' if 'Total' in mk else 'covered'} by {_num(diff)}" if diff is not None else "won") + "."
    elif r == "L":
        verdict = f"{pick} " + ("lost" if mk == "Moneyline" else f"missed by {_num(diff)}" if diff is not None else "lost") + ". We post every result, wins and losses."
    else:
        verdict = f"{pick} landed right on the number: a push."
    why = f"Final: {score}. " + verdict
    spec.update(tip="Final", why=why, result={"res": r, "away": A, "home": H, "final": final, "by": by, "byLabel": lab, "record": f"{w}\u2013{l_}"})
    em, head = {"W": ("\u2705", "FREE PLAY WINNER"), "L": ("\u274c", "FREE PLAY LOSS"), "P": ("\u2796", "FREE PLAY PUSH")}[r]
    text = (f"{em} {head}\n\n{pick}\nFinal: {score}\n\nFree Play record: {w}\u2013{l_}\n\n"
            f"Every pick graded in public. 21+ #FreePlay #GainTheEdge")
    tag = spec.get("sport") or TAG.get(e.get("sport"), "")
    caption = (f"{em} {head}\n\n{pick} ({tag})\nFinal: {score}\n\n{verdict}\n\nFree Play record: {w}\u2013{l_}. "
               f"Tomorrow's Free Play drops in the morning; the full card is for members: link in bio.\n\n{RG}\n\n"
               f"#FreePlay #GainTheEdge #{tag} #SportsBetting #SportsPicks")
    return spec, text, caption


# ------------------------------------------------------------------ posting
def git_push(msg):
    """Commit the social files to the site repo (Instagram needs the image at a public URL). Returns the commit sha."""
    paths = [p for p in ("data/social", "social/img") if os.path.exists(os.path.join(ROOT, p))]   # Dec 15: the first post has no data/social yet
    if paths:
        subprocess.run(["git", "add", "--", *paths], check=True, cwd=ROOT)
    if subprocess.run(["git", "diff", "--cached", "--quiet"], cwd=ROOT).returncode == 0:
        return subprocess.run(["git", "rev-parse", "HEAD"], capture_output=True, text=True, cwd=ROOT).stdout.strip()
    subprocess.run(["git", "-c", "user.name=GainTheEdge bot", "-c", "user.email=bot@users.noreply.github.com", "commit", "-qm", msg], check=True, cwd=ROOT)
    for k in range(4):
        if subprocess.run(["git", "push", "-q"], cwd=ROOT).returncode == 0:
            break
        subprocess.run(["git", "pull", "-q", "--rebase"], check=False, cwd=ROOT)
        time.sleep(3 * (k + 1))
    else:
        raise RuntimeError("couldn't push the social files to the repo")
    return subprocess.run(["git", "rev-parse", "HEAD"], capture_output=True, text=True, cwd=ROOT).stdout.strip()


def x_on():
    oauth2 = all(os.environ.get(k) for k in ("X_CLIENT_ID", "X_CLIENT_SECRET")) and bool(os.environ.get("X_REFRESH_TOKEN") or os.environ.get("SUPABASE_SERVICE_KEY"))
    oauth1 = all(os.environ.get(k) for k in ("X_API_KEY", "X_API_SECRET", "X_ACCESS_TOKEN", "X_ACCESS_SECRET"))
    return oauth2 or oauth1


def x_token():
    """An OAuth 2.0 access token for @gainthe_edge (Dec 14 2026: X apps made after Dec 1 2026 can't use OAuth 1.0a).
    X's refresh tokens are single-use: each refresh returns a new one, which is saved in Supabase (social_tokens, name
    "x_refresh") before anything is posted. The first time, the refresh token comes from the X_REFRESH_TOKEN secret.
    Dec 15 2026: when you put a NEW token in the X_REFRESH_TOKEN secret (say, to add a permission), it is used first;
    Supabase keeps only a fingerprint of the secret ("x_seed") to tell it's new, never the secret itself."""
    url, hdr = _supa()
    rows = {}
    if url:
        r = requests.get(f"{url}/rest/v1/social_tokens", params={"select": "name,token", "name": "in.(x_refresh,x_seed)"}, headers=hdr, timeout=30)
        if r.ok:
            rows = {x.get("name"): x.get("token") for x in r.json()}
    env = os.environ.get("X_REFRESH_TOKEN", "").strip()
    fp = hashlib.sha256(env.encode()).hexdigest()[:24] if env else ""
    order = [rows.get("x_refresh"), env]               # the token saved by the Connect X page (or the last refresh) first
    tried = []
    for rt in [t for t in order if t]:
        if rt in tried:
            continue
        tried.append(rt)
        r = requests.post("https://api.x.com/2/oauth2/token", auth=(os.environ["X_CLIENT_ID"], os.environ["X_CLIENT_SECRET"]),
                          data={"grant_type": "refresh_token", "refresh_token": rt, "client_id": os.environ["X_CLIENT_ID"]}, timeout=30)
        if not r.ok:
            continue
        j = r.json()
        if j.get("refresh_token") and url:
            save = [{"name": "x_refresh", "token": j["refresh_token"], "refreshed_at": now_utc().isoformat()}]
            if rt == env:
                save.append({"name": "x_seed", "token": fp, "refreshed_at": now_utc().isoformat()})
            w = requests.post(f"{url}/rest/v1/social_tokens?on_conflict=name", headers=dict(hdr, Prefer="resolution=merge-duplicates"),
                              json=save, timeout=30)
            if not w.ok:
                print(f"   ⚠️  couldn't save X's new refresh token in Supabase ({w.status_code}); generate a new one in the X console if the next post fails")
        return j["access_token"]
    raise RuntimeError("X wouldn't refresh the token (it may have been revoked): open gaintheedge.io/connect.html while logged in "
                       "as the owner and click Connect X")


def post_x(text, img):
    mime = "image/jpeg" if img.lower().endswith((".jpg", ".jpeg")) else "image/png"
    if all(os.environ.get(k) for k in ("X_CLIENT_ID", "X_CLIENT_SECRET")):
        tok = x_token()
        auth, hdr = None, {"Authorization": f"Bearer {tok}"}
    else:                                                   # an older app with OAuth 1.0a keys
        from requests_oauthlib import OAuth1
        auth, hdr = OAuth1(os.environ["X_API_KEY"], os.environ["X_API_SECRET"], os.environ["X_ACCESS_TOKEN"], os.environ["X_ACCESS_SECRET"]), {}
    with open(img, "rb") as f:
        r = requests.post("https://api.x.com/2/media/upload", auth=auth, headers=hdr, files={"media": (os.path.basename(img), f, mime)},
                          data={"media_category": "tweet_image"}, timeout=120)
    if r.status_code >= 300:
        hint = (" (X said Forbidden: the token can't upload images; open gaintheedge.io/connect.html while logged in as the owner"
                " and click Connect X again)") if r.status_code == 403 else ""
        raise RuntimeError(f"X image upload failed ({r.status_code}){hint}: {r.text[:200]}")
    j = r.json()
    mid = (j.get("data") or {}).get("id") or j.get("media_id_string")
    r = requests.post("https://api.x.com/2/tweets", auth=auth, headers=hdr, json={"text": text, "media": {"media_ids": [str(mid)]}}, timeout=60)
    if r.status_code >= 300:
        raise RuntimeError(f"X post failed ({r.status_code}): {r.text[:300]}")
    return r.json()["data"]["id"]


def ig_on():
    return bool(os.environ.get("IG_USER_ID") and (os.environ.get("IG_ACCESS_TOKEN") or os.environ.get("SUPABASE_SERVICE_KEY")))


def ig_token():
    """The Instagram token from Supabase (social_tokens), refreshed weekly so it never hits its 60-day expiry. The first
    time, it comes from the IG_ACCESS_TOKEN secret."""
    url, key = os.environ.get("SUPABASE_URL", "").rstrip("/"), os.environ.get("SUPABASE_SERVICE_KEY", "")
    hdr = {"apikey": key, "Content-Type": "application/json"}
    if key.count(".") == 2:
        hdr["Authorization"] = f"Bearer {key}"
    row = None
    if url and key:
        r = requests.get(f"{url}/rest/v1/social_tokens", params={"select": "token,refreshed_at", "name": "eq.instagram"}, headers=hdr, timeout=30)
        if r.ok and r.json():
            row = r.json()[0]
    tok = (row or {}).get("token") or os.environ.get("IG_ACCESS_TOKEN", "")
    if not tok:
        raise RuntimeError("no Instagram token: add the IG_ACCESS_TOKEN secret")
    age = None
    if row and row.get("refreshed_at"):
        age = now_utc() - dt.datetime.fromisoformat(row["refreshed_at"].replace("Z", "+00:00"))
    if tok.startswith("IG") and (age is None or age > dt.timedelta(days=7)):
        r = requests.get("https://graph.instagram.com/refresh_access_token", params={"grant_type": "ig_refresh_token", "access_token": tok}, timeout=30)
        if r.ok and r.json().get("access_token"):
            tok = r.json()["access_token"]
            if url and key:
                requests.post(f"{url}/rest/v1/social_tokens?on_conflict=name", headers=dict(hdr, Prefer="resolution=merge-duplicates"),
                              json={"name": "instagram", "token": tok, "refreshed_at": now_utc().isoformat()}, timeout=30)
        else:
            print(f"   (Instagram token not refreshed: {r.status_code} {r.text[:200]})")
    return tok


def post_ig(caption, image_url):
    tok, uid = ig_token(), os.environ["IG_USER_ID"]
    host = "https://graph.instagram.com/v23.0" if tok.startswith("IG") else "https://graph.facebook.com/v23.0"
    r = requests.post(f"{host}/{uid}/media", data={"image_url": image_url, "caption": caption, "access_token": tok}, timeout=60)
    if r.status_code >= 300:
        raise RuntimeError(f"Instagram upload failed ({r.status_code}): {r.text[:300]}")
    cid = r.json()["id"]
    for _ in range(20):
        s = requests.get(f"{host}/{cid}", params={"fields": "status_code", "access_token": tok}, timeout=30).json()
        if s.get("status_code") == "FINISHED":
            break
        if s.get("status_code") == "ERROR":
            raise RuntimeError(f"Instagram couldn't process the image: {s}")
        time.sleep(3)
    r = requests.post(f"{host}/{uid}/media_publish", data={"creation_id": cid, "access_token": tok}, timeout=60)
    if r.status_code >= 300:
        raise RuntimeError(f"Instagram publish failed ({r.status_code}): {r.text[:300]}")
    return r.json()["id"]


PUB_ERR = []


# ------------------------------------------------------------------ Threads (Dec 16 2026)
_TH = {}


def threads_cred():
    """The Threads token and user ID saved by gaintheedge.io/connect.html (Supabase social_tokens), or None."""
    if "c" in _TH:
        return _TH["c"]
    url, hdr = _supa()
    c = None
    if url:
        r = requests.get(f"{url}/rest/v1/social_tokens", params={"select": "name,token,refreshed_at", "name": "in.(threads,threads_uid)"},
                         headers=hdr, timeout=30)
        if r.ok:
            rows = {x["name"]: x for x in r.json()}
            if rows.get("threads", {}).get("token") and rows.get("threads_uid", {}).get("token"):
                c = {"token": rows["threads"]["token"], "uid": rows["threads_uid"]["token"], "at": rows["threads"].get("refreshed_at")}
    _TH["c"] = c
    return c


def threads_on():
    try:
        return bool(threads_cred())
    except Exception:  # noqa: BLE001
        return False


def threads_token():
    """Threads tokens last 60 days; each refresh starts the 60 days again (allowed once the token is a day old)."""
    c = threads_cred()
    try:
        age = now_utc() - dt.datetime.fromisoformat(str(c["at"]).replace("Z", "+00:00"))
    except Exception:  # noqa: BLE001
        age = dt.timedelta(days=99)
    if age > dt.timedelta(days=3):
        r = requests.get("https://graph.threads.net/refresh_access_token", params={"grant_type": "th_refresh_token", "access_token": c["token"]}, timeout=30)
        if r.ok and r.json().get("access_token"):
            c["token"] = r.json()["access_token"]
            url, hdr = _supa()
            w = requests.post(f"{url}/rest/v1/social_tokens?on_conflict=name", headers=dict(hdr, Prefer="resolution=merge-duplicates"),
                              json=[{"name": "threads", "token": c["token"], "refreshed_at": now_utc().isoformat()}], timeout=30)
            if not w.ok:
                print(f"   ⚠️  couldn't save the refreshed Threads token ({w.status_code})")
        else:
            print(f"   ⚠️  Threads token refresh didn't work ({r.status_code}); posting with the current one")
    return c["token"], c["uid"]


def post_threads(text, image_url):
    tok, uid = threads_token()
    base = "https://graph.threads.net/v1.0"
    r = requests.post(f"{base}/{uid}/threads", data={"media_type": "IMAGE", "image_url": image_url, "text": text[:500], "access_token": tok}, timeout=60)
    if r.status_code >= 300:
        raise RuntimeError(f"Threads upload failed ({r.status_code}): {r.text[:300]}"
                           + (" (connect Threads again at gaintheedge.io/connect.html)" if r.status_code in (400, 401, 403) and "token" in r.text.lower() else ""))
    cid = r.json()["id"]
    for _ in range(12):                                   # Meta asks for a short wait while it fetches the image
        time.sleep(5)
        q = requests.get(f"{base}/{cid}", params={"fields": "status,error_message", "access_token": tok}, timeout=30)
        st = q.json().get("status") if q.ok else None
        if st == "FINISHED":
            break
        if st in ("ERROR", "EXPIRED"):
            raise RuntimeError(f"Threads couldn't use the image: {q.json().get('error_message') or st}")
    r = requests.post(f"{base}/{uid}/threads_publish", data={"creation_id": cid, "access_token": tok}, timeout=60)
    if r.status_code >= 300:
        raise RuntimeError(f"Threads publish failed ({r.status_code}): {r.text[:300]}")
    return r.json()["id"]


def publish(text, caption, img, dry):
    """Posts to each platform that's set up. Returns {"x": id, "ig": id, "th": id} (errors are printed, not raised: one platform
    failing shouldn't stop the other)."""
    out = {}
    del PUB_ERR[:]
    if dry:
        print("\n--- X ---\n" + text + "\n\n--- Instagram ---\n" + caption + f"\n\n(image: {img}; test mode: nothing posted)")
        return out
    sha = git_push(f"Social: {os.path.basename(img)}")
    repo = os.environ.get("GITHUB_REPOSITORY", "")
    if x_on():
        try:
            out["x"] = post_x(text, img)
            print(f"✓ posted on X: {out['x']}")
        except Exception as e:  # noqa: BLE001
            print(f"⚠️  X: {e}")
            PUB_ERR.append("X failed: " + str(e)[:120])
    else:
        print("   X not set up (secrets missing): skipped")
    if ig_on() and repo:
        try:
            rel = os.path.relpath(img, ROOT).replace(os.sep, "/")
            out["ig"] = post_ig(caption, f"https://raw.githubusercontent.com/{repo}/{sha}/{rel}")
            print(f"✓ posted on Instagram: {out['ig']}")
        except Exception as e:  # noqa: BLE001
            print(f"⚠️  Instagram: {e}")
            PUB_ERR.append("Instagram failed: " + str(e)[:120])
    else:
        print("   Instagram not set up (secrets missing): skipped")
    if threads_on() and repo:
        try:
            rel = os.path.relpath(img, ROOT).replace(os.sep, "/")
            out["th"] = post_threads(text, f"https://raw.githubusercontent.com/{repo}/{sha}/{rel}")
            print(f"✓ posted on Threads: {out['th']}")
        except Exception as e:  # noqa: BLE001
            print(f"⚠️  Threads: {e}")
            PUB_ERR.append("Threads failed: " + str(e)[:120])
    else:
        print("   Threads not connected (gaintheedge.io/connect.html): skipped")
    return out


# ------------------------------------------------------------------ jobs
def free_record(log):
    w = sum(1 for x in log if x.get("result") == "W")
    l_ = sum(1 for x in log if x.get("result") == "L")
    return w, l_


def do_pick(dry=False):
    day, now = now_et().date().isoformat(), now_et()
    path = os.path.join(SOCIAL, "free_picks.json")
    log = load_json(path, [])
    if any(x.get("date") == day for x in log) and not dry:
        print(f"Free pick for {day} already posted.")
        return
    ch = chosen(day)
    if ch and ch.get("posted_at") and not dry:
        print(f"Your Free Play for {day} was already posted.")
        return
    if ch and not ch.get("publish_at"):
        print(f"A Free Play is chosen for {day} but not published yet: open it on the site and tap Publish.")
        return
    if ch:                                                   # the Free Play you published on the site
        p = None
        d = card(f"{SPORTS[ch['sport']][1]}/{ch['card']}.json") if ch.get("sport") in SPORTS else None
        if d and isinstance(d.get("bets"), list):
            for b in graded([(ch["sport"], ch["card"], d)]).get((ch["sport"], ch["card"]), []):
                if str(b.get("id")) == str(ch["bet_id"]):
                    p = dict(b, sport=ch["sport"], card=ch["card"])
        k = kick_et((p or ch).get("kickoff"))
        if not p:
            print(f"⚠️  The free pick you chose ({ch.get('pick')}, {ch.get('game')}) isn't on today's card any more; nothing posted. Choose another on the site.")
            return
        if p.get("r") != "open" or (k and k <= now + dt.timedelta(minutes=CHOSEN_LEAD_MIN)):
            print(f"⚠️  The free pick you chose ({p['pick']}) has already started; nothing posted. Choose another on the site.")
            return
        how = "chosen"
    else:
        if FALLBACK != "random" or (now.hour < FALLBACK_HOUR and not dry):
            print(f"No free pick chosen on the site for {day} yet" + (f"; at {FALLBACK_HOUR % 12}pm ET a random {MIN_STARS}-star+ pick is posted instead."
                  if FALLBACK == "random" else " (automatic picks are off)."))
            return
        jobs = []
        for sp, cid, path_ in cards_for(day):
            d = card(path_)
            if d and isinstance(d.get("bets"), list):
                jobs.append((sp, cid, d))
        G = graded(jobs) if jobs else {}
        cands = []
        for (sp, cid), bets in G.items():
            for b in bets:
                k = kick_et(b.get("kickoff"))
                if (str(b.get("kickoff", ""))[:10] == day and k and k > now + dt.timedelta(minutes=LEAD_MIN) and (b.get("stake") or 0) > 0
                        and (b.get("stars") or 0) >= MIN_STARS and b.get("market") != "Teaser" and b.get("r") == "open"):
                    cands.append(dict(b, sport=sp, card=cid))
        if not cands:
            print(f"No pick chosen and no {MIN_STARS}-star+ pick left to start today ({day}); the next run tries again.")
            return
        cands.sort(key=lambda b: (b["sport"], b["id"]))
        p = random.Random(f"gte-free-{day}").choice(cands)  # random, but the same pick if the job runs twice
        how = "auto"
    entry = {"date": day, "sport": p["sport"], "card": p["card"], "id": p["id"], "game": p["game"], "pick": p["pick"],
             "market": p["market"], "stars": p["stars"], "stake": p["stake"], "price": p.get("price"), "setups": p.get("setups"),
             "kickoff": p["kickoff"], "result": None, "units": None, "final": "", "posted": {}, "how": how}
    w, l_ = free_record(log)
    if ch and ch.get("spec"):                       # the studio's image and captions, exactly as you published them
        entry["spec"] = ch["spec"]
        text, caption = (ch.get("caption_x") or "").strip(), (ch.get("caption_ig") or "").strip()
        if ch.get("pick"):
            entry["pick"] = ch["pick"]
    else:                                           # the automatic fallback: a plain version of the same image
        entry["spec"] = spec_from_bet(p, day)
        k = kick_et(entry["kickoff"])
        rec = f"Free Play record: {w}\u2013{l_}\n\n" if w + l_ else ""
        text = (f"GTE FREE PLAY \u00b7 {day_name(day, True)}\n\n{entry['pick']}\n{entry['game']}"
                f"{' · ' + k.strftime('%-I:%M %p ET') if k else ''}\n\n{rec}Every pick graded in public. 21+ #FreePlay #GainTheEdge")
        caption = (f"GTE FREE PLAY OF THE DAY\n\n{entry['pick']} ({TAG.get(entry['sport'], '')}, {entry['game']})\n\n{rec}"
                   f"Every pick we make is graded in public, wins and losses. The full card is for members: link in bio.\n\n{RG}\n\n"
                   f"#FreePlay #GainTheEdge #SportsBetting")
    img = potd_image(entry["spec"], os.path.join(IMG, f"{day}-pick.jpg"))
    entry["text_x"] = text
    entry["posted"] = publish(text, caption, img, dry)
    if not dry:
        # Nov 12, 2026 (outside audit): a free pick enters the public free-pick record only once it was actually posted
        # somewhere (X and/or Instagram returned a post id). If every platform failed, nothing is recorded and the next run
        # tries again.
        if not entry["posted"]:
            print(f"⚠️  The Free Play for {day} wasn't posted anywhere, so it is NOT added to the record. The next run retries.")
            mark_note(day, "not posted yet: " + "; ".join(PUB_ERR) if PUB_ERR else "not posted yet")
            return
        entry["posted_at"] = now_utc().isoformat()
        log.append(entry)
        save_json(path, log)
        git_push(f"Free pick {day}")
        if how == "chosen":
            mark_posted(day, ", ".join(f"{ {'ig': 'Instagram', 'x': 'X', 'th': 'Threads'}.get(k, k)} \u2713" for k in entry["posted"]) + ("; " + "; ".join(PUB_ERR) if PUB_ERR else ""))


X_TRIES = 3                 # automatic tries at a missed X post (a run you start by hand always tries)


def x_retry_due(log):
    """Today's Free Play went out on Instagram but not X, the game hasn't started, and X is set up: try X again."""
    if not x_on():
        return []
    day, now = now_et().date().isoformat(), now_et()
    manual = os.environ.get("GITHUB_EVENT_NAME") == "workflow_dispatch"
    out = []
    for e in log:
        k = kick_et(e.get("kickoff"))
        if (e.get("date") == day and e.get("posted") and "x" not in e["posted"] and e.get("result") is None
                and k and now < k and (manual or e.get("x_tries", 0) < X_TRIES)):
            out.append(e)
    return out


def do_x_retry(dry=False):
    """Dec 15 2026: posts today's Free Play on X alone (same image and text), without posting on Instagram again."""
    path = os.path.join(SOCIAL, "free_picks.json")
    log = load_json(path, [])
    due = x_retry_due(log)
    if not due:
        return
    for e in due:
        text = e.get("text_x") or ((chosen(e["date"]) or {}).get("caption_x") or "").strip()
        img = os.path.join(IMG, f"{e['date']}-pick.jpg")
        if not text or not os.path.exists(img):
            print(f"⚠️  X retry for {e['date']}: the saved text or image is missing; skipped")
            continue
        if dry:
            print(f"(test) would post on X: {img}")
            continue
        try:
            e["posted"]["x"] = post_x(text, img)
            e.pop("x_err", None)
            print(f"✓ posted on X (retry): {e['posted']['x']}")
            mark_posted(e["date"], ", ".join(f"{ {'ig': 'Instagram', 'x': 'X', 'th': 'Threads'}.get(k, k)} \u2713" for k in e["posted"]))
        except Exception as err:  # noqa: BLE001
            e["x_tries"] = e.get("x_tries", 0) + 1
            e["x_err"] = str(err)[:200]
            print(f"⚠️  X (retry {e['x_tries']}): {err}")
            mark_note(e["date"], "Instagram \u2713; X failed: " + str(err)[:150])
    save_json(path, log)
    git_push("Free pick: X retry")


RESULT_AFTER_MIN = 100      # don't look for a result until this long after the start (a game is rarely over sooner)


def results_due(log):
    now = now_et()
    out = []
    for e in log:
        if e.get("result") is None and e.get("posted"):
            k = kick_et(e.get("kickoff"))
            if not k or now >= k + dt.timedelta(minutes=RESULT_AFTER_MIN):
                out.append(e)
    return out


def do_results(dry=False):
    """Posts the result of every Free Play whose game is final: its own image, caption and the updated record."""
    path = os.path.join(SOCIAL, "free_picks.json")
    log = load_json(path, [])
    due = results_due(log)
    if not due:
        print("No Free Play waiting for a result.")
        return
    for e in due:
        d = card(f"{SPORTS[e['sport']][1]}/{e['card']}.json") if e.get("sport") in SPORTS else None
        bets = graded([(e["sport"], e["card"], d)]).get((e["sport"], e["card"]), []) if d and isinstance(d.get("bets"), list) else []
        b = next((x for x in bets if str(x.get("id")) == str(e["id"])), None)
        if not b or b.get("r") not in ("W", "L", "P"):
            k = kick_et(e.get("kickoff"))
            late = k and now_et() > k + dt.timedelta(hours=36)
            print(f"Free Play {e['date']} ({e['pick']}): " + ("no final score 36 hours after the start (postponed?); check it on the site."
                                                              if late else "not final yet; the next run checks again."))
            continue
        e.update(result=b["r"], units=round(float(b.get("units") or 0), 2), final=b.get("final") or "")
        w, l_ = free_record(log)                      # includes this result
        spec, text, caption = result_parts(e, b, w, l_)
        img = potd_image(spec, os.path.join(IMG, f"{e['date']}-result.jpg"))
        posted = publish(text, caption, img, dry)
        if dry:
            continue
        e["result_posted"], e["result_at"] = posted, now_utc().isoformat()
        if not posted:
            print("⚠️  The result was recorded but not posted anywhere (see the errors above).")
        save_json(path, log)
        git_push(f"Free Play result {e['date']}")


RECAP_WAIT_UNTIL = 15        # ET hour: after this the recap posts even if a bet is still ungraded (it says how many)


def do_recap(dry=False, day=None):
    day = day or (now_et().date() - dt.timedelta(days=1)).isoformat()
    rpath, fpath = os.path.join(SOCIAL, "recaps.json"), os.path.join(SOCIAL, "free_picks.json")
    recaps, log = load_json(rpath, {}), load_json(fpath, [])
    fp0 = next((x for x in log if x.get("date") == day), None)
    if day in recaps and not dry and not (fp0 and fp0.get("result") is None):
        print(f"Recap for {day} already posted.")
        return
    jobs = []
    for sp, cid, p in cards_for(day):
        d = card(p)
        if d and isinstance(d.get("bets"), list) and any(str(b.get("kickoff", ""))[:10] == day for b in d["bets"]):
            jobs.append((sp, cid, d))
    G = graded(jobs, wait_day=day) if jobs else {}
    per, pending = {}, 0
    for (sp, cid), bets in G.items():
        for b in bets:
            if str(b.get("kickoff", ""))[:10] != day or not (b.get("stake") or 0) > 0:
                continue
            r = per.setdefault(sp, {"w": 0, "l": 0, "p": 0, "u": 0.0})
            if b["r"] in ("W", "L", "P"):
                r[b["r"].lower()] += 1
                r["u"] += float(b.get("units") or 0)
            else:
                pending += 1
    fp = next((x for x in log if x.get("date") == day), None)
    if fp and fp.get("result") is None:
        for b in G.get((fp["sport"], fp["card"]), []):
            if b["id"] == fp["id"] and b["r"] in ("W", "L", "P"):
                fp.update(result=b["r"], units=round(float(b.get("units") or 0), 2), final=b.get("final") or "")
    rows = [(sp, per[sp]) for sp in ORDER if sp in per and per[sp]["w"] + per[sp]["l"] + per[sp]["p"]]
    if day in recaps and not dry:                      # recap already out: this run only finished grading the free pick
        save_json(fpath, log)
        git_push(f"Free pick result {day}")
        return
    if pending and not dry and now_et().hour < RECAP_WAIT_UNTIL:
        # Nov 12, 2026 (outside audit): don't post a recap with games still ungraded (the record would leave them out for
        # good). Wait for the next run; after RECAP_WAIT_UNTIL (ET) post anyway and say how many are still pending.
        print(f"{pending} bet(s) from {day} not graded yet: waiting (recap posts once they are, or after {RECAP_WAIT_UNTIL}:00 ET).")
        save_json(fpath, log)
        return
    if not rows:
        print(f"No settled bets on {day}: no recap.")
        if fp and not dry:
            save_json(fpath, log)
        return
    img = render(recap_html(day, rows, fp), os.path.join(IMG, f"{day}-recap.png"))
    lines = [f"{SPORTS[sp][0]} {r['w']}–{r['l']}{'–' + str(r['p']) if r['p'] else ''} ({r['u']:+.2f}u)" for sp, r in rows]
    tw, tl, tu = sum(r["w"] for _, r in rows), sum(r["l"] for _, r in rows), sum(r["u"] for _, r in rows)
    fl = ""
    if fp and fp.get("result"):
        fl = f"\nFree pick: {fp['pick']} {'✅' if fp['result'] == 'W' else '❌' if fp['result'] == 'L' else '➖'}"
    w, l_ = free_record(log)
    text = (f"📊 {day_name(day, True)} results\n\n" + "\n".join(lines) + (f"\nAll: {tw}–{tl} ({tu:+.2f}u)" if len(rows) > 1 else "") +
            fl + (f"\nFree picks: {w}–{l_}" if w + l_ else "") + (f"\n({pending} still pending)" if pending else "") +
            f"\n\nEvery bet, wins and losses: {SITE_URL}/?utm_source=x\n\n{RG}")
    caption = (f"📊 {day_name(day)}: " + " · ".join(lines) + "." + fl + f"\n\nWe post every result, good days and bad. "
               f"Full record and today's picks: link in bio.\n\n{RG}\n\n#sportsbetting #bettingrecord #sportspicks")
    if len(text) > 280:                                # X's limit: drop the per-sport lines, keep the total
        text = (f"📊 {day_name(day, True)}: {tw}–{tl} ({tu:+.2f}u) across {len(rows)} sports{fl}\n\nEvery bet, wins and losses: {SITE_URL}/?utm_source=x\n\n{RG}")
    posted = publish(text, caption, img, dry)
    if not dry:
        recaps[day] = {"rows": {sp: dict(r, u=round(r["u"], 2)) for sp, r in rows}, "pending": pending, "posted": posted, "at": now_utc().isoformat()}
        save_json(rpath, recaps)
        save_json(fpath, log)
        git_push(f"Recap {day}")


def need_pick():
    """Without a browser: is there anything to post right now? (a published Free Play not posted yet, or a result due)"""
    day, now = now_et().date().isoformat(), now_et()
    log = load_json(os.path.join(SOCIAL, "free_picks.json"), [])
    if results_due(log) or x_retry_due(log):
        return True
    if any(x.get("date") == day for x in log):
        return False
    ch = chosen(day)
    if ch:
        return bool(ch.get("publish_at")) and not ch.get("posted_at")
    return FALLBACK == "random" and now.hour >= FALLBACK_HOUR


if __name__ == "__main__":
    job = sys.argv[1] if len(sys.argv) > 1 else "pick"
    if job == "need":
        yes = need_pick()
        print("yes" if yes else "no")
        if os.environ.get("GITHUB_OUTPUT"):
            open(os.environ["GITHUB_OUTPUT"], "a").write(f"run={'yes' if yes else 'no'}\n")
    elif job == "run":
        do_pick()
        do_x_retry()
        do_results()
    elif job == "pick":
        do_pick()
    elif job == "results":
        do_results()
    elif job == "recap":
        do_recap(day=sys.argv[2] if len(sys.argv) > 2 else None)
    elif job == "test":
        do_pick(dry=True)
        do_results(dry=True)
    else:
        sys.exit("use: run | need | pick | results | recap | test")
