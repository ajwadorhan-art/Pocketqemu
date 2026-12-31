import { IOSProjectFile } from '../types/vm';

export const IOS_PROJECT_FILES: IOSProjectFile[] = [
  {
    path: '.github/workflows/build-ipa.yml',
    language: 'yaml',
    description: 'UTM iOS ARM64 QEMU frameworklerini otomatik indirir/derler, resmi Ubuntu 24.04 ARM64 ISO dosyasını SHA256 doğrulamasıyla gömer ve .ipa üretir.',
    content: `name: Build QemuPocket iOS IPA

on:
  push:
    branches: [ main ]
  workflow_dispatch:
    inputs:
      runner:
        description: "macOS çalıştırıcı (varsayılan: müsait en güncel macOS 15+)"
        required: false
        default: "macos-latest"
        type: choice
        options:
          - macos-latest
          - macos-15
          - macos-15-large

jobs:
  build-ipa:
    name: Build Unsigned IPA (QEMU Frameworks + Official Ubuntu 24.04 ARM64 ISO + JIT)
    runs-on: \${{ inputs.runner || 'macos-latest' }}

    steps:
      - name: Checkout repository
        uses: actions/checkout@v4

      - name: Verify macOS 15+ & check available disk space
        run: |
          MACOS_VER="\$(sw_vers -productVersion)"
          echo "Aktif macOS sürümü: \$MACOS_VER"
          MAJOR_VER="\${MACOS_VER%%.*}"
          if [[ "\$MAJOR_VER" -lt 15 ]]; then
            echo "HATA: En az macOS 15 gereklidir (bulunan: \$MACOS_VER)."
            exit 1
          fi
          df -h

      - name: Select newest available Xcode
        run: |
          LATEST_XCODE="\$(ls -d /Applications/Xcode*.app 2>/dev/null | sort -V | tail -n1 || true)"
          if [[ -n "\$LATEST_XCODE" ]]; then
            echo "Seçilen Xcode: \$LATEST_XCODE"
            sudo xcode-select -s "\$LATEST_XCODE/Contents/Developer"
          fi
          xcodebuild -version

      - name: Install build tools (xcodegen, cdrtools, qemu, bison, glib, meson, nasm)
        run: |
          brew install xcodegen cdrtools qemu bison pkg-config gettext glib libgpg-error nasm meson jq || true
          pip3 install --break-system-packages six pyparsing || true

      - name: Cache UTM QEMU iOS ARM64 Frameworks
        id: cache-qemu
        uses: actions/cache@v4
        with:
          path: Frameworks
          key: utm-sysroot-ios-arm64-v1

      - name: Fetch or build UTM QEMU iOS ARM64 Frameworks into Frameworks/
        env:
          GH_TOKEN: \${{ secrets.UTM_TOKEN || secrets.GITHUB_TOKEN }}
        run: |
          export PATH="/opt/homebrew/opt/bison/bin:/usr/local/opt/bison/bin:$PATH"
          chmod +x scripts/build-qemu-ios.sh
          ./scripts/build-qemu-ios.sh

      - name: Download official Ubuntu 24.04 LTS Server ARM64 ISO (SHA256 verified) & prepare disk/UEFI
        run: |
          chmod +x scripts/bootstrap-ubuntu.sh
          ./scripts/bootstrap-ubuntu.sh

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

      - name: Embed QEMU Frameworks & verify official Ubuntu ISO inside .app bundle
        run: |
          APP_PATH="build/Build/Products/Release-iphoneos/QemuPocket.app"
          mkdir -p "$APP_PATH/Frameworks"
          if compgen -G "Frameworks/*.framework" > /dev/null; then
            cp -R Frameworks/*.framework "$APP_PATH/Frameworks/"
          fi
          if compgen -G "Frameworks/*.xcframework" > /dev/null; then
            for xcf in Frameworks/*.xcframework; do
              FW_SRC="$(find "$xcf" -path "*ios-arm64/*.framework" -maxdepth 3 | head -n1)"
              if [[ -n "$FW_SRC" ]]; then
                cp -R "$FW_SRC" "$APP_PATH/Frameworks/"
              fi
            done
          fi
          ls -lh "$APP_PATH/Frameworks" || true
          find "$APP_PATH" -maxdepth 4 \\( -name "*.iso" -o -name "*.qcow2" -o -name "*.fd" \\) -exec ls -lh {} +
          if ! find "$APP_PATH" -name "ubuntu-24.04-live-server-arm64.iso" -size +1000M | grep -q .; then
            echo "HATA: Resmi Ubuntu 24.04 ARM64 ISO uygulama paketine gömülemedi!"
            exit 1
          fi

      - name: Sign ad-hoc (Frameworks + App) with JIT entitlements for TrollStore / SideStore
        run: |
          APP_PATH="build/Build/Products/Release-iphoneos/QemuPocket.app"
          for fw in "$APP_PATH/Frameworks/"*.framework; do
            if [[ -e "$fw" ]]; then
              ldid -S "$fw" || codesign --force --sign - "$fw" || true
            fi
          done
          ldid -SResources/Entitlements.plist "$APP_PATH" || codesign --force --sign - --entitlements Resources/Entitlements.plist "$APP_PATH"

      - name: Package .ipa (QEMU + Official Ubuntu 24.04 LTS Server ARM64 ISO)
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
    description: 'XcodeGen proje tanımı — Preinstalled/Ubuntu, Firmware ve QEMU Frameworks klasörünü uygulama paketine ekler.',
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
    LD_RUNPATH_SEARCH_PATHS:
      - "$(inherited)"
      - "@executable_path/Frameworks"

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
    description: 'Uygulama giriş noktası: VMStore, QEMURunner, JITManager ve BackgroundKeepAlive başlatır.',
    content: `import SwiftUI

@main
struct QemuPocketApp: App {
    @StateObject private var store = VMStore()
    @StateObject private var runner = QEMURunner()
    @StateObject private var jitManager = JITManager()
    @StateObject private var keepAlive = BackgroundKeepAlive()

    var body: some Scene {
        WindowGroup {
            ContentView()
                .environmentObject(store)
                .environmentObject(runner)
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
    description: 'Ubuntu ARM64 (ön yüklü), macOS PowerPC/x86_64 ve Windows x64/ARM64 ön ayarlarını içeren sanal makine modeli.',
    content: `import Foundation

enum VMArchitecture: String, Codable, CaseIterable, Identifiable, Hashable {
    case aarch64
    case x86_64
    case ppc
    case ppc64
    case riscv64
    var id: String { rawValue }

    var frameworkName: String {
        switch self {
        case .aarch64: return "qemu-aarch64-softmmu"
        case .x86_64: return "qemu-x86_64-softmmu"
        case .ppc: return "qemu-ppc-softmmu"
        case .ppc64: return "qemu-ppc64-softmmu"
        case .riscv64: return "qemu-riscv64-softmmu"
        }
    }
}

enum VMOSFamily: String, Codable, Hashable {
    case linux
    case windows
    case macos
}

enum VMDisplayMode: String, Codable, Hashable {
    case console
    case graphical
}

struct VirtualMachine: Identifiable, Codable, Equatable, Hashable {
    var id: UUID = UUID()
    var name: String
    var osLabel: String
    var osFamily: VMOSFamily = .linux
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
        osFamily: .linux,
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

    static func presetMacOSPPC(name: String = "macOS PowerPC") -> VirtualMachine {
        VirtualMachine(
            name: name,
            osLabel: "Mac OS X Tiger/Leopard (PowerPC G4)",
            osFamily: .macos,
            arch: .ppc,
            machine: "mac99,via=pmu",
            cpuModel: "G4",
            cpuCores: 1,
            ramMB: 1024,
            diskGB: 20,
            diskFileName: "macos-ppc.qcow2",
            gpuDevice: "std",
            resolution: "1024x768",
            jitCacheMB: 512,
            enableJIT: true,
            enableBackgroundAudio: true,
            enablePiP: true,
            sshPortForward: 2225,
            attachedISOPath: nil,
            bootFromISO: true,
            displayMode: .graphical,
            isPreinstalled: false
        )
    }

    static func presetMacOSX64(name: String = "macOS x86_64") -> VirtualMachine {
        VirtualMachine(
            name: name,
            osLabel: "macOS Intel (x86_64 · AppleSMC + OVMF)",
            osFamily: .macos,
            arch: .x86_64,
            machine: "q35",
            cpuModel: "Haswell-v4",
            cpuCores: 4,
            ramMB: 4096,
            diskGB: 64,
            diskFileName: "macos-x64.qcow2",
            gpuDevice: "VGA",
            resolution: "1280x800",
            jitCacheMB: 512,
            enableJIT: true,
            enableBackgroundAudio: true,
            enablePiP: true,
            sshPortForward: 2226,
            attachedISOPath: nil,
            bootFromISO: true,
            displayMode: .graphical,
            isPreinstalled: false
        )
    }

    static func presetWindowsX64(name: String = "Windows x64") -> VirtualMachine {
        VirtualMachine(
            name: name,
            osLabel: "Windows 10 / 11 (x86_64 · Hyper-V TCG)",
            osFamily: .windows,
            arch: .x86_64,
            machine: "q35,vmport=off",
            cpuModel: "max",
            cpuCores: 4,
            ramMB: 4096,
            diskGB: 64,
            diskFileName: "windows-x64.qcow2",
            gpuDevice: "VGA",
            resolution: "1280x800",
            jitCacheMB: 512,
            enableJIT: true,
            enableBackgroundAudio: true,
            enablePiP: true,
            sshPortForward: 2227,
            attachedISOPath: nil,
            bootFromISO: true,
            displayMode: .graphical,
            isPreinstalled: false
        )
    }

    static func presetWindowsARM64(name: String = "Windows ARM64") -> VirtualMachine {
        VirtualMachine(
            name: name,
            osLabel: "Windows 11 ARM64 (aarch64)",
            osFamily: .windows,
            arch: .aarch64,
            machine: "virt,highmem=on",
            cpuModel: "cortex-a72",
            cpuCores: 4,
            ramMB: 4096,
            diskGB: 64,
            diskFileName: "windows-arm64.qcow2",
            gpuDevice: "ramfb",
            resolution: "1280x800",
            jitCacheMB: 512,
            enableJIT: true,
            enableBackgroundAudio: true,
            enablePiP: true,
            sshPortForward: 2228,
            attachedISOPath: nil,
            bootFromISO: true,
            displayMode: .graphical,
            isPreinstalled: false
        )
    }
}
`,
  },
  {
    path: 'Sources/Bridge/QEMUEngineBridge.swift',
    language: 'swift',
    description: 'QemuPocket.app/Frameworks/ altındaki qemu-*-softmmu.framework ikililerini dlopen/dlsym ile yükleyip QEMU main döngüsünü çalıştırır.',
    content: `import Foundation
import Darwin

final class QEMUEngineBridge {
    static let shared = QEMUEngineBridge()

    private typealias QemuInitFn = @convention(c) (Int32, UnsafeMutablePointer<UnsafeMutablePointer<CChar>?>?, UnsafeMutablePointer<UnsafeMutablePointer<CChar>?>?) -> Void
    private typealias QemuMainLoopFn = @convention(c) () -> Int32
    private typealias QemuCleanupFn = @convention(c) () -> Void

    private var loadedHandles: [String: UnsafeMutableRawPointer] = [:]

    func frameworkAvailable(for arch: VMArchitecture) -> Bool {
        resolveFrameworkBinaryURL(for: arch) != nil
    }

    private func resolveFrameworkBinaryURL(for arch: VMArchitecture) -> URL? {
        guard let frameworksDir = Bundle.main.privateFrameworksURL else { return nil }
        let name = arch.frameworkName
        let candidate = frameworksDir
            .appendingPathComponent("\\(name).framework")
            .appendingPathComponent(name)
        if FileManager.default.fileExists(atPath: candidate.path) {
            return candidate
        }
        return nil
    }

    func startQEMU(
        arch: VMArchitecture,
        arguments: [String],
        onLog: @escaping (String) -> Void,
        onExit: @escaping (Int32) -> Void
    ) {
        guard let binaryURL = resolveFrameworkBinaryURL(for: arch) else {
            DispatchQueue.main.async {
                onLog("HATA: \\(arch.frameworkName).framework paket içinde bulunamadı.")
                onExit(-1)
            }
            return
        }

        let thread = Thread {
            guard let handle = self.loadedHandles[arch.frameworkName] ?? dlopen(binaryURL.path, RTLD_NOW | RTLD_LOCAL) else {
                let err = dlerror().map { String(cString: $0) } ?? "Bilinmeyen dlopen hatası"
                DispatchQueue.main.async {
                    onLog("dlopen hatası: \\(err)")
                    onExit(-2)
                }
                return
            }
            self.loadedHandles[arch.frameworkName] = handle

            guard let initSym = dlsym(handle, "qemu_init"),
                  let loopSym = dlsym(handle, "qemu_main_loop"),
                  let cleanupSym = dlsym(handle, "qemu_cleanup") else {
                DispatchQueue.main.async {
                    onLog("HATA: qemu_init / qemu_main_loop sembolleri bulunamadı.")
                    onExit(-3)
                }
                return
            }

            let qemuInit = unsafeBitCast(initSym, to: QemuInitFn.self)
            let qemuMainLoop = unsafeBitCast(loopSym, to: QemuMainLoopFn.self)
            let qemuCleanup = unsafeBitCast(cleanupSym, to: QemuCleanupFn.self)

            let fullArgs = ["qemu-system-\\(arch.rawValue)"] + arguments
            var cArgs: [UnsafeMutablePointer<CChar>?] = fullArgs.map { strdup($0) }
            cArgs.append(nil)

            DispatchQueue.main.async {
                onLog("QEMU \\(arch.rawValue) motoru başlatılıyor (\\(fullArgs.count - 1) argüman)...")
            }

            cArgs.withUnsafeMutableBufferPointer { buffer in
                qemuInit(Int32(fullArgs.count), buffer.baseAddress, nil)
            }

            let exitCode = qemuMainLoop()
            qemuCleanup()

            for ptr in cArgs where ptr != nil {
                free(ptr)
            }

            DispatchQueue.main.async {
                onLog("QEMU sonlandı (kod: \\(exitCode)).")
                onExit(exitCode)
            }
        }
        thread.name = "QemuPocket.\\(arch.rawValue)"
        thread.stackSize = 8 * 1024 * 1024
        thread.start()
    }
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
    description: 'Linux, macOS (PowerPC mac99 / Intel q35+AppleSMC) ve Windows (x64 Hyper-V TCG / ARM64) için QEMU argümanlarını hazırlar ve motoru başlatır.',
    content: `import Foundation

final class QEMURunner: ObservableObject {
    @Published var isRunning = false
    @Published var consoleLog: String = ""

    func launch(vm: VirtualMachine, jitAvailable: Bool) {
        guard !isRunning else { return }
        guard let docsURL = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask).first else { return }

        let args = buildArguments(for: vm, jitAvailable: jitAvailable, docsURL: docsURL)
        isRunning = true
        consoleLog += "Başlatılıyor: \\(vm.name) (\\(vm.arch.rawValue) · \\(vm.osFamily.rawValue))\\n"

        QEMUEngineBridge.shared.startQEMU(
            arch: vm.arch,
            arguments: args,
            onLog: { [weak self] line in
                self?.consoleLog += line + "\\n"
            },
            onExit: { [weak self] _ in
                self?.isRunning = false
            }
        )
    }

    private func resolveFirmware(named name: String, ext: String, docsURL: URL) -> String? {
        if let bundled = Bundle.main.url(forResource: name, withExtension: ext, subdirectory: "Firmware")?.path
            ?? Bundle.main.url(forResource: name, withExtension: ext)?.path {
            return bundled
        }
        let docsCandidate = docsURL.appendingPathComponent("Firmware/\\(name).\\(ext)").path
        return FileManager.default.fileExists(atPath: docsCandidate) ? docsCandidate : nil
    }

    private func ensureQCOW2Disk(at url: URL, sizeGB: Int) {
        guard !FileManager.default.fileExists(atPath: url.path) else { return }
        let clusterSize = 65536
        let totalSizeBytes = UInt64(max(1, sizeGB)) * 1024 * 1024 * 1024
        let l1Size = UInt32(max(1, (totalSizeBytes + (1 << 29) - 1) >> 29))

        var data = Data(count: clusterSize * 4)
        func writeUInt32(_ value: UInt32, at offset: Int) {
            var be = value.bigEndian
            withUnsafeBytes(of: &be) { data.replaceSubrange(offset..<(offset + 4), with: $0) }
        }
        func writeUInt64(_ value: UInt64, at offset: Int) {
            var be = value.bigEndian
            withUnsafeBytes(of: &be) { data.replaceSubrange(offset..<(offset + 8), with: $0) }
        }
        func writeUInt16(_ value: UInt16, at offset: Int) {
            var be = value.bigEndian
            withUnsafeBytes(of: &be) { data.replaceSubrange(offset..<(offset + 2), with: $0) }
        }

        writeUInt32(0x514649fb, at: 0)
        writeUInt32(2, at: 4)
        writeUInt32(16, at: 20)
        writeUInt64(totalSizeBytes, at: 24)
        writeUInt32(l1Size, at: 36)
        writeUInt64(UInt64(clusterSize), at: 40)
        writeUInt64(UInt64(clusterSize * 2), at: 48)
        writeUInt32(1, at: 56)

        writeUInt64(UInt64(clusterSize * 3), at: clusterSize * 2)
        for i in 0..<4 {
            writeUInt16(1, at: (clusterSize * 3) + (i * 2))
        }

        try? data.write(to: url, options: .atomic)
    }

    func buildArguments(for vm: VirtualMachine, jitAvailable: Bool, docsURL: URL) -> [String] {
        var args: [String] = []
        let vmDir = docsURL.appendingPathComponent(vm.name)
        try? FileManager.default.createDirectory(at: vmDir, withIntermediateDirectories: true)
        let diskURL = vmDir.appendingPathComponent(vm.diskFileName)
        ensureQCOW2Disk(at: diskURL, sizeGB: vm.diskGB)

        args += ["-name", vm.name]
        args += ["-machine", vm.machine]

        if vm.enableJIT && jitAvailable {
            args += ["-accel", "tcg,thread=multi,tb-size=\\(vm.jitCacheMB)"]
        } else {
            args += ["-accel", "tcg,thread=single,tb-size=64"]
        }

        if vm.osFamily == .windows && vm.arch == .x86_64 {
            args += ["-cpu", "\\(vm.cpuModel),hv_relaxed,hv_spinlocks=0x1fff,hv_vapic,hv_time"]
        } else {
            args += ["-cpu", vm.cpuModel]
        }

        args += ["-smp", "cpus=\\(vm.cpuCores),cores=\\(vm.cpuCores),threads=1"]
        args += ["-m", "\\(vm.ramMB)"]

        if vm.arch == .aarch64 {
            if let efi = resolveFirmware(named: "QEMU_EFI", ext: "fd", docsURL: docsURL) {
                args += ["-bios", efi]
            }
        } else if vm.osFamily == .macos && vm.arch == .x86_64 {
            if let ovmf = resolveFirmware(named: "OVMF_CODE", ext: "fd", docsURL: docsURL) {
                args += ["-bios", ovmf]
            }
            args += ["-smbios", "type=2"]
            args += ["-device", "isa-applesmc,osk=ourhardworkbythesewordsguardedpleasedontsteal(c)AppleComputerInc"]
        } else if vm.osFamily == .macos && (vm.arch == .ppc || vm.arch == .ppc64) {
            args += ["-prom-env", "auto-boot?=true"]
            args += ["-prom-env", "boot-args=-v"]
        } else if vm.osFamily == .windows && vm.arch == .x86_64 {
            if let ovmf = resolveFirmware(named: "OVMF_CODE", ext: "fd", docsURL: docsURL) {
                args += ["-bios", ovmf]
            }
        }

        if vm.osFamily == .macos && vm.arch == .x86_64 {
            args += ["-device", "ich9-ahci,id=sata"]
            args += ["-drive", "id=MacHDD,if=none,file=\\(diskURL.path),format=qcow2,cache=writeback"]
            args += ["-device", "ide-hd,bus=sata.0,drive=MacHDD"]
        } else if vm.arch == .ppc || vm.arch == .ppc64 {
            args += ["-drive", "if=ide,file=\\(diskURL.path),format=qcow2,cache=writeback"]
        } else {
            args += ["-drive", "if=virtio,file=\\(diskURL.path),format=qcow2,cache=writeback"]
        }

        if vm.isPreinstalled {
            let seedURL = vmDir.appendingPathComponent("ubuntu-24.04-seed.iso")
            if FileManager.default.fileExists(atPath: seedURL.path) {
                args += ["-drive", "if=virtio,file=\\(seedURL.path),media=cdrom,readonly=on"]
            }
        }

        if let isoPath = vm.attachedISOPath {
            args += ["-drive", "if=none,id=cdrom0,file=\\(isoPath),media=cdrom,readonly=on"]
            if vm.arch == .ppc || vm.arch == .ppc64 {
                args += ["-device", "ide-cd,drive=cdrom0"]
            } else if vm.osFamily == .macos && vm.arch == .x86_64 {
                args += ["-device", "ide-cd,bus=sata.1,drive=cdrom0"]
            } else {
                args += ["-device", vm.arch == .x86_64 ? "ide-cd,drive=cdrom0" : "usb-storage,drive=cdrom0"]
            }
        }

        args += ["-boot", vm.bootFromISO ? "order=d,menu=on" : "order=c,menu=on"]

        let dims = vm.resolution.split(separator: "x")
        if vm.arch == .ppc || vm.arch == .ppc64 {
            let w = dims.first.map(String.init) ?? "1024"
            let h = dims.count > 1 ? String(dims[1]) : "768"
            args += ["-g", "\\(w)x\\(h)x32"]
            args += ["-vga", "std"]
        } else if vm.gpuDevice == "VGA" || vm.gpuDevice == "std" {
            args += ["-vga", vm.gpuDevice]
        } else if dims.count == 2 {
            args += ["-device", "\\(vm.gpuDevice),xres=\\(dims[0]),yres=\\(dims[1])"]
        }

        if vm.arch == .ppc || vm.arch == .ppc64 {
            args += ["-device", "usb-kbd", "-device", "usb-mouse"]
        } else {
            args += ["-device", vm.arch == .x86_64 ? "usb-ehci,id=ehci" : "qemu-xhci"]
            args += ["-device", "usb-kbd", "-device", "usb-tablet"]
        }

        let netDevice: String
        if vm.arch == .ppc || vm.arch == .ppc64 {
            netDevice = "sungem"
        } else if vm.osFamily == .macos && vm.arch == .x86_64 {
            netDevice = "e1000-82545em"
        } else if vm.osFamily == .windows && vm.arch == .x86_64 {
            netDevice = "e1000"
        } else {
            netDevice = "virtio-net-pci"
        }
        args += ["-device", "\\(netDevice),netdev=net0"]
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
    description: 'IPA içindeki resmi Ubuntu 24.04 ARM64 ISO, 32 GB QCOW2 diski ve seed.iso dosyalarını hazırlar.',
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
            ubuntuISOStatus = "Dahili ISO bulunamadı"
        }

        let destDisk = vmDir.appendingPathComponent(ubuntu.diskFileName)
        if !FileManager.default.fileExists(atPath: destDisk.path),
           let bundledDisk = Bundle.main.url(
               forResource: "ubuntu-24.04-server-arm64",
               withExtension: "qcow2",
               subdirectory: "Preinstalled/Ubuntu"
           ) ?? Bundle.main.url(forResource: "ubuntu-24.04-server-arm64", withExtension: "qcow2") {
            try? FileManager.default.copyItem(at: bundledDisk, to: destDisk)
        }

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
    description: 'UTM tarzı arayüz: QEMU framework durumunu gösterir, Başlat ile gerçek QEMU döngüsünü ve arka plan sesini çalıştırır.',
    content: `import SwiftUI
import UniformTypeIdentifiers

struct ContentView: View {
    @EnvironmentObject private var store: VMStore
    @EnvironmentObject private var runner: QEMURunner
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
                ToolbarItem(placement: .primaryAction) {
                    Menu("Yeni VM") {
                        Button("macOS PowerPC (G4)") {
                            let vm = VirtualMachine.presetMacOSPPC()
                            store.vms.append(vm)
                            selectedVM = vm
                        }
                        Button("macOS Intel (x86_64)") {
                            let vm = VirtualMachine.presetMacOSX64()
                            store.vms.append(vm)
                            selectedVM = vm
                        }
                        Button("Windows 10/11 (x86_64)") {
                            let vm = VirtualMachine.presetWindowsX64()
                            store.vms.append(vm)
                            selectedVM = vm
                        }
                        Button("Windows 11 ARM64") {
                            let vm = VirtualMachine.presetWindowsARM64()
                            store.vms.append(vm)
                            selectedVM = vm
                        }
                    }
                }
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

                    Text(
                        QEMUEngineBridge.shared.frameworkAvailable(for: vm.arch)
                            ? "QEMU Motoru: \\(vm.arch.frameworkName).framework hazır"
                            : "QEMU Motoru: \\(vm.arch.frameworkName).framework eksik"
                    )
                    .font(.caption2)
                    .foregroundStyle(QEMUEngineBridge.shared.frameworkAvailable(for: vm.arch) ? .green : .orange)

                    HStack(spacing: 12) {
                        Button(runner.isRunning ? "Çalışıyor" : "Başlat") {
                            if vm.enableBackgroundAudio {
                                keepAlive.start()
                            }
                            runner.launch(vm: vm, jitAvailable: jitManager.isJITEnabled)
                        }
                        .buttonStyle(.borderedProminent)
                        .disabled(runner.isRunning)

                        Button("ISO / Kalıp Seç") {
                            showImagePicker = true
                        }
                        .buttonStyle(.bordered)
                    }

                    if !runner.consoleLog.isEmpty {
                        ScrollView {
                            Text(runner.consoleLog)
                                .font(.system(.caption, design: .monospaced))
                                .frame(maxWidth: .infinity, alignment: .leading)
                        }
                        .frame(maxHeight: 220)
                        .padding(10)
                        .background(Color.black.opacity(0.45))
                        .cornerRadius(8)
                    }
                }
                .padding()
                .fileImporter(
                    isPresented: $showImagePicker,
                    allowedContentTypes: [.item, .data]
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

# ARM64 ve x86_64 UEFI firmware kopyala (Homebrew qemu paketinden)
BREW_QEMU_PREFIX="$(brew --prefix qemu 2>/dev/null || true)"
for candidate in \\
  "\${BREW_QEMU_PREFIX}/share/qemu/edk2-aarch64-code.fd" \\
  "/opt/homebrew/share/qemu/edk2-aarch64-code.fd" \\
  "/usr/local/share/qemu/edk2-aarch64-code.fd"; do
  if [[ -n "$candidate" && -f "$candidate" && ! -f "$FW_DIR/QEMU_EFI.fd" ]]; then
    cp "$candidate" "$FW_DIR/QEMU_EFI.fd"
  fi
done

for candidate in \\
  "\${BREW_QEMU_PREFIX}/share/qemu/edk2-x86_64-code.fd" \\
  "/opt/homebrew/share/qemu/edk2-x86_64-code.fd" \\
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
    description: 'UTMapp/UTM Actions üzerinden Sysroot-ios-arm64 (aarch64, x86_64, ppc, ppc64, riscv64) indirir veya kaynak koddan derler.',
    content: `#!/usr/bin/env bash
set -euo pipefail

FRAMEWORKS_DIR="$(pwd)/Frameworks"
mkdir -p "$FRAMEWORKS_DIR"

# Zaten cached veya hazır frameworkler (aarch64 + x86_64 + ppc) varsa tekrar indirme/derleme yapma
if find "$FRAMEWORKS_DIR" -maxdepth 2 -name "qemu-aarch64-softmmu.framework" | grep -q . \\
   && find "$FRAMEWORKS_DIR" -maxdepth 2 -name "qemu-x86_64-softmmu.framework" | grep -q . \\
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
  find "$root" -maxdepth 4 -type d \\( -name "*.framework" -o -name "*.xcframework" \\) -print0 | while IFS= read -r -d '' fw; do
    cp -R "$fw" "$FRAMEWORKS_DIR/"
  done
}

# 1. Öncelik: GitHub Actions API ile utmapp/UTM'in son başarılı Sysroot-ios-arm64 çıktısını çek
if command -v gh >/dev/null 2>&1 && [[ -n "\${GH_TOKEN:-}" ]]; then
  echo "utmapp/UTM üzerinden Sysroot-ios-arm64 artifact aranıyor..."
  ARTIFACT_URL="$(
    gh api "repos/utmapp/UTM/actions/artifacts?name=Sysroot-ios-arm64&per_page=10" \\
      --jq '.artifacts[] | select(.expired == false) | .archive_download_url' 2>/dev/null | head -n1 || true
  )"
  if [[ -n "$ARTIFACT_URL" ]]; then
    echo "Sysroot-ios-arm64 indiriliyor..."
    if curl -fsSL -H "Authorization: Bearer $GH_TOKEN" -L "$ARTIFACT_URL" -o "$TMP_WORK/sysroot.zip"; then
      unzip -q "$TMP_WORK/sysroot.zip" -d "$TMP_WORK/sysroot"
      find "$TMP_WORK/sysroot" -type f \\( -name "*.tar.gz" -o -name "*.tar.xz" -o -name "*.tgz" \\) -exec tar -xf {} -C "$TMP_WORK/sysroot" \\;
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
`,
  },
  {
    path: 'README.md',
    language: 'markdown',
    description: 'Türkçe otomatik GitHub Actions IPA derleme, macOS PPC/x86_64, Windows ve Ubuntu 24.04 ARM64 rehberi.',
    content: `# QemuPocket (iOS QEMU + JIT + Resmi Tam Ubuntu 24.04 LTS Server ARM64 ISO)

UTM mimarisinden esinlenilmiş, iOS 16+ cihazlarda QEMU çalıştıran, JIT destekli, arka planda ses/PiP ile çalışabilen ve **resmi Ubuntu sunucusundan (\`cdimage.ubuntu.com\`) alınan tam sürüm Ubuntu 24.04 LTS Server ARM64 ISO** dosyasını \`.ipa\` paketinin içinde taşıyan SwiftUI projesi.

## 1. GitHub Actions ile .ipa Derleme
1. Google AI Studio'nun **GitHub sync** özelliği bu depodaki \`.github/workflows/build-ipa.yml\`, \`project.yml\`, \`Sources/\`, \`Resources/\` ve \`scripts/\` dosyalarını doğrudan deponuza eşitler.
2. GitHub > **Actions** sekmesine girip **\`Build QemuPocket iOS IPA\`** iş akışını çalıştırın (veya \`main\` dalına her push yaptığınızda otomatik başlar).
3. İş akışı:
   - \`scripts/build-qemu-ios.sh\` ile \`utmapp/UTM\`'in \`Sysroot-ios-arm64\` QEMU frameworklerini (\`qemu-aarch64-softmmu.framework\`, \`qemu-x86_64-softmmu.framework\`, \`qemu-ppc-softmmu.framework\` ve bağımlılıkları) indirir veya kaynak koddan derler.
   - \`scripts/bootstrap-ubuntu.sh\` ile resmi **\`https://cdimage.ubuntu.com/releases/noble/release/SHA256SUMS\`** üzerinden güncel **Ubuntu 24.04 LTS Server ARM64 ISO** dosyasını indirir, SHA256 doğrulamasını yapar, 32 GB QCOW2 diski, \`QEMU_EFI.fd\` ve \`OVMF_CODE.fd\` ile birlikte uygulamaya gömer.
   - \`QemuPocket-Ubuntu2404-ARM64-unsigned.ipa\` dosyasını üretir.
4. İşlem bittiğinde **Artifacts** bölümünden \`QemuPocket-iOS-IPA-Ubuntu2404-Full\` arşivini indirip TrollStore veya SideStore/AltStore (+ AltJIT / StikDebug) ile kurun.

## 2. Desteklenen İşletim Sistemleri ve Mimariler (TCG JIT Çevirisi)
- **Ubuntu / Linux (\`aarch64\`, \`x86_64\`, \`riscv64\`)**: Ön yüklü Ubuntu 24.04 LTS Server ARM64 tam ISO + VirtIO-GPU.
- **macOS PowerPC (\`ppc\` / \`ppc64\`)**: \`mac99,via=pmu\`, PowerPC G4 / G5 (\`970fx\`), SunGEM ağ kartı ve OpenBIOS ile Mac OS X 10.4 Tiger / 10.5 Leopard / Mac OS 9.
- **macOS Intel (\`x86_64\`)**: \`q35\`, \`isa-applesmc\`, ICH9 SATA, \`OVMF_CODE.fd\` ve \`e1000-82545em\` desteği.
- **Windows (\`x86_64\` & \`aarch64\`)**: Windows 10/11 x64 için Hyper-V TCG hızlandırma bayrakları (\`hv_relaxed,hv_spinlocks,hv_vapic,hv_time\`) + OVMF UEFI; Windows 11 ARM64 için \`QEMU_EFI.fd\` + \`ramfb\`.

## 3. Desteklenen Tüm ISO ve Disk Kalıpları
- ISO-9660, UDF (Windows/Linux DVD), HFS+/Hybrid Bootable GPT/MBR ISO
- \`IMG\`, \`DMG\`, \`RAW\`, \`BIN/CUE\`, \`NRG\`, \`MDF\`
- \`QCOW2\`, \`VDI\`, \`VMDK\`, \`VHD\`, \`VHDX\`

## 4. Ön Yüklü "Ubuntu" VM
- Adı: \`Ubuntu\`
- Dahili Resmi ISO: \`Preinstalled/Ubuntu/ubuntu-24.04-live-server-arm64.iso\`
- Kurulum Diski: \`ubuntu-24.04-server-arm64.qcow2\` (32 GB)
- Kullanıcı: \`ubuntu\` · Şifre: \`ubuntu\`
- Grafik ekran (\`VirtIO-GPU\`) ve seri konsol (TTY) dahildir.
`,
  },
];
