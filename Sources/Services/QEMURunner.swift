import Foundation
import UIKit
import Darwin
import os

final class QEMURunner: ObservableObject {
    @Published var isRunning = false
    @Published var isPaused = false
    @Published var activeVMID: UUID?
    @Published var consoleLog: String = ""
    @Published var framebufferImage: UIImage?
    @Published var qmpConnected = false
    @Published var serialConnected = false
    @Published var lastErrorMessage: String?

    private let qmpClient = QMPClient()
    private let serialClient = SerialSocketClient()
    private var frameTimer: Timer?
    private var activeFramePath: String = ""

    func launch(vm: VirtualMachine, jitAvailable: Bool) {
        guard !isRunning else { return }
        guard let docsURL = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask).first else { return }

        lastErrorMessage = nil

        // Pre-flight check: verify JIT or TCI availability BEFORE calling qemu_init to prevent instant iOS crash
        if !jitAvailable && !QEMUEngineBridge.shared.tciFrameworkAvailable(for: vm.arch) {
            let msg = "JIT (CS_DEBUGGED) aktif değil ve bu mimari için TCI motoru pakette yok.\n\nBaşlat deyince uygulamanın kapanmaması için çalıştırma engellendi. Lütfen StikDebug, AltJIT veya TrollStore ile JIT açıp tekrar deneyin."
            lastErrorMessage = msg
            consoleLog = msg + "\n"
            return
        }

        // Pre-flight check: ensure attached ISO exists if specified
        if let isoPath = vm.attachedISOPath, !FileManager.default.fileExists(atPath: isoPath) {
            let msg = "Seçili ISO/kalıp dosyası bulunamadı: \(isoPath). Lütfen Ayarlar > Sürücüler bölümünden dosyayı yeniden bağlayın."
            lastErrorMessage = msg
            consoleLog = msg + "\n"
            return
        }

        let tmp = FileManager.default.temporaryDirectory
        let shortID = String(vm.id.uuidString.prefix(8))
        let qmpSocketPath = tmp.appendingPathComponent("\(shortID)q.sock").path
        let serialSocketPath = tmp.appendingPathComponent("\(shortID)s.sock").path
        activeFramePath = tmp.appendingPathComponent("\(shortID)f.ppm").path

        try? FileManager.default.removeItem(atPath: qmpSocketPath)
        try? FileManager.default.removeItem(atPath: serialSocketPath)
        try? FileManager.default.removeItem(atPath: activeFramePath)

        let safeRamMB = clampSafeRAM(requestedMB: vm.ramMB)
        let args = buildArguments(
            for: vm,
            jitAvailable: jitAvailable,
            docsURL: docsURL,
            overrideRamMB: safeRamMB,
            qmpSocketPath: qmpSocketPath,
            serialSocketPath: serialSocketPath
        )

        isRunning = true
        isPaused = false
        activeVMID = vm.id
        framebufferImage = nil
        consoleLog = "Başlatılıyor: \(vm.name) (\(vm.arch.rawValue) · \(vm.osFamily.rawValue))\n"
        if safeRamMB < vm.ramMB {
            consoleLog += "BİLGİ: iOS bellek limiti (Jetsam) koruması için RAM \(vm.ramMB) MB -> \(safeRamMB) MB olarak ayarlandı.\n"
        }
        consoleLog += "QEMU argümanları: \(args.joined(separator: " "))\n\n"

        QEMUEngineBridge.shared.startQEMU(
            arch: vm.arch,
            jitEnabled: jitAvailable,
            arguments: args,
            onLog: { [weak self] line in
                self?.appendConsole(line + "\n")
                if line.hasPrefix("HATA:") || line.hasPrefix("ÇÖKME ÖNLENDİ:") || line.hasPrefix("UYARI:") || line.hasPrefix("dlopen") {
                    self?.lastErrorMessage = line
                }
            },
            onExit: { [weak self] _ in
                self?.cleanupSession()
            }
        )

