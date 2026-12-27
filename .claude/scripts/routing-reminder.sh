#!/usr/bin/env bash
#
# routing-reminder.sh — UserPromptSubmit hook.
#
# Injects the CLAUDE.md routing-check reminder into EVERY turn, so it rides in
# next to the newest user message instead of drifting to the back of context
# the way the session-start CLAUDE.md does. This is a deterministic *nudge*: the
# text always appears, but acting on it is still model judgment (see the Stop
# hook check-skill-receipt.sh for the enforcement half).
#
# Reads no input (ignores the hook payload on stdin), so there is no injection
# surface. Emits hookSpecificOutput.additionalContext as JSON on stdout.
#
# Wired via the UserPromptSubmit hook in .claude/settings.json.
set -euo pipefail

/usr/bin/python3 -I -c '
import json

reminder = (
    "🧭 Routing check (skip on pure Q&A): before producing any spec, code, or "
    "design — (1) place the task in the SKILLS-LIBRARY taxonomy, (2) load the "
    "matched category plus the always-consult standards (secure-coding, "
    "testing-code-review; accessibility + ux-usability for any UI; responsible-ai "
    "for any AI feature; judge-arch for any app-code change), (3) state the "
    "routing in one line naming each skill and why. Close the turn with a "
    "🧾 Skill receipts block (which skill, why, how)."
)

print(json.dumps({
    "hookSpecificOutput": {
        "hookEventName": "UserPromptSubmit",
        "additionalContext": reminder,
    }
}))
'
