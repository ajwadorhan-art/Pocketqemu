import Foundation

enum VMArchitecture: String, Codable, CaseIterable, Identifiable, Hashable {
    case aarch64
    case x86_64
    case ppc
    case ppc64
    case riscv64
    var id: String { rawValue }

    var displayName: String {
        switch self {
        case .aarch64: return "ARM64 (aarch64)"
        case .x86_64: return "Intel/AMD (x86_64)"
        case .ppc: return "PowerPC (32-bit)"
        case .ppc64: return "PowerPC 64"
        case .riscv64: return "RISC-V 64"
        }
    }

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

enum VMOSFamily: String, Codable, CaseIterable, Identifiable, Hashable {
    case linux
    case macos
    case windows
    var id: String { rawValue }

    var displayName: String {
        switch self {
        case .linux: return "Linux / Ubuntu"
        case .macos: return "macOS"
        case .windows: return "Windows"
        }
    }
}

enum VMDisplayMode: String, Codable, CaseIterable, Identifiable, Hashable {
    case graphical
    case console
    var id: String { rawValue }

    var displayName: String {
        switch self {
        case .graphical: return "Grafik Ekran"
        case .console: return "Seri Konsol"
        }
    }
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
    var networkEnabled: Bool = true
    var sshPortForward: Int
    var attachedISOPath: String?
    var attachedISOName: String?
    var attachedISOFormat: String?
    var attachedISOSizeBytes: Int64?
    var bootFromISO: Bool
    var displayMode: VMDisplayMode
    var isPreinstalled: Bool
    var accentHex: String = "#E95420"
    var notes: String = ""

    static func presetUbuntuARM64(name: String = "Ubuntu") -> VirtualMachine {
        VirtualMachine(
            name: name,
            osLabel: "Ubuntu 24.04 LTS Server (ARM64)",
            osFamily: .linux,
            arch: .aarch64,
            machine: "virt,highmem=on",
            cpuModel: "cortex-a72",
            cpuCores: 4,
            ramMB: 4096,
            diskGB: 32,
            diskFileName: "\(name.lowercased().replacingOccurrences(of: " ", with: "-")).qcow2",
            gpuDevice: "ramfb",
            resolution: "1280x800",
            jitCacheMB: 512,
            enableJIT: true,
            enableBackgroundAudio: true,
            enablePiP: true,
            networkEnabled: true,
            sshPortForward: 2222,
            attachedISOPath: nil,
            attachedISOName: nil,
            attachedISOFormat: nil,
            attachedISOSizeBytes: nil,
            bootFromISO: true,
            displayMode: .graphical,
            isPreinstalled: false,
            accentHex: "#E95420",
            notes: "Kendi Ubuntu Server ARM64 ISO dosyanızı seçip bağlayarak kurulum yapabilirsiniz."
        )
    }

    static func presetMacOSPPC(name: String = "macOS PowerPC") -> VirtualMachine {
        VirtualMachine(
            name: name,
            osLabel: "Mac OS X Tiger / Leopard (PowerPC G4)",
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
            networkEnabled: true,
            sshPortForward: 2225,
            attachedISOPath: nil,
            attachedISOName: nil,
            attachedISOFormat: nil,
            attachedISOSizeBytes: nil,
            bootFromISO: true,
            displayMode: .graphical,
            isPreinstalled: false,
            accentHex: "#4F46E5",
            notes: "Apple Mac99 (PowerPC G4) + SunGEM ağ + OpenBIOS. Mac OS X 10.0–10.5 veya Mac OS 9 ISO/DMG ile önyükleyin."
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
            networkEnabled: true,
            sshPortForward: 2226,
            attachedISOPath: nil,
            attachedISOName: nil,
            attachedISOFormat: nil,
            attachedISOSizeBytes: nil,
            bootFromISO: true,
            displayMode: .graphical,
            isPreinstalled: false,
            accentHex: "#3B82F6",
            notes: "Q35 + isa-applesmc + ICH9 SATA + e1000-82545em. OpenCore / macOS Intel Recovery veya ISO ile başlatın."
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
            networkEnabled: true,
            sshPortForward: 2227,
            attachedISOPath: nil,
            attachedISOName: nil,
            attachedISOFormat: nil,
            attachedISOSizeBytes: nil,
            bootFromISO: true,
            displayMode: .graphical,
            isPreinstalled: false,
            accentHex: "#0284C7",
            notes: "Windows 10/11 x64 için Hyper-V TCG bayrakları, OVMF UEFI ve e1000 ağ kartı desteği."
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
            networkEnabled: true,
            sshPortForward: 2228,
            attachedISOPath: nil,
            attachedISOName: nil,
            attachedISOFormat: nil,
            attachedISOSizeBytes: nil,
            bootFromISO: true,
            displayMode: .graphical,
            isPreinstalled: false,
            accentHex: "#0EA5E9",
            notes: "ARM64 UEFI (QEMU_EFI.fd) + ramfb ekran ile Windows 11 ARM64 ISO/VHDX çalıştırır."
        )
    }

    static func presetCustomLinux(name: String = "Özel Linux VM", arch: VMArchitecture = .aarch64) -> VirtualMachine {
        let machine = arch == .aarch64 ? "virt,highmem=on" : (arch == .x86_64 ? "q35" : (arch == .riscv64 ? "virt" : "mac99,via=pmu"))
        let cpu = arch == .aarch64 ? "cortex-a72" : (arch == .x86_64 ? "max" : (arch == .riscv64 ? "rv64" : "G4"))
        let gpu = arch == .aarch64 ? "ramfb" : (arch == .x86_64 ? "VGA" : "std")
        return VirtualMachine(
            name: name,
            osLabel: "Özel ISO / Disk Kalıbı (\(arch.rawValue))",
            osFamily: .linux,
            arch: arch,
            machine: machine,
            cpuModel: cpu,
            cpuCores: 2,
            ramMB: 2048,
            diskGB: 24,
            diskFileName: "\(name.lowercased().replacingOccurrences(of: " ", with: "-")).qcow2",
            gpuDevice: gpu,
            resolution: "1280x800",
            jitCacheMB: 512,
            enableJIT: true,
            enableBackgroundAudio: true,
            enablePiP: true,
            networkEnabled: true,
            sshPortForward: 2229,
            attachedISOPath: nil,
            attachedISOName: nil,
            attachedISOFormat: nil,
            attachedISOSizeBytes: nil,
            bootFromISO: true,
            displayMode: .graphical,
            isPreinstalled: false,
            accentHex: "#10B981",
            notes: "Kullanıcı tarafından eklenen özel QEMU sanal makinesi."
        )
    }
}
