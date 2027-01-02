import Foundation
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
            statusDescription = "JIT Aktif (TCG · Çok Çekirdek)"
        } else {
            isJITEnabled = false
            let hasTCI = QEMUEngineBridge.shared.tciFrameworkAvailable(for: .aarch64)
            statusDescription = hasTCI
                ? "TCI Modu Aktif (JIT Yok · Güvenli Başlatma)"
                : "JIT Kapalı (Başlatmak için AltJIT / StikDebug gerekir)"
        }
    }
}
