# QemuPocket (iOS QEMU + JIT + Resmi Tam Ubuntu 24.04 LTS Server ARM64 ISO)

UTM mimarisinden esinlenilmiş, iOS 16+ cihazlarda QEMU çalıştıran, JIT destekli, arka planda ses/PiP ile çalışabilen ve **resmi Ubuntu sunucusundan (`cdimage.ubuntu.com`) alınan tam sürüm Ubuntu 24.04 LTS Server ARM64 ISO** dosyasını `.ipa` paketinin içinde taşıyan SwiftUI projesi.

## 1. GitHub Actions ile .ipa Derleme
1. Google AI Studio'nun **GitHub sync** özelliği bu depodaki `.github/workflows/build-ipa.yml`, `project.yml`, `Sources/`, `Resources/` ve `scripts/` dosyalarını doğrudan deponuza eşitler.
2. GitHub > **Actions** sekmesine girip **`Build QemuPocket iOS IPA`** iş akışını çalıştırın (veya `main` dalına her push yaptığınızda otomatik başlar).
3. İş akışı:
   - `scripts/build-qemu-ios.sh` ile `utmapp/UTM`'in `Sysroot-ios-arm64` QEMU frameworklerini (`qemu-aarch64-softmmu.framework` ve bağımlılıkları) indirir veya kaynak koddan derler ve `actions/cache` ile önbelleğe alır.
   - `scripts/bootstrap-ubuntu.sh` ile resmi **`https://cdimage.ubuntu.com/releases/noble/release/SHA256SUMS`** üzerinden güncel **Ubuntu 24.04 LTS Server ARM64 ISO** dosyasını indirir, SHA256 doğrulamasını yapar, 32 GB QCOW2 diski ve `QEMU_EFI.fd` ile birlikte uygulamaya gömer.
   - `QemuPocket-Ubuntu2404-ARM64-unsigned.ipa` dosyasını üretir.
4. İşlem bittiğinde **Artifacts** bölümünden `QemuPocket-iOS-IPA-Ubuntu2404-Full` arşivini indirip TrollStore veya SideStore/AltStore (+ AltJIT / StikDebug) ile kurun.

## 2. Desteklenen Tüm ISO ve Disk Kalıpları
- ISO-9660, UDF (Windows/Linux DVD), Hybrid Bootable GPT/MBR ISO
- `IMG`, `DMG`, `RAW`, `BIN/CUE`, `NRG`, `MDF`
- `QCOW2`, `VDI`, `VMDK`, `VHD`, `VHDX`

## 3. Ön Yüklü "Ubuntu" VM
- Adı: `Ubuntu`
- Dahili Resmi ISO: `Preinstalled/Ubuntu/ubuntu-24.04-live-server-arm64.iso`
- Kurulum Diski: `ubuntu-24.04-server-arm64.qcow2` (32 GB)
- Kullanıcı: `ubuntu` · Şifre: `ubuntu`
- Grafik ekran (`VirtIO-GPU`) ve seri konsol (TTY) dahildir.
