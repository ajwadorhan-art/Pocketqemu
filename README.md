# QemuPocket (iOS QEMU + JIT)

UTM mimarisinden esinlenilmiş, iOS 16+ cihazlarda QEMU çalıştıran, JIT destekli, arka planda ses/PiP ile çalışabilen ve **dahili ISO içermeyen hafif** SwiftUI sanallaştırma uygulaması. İstediğiniz herhangi bir `.iso`, `.dmg`, `.img`, `.qcow2`, `.vdi`, `.vmdk`, `.vhd`, `.vhdx`, `.raw`, `.bin`, `.cue`, `.nrg` veya `.mdf` kalıbını cihazınızdan seçip sanal makineye bağlayabilirsiniz.

## 1. GitHub Actions ile .ipa Derleme
1. Google AI Studio'nun **GitHub sync** özelliği bu depodaki `.github/workflows/build-ipa.yml`, `project.yml`, `Sources/`, `Resources/` ve `scripts/` dosyalarını doğrudan deponuza eşitler.
2. GitHub > **Actions** sekmesine girip **`Build QemuPocket iOS IPA`** iş akışını çalıştırın (veya `main` dalına her push yaptığınızda otomatik başlar).
3. İş akışı:
   - `scripts/build-qemu-ios.sh` ile `utmapp/UTM`'in `Sysroot-ios-arm64` QEMU frameworklerini (`qemu-aarch64-softmmu.framework`, `qemu-x86_64-softmmu.framework`, `qemu-ppc-softmmu.framework` ve bağımlılıkları) indirir veya kaynak koddan derler.
   - `scripts/bootstrap-firmware.sh` ile yalnızca `QEMU_EFI.fd` ve `OVMF_CODE.fd` UEFI firmware dosyalarını ekler (**herhangi bir ISO gömülmez**).
   - `QemuPocket-unsigned.ipa` dosyasını üretir.
4. İşlem bittiğinde **Artifacts** bölümünden `QemuPocket-iOS-IPA` arşivini indirip TrollStore veya SideStore/AltStore (+ AltJIT / StikDebug) ile kurun.

## 2. Desteklenen İşletim Sistemleri ve Mimariler (TCG JIT Çevirisi)
- **Ubuntu / Linux (`aarch64`, `x86_64`, `riscv64`)**: Kendi ISO/disk kalıbınızla `virt` / `q35` + `ramfb` / VirtIO-GPU.
- **macOS PowerPC (`ppc` / `ppc64`)**: `mac99,via=pmu`, PowerPC G4 / G5 (`970fx`), SunGEM ağ kartı ve OpenBIOS ile Mac OS X 10.0–10.5 / Mac OS 9.
- **macOS Intel (`x86_64`)**: `q35`, `isa-applesmc`, ICH9 SATA, `OVMF_CODE.fd` ve `e1000-82545em` desteği.
- **Windows (`x86_64` & `aarch64`)**: Windows 10/11 x64 için Hyper-V TCG hızlandırma bayrakları (`hv_relaxed,hv_spinlocks,hv_vapic,hv_time`) + OVMF UEFI; Windows 11 ARM64 için `QEMU_EFI.fd` + `ramfb`.

## 3. Desteklenen Tüm ISO ve Disk Kalıpları
- ISO-9660, UDF (Windows/Linux DVD), HFS+/Hybrid Bootable GPT/MBR ISO
- `IMG`, `DMG`, `RAW`, `BIN/CUE`, `NRG`, `MDF`
- `QCOW2`, `VDI`, `VMDK`, `VHD`, `VHDX`
