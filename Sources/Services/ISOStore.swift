import Foundation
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
