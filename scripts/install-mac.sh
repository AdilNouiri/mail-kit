#!/usr/bin/env bash
# Starts the studio at each login through the launchd agent local.mail-kit-studio, which
# runs "install-mac.sh run": the studio on 127.0.0.1:4870, pinned there (--strict-port)
# because mail-hub's Templates link and the Chrome app open that address.
#
# Usage:
#   scripts/install-mac.sh          writes ~/Library/LaunchAgents/local.mail-kit-studio.plist,
#                                   (re)loads it and waits for the studio to answer
#   scripts/install-mac.sh run      what launchd runs; also works by hand for a trial
#
# The agent holds the path of the checkout it was installed from: install from the main
# checkout on the default branch, never from a task worktree.
#
# Exit codes: 0 done; 1 error. Compatible with the bash 3.2 of macOS.
set -euo pipefail

REPO_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
SCRIPT_PATH="${REPO_DIR}/scripts/install-mac.sh"
LABEL="local.mail-kit-studio"
AGENTS_DIR="${HOME}/Library/LaunchAgents"
LOG_DIR="${HOME}/Library/Logs"
PLIST="${AGENTS_DIR}/${LABEL}.plist"
PORT=4870

status() {
	printf '  %-8s %s\n' "[$1]" "$2"
}

# The plist is built without an XML library: a path holding a character XML escapes is refused.
xml_safe() {
	case "$1" in
	*'&'* | *'<'* | *'>'* | *'"'* | *"'"*) return 1 ;;
	esac
}

agent_plist() {
	cat <<EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
    <key>Label</key>
    <string>${LABEL}</string>
    <key>ProgramArguments</key>
    <array>
        <string>/bin/bash</string>
        <string>${SCRIPT_PATH}</string>
        <string>run</string>
    </array>
    <key>RunAtLoad</key>
    <true/>
    <key>KeepAlive</key>
    <true/>
    <key>ThrottleInterval</key>
    <integer>30</integer>
    <key>StandardOutPath</key>
    <string>${LOG_DIR}/mail-kit-studio.log</string>
    <key>StandardErrorPath</key>
    <string>${LOG_DIR}/mail-kit-studio.log</string>
</dict>
</plist>
EOF
}

install() {
	local value
	for value in "${SCRIPT_PATH}" "${AGENTS_DIR}" "${LOG_DIR}"; do
		if ! xml_safe "${value}"; then
			printf '[error] %s holds one of the characters & < > " '"'"': the agent file cannot use it.\n' "${value}" >&2
			exit 1
		fi
	done
	mkdir -p "${AGENTS_DIR}" "${LOG_DIR}"
	local content domain
	content="$(agent_plist)"
	domain="gui/$(id -u)"
	if [ -e "${PLIST}" ] && [ "$(cat "${PLIST}")" = "${content}" ]; then
		status ok "${PLIST}"
	else
		printf '%s\n' "${content}" >"${PLIST}"
		status changed "${PLIST}"
	fi
	if launchctl print "${domain}/${LABEL}" >/dev/null 2>&1; then
		launchctl bootout "${domain}/${LABEL}" || true
		local tries=0
		while launchctl print "${domain}/${LABEL}" >/dev/null 2>&1 && [ "${tries}" -lt 20 ]; do
			sleep 0.5
			tries=$((tries + 1))
		done
	fi
	launchctl bootstrap "${domain}" "${PLIST}"
	status changed "${LABEL} loaded"
	local tries=0
	while [ "${tries}" -lt 60 ]; do
		if curl -fsS --max-time 2 "http://127.0.0.1:${PORT}/manifest.webmanifest" >/dev/null 2>&1; then
			status ok "http://127.0.0.1:${PORT}/ answers"
			return 0
		fi
		sleep 0.5
		tries=$((tries + 1))
	done
	status FAIL "http://127.0.0.1:${PORT}/ does not answer; see ${LOG_DIR}/mail-kit-studio.log"
	exit 1
}

run() {
	# launchd runs the agent with a minimal PATH: fnm, git and gh come from Homebrew, node
	# and npm from fnm.
	export PATH="/opt/homebrew/bin:/usr/local/bin:${PATH}"
	eval "$(fnm env --shell bash)"
	cd "${REPO_DIR}"
	npm run --silent build:studio-css
	# node stays the process launchd stops.
	exec node studio/server.ts --port "${PORT}" --strict-port
}

case "${1:-install}" in
install) install ;;
run) run ;;
*)
	printf 'Usage: scripts/install-mac.sh [install | run]\n' >&2
	exit 1
	;;
esac
