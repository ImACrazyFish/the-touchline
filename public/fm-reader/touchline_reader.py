"""Reads what THE TOUCHLINE needs from a Football Manager 26/27 save.

Runs inside Pyodide in a Web Worker (see worker.js) on top of fmsave
(https://github.com/rhiever/fmsave, MIT), which does the hard work of decoding the .fm file.
The save never leaves the browser: only fmsave and Pyodide are downloaded.

`summarise(path)` returns one JSON-friendly dict. Every section is optional: a reader that
fails adds a warning instead of failing the whole import.
"""

from __future__ import annotations

import json
import struct
import warnings
from datetime import date
from typing import Any

import fmsave

MAX_SQUAD = 60


def _iso(value: date | None) -> str | None:
    return None if value is None else value.isoformat()


def _label(coded: Any) -> str | None:
    if coded is None:
        return None
    label = getattr(coded, "label", None)
    if label is None or label.name == "UNKNOWN":
        return None
    return label.name.lower()


class _Collector:
    def __init__(self) -> None:
        self.warnings: list[str] = []

    def run(self, name: str, fn, default):
        with warnings.catch_warnings(record=True):
            warnings.simplefilter("ignore")
            try:
                return fn()
            except Exception as error:  # noqa: BLE001 - one failed section must not stop the import
                self.warnings.append(f"{name}: {type(error).__name__}")
                return default


def _first_team_ids(save: Any, club_uid: int) -> set[int]:
    for club in save.clubs():
        if club.uid != club_uid:
            continue
        ids = set()
        for team in club.teams:
            if team.is_affiliate:
                continue
            kind = _label(team.team_type)
            if kind == "first_team" or (kind is None and team.slot == 0):
                ids.add(team.team_id)
        return ids
    return set()


def _fixtures(save: Any, club_uid: int, team_ids: set[int]) -> list[dict[str, Any]]:
    out = []
    for f in save.fixtures():
        home = f.home_club_uid == club_uid
        away = f.away_club_uid == club_uid
        if not (home or away):
            continue
        ours_team = f.home_team_id if home else f.away_team_id
        ours_slot = f.home_team_slot if home else f.away_team_slot
        if team_ids:
            if ours_team not in team_ids:
                continue
        elif ours_slot not in (0, None):
            continue
        out.append({
            "homeTeamId": f.home_team_id,
            "awayTeamId": f.away_team_id,
            "kickOff": None if f.kick_off_time is None else f.kick_off_time.strftime("%H:%M"),
            "date": _iso(f.date),
            "competitionId": f.competition_id,
            "competitionName": f.competition_name,
            "round": _label(f.round),
            "home": f.home_club_name or "Unknown",
            "away": f.away_club_name or "Unknown",
            "homeUid": f.home_club_uid,
            "awayUid": f.away_club_uid,
            "homeShort": f.home_club_short_name,
            "awayShort": f.away_club_short_name,
            "atHome": home,
            "homeGoals": f.home_goals,
            "awayGoals": f.away_goals,
            "played": bool(f.played),
            "stadium": f.stadium_name,
            "stadiumUid": f.stadium_uid,
            "season": f.season_start_year,
        })
    out.sort(key=lambda r: r["date"] or "")
    return out


def _table(save: Any, club_uid: int, fixtures: list[dict[str, Any]]) -> dict[str, Any] | None:
    # A club can sit in several tables (a Champions League league phase, cup groups). The domestic
    # league is the one where it plays the most matches; size breaks ties.
    played_in: dict[Any, int] = {}
    for f in fixtures:
        played_in[f["competitionId"]] = played_in.get(f["competitionId"], 0) + 1
    best = None
    for table in save.league_tables():
        rows = table.rows
        if not any(r.club_uid == club_uid and r.team_slot in (0, None) for r in rows):
            continue
        key = (played_in.get(table.competition_id, 0), len(rows))
        if best is None or key > best[0]:
            best = (key, table)
    if best is None:
        return None
    best = best[1]
    return {
        "competitionId": best.competition_id,
        "competitionName": best.competition_name,
        "rows": [
            {
                "position": r.position,
                "club": r.club_name or "Unknown",
                "clubUid": r.club_uid,
                "short": r.club_short_name,
                "isUs": r.club_uid == club_uid and r.team_slot in (0, None),
                "played": r.played, "won": r.won, "drawn": r.drawn, "lost": r.lost,
                "gf": r.goals_for, "ga": r.goals_against, "points": r.points,
            }
            for r in sorted(best.rows, key=lambda r: r.position)
        ],
    }


