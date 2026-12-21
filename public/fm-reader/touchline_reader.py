"""Reads what THE TOUCHLINE needs from a Football Manager 26/27 save.

Runs inside Pyodide in a Web Worker (see worker.js) on top of fmsave
(https://github.com/rhiever/fmsave, MIT), which does the hard work of decoding the .fm file.
The save never leaves the browser: only fmsave and Pyodide are downloaded.

`summarise(path)` returns one JSON-friendly dict. Every section is optional: a reader that
fails adds a warning instead of failing the whole import.
"""

from __future__ import annotations

import json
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
            "date": _iso(f.date),
            "competitionId": f.competition_id,
            "competitionName": f.competition_name,
            "round": _label(f.round),
            "home": f.home_club_name or "Unknown",
            "away": f.away_club_name or "Unknown",
            "homeShort": f.home_club_short_name,
            "awayShort": f.away_club_short_name,
            "atHome": home,
            "homeGoals": f.home_goals,
            "awayGoals": f.away_goals,
            "played": bool(f.played),
            "stadium": f.stadium_name,
        })
    out.sort(key=lambda r: r["date"] or "")
    return out


def _table(save: Any, club_uid: int) -> dict[str, Any] | None:
    best = None
    for table in save.league_tables():
        rows = table.rows
        if not any(r.club_uid == club_uid and r.team_slot in (0, None) for r in rows):
            continue
        # A club can sit in more than one table (league phase, groups); the biggest is the league.
        if best is None or len(rows) > len(best.rows):
            best = table
    if best is None:
        return None
    return {
        "competitionId": best.competition_id,
        "competitionName": best.competition_name,
        "rows": [
            {
                "position": r.position,
                "club": r.club_name or "Unknown",
                "short": r.club_short_name,
                "isUs": r.club_uid == club_uid and r.team_slot in (0, None),
                "played": r.played, "won": r.won, "drawn": r.drawn, "lost": r.lost,
                "gf": r.goals_for, "ga": r.goals_against, "points": r.points,
            }
            for r in sorted(best.rows, key=lambda r: r.position)
        ],
    }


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


def summarise(path: str) -> str:
    c = _Collector()
    save = fmsave.open(path)
    try:
        info = save.info
        managed = c.run("managed club", lambda: list(save.managed_clubs()), [])
        club = managed[0] if managed else None
        result: dict[str, Any] = {
            "game": info.game,
            "build": info.build,
            "knownBuild": bool(info.known_build),
            "fmsave": fmsave.__version__,
            "saveName": info.save_name,
            "gameDate": _iso(info.game_date),
            "club": None,
            "fixtures": [],
            "table": None,
            "squad": [],
            "stats": [],
            "warnings": c.warnings,
        }
        if club is None:
            return json.dumps(result)
        uid = club.club_uid
        record = c.run("club", lambda: next((x for x in save.clubs() if x.uid == uid), None), None)
        result["club"] = {
            "name": club.club_name,
            "shortName": club.club_short_name,
            "managerName": club.manager_name,
            "balance": club.balance,
            "reputation": None if record is None else record.reputation,
            "lastLeaguePosition": None if record is None else record.last_league_position,
        }
        team_ids = c.run("teams", lambda: _first_team_ids(save, uid), set())
        result["fixtures"] = c.run("fixtures", lambda: _fixtures(save, uid, team_ids), [])
        result["table"] = c.run("league table", lambda: _table(save, uid), None)
        result["squad"] = c.run("players", lambda: _squad(save, uid), [])
        result["stats"] = c.run("season stats", lambda: _stats(save, uid), [])
        return json.dumps(result)
    finally:
        save.close()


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


def call(path: str) -> str:
    try:
        return json.dumps({"ok": json.loads(summarise(path))})
    except Exception as error:  # noqa: BLE001 - every error reaches the page as a message
        return json.dumps({"error": friendly_error(error)})
