#!/usr/bin/env bash
# Build an x86-64 Linux preview with the upstream NSH Linux runtime.
set -euo pipefail
cd "$(dirname "$0")/.."
[[ $(uname -sm) == 'Linux x86_64' ]] || { echo "Requires x86-64 Linux" >&2; exit 1; }
work=$(mktemp -d)
trap 'rm -rf -- "$work"' EXIT
archive=${NSH_ARCHIVE:-$work/nsh.tar.gz}
if [[ -z ${NSH_ARCHIVE:-} ]]; then
  curl -fsSL https://github.com/longbridge/nsh/releases/download/v0.4.0/nsh-linux-x86_64.tar.gz -o "$archive"
fi
echo "8806121aebf40bb51f8fb6aa703722fbb01253f9a435759c18d53beece1ec976  $archive" | sha256sum -c -
tar -xzf "$archive" -C "$work" nsh/bin/nsh nsh/runtime/gpui/nsh-gpui-host
stage="$work/r3code"
mkdir -p "$stage/tools" "$stage/server-rs/target/release"
if [[ -z ${R3_SERVER_BINARY:-} ]]; then
  cargo build --locked --manifest-path server-rs/Cargo.toml
fi
strip -o "$stage/server-rs/target/release/t3code" "${R3_SERVER_BINARY:-server-rs/target/debug/t3code}"
install -m755 "$work/nsh/runtime/gpui/nsh-gpui-host" "$stage/"
"$work/nsh/bin/nsh" build t3ui/App.tsx --release --out "$stage/ui"
cp tools/{run_local,build_theme,codex_auth,desktop_browser_bridge,server_exposure}.py "$stage/tools/"
cp -r LICENSE LICENSES LICENSING.md COMPONENT-LICENSES.md "$stage/"
chmod -R u=rwX,go=rX "$stage"
tar --sort=name --mtime=@0 --owner=0 --group=0 --numeric-owner --exclude=bundle.js --exclude=bundle.js.map \
    -C "$work" -czf "${1:-r3code-linux-x86_64.tar.gz}" r3code