def _competitions(save: Any, club_uid: int, ours: list[dict[str, Any]], league_id: Any) -> list[dict[str, Any]]:
    """Every competition the first team plays in this season: all its tables and all its matches."""
    def season_of(cid: Any) -> int | None:
        years = [f["season"] for f in ours if f["competitionId"] == cid and f["season"] is not None]
        return max(years) if years else None

    current = season_of(league_id) if league_id is not None else None
    if current is None:
        years = [f["season"] for f in ours if f["season"] is not None]
        current = max(years) if years else None
    if current is None:
        return []
    ids = {f["competitionId"] for f in ours if f["season"] == current and f["competitionId"] is not None}
    comps: dict[Any, dict[str, Any]] = {cid: {"competitionId": cid, "tables": [], "matches": []} for cid in ids}
    for f in save.fixtures():
        comp = comps.get(f.competition_id)
        if comp is None or f.season_start_year != current:
            continue
        us = club_uid in (f.home_club_uid, f.away_club_uid) and (f.home_team_slot if f.home_club_uid == club_uid else f.away_team_slot) in (0, None)
        comp["matches"].append({
            "date": _iso(f.date),
            "round": _label(f.round),
            # FM's raw round code: groups the matches of one round when fmsave has no label for it.
            "roundCode": None if f.round is None else getattr(f.round, "raw", None),
            "home": f.home_club_name or "Unknown",
            "away": f.away_club_name or "Unknown",
            "homeUid": f.home_club_uid,
            "awayUid": f.away_club_uid,
            "homeGoals": f.home_goals,
            "awayGoals": f.away_goals,
            "played": bool(f.played),
            "us": bool(us),
        })
    for t in save.league_tables():
        comp = comps.get(t.competition_id)
        if comp is None or len(t.rows) < 2:
            continue
        comp["tables"].append({"rows": [
            {
                "position": r.position,
                "club": r.club_name or "Unknown",
                "clubUid": r.club_uid,
                "isUs": r.club_uid == club_uid and r.team_slot in (0, None),
                "played": r.played, "won": r.won, "drawn": r.drawn, "lost": r.lost,
                "gf": r.goals_for, "ga": r.goals_against, "points": r.points,
            }
            for r in sorted(t.rows, key=lambda r: r.position)
        ]})
    for comp in comps.values():
        comp["matches"].sort(key=lambda m: m["date"] or "")
        # Our own group first.
        comp["tables"].sort(key=lambda t: not any(r["isUs"] for r in t["rows"]))
    return list(comps.values())


def _club_book(save: Any, uids: set[int]) -> list[dict[str, Any]]:
    """FM ids of the clubs the app shows, for the user's own logo and stadium graphics packs.

    Packs name files by these ids: club logos by club uid, stadium pictures by stadium uid. A
    club's home ground is the ground its first team plays most home matches at.
    """
    grounds: dict[int, dict[int, int]] = {}
    for f in save.fixtures():
        if f.stadium_uid is None or f.home_club_uid is None or f.home_team_slot not in (0, None):
            continue
        counts = grounds.setdefault(f.home_club_uid, {})
        counts[f.stadium_uid] = counts.get(f.stadium_uid, 0) + 1
    missing = None  # filled on first need: the stadium table knows each ground's home clubs
    out = []
    for club in save.clubs():
        # By uid, never by name: several clubs can share a name (a women's side, say).
        if club.uid not in uids:
            continue
        counts = grounds.get(club.uid)
        if not counts:
            if missing is None:
                missing = {}
                try:
                    for st in save.stadiums():
                        for home in st.home_club_uids or ():
                            missing.setdefault(home, {})[st.uid] = st.total_capacity or 0
                except Exception:  # noqa: BLE001 - a picture is never worth a failed import
                    pass
            counts = missing.get(club.uid)
        out.append({
            "uid": club.uid,
            "name": club.name,
            "short": club.short_name,
            "stadiumUid": max(counts, key=counts.get) if counts else None,
        })
    return out


