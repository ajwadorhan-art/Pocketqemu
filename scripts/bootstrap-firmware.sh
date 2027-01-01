#!/usr/bin/env bash
set -euo pipefail

FW_DIR="Resources/Firmware"
mkdir -p "$FW_DIR"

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

ls -lh "$FW_DIR"
echo "UEFI firmware dosyaları hazır (dahili ISO eklenmedi)."
