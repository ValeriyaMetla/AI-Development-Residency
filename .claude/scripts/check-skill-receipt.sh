#!/usr/bin/env bash
#
# check-skill-receipt.sh — Stop hook (self-correcting).
#
# When a turn did real work (ran Edit/Write/NotebookEdit/Bash) but left no
# 🧾 skill receipt in its final reply, block the stop ONCE and send Claude back
# to add the receipt. The stop_hook_active flag guards against loops: once we
# have blocked, the re-run sees it set and lets the turn end.
#
# "Did real work" is a heuristic (a work-tool was used since the last genuine
# user prompt), so it can occasionally fire on a turn that did not truly need a
# receipt — the accepted cost of automatic enforcement. Dial back to a
# systemMessage warning if the false-nags grate.
#
# Reads the hook payload (incl. transcript_path) on stdin; only READS the
# transcript, never writes it. Any parse/read failure fails open (exit 0) so a
# hook problem can never wedge the end of a turn.
#
# Wired via the Stop hook in .claude/settings.json.
set -euo pipefail

/usr/bin/python3 -I -c '
import json, sys, os

try:
    payload = json.load(sys.stdin)
except Exception:
    sys.exit(0)  # cannot parse the payload -> do nothing, let the turn end

# Loop guard: never block twice in a row.
if payload.get("stop_hook_active"):
    sys.exit(0)

path = payload.get("transcript_path") or ""
if not path or not os.path.isfile(path):
    sys.exit(0)

events = []
try:
    with open(path, "r", encoding="utf-8") as fh:
        for line in fh:
            line = line.strip()
            if not line:
                continue
            try:
                events.append(json.loads(line))
            except Exception:
                continue  # skip any malformed line
except Exception:
    sys.exit(0)

def is_user_prompt(ev):
    # A genuine user prompt, as opposed to a tool_result that is also type "user".
    if ev.get("type") != "user":
        return False
    content = ev.get("message", {}).get("content")
    if isinstance(content, str):
        return True
    if isinstance(content, list):
        return not any(
            isinstance(b, dict) and b.get("type") == "tool_result" for b in content
        )
    return False

# Scope to the current turn: everything after the last genuine user prompt.
last = -1
for i, ev in enumerate(events):
    if is_user_prompt(ev):
        last = i
turn = events[last + 1:] if last >= 0 else events

WORK_TOOLS = {"Write", "Edit", "NotebookEdit", "Bash"}
did_work = False
has_receipt = False

for ev in turn:
    if ev.get("type") != "assistant":
        continue
    content = ev.get("message", {}).get("content", [])
    if not isinstance(content, list):
        continue
    for b in content:
        if not isinstance(b, dict):
            continue
        if b.get("type") == "tool_use" and b.get("name") in WORK_TOOLS:
            did_work = True
        if b.get("type") == "text" and "🧾" in b.get("text", ""):
            has_receipt = True

if did_work and not has_receipt:
    print(json.dumps({
        "decision": "block",
        "reason": (
            "This turn ran Edit/Write/Bash but produced no 🧾 Skill receipts "
            "block. Per CLAUDE.md, add the receipt now: which skill(s) you "
            "applied, why each one fired, and what you did differently because "
            "of it. If no skills applied, say so in one line."
        ),
    }))

sys.exit(0)
'