def _squad(save: Any, club_uid: int) -> list[dict[str, Any]]:
    rows = []
    for p in save.players():
        if p.club_uid != club_uid or not p.name:
            continue
        rows.append({
            "name": p.name,
            "age": p.age,
            "positions": list(p.natural_positions),
            "ability": p.ability.current if p.ability else None,
            "potential": p.ability.potential if p.ability else None,
            "value": p.transfer_value,
            "joined": _iso(p.club_join_date),
            "onLoan": bool(p.on_loan),
            "loanFrom": p.loan_parent_club_name if p.on_loan else None,
        })
    rows.sort(key=lambda r: -(r["ability"] or 0))
    return rows[:MAX_SQUAD]


def _stats(save: Any, club_uid: int) -> list[dict[str, Any]]:
    rows = []
    for s in save.player_season_stats():
        if s.club_uid != club_uid or str(s.kind) != "overall" or not s.player_name:
            continue
        if s.starts + s.substitute_appearances == 0:
            continue
        rows.append({
            "name": s.player_name,
            "apps": s.starts + s.substitute_appearances,
            "goals": s.goals,
            "assists": s.assists,
            "rating": s.average_rating,
            "potm": s.player_of_the_match,
            "yellow": s.yellow_cards,
            "red": s.red_cards,
        })
    rows.sort(key=lambda r: (-r["goals"], -r["assists"]))
    return rows


def _match_details(save: Any, fixtures: list[dict[str, Any]]) -> None:
    """Adds player ratings, goals, assists and team stats to each played fixture the save still has."""
    wanted = {(f["date"], f["competitionId"]) for f in fixtures if f["played"]}
    by_match: dict[tuple, list] = {}
    for r in save.player_match_stats():
        if not r.has_stats or not r.minutes:
            continue
        key = (_iso(r.date), r.competition_id)
        if key in wanted:
            by_match.setdefault(key, []).append(r)
    team: dict[tuple, dict] = {}
    for t in save.team_match_stats():
        key = (_iso(t.date), t.competition_id, t.home_team_id, t.away_team_id)
        team.setdefault(key, {})["home" if t.is_home else "away"] = {
            "shots": t.shots, "onTarget": t.shots_on_target, "xg": round(t.expected_goals, 2),
            "possession": t.possession_percent, "corners": t.corners, "fouls": t.fouls_made,
            "yellow": t.yellow_cards, "red": t.red_cards, "clearCut": t.clear_cut_chances,
            "woodwork": t.woodwork, "passes": t.passes_attempted, "passesCompleted": t.passes_completed,
        }
    for f in fixtures:
        if not f["played"]:
            continue
        players = []
        for r in by_match.get((f["date"], f["competitionId"]), []):
            # A player's record names the team he played against.
            if r.opponent_team_id == f["awayTeamId"]:
                side = "home"
            elif r.opponent_team_id == f["homeTeamId"]:
                side = "away"
            else:
                continue
            players.append({
                "name": r.player_name or "Unknown", "side": side, "rating": r.rating, "minutes": r.minutes,
                "goals": r.goals or 0, "assists": r.assists or 0,
                "on": r.entered_at_minute, "off": r.left_at_minute,
            })
        players.sort(key=lambda p: -(p["rating"] or 0))
        f["players"] = players
        f["teamStats"] = team.get((f["date"], f["competitionId"], f["homeTeamId"], f["awayTeamId"]))


