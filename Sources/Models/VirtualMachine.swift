import Foundation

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
