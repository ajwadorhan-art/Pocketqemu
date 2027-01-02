#!/usr/bin/env bash
set -euo pipefail

FRAMEWORKS_DIR="$(pwd)/Frameworks"
TCI_DIR="$FRAMEWORKS_DIR/TCI"
mkdir -p "$FRAMEWORKS_DIR" "$TCI_DIR"

has_jit_frameworks() {
  find "$FRAMEWORKS_DIR" -maxdepth 1 -name "qemu-aarch64-softmmu.framework" | grep -q . \
    && find "$FRAMEWORKS_DIR" -maxdepth 1 -name "qemu-x86_64-softmmu.framework" | grep -q . \
    && find "$FRAMEWORKS_DIR" -maxdepth 1 -name "qemu-ppc-softmmu.framework" | grep -q .
}

has_tci_frameworks() {
  find "$TCI_DIR" -maxdepth 1 -name "qemu-aarch64-softmmu.framework" | grep -q .
}

if has_jit_frameworks && has_tci_frameworks; then
  echo "Hazır QEMU iOS (JIT + TCI) frameworkleri bulundu: $FRAMEWORKS_DIR"
  ls -lh "$FRAMEWORKS_DIR" "$TCI_DIR"
  exit 0
fi

TMP_WORK="$(mktemp -d)"
trap 'rm -rf "$TMP_WORK"' EXIT

copy_frameworks_from_sysroot() {
  local root="$1"
  local dest="$2"
  local qemu_only="${3:-0}"
  echo "Sysroot içinden framework kopyalanıyor ($root -> $dest)..."
  mkdir -p "$dest"
  if [[ "$qemu_only" == "1" ]]; then
    find "$root" -maxdepth 4 -type d \( -name "qemu-*-softmmu.framework" -o -name "qemu-*-softmmu.xcframework" \) -print0 | while IFS= read -r -d '' fw; do
      cp -R "$fw" "$dest/"
    done
  else
    find "$root" -maxdepth 4 -type d \( -name "*.framework" -o -name "*.xcframework" \) -print0 | while IFS= read -r -d '' fw; do
      cp -R "$fw" "$dest/"
    done
  fi
}

fetch_utm_artifact() {
  local artifact_name="$1"
  local out_sub="$2"
  if ! command -v gh >/dev/null 2>&1 || [[ -z "${GH_TOKEN:-}" ]]; then
    return 1
  fi
  echo "utmapp/UTM üzerinden $artifact_name artifact aranıyor..."
  local artifact_url
  artifact_url="$(
    gh api "repos/utmapp/UTM/actions/artifacts?name=$artifact_name&per_page=10" \
      --jq '.artifacts[] | select(.expired == false) | .archive_download_url' 2>/dev/null | head -n1 || true
  )"
  if [[ -z "$artifact_url" ]]; then
    return 1
  fi
  echo "$artifact_name indiriliyor..."
  mkdir -p "$TMP_WORK/$out_sub"
  if curl -fsSL -H "Authorization: Bearer $GH_TOKEN" -L "$artifact_url" -o "$TMP_WORK/$out_sub.zip"; then
    unzip -q "$TMP_WORK/$out_sub.zip" -d "$TMP_WORK/$out_sub"
    find "$TMP_WORK/$out_sub" -type f \( -name "*.tar.gz" -o -name "*.tar.xz" -o -name "*.tgz" \) -exec tar -xf {} -C "$TMP_WORK/$out_sub" \;
    return 0
  fi
  return 1
}

# 1. JIT destekli iOS ARM64 Sysroot (Sysroot-ios-arm64)
if ! has_jit_frameworks; then
  if fetch_utm_artifact "Sysroot-ios-arm64" "sysroot-jit"; then
    copy_frameworks_from_sysroot "$TMP_WORK/sysroot-jit" "$FRAMEWORKS_DIR" 0
  else
    echo "Sysroot-ios-arm64 artifact indirilemedi; utmapp/UTM kaynak kodundan derleniyor..."
    git clone --depth 1 https://github.com/utmapp/UTM.git "$TMP_WORK/UTM"
    pushd "$TMP_WORK/UTM" >/dev/null
    chmod +x scripts/build_dependencies.sh
    ./scripts/build_dependencies.sh -p ios -a arm64
    copy_frameworks_from_sysroot "$TMP_WORK/UTM/sysroot-ios-arm64" "$FRAMEWORKS_DIR" 0
    popd >/dev/null
  fi
fi

# 2. JIT olmadan (TCI / UTM SE) çalışabilmesi için Sysroot-ios-tci-arm64
if ! has_tci_frameworks; then
  if fetch_utm_artifact "Sysroot-ios-tci-arm64" "sysroot-tci"; then
    copy_frameworks_from_sysroot "$TMP_WORK/sysroot-tci" "$TCI_DIR" 1
  else
    echo "Sysroot-ios-tci-arm64 artifact indirilemedi; TCI (JIT-siz) QEMU frameworkleri derleniyor..."
    if [[ ! -d "$TMP_WORK/UTM" ]]; then
      git clone --depth 1 https://github.com/utmapp/UTM.git "$TMP_WORK/UTM"
    fi
    pushd "$TMP_WORK/UTM" >/dev/null
    chmod +x scripts/build_dependencies.sh
    ./scripts/build_dependencies.sh -p ios-tci -a arm64 || true
    if [[ -d "$TMP_WORK/UTM/sysroot-ios-tci-arm64" ]]; then
      copy_frameworks_from_sysroot "$TMP_WORK/UTM/sysroot-ios-tci-arm64" "$TCI_DIR" 1
    fi
    popd >/dev/null
  fi
fi

if ! find "$FRAMEWORKS_DIR" -maxdepth 1 -name "qemu-aarch64-softmmu.framework" | grep -q .; then
  echo "HATA: qemu-aarch64-softmmu.framework üretilemedi!"
  exit 1
fi

echo "QEMU iOS frameworkleri hazır:"
ls -lh "$FRAMEWORKS_DIR" "$TCI_DIR" || true