def _transfers(save: Any, club_uid: int, game_date: date | None) -> list[dict[str, Any]]:
    """Moves in and out of the club over the last year, from contracts and season statistics."""
    players = {p.uid: p for p in save.players()}
    clubs_of: dict[int, list[tuple[int, int | None, str | None]]] = {}
    # (season order, club uid, club name). Current-season rows rank above archived seasons.
    for h in save.player_season_history():
        clubs_of.setdefault(h.player_uid, []).append((h.season_year, h.club_uid, h.club_name))
    for st in save.player_season_stats():
        clubs_of.setdefault(st.player_uid, []).append((9999, st.club_uid, st.club_name))
    cutoff = None if game_date is None else date(game_date.year - 1, game_date.month, min(game_date.day, 28))
    out = []
    for uid, p in players.items():
        seen = sorted(clubs_of.get(uid, []), key=lambda x: -x[0])
        c = p.contract
        if p.club_uid == club_uid:
            if p.on_loan:
                start = p.loan_start
                frm = p.loan_parent_club_name
                kind = "loan_in"
            else:
                entry = next((e for e in (c.chain if c else ()) if e.club_uid == club_uid and e.start), None)
                start = p.club_join_date or (entry.start if entry else None)
                frm = next((name for _, cu, name in seen if cu not in (None, club_uid)), None)
                kind = "in"
            if not frm or start is None or (cutoff and start < cutoff):
                continue
        else:
            if not any(cu == club_uid for _, cu, _n in seen) or p.club_uid is None:
                continue
            # Only players whose most recent club before the current one was us.
            previous = next((cu for _, cu, _n in seen if cu != p.club_uid), None)
            if previous != club_uid:
                continue
            entry = next((e for e in (c.chain if c else ()) if e.club_uid == p.club_uid and e.start), None)
            start = p.loan_start if p.on_loan else (p.club_join_date or (entry.start if entry else None))
            if start is None or (cutoff and start < cutoff):
                continue
            frm = p.club_name
            kind = "loan_out" if p.on_loan else "out"
        out.append({
            "kind": kind, "player": p.name or "Unknown", "age": p.age,
            "position": p.natural_positions[0] if p.natural_positions else None,
            "club": frm, "date": _iso(start), "value": p.transfer_value,
            "ability": p.ability.current if p.ability else None,
        })
    out.sort(key=lambda t: t["date"] or "")
    return out


def _offers(save: Any, club_uid: int) -> list[dict[str, Any]]:
    out = []
    try:
        offers = save.transfer_offers()
    except fmsave.UnsupportedGameError:
        return out  # FM26 saves keep no readable bids
    for o in offers:
        if club_uid not in (o.buyer_club_uid, o.seller_club_uid):
            continue
        out.append({
            "player": o.player_name or "Unknown", "buyer": o.buyer_club_name, "seller": o.seller_club_name,
            "fee": o.fee, "date": _iso(o.submitted_on), "stage": _label(o.status),
            "incoming": o.buyer_club_uid == club_uid,
        })
    return out


def _injuries(save: Any, club_uid: int) -> list[dict[str, Any]]:
    out = []
    for i in save.injuries():
        if i.club_uid != club_uid or i.team_slot not in (0, None) or i.date is None:
            continue
        out.append({
            "player": i.player_name or "Unknown", "date": _iso(i.date), "type": i.type_name,
            "severity": _label(i.severity), "cause": _label(i.cause),
        })
    out.sort(key=lambda r: r["date"])
    return out


_U32 = struct.Struct("<I")


def _ref_names(buf: Any, wanted: set[int]) -> dict[int, tuple[str, str, int | None]]:
    """Competition names from the save's own references to them.

    FM writes no competition names into its database section, but news items and a few other
    managers store each competition they mention as: database id (u32), local nation id (u32),
    nation database id (u32), continent (u32), a flag byte, then the long and short names as
    u32-length-prefixed UTF-8 and a 0x02 byte. Worked out from FM26 and FM27 saves; the names
    are in the game's language. Returns {database id: (long name, short name, nation db id)}.
    """
    out: dict[int, tuple[str, str, int | None]] = {}
    size = len(buf)
    for db_id in wanted:
        needle = _U32.pack(db_id)
        at = buf.find(needle)
        tries = 0
        while at >= 0 and tries < 50000:
            tries += 1
            start = at + 17
            if start + 8 <= size:
                continent = _U32.unpack_from(buf, at + 12)[0]
                n1 = _U32.unpack_from(buf, start)[0]
                if (continent < 16 or continent == 0xFFFFFFFF) and 1 <= n1 <= 80 and start + 8 + n1 <= size:
                    n2 = _U32.unpack_from(buf, start + 4 + n1)[0]
                    end = start + 8 + n1 + n2
                    if 1 <= n2 <= 80 and end < size and buf[end] == 2:
                        try:
                            long_name = bytes(buf[start + 4:start + 4 + n1]).decode()
                            short_name = bytes(buf[start + 8 + n1:end]).decode()
                        except UnicodeDecodeError:
                            long_name = ""
                        if long_name.isprintable() and short_name.isprintable() and long_name.strip():
                            nation = _U32.unpack_from(buf, at + 8)[0]
                            out[db_id] = (long_name, short_name, None if nation == 0xFFFFFFFF else nation)
                            break
            at = buf.find(needle, at + 1)
    return out


