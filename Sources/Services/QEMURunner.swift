import Foundation

final class QEMURunner: ObservableObject {
    @Published var isRunning = false
    @Published var consoleLog: String = ""

    func launch(vm: VirtualMachine, jitAvailable: Bool) {
        guard !isRunning else { return }
        guard let docsURL = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask).first else { return }

        let args = buildArguments(for: vm, jitAvailable: jitAvailable, docsURL: docsURL)
        isRunning = true
        consoleLog += "Başlatılıyor: \(vm.name)\n"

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

    func buildArguments(for vm: VirtualMachine, jitAvailable: Bool, docsURL: URL) -> [String] {
        var args: [String] = []
        let vmDir = docsURL.appendingPathComponent(vm.name)
        let diskURL = vmDir.appendingPathComponent(vm.diskFileName)

        args += ["-name", vm.name]
        args += ["-machine", vm.machine]

        if vm.enableJIT && jitAvailable {
            args += ["-accel", "tcg,thread=multi,tb-size=\(vm.jitCacheMB)"]
        } else {
            args += ["-accel", "tcg,thread=single,tb-size=64"]
        }

        args += ["-cpu", vm.cpuModel]
        args += ["-smp", "cpus=\(vm.cpuCores),cores=\(vm.cpuCores),threads=1"]
        args += ["-m", "\(vm.ramMB)"]

        if vm.arch == .aarch64 {
            let bundledEFI = Bundle.main.url(
                forResource: "QEMU_EFI",
                withExtension: "fd",
                subdirectory: "Firmware"
            )?.path ?? Bundle.main.url(forResource: "QEMU_EFI", withExtension: "fd")?.path
            let docsEFI = docsURL.appendingPathComponent("Firmware/QEMU_EFI.fd").path
            let chosenEFI = bundledEFI ?? (FileManager.default.fileExists(atPath: docsEFI) ? docsEFI : nil)
            if let chosenEFI {
                args += ["-bios", chosenEFI]
            }
        }

        args += ["-drive", "if=virtio,file=\(diskURL.path),format=qcow2,cache=writeback"]

        if vm.isPreinstalled {
            let seedURL = vmDir.appendingPathComponent("ubuntu-24.04-seed.iso")
            if FileManager.default.fileExists(atPath: seedURL.path) {
                args += ["-drive", "if=virtio,file=\(seedURL.path),media=cdrom,readonly=on"]
            }
        }

        if let isoPath = vm.attachedISOPath {
            args += ["-drive", "if=none,id=cdrom0,file=\(isoPath),media=cdrom,readonly=on"]
            args += ["-device", vm.arch == .x86_64 ? "ide-cd,drive=cdrom0" : "usb-storage,drive=cdrom0"]
        }

        args += ["-boot", vm.bootFromISO ? "order=d,menu=on" : "order=c,menu=on"]
        let dims = vm.resolution.split(separator: "x")
        if dims.count == 2 {
            args += ["-device", "\(vm.gpuDevice),xres=\(dims[0]),yres=\(dims[1])"]
        }
        args += ["-device", "qemu-xhci", "-device", "usb-kbd", "-device", "usb-tablet"]
        args += ["-device", "virtio-net-pci,netdev=net0"]
        args += ["-netdev", "user,id=net0,hostfwd=tcp::\(vm.sshPortForward)-:22"]

        let tmp = FileManager.default.temporaryDirectory
        args += ["-qmp", "unix:\(tmp.appendingPathComponent("\(vm.id)-qmp.sock").path),server=on,wait=off"]
        args += ["-spice", "unix=on,addr=\(tmp.appendingPathComponent("\(vm.id)-spice.sock").path),disable-ticketing=on"]
        args += ["-display", "none"]
        return args
    }
}
