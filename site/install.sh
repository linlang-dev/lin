#!/usr/bin/env sh
# Lin installer for Linux (including WSL), macOS and Windows POSIX shells.
# Usage: curl -fsSL https://linlang-dev.github.io/lin/install.sh | sh
# Optional env vars:
#   LIN_VERSION      Install a specific release tag (or stable/latest/pre/prerelease)
#   LIN_CHANNEL      Release channel: stable (default) or pre (alias: prerelease)
#   LIN_INSTALL_DIR  Target directory (default: $HOME/.lin)
#   LIN_REPO         Override GitHub repository (default: linlang-dev/lin)
set -eu

need_cmd() {
  if ! command -v "$1" >/dev/null 2>&1; then
    echo "error: required command '$1' not found" >&2
    exit 1
  fi
}

OS_RAW="$(uname -s)"
case "$OS_RAW" in
  Linux)  OS="linux" ;;
  Darwin) OS="macos" ;;
  MINGW*|MSYS*|CYGWIN*)
    # Use the Windows installer for architecture detection, ZIP, locked
    # executables and user PATH. WSL reports Linux and never takes this path.
    if command -v powershell.exe >/dev/null 2>&1; then
      PS=powershell.exe
    elif command -v pwsh.exe >/dev/null 2>&1; then
      PS=pwsh.exe
    else
      echo "error: Windows installation requires powershell.exe or pwsh.exe" >&2
      exit 1
    fi
    if [ -n "${LIN_INSTALL_DIR:-}" ] && command -v cygpath >/dev/null 2>&1; then
      LIN_INSTALL_DIR="$(cygpath -aw "$LIN_INSTALL_DIR")"
      export LIN_INSTALL_DIR
    fi
    exec "$PS" -NoProfile -NonInteractive -Command \
      '$ErrorActionPreference = "Stop"; Invoke-RestMethod https://linlang-dev.github.io/lin/install.ps1 | Invoke-Expression'
    ;;
  *)
    echo "error: unsupported OS '$OS_RAW'" >&2
    exit 1
    ;;
esac

need_cmd curl
need_cmd tar
REPO="${LIN_REPO:-linlang-dev/lin}"
INSTALL_DIR="${LIN_INSTALL_DIR:-$HOME/.lin}"
ARCH_RAW="$(uname -m)"

case "$ARCH_RAW" in
  x86_64|amd64)   ARCH="x86_64" ;;
  aarch64|arm64)  ARCH="aarch64" ;;
  riscv64)        ARCH="riscv64" ;;
  loongarch64)    ARCH="loongarch64" ;;
  *)
    echo "error: unsupported architecture '$ARCH_RAW'" >&2
    exit 1
    ;;
esac

if [ "$OS" = "macos" ] && [ "$ARCH" != "aarch64" ]; then
  echo "error: macOS release binaries currently target Apple Silicon (aarch64); got '$ARCH'" >&2
  exit 1
fi

CHANNEL="$(printf '%s' "${LIN_CHANNEL:-stable}" | tr '[:upper:]' '[:lower:]')"
if [ "$CHANNEL" = "latest" ]; then
  CHANNEL="stable"
fi
VERSION="${LIN_VERSION:-}"
case "$VERSION" in
  stable|latest) CHANNEL="stable"; VERSION="" ;;
  pre|prerelease) CHANNEL="pre"; VERSION="" ;;
esac
case "$CHANNEL" in
  stable|pre|prerelease) ;;
  *)
    echo "error: invalid LIN_CHANNEL '$CHANNEL' (expected: stable or pre)" >&2
    exit 1
    ;;
esac

