"""Compare the saved study with the local ChessMood files. Requires python-chess."""

import json
import re
from collections import Counter
from pathlib import Path

import chess.pgn

ROOT = Path(__file__).resolve().parents[2] / "chess"
PDF_LINES = Path(__file__).with_name("chessmood-pdf-lines.json")
MISTAKES = {chess.pgn.NAG_MISTAKE, chess.pgn.NAG_BLUNDER, chess.pgn.NAG_DUBIOUS_MOVE}


def source_lines(side):
    """Keep whole paths, including different move orders and exercise endpoints."""
    expected = Counter()
    marked = set()

    def visit(node, board, path):
        # A pass in a setup exercise is a separator, never a playable move.
        if path and not any(child.move for child in node.variations):
            expected[path] += 1
        for child in node.variations:
            if not child.move:
                continue
            move = board.san(child.move)
            branch = (*path, move)
            if MISTAKES & child.nags:
                marked.add(branch)
            board.push(child.move)
            visit(child, board, branch)
            board.pop()

    files = sorted((ROOT / "opening-repertoire" / side).glob("*.pgn"))
    if not files:
        raise SystemExit(f"No local {side} PGNs found")
    for file in files:
        with file.open(encoding="utf-8-sig") as stream:
            while game := chess.pgn.read_game(stream):
                if game.errors:
                    raise SystemExit(f"{file.name} could not be parsed: {game.errors}")
                visit(game, game.board(), ())

    # The Scotch PGN places $2 on the first of two identical SAN tokens.
    # The PDF teaches White's capture on p. 1 and marks Black's on p. 2.
    scotch = tuple("e4 e5 Nf3 Nc6 d4 exd4 Nxd4".split())
    if side == "White" and scotch in marked:
        marked.remove(scotch)
        marked.add((*scotch, "Nxd4"))
    return expected, marked


def add_pdf_lines(side, expected):
    """Join reviewed diagram sequences to their exact PGN move orders."""
    pages = json.loads(PDF_LINES.read_text(encoding="utf-8"))[side]
    prefixes = {path[:i] for path in expected for i in range(1, len(path))}
    pgn_paths = prefixes.union(expected)
    citations = {}
    for citation, lines in pages.items():
        for line in lines:
            before, after = line.split(" | ")
            start = tuple(before.split())
            path = (*start, *after.split())
            if start not in pgn_paths or path[:len(start) + 1] in pgn_paths or path in citations:
                raise SystemExit(f"Invalid or duplicate PDF continuation in {side}: {line}")
            # Replace a terminal exercise with its solution. Preserve separate
            # introductions (e.g. 1.e4) that also begin other PGN chapters.
            if start not in prefixes:
                expected.pop(start, None)
            expected[path] += 1
            citations[path] = citation
    return citations


def check(side, openings):
    expected, required = source_lines(side)
    pdf_lines = add_pdf_lines(side, expected)
    paths = Counter()
    flags = {}
    for opening in openings:
        if opening["side"] != side.lower():
            continue
        for line in opening["lines"]:
            if "source" not in line and line.get("recommended") is True:
                print(f"{side} · personal recommendation (outside ChessMood) · {' '.join(line['moves'])}")
                continue
            if line.get("source") != side + "Mood":
                raise SystemExit(f"Non-course line in {opening['name']}: {line['name']}")
            path = tuple(line["moves"])
            paths[path] += 1
            if path in pdf_lines:
                last_note = line.get("notes", {}).get(str(len(path)), "")
                if not last_note.endswith(f"[{pdf_lines[path]}]"):
                    raise SystemExit(f"Expected {pdf_lines[path]} for {side}: {' '.join(path)}")
            board = chess.Board()
            for ply, san in enumerate(path, 1):
                key = (*board.fen().split()[:4], san)
                marked = ply in line.get("mistakes", [])
                if flags.setdefault(key, marked) != marked:
                    raise SystemExit(f"Inconsistent mark in {side}: {' '.join(path[:ply])}")
                if path[:ply] in required and not marked:
                    raise SystemExit(f"Missing PGN mark in {side}: {' '.join(path[:ply])}")
                if marked:
                    note = line.get("notes", {}).get(str(ply), "")
                    if not re.search(r"\[[^\[\]]*\b(?:PDF · pp?\. \d+|PGN · (?:note|\?\??|\?!))[^\[\]]*\]$", note):
                        raise SystemExit(f"Missing source in {side}: {' '.join(path[:ply])}")
                board.push_san(san)
    if paths != expected:
        raise SystemExit(f"{side} paths differ. Missing {expected - paths}. Extra {paths - expected}.")
    red = sum(mark for key, mark in flags.items() if key[1] != side[0].lower())
    print(f"{side} · {sum(paths.values())} variations · {len(pdf_lines)} PDF continuations · "
          f"{len(flags)} distinct moves · {red} red replies")


if __name__ == "__main__":
    book = json.loads((ROOT / "page/repertoire.json").read_text(encoding="utf-8"))
    for color in ("Black", "White"):
        check(color, book["openings"])
