#!/usr/bin/env bash
set -euo pipefail

OUT_DIR="Resources/Preinstalled/Ubuntu"
FW_DIR="Resources/Firmware"
mkdir -p "$OUT_DIR" "$FW_DIR"

BASE_URL="https://cdimage.ubuntu.com/releases/noble/release"
CANONICAL_ISO="ubuntu-24.04-live-server-arm64.iso"

echo "Resmi Ubuntu SHA256SUMS listesi alınıyor: $BASE_URL/SHA256SUMS"
curl -fsSL --retry 3 "$BASE_URL/SHA256SUMS" -o "$OUT_DIR/SHA256SUMS"

ISO_LINE="$(grep -E 'ubuntu-24\.04(\.[0-9]+)?-live-server-arm64\.iso$' "$OUT_DIR/SHA256SUMS" | head -n1)"
if [[ -z "$ISO_LINE" ]]; then
  echo "HATA: Resmi Ubuntu 24.04 ARM64 Server ISO satırı SHA256SUMS içinde bulunamadı!"
  exit 1
fi

EXPECTED_SHA="$(echo "$ISO_LINE" | awk '{print $1}')"
OFFICIAL_ISO_NAME="$(echo "$ISO_LINE" | awk '{print $2}' | tr -d '*')"
ISO_URL="$BASE_URL/$OFFICIAL_ISO_NAME"

echo "Resmi sürüm tespit edildi: $OFFICIAL_ISO_NAME"
echo "Beklenen SHA256: $EXPECTED_SHA"

if [[ ! -f "$OUT_DIR/$CANONICAL_ISO" ]]; then
  echo "Resmi Ubuntu sunucusundan indiriliyor: $ISO_URL"
  curl -fL --retry 3 --progress-bar "$ISO_URL" -o "$OUT_DIR/$CANONICAL_ISO"
fi

ACTUAL_SHA="$(shasum -a 256 "$OUT_DIR/$CANONICAL_ISO" | awk '{print $1}')"
if [[ "$ACTUAL_SHA" != "$EXPECTED_SHA" ]]; then
  echo "HATA: SHA256 doğrulaması başarısız!"
  echo "Beklenen: $EXPECTED_SHA"
  echo "Bulunan : $ACTUAL_SHA"
  rm -f "$OUT_DIR/$CANONICAL_ISO"
  exit 1
fi
echo "SHA256 doğrulaması başarılı: $ACTUAL_SHA"

cat > "$OUT_DIR/ubuntu-iso-manifest.json" <<EOF
{
  "officialFileName": "$OFFICIAL_ISO_NAME",
  "bundledFileName": "$CANONICAL_ISO",
  "officialUrl": "$ISO_URL",
  "sha256": "$EXPECTED_SHA"
}
EOF

# 32 GB sparse kurulum hedef diski (dosya boyutu ~192 KB)
if command -v qemu-img >/dev/null 2>&1 && [[ ! -f "$OUT_DIR/ubuntu-24.04-server-arm64.qcow2" ]]; then
  qemu-img create -f qcow2 "$OUT_DIR/ubuntu-24.04-server-arm64.qcow2" 32G
fi

# ARM64 ve x86_64 UEFI firmware kopyala (Homebrew qemu paketinden)
BREW_QEMU_PREFIX="$(brew --prefix qemu 2>/dev/null || true)"
for candidate in \
  "${BREW_QEMU_PREFIX}/share/qemu/edk2-aarch64-code.fd" \
  "/opt/homebrew/share/qemu/edk2-aarch64-code.fd" \
  "/usr/local/share/qemu/edk2-aarch64-code.fd"; do
  if [[ -n "$candidate" && -f "$candidate" && ! -f "$FW_DIR/QEMU_EFI.fd" ]]; then
    cp "$candidate" "$FW_DIR/QEMU_EFI.fd"
  fi
done

for candidate in \
  "${BREW_QEMU_PREFIX}/share/qemu/edk2-x86_64-code.fd" \
  "/opt/homebrew/share/qemu/edk2-x86_64-code.fd" \
  "/usr/local/share/qemu/edk2-x86_64-code.fd"; do
  if [[ -n "$candidate" && -f "$candidate" && ! -f "$FW_DIR/OVMF_CODE.fd" ]]; then
    cp "$candidate" "$FW_DIR/OVMF_CODE.fd"
  fi
done

cat > "$OUT_DIR/meta-data" <<'EOF'
instance-id: qemupocket-ubuntu-2404
local-hostname: ubuntu
EOF

cat > "$OUT_DIR/user-data" <<'EOF'
#cloud-config
users:
  - name: ubuntu
    sudo: ALL=(ALL) NOPASSWD:ALL
    shell: /bin/bash
    lock_passwd: false
chpasswd:
  list: |
    ubuntu:ubuntu
  expire: false
ssh_pwauth: true
package_update: true
packages:
  - curl
  - htop
  - nano
  - openssh-server
runcmd:
  - echo "Ubuntu 24.04 LTS Server ARM64 QemuPocket üzerinde hazır." > /etc/motd
EOF

if command -v mkisofs >/dev/null 2>&1; then
  mkisofs -output "$OUT_DIR/ubuntu-24.04-seed.iso" \
    -volid cidata -joliet -rock \
    "$OUT_DIR/user-data" "$OUT_DIR/meta-data"
fi

ls -lh "$OUT_DIR" "$FW_DIR"
echo "Resmi Ubuntu 24.04 LTS Server ARM64 ISO uygulamaya gömülmeye hazır."
