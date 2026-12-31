import Foundation

final class QEMURunner: ObservableObject {
    @Published var isRunning = false
    @Published var consoleLog: String = ""

    func launch(vm: VirtualMachine, jitAvailable: Bool) {
        guard !isRunning else { return }
        guard let docsURL = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask).first else { return }

        let args = buildArguments(for: vm, jitAvailable: jitAvailable, docsURL: docsURL)
        isRunning = true
        consoleLog += "Başlatılıyor: \(vm.name) (\(vm.arch.rawValue) · \(vm.osFamily.rawValue))\n"

        QEMUEngineBridge.shared.startQEMU(
            arch: vm.arch,
            arguments: args,
            onLog: { [weak self] line in
                self?.consoleLog += line + "\n"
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

        // QCOW2 v2 header
        writeUInt32(0x514649fb, at: 0) // "QFI\xfb"
        writeUInt32(2, at: 4)          // version 2
        writeUInt32(16, at: 20)        // cluster_bits (64 KB)
        writeUInt64(totalSizeBytes, at: 24)
        writeUInt32(l1Size, at: 36)
        writeUInt64(UInt64(clusterSize), at: 40)     // L1 table at cluster 1
        writeUInt64(UInt64(clusterSize * 2), at: 48) // refcount table at cluster 2
        writeUInt32(1, at: 56)                       // 1 refcount table cluster

        // Refcount table entry -> cluster 3
        writeUInt64(UInt64(clusterSize * 3), at: clusterSize * 2)
        // Mark clusters 0..3 as allocated in refcount block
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
            args += ["-accel", "tcg,thread=multi,tb-size=\(vm.jitCacheMB)"]
        } else {
            args += ["-accel", "tcg,thread=single,tb-size=64"]
        }

        if vm.osFamily == .windows && vm.arch == .x86_64 {
            args += ["-cpu", "\(vm.cpuModel),hv_relaxed,hv_spinlocks=0x1fff,hv_vapic,hv_time"]
        } else {
            args += ["-cpu", vm.cpuModel]
        }

        args += ["-smp", "cpus=\(vm.cpuCores),cores=\(vm.cpuCores),threads=1"]
        args += ["-m", "\(vm.ramMB)"]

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
        if vm.osFamily == .macos && vm.arch == .x86_64 {
            args += ["-device", "ich9-ahci,id=sata"]
            args += ["-drive", "id=MacHDD,if=none,file=\(diskURL.path),format=qcow2,cache=writeback"]
            args += ["-device", "ide-hd,bus=sata.0,drive=MacHDD"]
        } else if vm.arch == .ppc || vm.arch == .ppc64 {
            args += ["-drive", "if=ide,file=\(diskURL.path),format=qcow2,cache=writeback"]
        } else {
            args += ["-drive", "if=virtio,file=\(diskURL.path),format=qcow2,cache=writeback"]
        }

        if vm.isPreinstalled {
            let seedURL = vmDir.appendingPathComponent("ubuntu-24.04-seed.iso")
            if FileManager.default.fileExists(atPath: seedURL.path) {
                args += ["-drive", "if=virtio,file=\(seedURL.path),media=cdrom,readonly=on"]
            }
        }

        if let isoPath = vm.attachedISOPath {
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
        } else if dims.count == 2 {
            args += ["-device", "\(vm.gpuDevice),xres=\(dims[0]),yres=\(dims[1])"]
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
        args += ["-device", "\(netDevice),netdev=net0"]
        args += ["-netdev", "user,id=net0,hostfwd=tcp::\(vm.sshPortForward)-:22"]

        let tmp = FileManager.default.temporaryDirectory
        args += ["-qmp", "unix:\(tmp.appendingPathComponent("\(vm.id)-qmp.sock").path),server=on,wait=off"]
        args += ["-spice", "unix=on,addr=\(tmp.appendingPathComponent("\(vm.id)-spice.sock").path),disable-ticketing=on"]
        args += ["-display", "none"]
        return args
    }
}