        qmpClient.connect(socketPath: qmpSocketPath) { [weak self] ok in
            guard let self else { return }
            self.qmpConnected = ok
            if ok {
                self.startFramebufferPolling()
            }
        }

        serialClient.connect(socketPath: serialSocketPath) { [weak self] chunk in
            guard let self else { return }
            self.serialConnected = true
            self.appendConsole(chunk)
        }
    }

    func clampSafeRAM(requestedMB: Int) -> Int {
        let availableBytes = os_proc_available_memory()
        guard availableBytes > 0 else { return min(requestedMB, 2048) }
        let availableMB = Int(availableBytes / (1024 * 1024))
        // Keep at least ~35% headroom for QEMU TCG buffers, UI, and iOS Jetsam stability
        let maxSafe = max(256, (availableMB * 62) / 100)
        return min(requestedMB, maxSafe)
    }

    func pauseToggle() {
        guard isRunning else { return }
        if isPaused {
            qmpClient.sendCommand("cont")
            isPaused = false
            appendConsole("\n[QMP] Sanal makine devam ettiriliyor.\n")
        } else {
            qmpClient.sendCommand("stop")
            isPaused = true
            appendConsole("\n[QMP] Sanal makine duraklatıldı.\n")
        }
    }

    func reboot() {
        guard isRunning else { return }
        qmpClient.sendCommand("system_reset")
        isPaused = false
        appendConsole("\n[QMP] Sistem yeniden başlatılıyor...\n")
    }

    func stop() {
        guard isRunning else { return }
        appendConsole("\n[QMP] Sanal makine kapatılıyor...\n")
        qmpClient.sendCommand("quit")
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.8) { [weak self] in
            if self?.isRunning == true {
                self?.cleanupSession()
            }
        }
    }

    func sendSerialText(_ text: String) {
        serialClient.send(text)
    }

    func sendSerialControlByte(_ byte: UInt8) {
        serialClient.sendControlByte(byte)
    }

    func sendKey(qcode: String) {
        qmpClient.sendKey(qcode: qcode)
    }

    func sendCtrlCombo(qcode: String) {
        qmpClient.sendCtrlCombo(qcode: qcode)
    }

    func sendMouseTap(normalizedX: Double, normalizedY: Double) {
        qmpClient.sendAbsoluteTap(normalizedX: normalizedX, normalizedY: normalizedY)
    }

    private func startFramebufferPolling() {
        frameTimer?.invalidate()
        frameTimer = Timer.scheduledTimer(withTimeInterval: 0.14, repeats: true) { [weak self] _ in
            guard let self, self.isRunning, !self.isPaused else { return }
            self.qmpClient.captureFramebuffer(ppmPath: self.activeFramePath) { [weak self] image in
                if let image {
                    self?.framebufferImage = image
                }
            }
        }
    }

    private func cleanupSession() {
        frameTimer?.invalidate()
        frameTimer = nil
        qmpClient.disconnect()
        serialClient.disconnect()
        isRunning = false
        isPaused = false
        qmpConnected = false
        serialConnected = false
        activeVMID = nil
    }

    private func appendConsole(_ text: String) {
        consoleLog.append(text)
        if consoleLog.count > 24000 {
            consoleLog = String(consoleLog.suffix(18000))
        }
    }

    private func resolveFirmware(named name: String, ext: String, docsURL: URL) -> String? {
        if let bundled = Bundle.main.url(forResource: name, withExtension: ext, subdirectory: "Firmware")?.path
            ?? Bundle.main.url(forResource: name, withExtension: ext)?.path {
            return bundled
        }
        let docsCandidate = docsURL.appendingPathComponent("Firmware/\(name).\(ext)").path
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

    func buildArguments(
        for vm: VirtualMachine,
        jitAvailable: Bool,
        docsURL: URL,
        overrideRamMB: Int? = nil,
        qmpSocketPath: String? = nil,
        serialSocketPath: String? = nil
    ) -> [String] {
        var args: [String] = []
        let vmDir = docsURL.appendingPathComponent(vm.name)
        try? FileManager.default.createDirectory(at: vmDir, withIntermediateDirectories: true)
        let diskURL = vmDir.appendingPathComponent(vm.diskFileName)
        ensureQCOW2Disk(at: diskURL, sizeGB: vm.diskGB)

        let effectiveRamMB = overrideRamMB ?? vm.ramMB

        args += ["-name", vm.name]
        args += ["-machine", vm.machine]

        if vm.enableJIT && jitAvailable {
            args += ["-accel", "tcg,thread=multi,tb-size=\(min(vm.jitCacheMB, 256))"]
        } else {
            args += ["-accel", "tcg,thread=single"]
        }

        if vm.osFamily == .windows && vm.arch == .x86_64 {
            args += ["-cpu", "\(vm.cpuModel),hv_relaxed,hv_spinlocks=0x1fff,hv_vapic,hv_time"]
        } else {
            args += ["-cpu", vm.cpuModel]
        }

        args += ["-smp", "cpus=\(vm.cpuCores),cores=\(vm.cpuCores),threads=1"]
        args += ["-m", "\(effectiveRamMB)"]

        // Firmware & Apple / OpenBIOS platform support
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

        // Disk attachment
        if FileManager.default.fileExists(atPath: diskURL.path) {
            if vm.osFamily == .macos && vm.arch == .x86_64 {
                args += ["-device", "ich9-ahci,id=sata"]
                args += ["-drive", "id=MacHDD,if=none,file=\(diskURL.path),format=qcow2,cache=writeback"]
                args += ["-device", "ide-hd,bus=sata.0,drive=MacHDD"]
            } else if vm.arch == .ppc || vm.arch == .ppc64 {
                args += ["-drive", "if=ide,file=\(diskURL.path),format=qcow2,cache=writeback"]
            } else {
                args += ["-drive", "if=virtio,file=\(diskURL.path),format=qcow2,cache=writeback"]
            }
        }

        if let isoPath = vm.attachedISOPath, FileManager.default.fileExists(atPath: isoPath) {
            args += ["-drive", "if=none,id=cdrom0,file=\(isoPath),media=cdrom,readonly=on"]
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
            args += ["-g", "\(w)x\(h)x32"]
            args += ["-vga", "std"]
        } else if vm.gpuDevice == "VGA" || vm.gpuDevice == "std" {
            args += ["-vga", vm.gpuDevice]
        } else if vm.gpuDevice == "ramfb" {
            args += ["-device", "ramfb"]
        } else if dims.count == 2 {
            let safeGpu = vm.gpuDevice == "virtio-gpu-gl-pci" ? "virtio-gpu-pci" : vm.gpuDevice
            args += ["-device", "\(safeGpu),xres=\(dims[0]),yres=\(dims[1])"]
        }

        if vm.arch == .ppc || vm.arch == .ppc64 {
            args += ["-device", "usb-kbd", "-device", "usb-mouse"]
        } else {
            args += ["-device", vm.arch == .x86_64 ? "usb-ehci,id=ehci" : "qemu-xhci"]
            args += ["-device", "usb-kbd", "-device", "usb-tablet"]
        }

        if vm.networkEnabled {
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
            args += ["-device", "\(netDevice),netdev=net0"]
            args += ["-netdev", "user,id=net0,hostfwd=tcp::\(vm.sshPortForward)-:22"]
        }

        let tmp = FileManager.default.temporaryDirectory
        let shortID = String(vm.id.uuidString.prefix(8))
        let qmpPath = qmpSocketPath ?? tmp.appendingPathComponent("\(shortID)q.sock").path
        let serialPath = serialSocketPath ?? tmp.appendingPathComponent("\(shortID)s.sock").path

        args += ["-qmp", "unix:\(qmpPath),server=on,wait=off"]
        args += ["-chardev", "socket,id=serial0,path=\(serialPath),server=on,wait=off"]
        args += ["-serial", "chardev:serial0"]
        args += ["-display", "none"]
        return args
    }
}