def _display_name(long_name: str, short_name: str) -> str:
    """The short name ("Eredivisie" for "VriendenLoterij Eredivisie") unless it is abbreviated."""
    short = short_name.strip()
    if len(short) < 4 or "." in short:
        return long_name.strip()
    return short


def _names(save: Any, record: Any, table: dict[str, Any] | None, fixtures: list[dict[str, Any]] | None = None) -> dict[str, Any]:
    """Database ids the app keys names on, and the competition names the save itself mentions."""
    nations = {n.nation_id: n.database_id for n in save.nations()}
    comps = {c.id: c.database_id for c in save.competitions()}
    ours = {f["competitionId"] for f in (fixtures or [])}
    if table:
        ours.add(table.get("competitionId"))
    wanted = {comps[c] for c in ours if comps.get(c) is not None}
    found: dict[int, tuple[str, str, int | None]] = {}
    ctx = save._context  # private: fmsave doesn't read these sections
    for section in ctx.info.section_schemas:
        missing = wanted - set(found)
        if not missing:
            break
        try:
            with ctx.section(section) as buf:
                found.update(_ref_names(buf, missing))
        except Exception:  # noqa: BLE001 - a section we can't open just names nothing
            continue
    comp_nations = {k: v[2] for k, v in found.items() if v[2] is not None}
    # Competitions the save never names: when every club we met in one comes from the same
    # country, it is that country's competition (a league or domestic cup); else continental.
    unnamed = {cid for cid in ours if comps.get(cid) is not None and comps[cid] not in found}
    if unnamed and record is not None:
        club_nation = {c.uid: c.nation_id for c in save.clubs()}
        seen: dict[int, set[Any]] = {}
        for f in save.fixtures():
            if f.competition_id in unnamed and record.uid in (f.home_club_uid, f.away_club_uid):
                seen.setdefault(f.competition_id, set()).update({club_nation.get(f.home_club_uid), club_nation.get(f.away_club_uid)})
        for cid, ids in seen.items():
            if len(ids) == 1 and None not in ids and nations.get(next(iter(ids))) is not None:
                comp_nations[comps[cid]] = nations[next(iter(ids))]
    return {
        "nationDbId": None if record is None or record.nation_id is None else nations.get(record.nation_id),
        "competitionDbIds": {str(k): v for k, v in comps.items() if v is not None},
        "competitionNames": {str(k): _display_name(v[0], v[1]) for k, v in found.items()},
        "competitionNationDbIds": {str(k): v for k, v in comp_nations.items()},
    }


def _wage_bill(save: Any, club_uid: int) -> int | None:
    total = 0
    for p in save.players():
        if p.club_uid == club_uid and p.contract and p.contract.wage and p.team_slot in (0, None):
            total += p.contract.wage
    return total or None


def _finances(save: Any, club_uid: int) -> dict[str, Any] | None:
    """The club's latest month: weekly wage budget and payroll, transfer budget left, balance.

    Money is in the save's base currency, which can differ from the one the game displays.
    """
    rows = [r for r in save.finances() if r.club_uid == club_uid]
    if not rows:
        return None
    r = max(rows, key=lambda x: x.month)
    return {
        "month": _iso(r.month), "balance": r.balance, "wageBudget": r.wage_budget_weekly,
        "wagePayroll": r.wage_payroll_weekly, "transferBudget": r.transfer_budget_remaining,
    }


