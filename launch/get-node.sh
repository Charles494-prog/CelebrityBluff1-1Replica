#!/usr/bin/env bash
set -euo pipefail
version=v26.15.1
here="$(cd "$(dirname "$(readlink -f "$0")")/.." && pwd)"
case "$(uname -s)-$(uname -m)" in
  Linux-x86_64) kind=linux-x64; sum=382e7f8a496c242fcfa2063d23d7904cb5b0629a6cb059e26548f047511e41ae ;;
  Linux-aarch64) kind=linux-arm64; sum=47740c479c839dec174bfffccda8207540211c4d33031759fa168472f2fa6420 ;;
  *) echo "This computer needs Node.js from https://nodejs.org" >&2; exit 1 ;;
esac
name="node-$version-$kind"
address="https://nodejs.org/dist/$version/$name.tar.xz"
work="$(mktemp -d "$here/.node-XXXXXX")"
trap 'rm -rf "$work"' EXIT
echo "Getting Node.js from nodejs.org (about 35 MB, only this once)..."
if command -v curl >/dev/null; then curl -fsSL --proto '=https' --retry 2 --connect-timeout 15 -o "$work/node.tar.xz" "$address"
else wget -q --https-only -O "$work/node.tar.xz" "$address"; fi
echo "$sum  $work/node.tar.xz" | sha256sum -c --quiet - || { echo "The Node.js download was damaged. Try again." >&2; exit 1; }
tar -xJf "$work/node.tar.xz" -C "$work"
"$work/$name/bin/node" --version >/dev/null
rm -rf "$here/node"
mv "$work/$name" "$here/node"
echo "Node.js is ready."
