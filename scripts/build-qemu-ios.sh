#!/usr/bin/env bash
set -euo pipefail

FRAMEWORKS_DIR="$(pwd)/Frameworks"
mkdir -p "$FRAMEWORKS_DIR"

# Zaten cached veya hazır frameworkler (aarch64 + x86_64 + ppc) varsa tekrar indirme/derleme yapma
if find "$FRAMEWORKS_DIR" -maxdepth 2 -name "qemu-aarch64-softmmu.framework" | grep -q . \
   && find "$FRAMEWORKS_DIR" -maxdepth 2 -name "qemu-x86_64-softmmu.framework" | grep -q . \
   && find "$FRAMEWORKS_DIR" -maxdepth 2 -name "qemu-ppc-softmmu.framework" | grep -q .; then
  echo "Hazır QEMU iOS ARM64 / x86_64 / PowerPC frameworkleri bulundu: $FRAMEWORKS_DIR"
  ls -lh "$FRAMEWORKS_DIR"
  exit 0
fi

TMP_WORK="$(mktemp -d)"
trap 'rm -rf "$TMP_WORK"' EXIT

copy_frameworks_from_sysroot() {
  local root="$1"
  echo "Sysroot içinden .framework / .xcframework kopyalanıyor (aarch64, x86_64, ppc, ppc64, riscv64): $root"
  find "$root" -maxdepth 4 -type d \( -name "*.framework" -o -name "*.xcframework" \) -print0 | while IFS= read -r -d '' fw; do
    cp -R "$fw" "$FRAMEWORKS_DIR/"
  done
}

# 1. Öncelik: GitHub Actions API ile utmapp/UTM'in son başarılı Sysroot-ios-arm64 çıktısını çek
if command -v gh >/dev/null 2>&1 && [[ -n "${GH_TOKEN:-}" ]]; then
  echo "utmapp/UTM üzerinden Sysroot-ios-arm64 artifact aranıyor..."
  ARTIFACT_URL="$(
    gh api "repos/utmapp/UTM/actions/artifacts?name=Sysroot-ios-arm64&per_page=10" \
      --jq '.artifacts[] | select(.expired == false) | .archive_download_url' 2>/dev/null | head -n1 || true
  )"
  if [[ -n "$ARTIFACT_URL" ]]; then
    echo "Sysroot-ios-arm64 indiriliyor..."
    if curl -fsSL -H "Authorization: Bearer $GH_TOKEN" -L "$ARTIFACT_URL" -o "$TMP_WORK/sysroot.zip"; then
      unzip -q "$TMP_WORK/sysroot.zip" -d "$TMP_WORK/sysroot"
      find "$TMP_WORK/sysroot" -type f \( -name "*.tar.gz" -o -name "*.tar.xz" -o -name "*.tgz" \) -exec tar -xf {} -C "$TMP_WORK/sysroot" \;
      copy_frameworks_from_sysroot "$TMP_WORK/sysroot"
    fi
  fi
fi

# 2. Yedek: Artifact çekilemezse utmapp/UTM kaynak kodundan iOS ARM64 QEMU sysroot'u (tüm mimariler: aarch64, x86_64, ppc, ppc64, riscv64) derle
if ! find "$FRAMEWORKS_DIR" -maxdepth 2 -name "qemu-aarch64-softmmu.framework" | grep -q .; then
  echo "Sysroot artifact indirilemedi; utmapp/UTM build_dependencies.sh ile iOS ARM64 QEMU (aarch64/x86_64/ppc) derleniyor..."
  git clone --depth 1 https://github.com/utmapp/UTM.git "$TMP_WORK/UTM"
  pushd "$TMP_WORK/UTM" >/dev/null
  chmod +x scripts/build_dependencies.sh
  ./scripts/build_dependencies.sh -p ios -a arm64
  copy_frameworks_from_sysroot "$TMP_WORK/UTM/sysroot-ios-arm64"
  popd >/dev/null
fi

for req in qemu-aarch64-softmmu.framework qemu-x86_64-softmmu.framework qemu-ppc-softmmu.framework; do
  if ! find "$FRAMEWORKS_DIR" -maxdepth 2 -name "$req" | grep -q .; then
    echo "UYARI: $req bulunamadı!"
  fi
done

if ! find "$FRAMEWORKS_DIR" -maxdepth 2 -name "qemu-aarch64-softmmu.framework" | grep -q .; then
  echo "HATA: qemu-aarch64-softmmu.framework üretilemedi!"
  exit 1
fi

echo "QEMU iOS frameworkleri hazır:"
ls -lh "$FRAMEWORKS_DIR"