def _tactic(save: Any, club_uid: int) -> dict[str, Any] | None:
    """The first team's first stored tactic: its name, FM style (e.g. "Custom Gegenpress") and mentality."""
    rows = [t for t in save.tactics() if t.club_uid == club_uid]
    if not rows:
        return None
    t = min(rows, key=lambda x: (x.team_slot if x.team_slot is not None else 99, x.index))
    return {"name": t.name, "style": t.style_name, "mentality": _label(t.mentality)}

_RELATION_BYTES = 16
_RELATION_CLUB = 1
_RELATION_RIVAL = 5


def _relations(record: bytes, valid: Any) -> list[bytes]:
    """The club's relationship list, the last structure of its club record.

    fmsave doesn't decode it. Worked out from real FM26/FM27 saves: a count byte, then
    16-byte entries (target u32, 4 zero bytes, level u8, 0, kind u8, type u8, intensity u8,
    2 more bytes, 0xff), followed by 2 trailing bytes. kind 1 is a club (target is its club
    index) and type 5 is a rivalry, which matches FM's Club > Club Info > Rivals.
    """
    for at in range(len(record) - 3, -1, -1):
        n = record[at]
        end = at + 1 + n * _RELATION_BYTES
        if n == 0 or end > len(record) or len(record) - end != 2:
            continue
        rows = [record[at + 1 + k * _RELATION_BYTES: at + 1 + (k + 1) * _RELATION_BYTES] for k in range(n)]
        if all(r[4:8] == b"\0\0\0\0" and r[15] == 0xFF for r in rows) and all(
            valid(struct.unpack_from("<I", r)[0]) for r in rows if r[10] == _RELATION_CLUB
        ):
            return rows
    return []


def _rivals(save: Any, club_uid: int) -> list[dict[str, Any]]:
    """The club's rivals as FM stores them, strongest first."""
    ctx = save._context  # fmsave has no public API for raw club records
    index = ctx.club_index()
    span = next((x for x in index.record_spans if x.club_uid == club_uid), None)
    if span is None:
        return []
    with ctx.section("game_db") as game_db:
        record = bytes(memoryview(game_db)[span.record_start:span.record_end])
    by_index = index.uid_by_club_index
    clubs = {c.uid: c for c in save.clubs()}
    out: list[dict[str, Any]] = []
    for row in _relations(record, lambda i: i in by_index and by_index[i] in clubs):
        if row[10] != _RELATION_CLUB or row[11] != _RELATION_RIVAL:
            continue
        club = clubs[by_index[struct.unpack_from("<I", row)[0]]]
        if club.uid != club_uid and all(r["name"] != club.name for r in out):
            out.append({"name": club.name, "uid": club.uid, "level": row[8], "intensity": row[12]})
    out.sort(key=lambda r: -r["intensity"])
    return out


def _local_rivals(save: Any, record: Any, fixtures: list[dict[str, Any]]) -> list[str]:
    """Clubs from the same city that we actually play: the save has no rivals list fmsave can read."""
    if record is None or record.city_id is None:
        return []
    opponents = {f["away"] if f["atHome"] else f["home"] for f in fixtures}
    return sorted({c.name for c in save.clubs() if c.city_id == record.city_id and c.uid != record.uid and c.name in opponents})


_OPEN: dict[str, Any] = {}


def _open(path: str) -> Any:
    """The save, kept open between calls so reading another club of the same file is quick."""
    if _OPEN.get("path") != path:
        forget()
        _OPEN.update(path=path, save=fmsave.open(path))
    return _OPEN["save"]


def forget() -> None:
    """Close the open save: the page calls this before mounting another file."""
    save = _OPEN.pop("save", None)
    _OPEN.clear()
    if save is not None:
        save.close()