if [ -z "$VERSION" ]; then
  if [ "$CHANNEL" = "pre" ] || [ "$CHANNEL" = "prerelease" ]; then
    echo "Resolving latest Lin release (pre channel)..."
    if [ "$REPO" = "linlang-dev/lin" ]; then
      REL_JSON="$(curl -fsSL --max-time 15 "https://linlang-dev.github.io/lin/releases.json" 2>/dev/null || true)"
      if [ -n "$REL_JSON" ]; then
        VERSION="$(printf '%s' "$REL_JSON" | tr -d '\r\n' | sed -n 's/.*"prerelease"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/p' | head -n 1 || true)"
        if [ -z "$VERSION" ]; then
          VERSION="$(printf '%s' "$REL_JSON" | tr -d '\r\n' | sed -n 's/.*"stable"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/p' | head -n 1 || true)"
        fi
      fi
    fi
    if [ -z "$VERSION" ]; then
      ATOM_XML="$(curl -fsSL --max-time 30 "https://github.com/${REPO}/releases.atom" 2>/dev/null || true)"
      if [ -n "$ATOM_XML" ]; then
        VERSION="$(printf '%s' "$ATOM_XML" | grep -o '/releases/tag/[0-9][0-9]*\.[0-9][0-9]*\.[0-9][0-9]*[^"<'"'"'?#/ ]*' | sed 's|^/releases/tag/||' | head -n 1 || true)"
      fi
    fi
    if [ -z "$VERSION" ]; then
      LATEST_URL="$(curl -fsSLI -o /dev/null -w '%{url_effective}' "https://github.com/${REPO}/releases/latest")"
      VERSION="${LATEST_URL##*/}"
    fi
  else
    echo "Resolving latest Lin release..."
    LATEST_URL="$(curl -fsSLI -o /dev/null -w '%{url_effective}' "https://github.com/${REPO}/releases/latest")"
    VERSION="${LATEST_URL##*/}"
  fi
  if [ -z "$VERSION" ] || [ "$VERSION" = "latest" ]; then
    echo "error: failed to resolve latest release version; set LIN_VERSION explicitly" >&2
    exit 1
  fi
fi

PKG="lin-${VERSION}-${OS}-${ARCH}"
ARCHIVE="${PKG}.tar.gz"
BASE_URL="https://github.com/${REPO}/releases/download/${VERSION}"

TMP_DIR="$(mktemp -d)"
trap 'rm -rf "$TMP_DIR"' EXIT

echo "Downloading ${ARCHIVE} (${VERSION})..."
curl -fsSL "${BASE_URL}/${ARCHIVE}" -o "${TMP_DIR}/${ARCHIVE}"

if curl -fsSL "${BASE_URL}/SHA256SUMS.txt" -o "${TMP_DIR}/SHA256SUMS.txt" 2>/dev/null; then
  EXPECTED="$(grep " ${ARCHIVE}\$" "${TMP_DIR}/SHA256SUMS.txt" | awk '{print $1}' | head -n 1 || true)"
  if [ -n "$EXPECTED" ]; then
    if command -v sha256sum >/dev/null 2>&1; then
      ACTUAL="$(sha256sum "${TMP_DIR}/${ARCHIVE}" | awk '{print $1}')"
    elif command -v shasum >/dev/null 2>&1; then
      ACTUAL="$(shasum -a 256 "${TMP_DIR}/${ARCHIVE}" | awk '{print $1}')"
    else
      ACTUAL=""
    fi
    if [ -n "$ACTUAL" ] && [ "$ACTUAL" != "$EXPECTED" ]; then
      echo "error: SHA-256 mismatch for ${ARCHIVE} (expected ${EXPECTED}, got ${ACTUAL})" >&2
      exit 1
    fi
    [ -n "$ACTUAL" ] && echo "Verified SHA-256: ${ACTUAL}"
  fi
fi

tar -xzf "${TMP_DIR}/${ARCHIVE}" -C "${TMP_DIR}"

USE_UNIFIED=0
V_MAJOR="$(printf '%s' "$VERSION" | cut -d. -f1)"
V_MINOR="$(printf '%s' "$VERSION" | cut -d. -f2)"
case "${V_MAJOR}.${V_MINOR}" in
  *[!0-9.]*) ;;
  *)
    if [ -n "$V_MAJOR" ] && [ -n "$V_MINOR" ] && { [ "$V_MAJOR" -gt 0 ] || [ "$V_MINOR" -ge 18 ]; }; then
      USE_UNIFIED=1
    fi
    ;;
