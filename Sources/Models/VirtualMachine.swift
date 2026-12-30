import Foundation

enum VMArchitecture: String, Codable, CaseIterable, Identifiable, Hashable {
    case aarch64
    case x86_64
    case riscv64
    var id: String { rawValue }

    var frameworkName: String {
        switch self {
        case .aarch64: return "qemu-aarch64-softmmu"
        case .x86_64: return "qemu-x86_64-softmmu"
        case .riscv64: return "qemu-riscv64-softmmu"
        }
    }
}

enum VMDisplayMode: String, Codable, Hashable {
    case console
    case graphical
}

struct VirtualMachine: Identifiable, Codable, Equatable, Hashable {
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
