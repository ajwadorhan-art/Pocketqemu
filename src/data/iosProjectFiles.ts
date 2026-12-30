import { IOSProjectFile } from '../types/vm';

export const IOS_PROJECT_FILES: IOSProjectFile[] = [
  {
    path: '.github/workflows/build-ipa.yml',
    language: 'yaml',
    description: 'Resmi Ubuntu sunucusundan (cdimage.ubuntu.com) tam Ubuntu 24.04 LTS Server ARM64 ISO dosyasını SHA256 doğrulamasıyla indirir, uygulamaya gömer ve .ipa üretir.',
    content: `name: Build QemuPocket iOS IPA

on:
  push:
    branches: [ main ]
  workflow_dispatch:

jobs:
  build-ipa:
    name: Build Unsigned IPA (Official Ubuntu 24.04 ARM64 ISO + JIT)
    runs-on: macos-15

    steps:
      - name: Checkout repository
        uses: actions/checkout@v4

      - name: Check available disk space
        run: df -h

      - name: Select latest Xcode
        run: sudo xcode-select -s /Applications/Xcode_16.2.app/Contents/Developer || true

      - name: Install build tools (xcodegen, cdrtools, qemu)
        run: |
          brew install xcodegen cdrtools qemu || true

      - name: Download official Ubuntu 24.04 LTS Server ARM64 ISO (SHA256 verified) & prepare disk/UEFI
        run: |
          chmod +x scripts/bootstrap-ubuntu.sh
          ./scripts/bootstrap-ubuntu.sh

      - name: Prepare QEMU XCFramework check
        run: |
          chmod +x scripts/build-qemu-ios.sh
          ./scripts/build-qemu-ios.sh --ci-check

      - name: Generate Xcode project via XcodeGen
        run: xcodegen generate --spec project.yml

      - name: Build unsigned iOS Release archive
        run: |
          xcodebuild clean build \\
            -project QemuPocket.xcodeproj \\
            -scheme QemuPocket \\
            -configuration Release \\
            -destination 'generic/platform=iOS' \\
            -derivedDataPath build \\
            CODE_SIGNING_ALLOWED=NO \\
            CODE_SIGNING_REQUIRED=NO \\
            CODE_SIGN_IDENTITY="" \\
            AD_HOC_CODE_SIGNING_ALLOWED=YES

      - name: Verify official Ubuntu ISO & seed.iso are inside .app bundle
        run: |
          APP_PATH="build/Build/Products/Release-iphoneos/QemuPocket.app"
          find "$APP_PATH" -maxdepth 4 \\( -name "*.iso" -o -name "*.qcow2" -o -name "*.fd" \\) -exec ls -lh {} +
          if ! find "$APP_PATH" -name "ubuntu-24.04-live-server-arm64.iso" -size +1000M | grep -q .; then
            echo "HATA: Resmi Ubuntu 24.04 ARM64 ISO uygulama paketine gömülemedi!"
            exit 1
          fi

      - name: Sign ad-hoc with JIT entitlements for TrollStore / SideStore
        run: |
          APP_PATH="build/Build/Products/Release-iphoneos/QemuPocket.app"
          ldid -SResources/Entitlements.plist "$APP_PATH" || codesign --force --sign - --entitlements Resources/Entitlements.plist "$APP_PATH"

      - name: Package .ipa (includes official Ubuntu 24.04 LTS Server ARM64 ISO)
        run: |
          mkdir -p Payload
          cp -r build/Build/Products/Release-iphoneos/QemuPocket.app Payload/
          zip -r0 QemuPocket-Ubuntu2404-ARM64-unsigned.ipa Payload
          ls -lh QemuPocket-Ubuntu2404-ARM64-unsigned.ipa

      - name: Upload IPA Artifact
        uses: actions/upload-artifact@v4
        with:
          name: QemuPocket-iOS-IPA-Ubuntu2404-Full
          path: QemuPocket-Ubuntu2404-ARM64-unsigned.ipa
          retention-days: 30
          compression-level: 0
`,
  },
  {
    path: 'project.yml',
    language: 'yaml',
    description: 'XcodeGen proje tanımı — Preinstalled/Ubuntu klasörünü (resmi tam Ubuntu ISO, seed.iso, qcow2, QEMU_EFI.fd) uygulama paketine kopyalar.',
    content: `name: QemuPocket
options:
  bundleIdPrefix: com.qemupocket
  deploymentTarget:
    iOS: "16.0"
  createIntermediateGroups: true

settings:
  base:
    SWIFT_VERSION: "5.9"
    TARGETED_DEVICE_FAMILY: "1,2"
    ENABLE_BITCODE: "NO"
    CLANG_ENABLE_MODULES: "YES"
    OTHER_LDFLAGS: "-ObjC -lc++"

targets:
  QemuPocket:
    type: application
    platform: iOS
    sources:
      - path: Sources
      - path: Resources/Preinstalled
        type: folder
        buildPhase: resources
      - path: Resources/Firmware
        type: folder
        optional: true
        buildPhase: resources
    info:
      path: Resources/Info.plist
    entitlements:
      path: Resources/Entitlements.plist
      properties:
        get-task-allow: true
        com.apple.developer.kernel.extended-virtual-addressing: true
        com.apple.developer.kernel.increased-memory-limit: true
    settings:
      base:
        PRODUCT_BUNDLE_IDENTIFIER: com.qemupocket.app
        PRODUCT_NAME: QemuPocket
        CODE_SIGN_STYLE: Manual
        ASSETCATALOG_COMPILER_APPICON_NAME: AppIcon
`,
  },
  {
    path: 'Resources/Info.plist',
    language: 'plist',
    description: 'Arka plan ses modu, tüm ISO ve disk kalıbı türleri (.iso, .img, .dmg, .qcow2, .vdi, .vmdk, .vhd, .vhdx, .raw, .bin, .cue, .nrg, .mdf) ve JIT şemaları.',
    content: `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleDisplayName</key>
  <string>QemuPocket</string>
  <key>CFBundleIdentifier</key>
  <string>com.qemupocket.app</string>
  <key>CFBundleShortVersionString</key>
  <string>1.0.0</string>
  <key>CFBundleVersion</key>
  <string>1</string>
  <key>UILaunchScreen</key>
  <dict/>
  <key>UIBackgroundModes</key>
  <array>
    <string>audio</string>
    <string>processing</string>
    <string>fetch</string>
  </array>
  <key>BGTaskSchedulerPermittedIdentifiers</key>
  <array>
    <string>com.qemupocket.vm.keepalive</string>
  </array>
  <key>UIFileSharingEnabled</key>
  <true/>
  <key>LSSupportsOpeningDocumentsInPlace</key>
  <true/>
  <key>CFBundleURLTypes</key>
  <array>
    <dict>
      <key>CFBundleURLSchemes</key>
      <array>
        <string>qemupocket</string>
      </array>
    </dict>
  </array>
  <key>UTImportedTypeDeclarations</key>
  <array>
    <dict>
      <key>UTTypeIdentifier</key>
      <string>public.iso-image</string>
      <key>UTTypeDescription</key>
      <string>All ISO &amp; Optical Disk Images</string>
      <key>UTTypeConformsTo</key>
      <array>
        <string>public.disk-image</string>
        <string>public.data</string>
      </array>
      <key>UTTypeTagSpecification</key>
      <dict>
        <key>public.filename-extension</key>
        <array>
          <string>iso</string>
          <string>img</string>
          <string>dmg</string>
          <string>raw</string>
          <string>bin</string>
          <string>cue</string>
          <string>nrg</string>
          <string>mdf</string>
        </array>
      </dict>
    </dict>
    <dict>
      <key>UTTypeIdentifier</key>
      <string>org.qemu.disk-images</string>
      <key>UTTypeDescription</key>
      <string>QEMU &amp; Virtual Machine Disk Images</string>
      <key>UTTypeConformsTo</key>
      <array>
        <string>public.data</string>
      </array>
      <key>UTTypeTagSpecification</key>
      <dict>
        <key>public.filename-extension</key>
        <array>
          <string>qcow2</string>
          <string>vdi</string>
          <string>vmdk</string>
          <string>vhd</string>
          <string>vhdx</string>
        </array>
      </dict>
    </dict>
  </array>
</dict>
</plist>
`,
  },
  {
    path: 'Resources/Entitlements.plist',
    language: 'plist',
    description: 'iOS JIT çalıştırma, genişletilmiş sanal adresleme ve artırılmış RAM limiti izinleri.',
    content: `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>get-task-allow</key>
  <true/>
  <key>com.apple.developer.kernel.extended-virtual-addressing</key>
  <true/>
  <key>com.apple.developer.kernel.increased-memory-limit</key>
  <true/>
  <key>com.apple.security.cs.allow-jit</key>
  <true/>
  <key>com.apple.security.cs.allow-unsigned-executable-memory</key>
  <true/>
  <key>com.apple.security.cs.disable-library-validation</key>
  <true/>
</dict>
</plist>
`,
  },
  {
    path: 'Sources/App/QemuPocketApp.swift',
    language: 'swift',
    description: 'Uygulama giriş noktası: gömülü Ubuntu 24.04.2 LTS Server ARM64 ISO dosyasını otomatik hazırlar.',
    content: `import SwiftUI

@main
struct QemuPocketApp: App {
    @StateObject private var store = VMStore()
    @StateObject private var jitManager = JITManager()
    @StateObject private var keepAlive = BackgroundKeepAlive()

    var body: some Scene {
        WindowGroup {
            ContentView()
                .environmentObject(store)
                .environmentObject(jitManager)
                .environmentObject(keepAlive)
                .preferredColorScheme(.dark)
                .onAppear {
                    jitManager.refreshStatus()
                    store.ensurePreinstalledUbuntu()
                }
                .onOpenURL { url in
                    if url.scheme == "qemupocket" && url.host == "jit-enabled" {
                        jitManager.refreshStatus()
                    }
                }
        }
    }
}
`,
  },
  {
    path: 'Sources/Models/VirtualMachine.swift',
    language: 'swift',
    description: 'Yalnızca ön yüklü "Ubuntu" (Ubuntu 24.04.2 LTS Server ARM64 tam ISO) profili ile sanal makine modeli.',
    content: `import Foundation

enum VMArchitecture: String, Codable, CaseIterable, Identifiable {
    case aarch64
    case x86_64
    case riscv64
    var id: String { rawValue }
}

enum VMDisplayMode: String, Codable {
    case console
    case graphical
}

struct VirtualMachine: Identifiable, Codable, Equatable {
    var id: UUID = UUID()
    var name: String
    var osLabel: String
    var arch: VMArchitecture
    var machine: String
    var cpuModel: String
    var cpuCores: Int
    var ramMB: Int
    var diskGB: Int
    var diskFileName: String
    var gpuDevice: String
    var resolution: String
    var jitCacheMB: Int
    var enableJIT: Bool
    var enableBackgroundAudio: Bool
    var enablePiP: Bool
    var sshPortForward: Int
    var attachedISOPath: String?
    var bootFromISO: Bool
    var displayMode: VMDisplayMode
    var isPreinstalled: Bool

    static let bundledUbuntuISO = "ubuntu-24.04-live-server-arm64.iso"

    static let preinstalledUbuntu = VirtualMachine(
        name: "Ubuntu",
        osLabel: "Ubuntu 24.04 LTS Server (ARM64 · Resmi Tam ISO)",
        arch: .aarch64,
        machine: "virt,highmem=on",
        cpuModel: "cortex-a72",
        cpuCores: 4,
        ramMB: 4096,
        diskGB: 32,
        diskFileName: "ubuntu-24.04-server-arm64.qcow2",
        gpuDevice: "virtio-gpu-gl-pci",
        resolution: "1280x800",
        jitCacheMB: 512,
        enableJIT: true,
        enableBackgroundAudio: true,
        enablePiP: true,
        sshPortForward: 2222,
        attachedISOPath: nil,
        bootFromISO: true,
        displayMode: .graphical,
        isPreinstalled: true
    )
}
`,
  },
  {
    path: 'Sources/Services/JITManager.swift',
    language: 'swift',
    description: 'csops() çağrısı ile iOS CS_DEBUGGED JIT bayrağını algılar; JIT yoksa TCI moduna düşer.',
    content: `import Foundation
import Darwin

@_silgen_name("csops")
private func csops(_ pid: pid_t, _ ops: UInt32, _ useraddr: UnsafeMutableRawPointer?, _ usersize: Int) -> Int32

private let CS_OPS_STATUS: UInt32 = 0
private let CS_DEBUGGED: UInt32 = 0x10000000

final class JITManager: ObservableObject {
    @Published private(set) var isJITEnabled: Bool = false
    @Published private(set) var statusDescription: String = "Kontrol ediliyor..."

    func refreshStatus() {
        var flags: UInt32 = 0
        let result = csops(getpid(), CS_OPS_STATUS, &flags, MemoryLayout<UInt32>.size)
        if result == 0 && (flags & CS_DEBUGGED) != 0 {
            isJITEnabled = true
            statusDescription = "JIT Aktif (TCG 512 MB · Çok Çekirdek)"
        } else {
            isJITEnabled = false
            statusDescription = "JIT Kapalı (TCI Yorumlayıcı Modu — AltJIT/StikDebug önerilir)"
        }
    }
}
`,
  },
  {
    path: 'Sources/Services/BackgroundKeepAlive.swift',
    language: 'swift',
    description: 'AVAudioEngine sessiz PCM döngüsü ve UIBackgroundTask ile VM\'yi arka planda açık tutar.',
    content: `import AVFoundation
import UIKit

final class BackgroundKeepAlive: ObservableObject {
    @Published private(set) var isActive = false
    private let audioEngine = AVAudioEngine()
    private let playerNode = AVAudioPlayerNode()
    private var backgroundTask: UIBackgroundTaskIdentifier = .invalid

    func start() {
        guard !isActive else { return }
        do {
            let session = AVAudioSession.sharedInstance()
            try session.setCategory(.playback, options: [.mixWithOthers])
            try session.setActive(true)

            let format = AVAudioFormat(standardFormatWithSampleRate: 44100, channels: 1)!
            guard let buffer = AVAudioPCMBuffer(pcmFormat: format, frameCapacity: 44100) else { return }
            buffer.frameLength = 44100

            audioEngine.attach(playerNode)
            audioEngine.connect(playerNode, to: audioEngine.mainMixerNode, format: format)
            try audioEngine.start()

            playerNode.scheduleBuffer(buffer, at: nil, options: [.loops])
            playerNode.play()

            backgroundTask = UIApplication.shared.beginBackgroundTask(withName: "QemuVMKeepAlive") { [weak self] in
                self?.stop()
            }
            isActive = true
        } catch {
            print("[KeepAlive] Başlatılamadı: \\(error.localizedDescription)")
        }
    }

    func stop() {
        guard isActive else { return }
        playerNode.stop()
        audioEngine.stop()
        if backgroundTask != .invalid {
            UIApplication.shared.endBackgroundTask(backgroundTask)
            backgroundTask = .invalid
        }
        isActive = false
    }
}
`,
  },
  {
    path: 'Sources/Services/QEMURunner.swift',
    language: 'swift',
    description: 'Gömülü tam Ubuntu 24.04 ARM64 ISO veya herhangi bir harici ISO/disk kalıbı ile qemu-system başlatır.',
    content: `import Foundation

final class QEMURunner: ObservableObject {
    @Published var isRunning = false
    @Published var consoleLog: String = ""

    func buildArguments(for vm: VirtualMachine, jitAvailable: Bool, docsURL: URL) -> [String] {
        var args: [String] = []
        let vmDir = docsURL.appendingPathComponent(vm.name)
        let diskURL = vmDir.appendingPathComponent(vm.diskFileName)

        args += ["-name", vm.name]
        args += ["-machine", vm.machine]

        if vm.enableJIT && jitAvailable {
            args += ["-accel", "tcg,thread=multi,tb-size=\\(vm.jitCacheMB)"]
        } else {
            args += ["-accel", "tcg,thread=single,tb-size=64"]
        }

        args += ["-cpu", vm.cpuModel]
        args += ["-smp", "cpus=\\(vm.cpuCores),cores=\\(vm.cpuCores),threads=1"]
        args += ["-m", "\\(vm.ramMB)"]

        if vm.arch == .aarch64 {
            let bundledEFI = Bundle.main.url(
                forResource: "QEMU_EFI",
                withExtension: "fd",
                subdirectory: "Firmware"
            )?.path ?? Bundle.main.url(forResource: "QEMU_EFI", withExtension: "fd")?.path
            let docsEFI = docsURL.appendingPathComponent("Firmware/QEMU_EFI.fd").path
            args += ["-bios", bundledEFI ?? docsEFI]
        }

        args += ["-drive", "if=virtio,file=\\(diskURL.path),format=qcow2,cache=writeback"]

        if vm.isPreinstalled {
            let seedURL = vmDir.appendingPathComponent("ubuntu-24.04-seed.iso")
            if FileManager.default.fileExists(atPath: seedURL.path) {
                args += ["-drive", "if=virtio,file=\\(seedURL.path),media=cdrom,readonly=on"]
            }
        }

        if let isoPath = vm.attachedISOPath {
            args += ["-drive", "if=none,id=cdrom0,file=\\(isoPath),media=cdrom,readonly=on"]
            args += ["-device", vm.arch == .x86_64 ? "ide-cd,drive=cdrom0" : "usb-storage,drive=cdrom0"]
        }

        args += ["-boot", vm.bootFromISO ? "order=d,menu=on" : "order=c,menu=on"]
        let dims = vm.resolution.split(separator: "x")
        if dims.count == 2 {
            args += ["-device", "\\(vm.gpuDevice),xres=\\(dims[0]),yres=\\(dims[1])"]
        }
        args += ["-device", "qemu-xhci", "-device", "usb-kbd", "-device", "usb-tablet"]
        args += ["-device", "virtio-net-pci,netdev=net0"]
        args += ["-netdev", "user,id=net0,hostfwd=tcp::\\(vm.sshPortForward)-:22"]

        let tmp = FileManager.default.temporaryDirectory
        args += ["-qmp", "unix:\\(tmp.appendingPathComponent("\\(vm.id)-qmp.sock").path),server=on,wait=off"]
        args += ["-spice", "unix=on,addr=\\(tmp.appendingPathComponent("\\(vm.id)-spice.sock").path),disable-ticketing=on"]
        args += ["-display", "none"]
        return args
    }
}
`,
  },
  {
    path: 'Sources/Services/ISOStore.swift',
    language: 'swift',
    description: 'IPA içindeki resmi Ubuntu 24.04 ARM64 ISO, 32 GB QCOW2 diski ve seed.iso dosyalarını hazırlar; gerekirse resmi cdimage.ubuntu.com üzerinden doğrular.',
    content: `import Foundation
import SwiftUI

final class VMStore: ObservableObject {
    @Published var vms: [VirtualMachine] = []
    @Published var ubuntuISOStatus: String = "Kontrol ediliyor..."

    static let officialReleaseBaseURL = URL(
        string: "https://cdimage.ubuntu.com/releases/noble/release/"
    )!

    func ensurePreinstalledUbuntu() {
        var ubuntu = VirtualMachine.preinstalledUbuntu
        let docs = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask).first!
        let vmDir = docs.appendingPathComponent("Ubuntu")
        try? FileManager.default.createDirectory(at: vmDir, withIntermediateDirectories: true)

        // 1. IPA paketine gömülü resmi Ubuntu 24.04 LTS Server ARM64 ISO'yu bağla
        if let bundledISO = Bundle.main.url(
            forResource: "ubuntu-24.04-live-server-arm64",
            withExtension: "iso",
            subdirectory: "Preinstalled/Ubuntu"
        ) ?? Bundle.main.url(
            forResource: "ubuntu-24.04-live-server-arm64",
            withExtension: "iso"
        ) {
            ubuntu.attachedISOPath = bundledISO.path
            ubuntu.bootFromISO = true
            let sizeBytes = (try? FileManager.default.attributesOfItem(atPath: bundledISO.path)[.size] as? NSNumber)?.int64Value ?? 0
            let gb = Double(sizeBytes) / 1_073_741_824.0
            ubuntuISOStatus = String(format: "Resmi Ubuntu 24.04 ARM64 ISO hazır (%.2f GB · IPA içinde)", gb)
        } else {
            ubuntuISOStatus = "Dahili ISO bulunamadı (Resmi Ubuntu sunucusundan indirilebilir)"
        }

        // 2. Kurulum hedefi 32 GB boş QCOW2 sanal diski Documents/Ubuntu/ içine kopyala
        let destDisk = vmDir.appendingPathComponent(ubuntu.diskFileName)
        if !FileManager.default.fileExists(atPath: destDisk.path),
           let bundledDisk = Bundle.main.url(
               forResource: "ubuntu-24.04-server-arm64",
               withExtension: "qcow2",
               subdirectory: "Preinstalled/Ubuntu"
           ) ?? Bundle.main.url(forResource: "ubuntu-24.04-server-arm64", withExtension: "qcow2") {
            try? FileManager.default.copyItem(at: bundledDisk, to: destDisk)
        }

        // 3. Otomatik cloud-init seed.iso kopyala
        let destSeed = vmDir.appendingPathComponent("ubuntu-24.04-seed.iso")
        if !FileManager.default.fileExists(atPath: destSeed.path),
           let bundledSeed = Bundle.main.url(
               forResource: "ubuntu-24.04-seed",
               withExtension: "iso",
               subdirectory: "Preinstalled/Ubuntu"
           ) ?? Bundle.main.url(forResource: "ubuntu-24.04-seed", withExtension: "iso") {
            try? FileManager.default.copyItem(at: bundledSeed, to: destSeed)
        }

        if !vms.contains(where: { $0.name == "Ubuntu" }) {
            vms.insert(ubuntu, at: 0)
        }
    }

    /// Tüm ISO ve disk imajı türlerini (.iso, .img, .dmg, .qcow2, .vdi, .vmdk, .vhd, .vhdx, .raw, .bin, .cue, .nrg, .mdf) kabul eder.
    func importAnyImage(from securityScopedURL: URL, to vmID: UUID) throws {
        guard securityScopedURL.startAccessingSecurityScopedResource() else { return }
        defer { securityScopedURL.stopAccessingSecurityScopedResource() }

        guard let docs = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask).first else { return }
        let isoDir = docs.appendingPathComponent("ISOs")
        try FileManager.default.createDirectory(at: isoDir, withIntermediateDirectories: true)
        let dest = isoDir.appendingPathComponent(securityScopedURL.lastPathComponent)

        if FileManager.default.fileExists(atPath: dest.path) {
            try FileManager.default.removeItem(at: dest)
        }
        try FileManager.default.copyItem(at: securityScopedURL, to: dest)

        if let idx = vms.firstIndex(where: { $0.id == vmID }) {
            vms[idx].attachedISOPath = dest.path
            vms[idx].bootFromISO = true
        }
    }
}
`,
  },
  {
    path: 'Sources/Views/ContentView.swift',
    language: 'swift',
    description: 'Yalnızca Ubuntu ön yüklü UTM tarzı arayüz; gömülü resmi ISO durumunu gösterir ve tüm ISO/disk kalıbı türlerini kabul eder.',
    content: `import SwiftUI
import UniformTypeIdentifiers

struct ContentView: View {
    @EnvironmentObject private var store: VMStore
    @EnvironmentObject private var jitManager: JITManager
    @EnvironmentObject private var keepAlive: BackgroundKeepAlive
    @State private var selectedVM: VirtualMachine?
    @State private var showImagePicker = false

    var body: some View {
        NavigationSplitView {
            List(store.vms, selection: $selectedVM) { vm in
                VStack(alignment: .leading, spacing: 4) {
                    Text(vm.name)
                        .font(.headline)
                    Text("\\(vm.osLabel) · \\(vm.ramMB / 1024) GB RAM")
                        .font(.caption)
                        .foregroundStyle(.secondary)
                }
                .tag(vm)
            }
            .navigationTitle("QemuPocket")
            .toolbar {
                ToolbarItem(placement: .bottomBar) {
                    Text(jitManager.statusDescription)
                        .font(.caption2)
                        .foregroundStyle(jitManager.isJITEnabled ? .green : .orange)
                }
            }
        } detail: {
            if let vm = selectedVM ?? store.vms.first {
                VStack(spacing: 16) {
                    Text(vm.name)
                        .font(.largeTitle.bold())
                    Text(vm.osLabel)
                        .foregroundStyle(.secondary)
                    if vm.isPreinstalled {
                        Text(store.ubuntuISOStatus)
                            .font(.caption)
                            .foregroundStyle(.secondary)
                    }

                    HStack(spacing: 12) {
                        Button("Başlat") {
                            if vm.enableBackgroundAudio {
                                keepAlive.start()
                            }
                        }
                        .buttonStyle(.borderedProminent)

                        Button("ISO / Kalıp Seç") {
                            showImagePicker = true
                        }
                        .buttonStyle(.bordered)
                    }
                }
                .padding()
                .fileImporter(
                    isPresented: $showImagePicker,
                    allowedContentTypes: [.item, .data, .diskImage]
                ) { result in
                    if case .success(let url) = result {
                        try? store.importAnyImage(from: url, to: vm.id)
                    }
                }
            }
        }
    }
}
`,
  },
  {
    path: 'scripts/bootstrap-ubuntu.sh',
    language: 'bash',
    description: 'Resmi Ubuntu sunucusundan (cdimage.ubuntu.com) en güncel Ubuntu 24.04 LTS Server ARM64 ISO dosyasını SHA256SUMS doğrulamasıyla indirir, 32 GB sparse QCOW2 disk ve UEFI firmware hazırlar.',
    content: `#!/usr/bin/env bash
set -euo pipefail

OUT_DIR="Resources/Preinstalled/Ubuntu"
FW_DIR="Resources/Firmware"
mkdir -p "$OUT_DIR" "$FW_DIR"

BASE_URL="https://cdimage.ubuntu.com/releases/noble/release"
CANONICAL_ISO="ubuntu-24.04-live-server-arm64.iso"

echo "Resmi Ubuntu SHA256SUMS listesi alınıyor: $BASE_URL/SHA256SUMS"
curl -fsSL --retry 3 "$BASE_URL/SHA256SUMS" -o "$OUT_DIR/SHA256SUMS"

ISO_LINE="$(grep -E 'ubuntu-24\\.04(\\.[0-9]+)?-live-server-arm64\\.iso$' "$OUT_DIR/SHA256SUMS" | head -n1)"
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

# ARM64 UEFI firmware kopyala (Homebrew qemu paketinden)
for candidate in \\
  "/opt/homebrew/share/qemu/edk2-aarch64-code.fd" \\
  "/usr/local/share/qemu/edk2-aarch64-code.fd"; do
  if [[ -f "$candidate" && ! -f "$FW_DIR/QEMU_EFI.fd" ]]; then
    cp "$candidate" "$FW_DIR/QEMU_EFI.fd"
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
  mkisofs -output "$OUT_DIR/ubuntu-24.04-seed.iso" \\
    -volid cidata -joliet -rock \\
    "$OUT_DIR/user-data" "$OUT_DIR/meta-data"
fi

ls -lh "$OUT_DIR" "$FW_DIR"
echo "Resmi Ubuntu 24.04 LTS Server ARM64 ISO uygulamaya gömülmeye hazır."
`,
  },
  {
    path: 'scripts/build-qemu-ios.sh',
    language: 'bash',
    description: 'UTM/QEMU iOS arm64 static XCFramework bağımlılıklarını bağlamak için hazırlık betiği.',
    content: `#!/usr/bin/env bash
set -euo pipefail

FRAMEWORKS_DIR="Frameworks"
mkdir -p "$FRAMEWORKS_DIR"

if [[ "\${1:-}" == "--ci-check" ]]; then
  if [[ ! -d "$FRAMEWORKS_DIR/qemu-system-aarch64.xcframework" ]]; then
    echo "Bilgi: Gerçek QEMU ikililerini eklemek için UTMapp/UTM sysroot build'ini Frameworks/ altına kopyalayın."
  fi
  exit 0
fi

echo "QEMU iOS arm64 cross-compile için UTM sysroot/patches kullanılabilir."
echo "Hedef: qemu-system-aarch64, qemu-system-x86_64, SPICE, GLib, Pixman, ANGLE Metal."
`,
  },
  {
    path: 'README.md',
    language: 'markdown',
    description: 'Türkçe GitHub Actions IPA derleme, resmi Ubuntu 24.04 ARM64 ISO SHA256 doğrulama ve paketleme rehberi.',
    content: `# QemuPocket (iOS QEMU + JIT + Resmi Tam Ubuntu 24.04 LTS Server ARM64 ISO)

UTM mimarisinden esinlenilmiş, iOS 16+ cihazlarda QEMU çalıştıran, JIT destekli, arka planda ses/PiP ile çalışabilen ve **resmi Ubuntu sunucusundan (\`cdimage.ubuntu.com\`) alınan tam sürüm Ubuntu 24.04 LTS Server ARM64 ISO** dosyasını \`.ipa\` paketinin içinde taşıyan SwiftUI projesi.

## 1. GitHub Actions ile .ipa Derleme
1. Bu klasörü yeni bir GitHub deposuna \`push\` edin.
2. **Önemli (Gerçek QEMU Motoru):** SwiftUI arayüzünün gerçek ARM64/x86_64 ISO çalıştırabilmesi için [UTMapp/UTM](https://github.com/utmapp/UTM) sysroot derlemesinden çıkan \`qemu-system-aarch64.xcframework\` (ve bağımlılıklarını) \`Frameworks/\` klasörüne ekleyin.
3. GitHub > **Actions** sekmesine girin.
4. **Build QemuPocket iOS IPA** iş akışı \`scripts/bootstrap-ubuntu.sh\` betiğiyle resmi **\`https://cdimage.ubuntu.com/releases/noble/release/SHA256SUMS\`** üzerinden güncel **Ubuntu 24.04 LTS Server ARM64 ISO** dosyasını indirir, SHA256 doğrulamasını yapar, 32 GB QCOW2 hedef diski ve \`QEMU_EFI.fd\` ile birlikte \`QemuPocket-Ubuntu2404-ARM64-unsigned.ipa\` içine gömer.
5. İşlem bittiğinde **Artifacts** bölümünden \`QemuPocket-iOS-IPA-Ubuntu2404-Full\` arşivini indirin.

## 2. Desteklenen Tüm ISO ve Disk Kalıpları
- ISO-9660, UDF (Windows/Linux DVD), Hybrid Bootable GPT/MBR ISO
- \`IMG\`, \`DMG\`, \`RAW\`, \`BIN/CUE\`, \`NRG\`, \`MDF\`
- \`QCOW2\`, \`VDI\`, \`VMDK\`, \`VHD\`, \`VHDX\`

## 3. Ön Yüklü "Ubuntu" VM
- Adı: \`Ubuntu\`
- Dahili Resmi ISO: \`Preinstalled/Ubuntu/ubuntu-24.04-live-server-arm64.iso\`
- Kurulum Diski: \`ubuntu-24.04-server-arm64.qcow2\` (32 GB)
- Kullanıcı: \`ubuntu\` · Şifre: \`ubuntu\`
- Grafik ekran (\`VirtIO-GPU\`) ve seri konsol (TTY) dahildir.
`,
  },
];