esac

mkdir -p "${INSTALL_DIR}/bin"
if [ "$USE_UNIFIED" = "1" ]; then
  TC_DIR="${INSTALL_DIR}/toolchains/${VERSION}"
  rm -rf "${TC_DIR}"
  mkdir -p "${TC_DIR}"
  for sub in bin core std runtime docs editors; do
    if [ -d "${TMP_DIR}/${PKG}/${sub}" ]; then
      cp -R "${TMP_DIR}/${PKG}/${sub}" "${TC_DIR}/${sub}"
    fi
  done
  for f in README.md LICENSE; do
    if [ -f "${TMP_DIR}/${PKG}/${f}" ]; then
      cp "${TMP_DIR}/${PKG}/${f}" "${TC_DIR}/${f}"
    fi
  done
  chmod +x "${TC_DIR}/bin/lin"
  cp "${TC_DIR}/bin/lin" "${INSTALL_DIR}/bin/lin.new.$$"
  chmod +x "${INSTALL_DIR}/bin/lin.new.$$"
  mv -f "${INSTALL_DIR}/bin/lin.new.$$" "${INSTALL_DIR}/bin/lin"
  printf '%s\n' "${VERSION}" > "${INSTALL_DIR}/default_toolchain"
  for legacy in core std runtime docs editors; do
    if [ -d "${INSTALL_DIR}/${legacy}" ]; then
      rm -rf "${INSTALL_DIR}/${legacy}"
    fi
  done
else
  for sub in bin core std runtime docs editors; do
    if [ -d "${TMP_DIR}/${PKG}/${sub}" ]; then
      rm -rf "${INSTALL_DIR}/${sub}"
      cp -R "${TMP_DIR}/${PKG}/${sub}" "${INSTALL_DIR}/${sub}"
    fi
  done
  for f in README.md LICENSE; do
    if [ -f "${TMP_DIR}/${PKG}/${f}" ]; then
      cp "${TMP_DIR}/${PKG}/${f}" "${INSTALL_DIR}/${f}"
    fi
  done
  chmod +x "${INSTALL_DIR}/bin/lin"
fi

echo ""
echo "Installed Lin ${VERSION} to ${INSTALL_DIR}"
"${INSTALL_DIR}/bin/lin" version || true

case ":${PATH}:" in
  *":${INSTALL_DIR}/bin:"*) ;;
  *)
    EXPORT_HOME="export LIN_HOME=\"${INSTALL_DIR}\""
    EXPORT_LINE="export PATH=\"${INSTALL_DIR}/bin:\$PATH\""
    PROFILE=""
    if [ "${LIN_NO_MODIFY_PATH:-0}" != "1" ]; then
      case "${SHELL:-}" in
        */zsh)  PROFILE="${ZDOTDIR:-$HOME}/.zshrc" ;;
        */bash) PROFILE="$HOME/.bashrc" ;;
        *)
          if [ -f "$HOME/.zshrc" ]; then PROFILE="$HOME/.zshrc"
          elif [ -f "$HOME/.bashrc" ]; then PROFILE="$HOME/.bashrc"
          else PROFILE="$HOME/.profile"
          fi
          ;;
      esac
      if [ -n "$PROFILE" ]; then
        if [ ! -f "$PROFILE" ] || ! grep -F "${INSTALL_DIR}/bin" "$PROFILE" >/dev/null 2>&1; then
          printf '\n# Lin programming language\n%s\n%s\n' "$EXPORT_HOME" "$EXPORT_LINE" >> "$PROFILE"
          echo "Added LIN_HOME and ${INSTALL_DIR}/bin to ${PROFILE}"
        fi
      fi
    fi
    echo ""
    if [ -n "$PROFILE" ]; then
      echo "Restart your terminal or run:"
      echo "  source \"${PROFILE}\""
    else
      echo "Add Lin to your PATH:"
      echo "  ${EXPORT_HOME}"
      echo "  ${EXPORT_LINE}"
    fi
    ;;
esac