def _humans(save: Any, managed: list[Any]) -> list[dict[str, Any]]:
    """Every human manager and their club, the first human first.

    fmsave lists only the first human's club. The save summary also names the others: FM27 keeps
    a profile per human (name, club short name, club database id), and both games store each
    club's short name followed by its uid. Uses fmsave's private readers (pinned to 0.21.0).
    """
    from fmsave._layouts import SaveSummaryLayout, find_layout
    from fmsave._version import read_structured_summary
    from fmsave.readers.managed import _profile_links, _summary_links, find_managed_club_layouts

    ctx = save._context
    info = ctx.info
    index = ctx.club_index()
    with ctx.section("save_game_summary") as raw:
        summary = bytes(raw)
    layouts = find_managed_club_layouts(info.section_schemas, info.build)
    links = []
    if info.game == "FM27" and index.table_layout is not None:
        layout = find_layout(SaveSummaryLayout, "save_game_summary", info.section_schemas.get("save_game_summary"), info.build).layout
        structured = read_structured_summary(summary, layout, info.build)
        if structured is not None:
            links = list(_profile_links(structured.profiles, index))
    if not links:
        links = list(_summary_links(summary, layouts.summary_strings, index))
    out: list[dict[str, Any]] = [
        {"clubUid": m.club_uid, "clubName": m.club_name, "shortName": m.club_short_name, "managerName": m.manager_name}
        for m in managed
    ]
    for link in links:
        if all(h["clubUid"] != link.club.uid for h in out):
            out.append({"clubUid": link.club.uid, "clubName": link.club.name, "shortName": link.club.short_name, "managerName": link.manager_name})
    return out


def find_clubs(path: str, query: str) -> str:
    """Clubs whose name contains the query, for importing a club that isn't a human's."""
    q = query.strip().lower()
    if len(q) < 2:
        return json.dumps([])
    rows = [c for c in _open(path).clubs() if c.name and q in c.name.lower()]
    rows.sort(key=lambda c: (-(c.reputation or 0), c.name))
    return json.dumps([{"clubUid": c.uid, "clubName": c.name, "shortName": c.short_name} for c in rows[:20]])


