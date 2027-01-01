import Foundation
import SwiftUI

final class VMStore: ObservableObject {
    @Published var vms: [VirtualMachine] = [] {
        didSet { saveVMs() }
    }

    private var storageURL: URL? {
        FileManager.default.urls(for: .documentDirectory, in: .userDomainMask).first?
            .appendingPathComponent("vms.json")
    }

    init() {
        loadVMs()
    }

    private func loadVMs() {
        guard let url = storageURL,
              let data = try? Data(contentsOf: url),
              let decoded = try? JSONDecoder().decode([VirtualMachine].self, from: data) else {
            return
        }
        vms = decoded
    }

    private func saveVMs() {
        guard let url = storageURL,
              let encoded = try? JSONEncoder().encode(vms) else { return }
        try? encoded.write(to: url, options: .atomic)
    }

    func addVM(_ vm: VirtualMachine) {
        vms.append(vm)
    }

    func updateVM(_ vm: VirtualMachine) {
        if let idx = vms.firstIndex(where: { $0.id == vm.id }) {
            vms[idx] = vm
        }
    }

    func cloneVM(_ vm: VirtualMachine) -> VirtualMachine {
        var copy = vm
        copy.id = UUID()
        copy.name = "\(vm.name) Kopya"
        copy.isPreinstalled = false
        copy.sshPortForward = vm.sshPortForward + 10
        copy.diskFileName = "\(copy.name.lowercased().replacingOccurrences(of: " ", with: "-")).qcow2"
        vms.append(copy)
        return copy
    }

    func deleteVM(_ vm: VirtualMachine) {
        vms.removeAll { $0.id == vm.id }
    }

    func detachISO(from vmID: UUID) {
        if let idx = vms.firstIndex(where: { $0.id == vmID }) {
            vms[idx].attachedISOPath = nil
            vms[idx].attachedISOName = nil
            vms[idx].attachedISOFormat = nil
            vms[idx].attachedISOSizeBytes = nil
            vms[idx].bootFromISO = false
        }
    }

    func importAnyImage(from securityScopedURL: URL, to vmID: UUID) throws {
        let accessed = securityScopedURL.startAccessingSecurityScopedResource()
        defer {
            if accessed {
                securityScopedURL.stopAccessingSecurityScopedResource()
            }
        }

        guard let docs = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask).first else { return }
        let isoDir = docs.appendingPathComponent("ISOs")
        try FileManager.default.createDirectory(at: isoDir, withIntermediateDirectories: true)
        let dest = isoDir.appendingPathComponent(securityScopedURL.lastPathComponent)

        if FileManager.default.fileExists(atPath: dest.path) {
            try FileManager.default.removeItem(at: dest)
        }
        try FileManager.default.copyItem(at: securityScopedURL, to: dest)

        let sizeBytes = (try? FileManager.default.attributesOfItem(atPath: dest.path)[.size] as? NSNumber)?.int64Value ?? 0
        let formatLabel = detectFormatLabel(for: dest)

        if let idx = vms.firstIndex(where: { $0.id == vmID }) {
            vms[idx].attachedISOPath = dest.path
            vms[idx].attachedISOName = dest.lastPathComponent
            vms[idx].attachedISOFormat = formatLabel
            vms[idx].attachedISOSizeBytes = sizeBytes
            vms[idx].bootFromISO = true
        }
    }

    private func detectFormatLabel(for url: URL) -> String {
        let ext = url.pathExtension.lowercased()
        switch ext {
        case "iso": return "ISO-9660 / UDF Kalıbı"
        case "dmg": return "Apple DMG Kalıbı"
        case "img", "raw": return "Ham Disk Kalıbı (RAW/IMG)"
        case "qcow2": return "QEMU QCOW2 Disk"
        case "vdi", "vmdk", "vhd", "vhdx": return "Sanal Disk (\(ext.uppercased()))"
        case "bin", "cue", "nrg", "mdf": return "Optik Kalıp (\(ext.uppercased()))"
        default: return "Evrensel Kalıp"
        }
    }
}