def summarise(path: str, club_uid: int | None = None, club_name: str | None = None) -> str:
    """Everything the app imports for one club: the given one, else the first human manager's."""
    c = _Collector()
    save = _open(path)
    try:
        info = save.info
        managed = c.run("managed club", lambda: list(save.managed_clubs()), [])
        humans = c.run("human managers", lambda: _humans(save, managed), [
            {"clubUid": m.club_uid, "clubName": m.club_name, "shortName": m.club_short_name, "managerName": m.manager_name} for m in managed
        ])
        result: dict[str, Any] = {
            "game": info.game,
            "build": info.build,
            "knownBuild": bool(info.known_build),
            "fmsave": fmsave.__version__,
            "saveName": info.save_name,
            "gameDate": _iso(info.game_date),
            "humans": humans,
            "clubUid": None,
            "club": None,
            "fixtures": [],
            "table": None,
            "squad": [],
            "stats": [],
            "transfers": [],
            "offers": [],
            "injuries": [],
            "competitions": [],
            "clubBook": [],
            "names": {"nationDbId": None, "competitionDbIds": {}},
            "warnings": c.warnings,
        }
        if club_uid is None and club_name:
            same = [h for h in humans if h["clubName"] == club_name]
            if not same:
                same = [{"clubUid": x.uid} for x in save.clubs() if x.name == club_name][:1]
            club_uid = same[0]["clubUid"] if same else None
        if club_uid is None and humans:
            club_uid = humans[0]["clubUid"]
        if club_uid is None:
            return json.dumps(result)
        uid = club_uid
        result["clubUid"] = uid
        own = next((m for m in managed if m.club_uid == uid), None)
        human = next((h for h in humans if h["clubUid"] == uid), None)
        record = c.run("club", lambda: next((x for x in save.clubs() if x.uid == uid), None), None)
        result["club"] = {
            "name": record.name if record is not None else (human or {}).get("clubName", "Unknown"),
            "shortName": record.short_name if record is not None else (human or {}).get("shortName", ""),
            "managerName": (human or {}).get("managerName"),
            "isHuman": human is not None,
            "balance": own.balance if own is not None else None,
            "reputation": None if record is None else record.reputation,
            "lastLeaguePosition": None if record is None else record.last_league_position,
        }
        team_ids = c.run("teams", lambda: _first_team_ids(save, uid), set())
        result["fixtures"] = c.run("fixtures", lambda: _fixtures(save, uid, team_ids), [])
        recent = [f for f in result["fixtures"] if not info.game_date or f["date"] is None or f["date"] >= _iso(date(info.game_date.year - 1, info.game_date.month, min(info.game_date.day, 28)))]
        result["table"] = c.run("league table", lambda: _table(save, uid, recent), None)
        result["competitions"] = c.run("competitions", lambda: _competitions(save, uid, result["fixtures"], (result["table"] or {}).get("competitionId")), [])
        c.run("match details", lambda: _match_details(save, result["fixtures"]), None)
        result["transfers"] = c.run("transfers", lambda: _transfers(save, uid, info.game_date), [])
        result["offers"] = c.run("transfer offers", lambda: _offers(save, uid), [])
        result["injuries"] = c.run("injuries", lambda: _injuries(save, uid), [])
        result["names"] = c.run("names", lambda: _names(save, record, result["table"], result["fixtures"]), {"nationDbId": None, "competitionDbIds": {}})
        result["club"]["wageBill"] = c.run("wages", lambda: _wage_bill(save, uid), None)
        result["club"]["finances"] = c.run("finances", lambda: _finances(save, uid), None)
        result["club"]["tactic"] = c.run("tactics", lambda: _tactic(save, uid), None)
        result["club"]["rivals"] = c.run("rivals", lambda: _rivals(save, uid), [])
        result["club"]["localRivals"] = c.run("rivals", lambda: _local_rivals(save, record, result["fixtures"]), [])
        result["squad"] = c.run("players", lambda: _squad(save, uid), [])
        uids = {uid}
        uids.update(u for f in result["fixtures"] for u in (f["homeUid"], f["awayUid"]))
        uids.update(u for comp in result["competitions"] for m in comp["matches"] for u in (m["homeUid"], m["awayUid"]))
        uids.update(r["clubUid"] for comp in result["competitions"] for t in comp["tables"] for r in t["rows"])
        uids.update(r["clubUid"] for r in (result["table"] or {}).get("rows", []))
        uids.update(r["uid"] for r in result["club"]["rivals"])
        uids.discard(None)
        result["clubBook"] = c.run("club ids", lambda: _club_book(save, uids), [])
        result["stats"] = c.run("season stats", lambda: _stats(save, uid), [])
        return json.dumps(result)
    except BaseException:
        forget()  # a failed read may leave the save in a bad state
        raise


def friendly_error(error: BaseException) -> str:
    if isinstance(error, fmsave.NotAFmSaveError):
        return "This file is not a Football Manager save. Pick a .fm file from your games folder."
    if isinstance(error, fmsave.UnsupportedGameError):
        return "This save comes from a Football Manager version or build the reader can't open yet. FM26 and FM27 are supported."
    if isinstance(error, fmsave.CorruptSaveError):
        return "This save looks damaged or incomplete. Try a fresh copy of the save."
    if isinstance(error, fmsave.SaveChangedError):
        return "The save changed while it was being read. Wait for Football Manager to finish saving and try again."
    if isinstance(error, MemoryError):
        return "The browser ran out of memory reading this save. Close other tabs and try again."
    if isinstance(error, OSError):
        return "The save could not be read from disk. Copy the save somewhere else and pick the copy."
    return f"Something went wrong reading this save ({type(error).__name__})."


def call(path: str, club_uid: Any = None, club_name: Any = None) -> str:
    try:
        # Anything but a number or a string (None, Pyodide's jsnull) means "not given".
        uid = int(club_uid) if isinstance(club_uid, (int, float)) else None
        name = club_name if isinstance(club_name, str) and club_name else None
        return json.dumps({"ok": json.loads(summarise(path, uid, name))})
    except Exception as error:  # noqa: BLE001 - every error reaches the page as a message
        return json.dumps({"error": friendly_error(error)})


def search(path: str, query: str) -> str:
    try:
        return json.dumps({"ok": json.loads(find_clubs(path, query))})
    except Exception as error:  # noqa: BLE001
        return json.dumps({"error": friendly_error(error)})
