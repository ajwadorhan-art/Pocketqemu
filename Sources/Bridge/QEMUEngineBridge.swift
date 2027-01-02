import Foundation
import Darwin

final class QEMUEngineBridge {
    static let shared = QEMUEngineBridge()

    private typealias QemuInitFn = @convention(c) (Int32, UnsafeMutablePointer<UnsafeMutablePointer<CChar>?>?, UnsafeMutablePointer<UnsafeMutablePointer<CChar>?>?) -> Void
    private typealias QemuMainLoopFn = @convention(c) () -> Int32
    private typealias QemuCleanupFn = @convention(c) () -> Void

    private var loadedHandles: [String: UnsafeMutableRawPointer] = [:]
    private var hasRunOnceInProcess = false

    func frameworkAvailable(for arch: VMArchitecture) -> Bool {
        resolveFrameworkBinaryURL(for: arch, preferTCI: false) != nil
            || resolveFrameworkBinaryURL(for: arch, preferTCI: true) != nil
    }

    func tciFrameworkAvailable(for arch: VMArchitecture) -> Bool {
        resolveFrameworkBinaryURL(for: arch, preferTCI: true) != nil
    }

    private func resolveFrameworkBinaryURL(for arch: VMArchitecture, preferTCI: Bool) -> URL? {
        guard let frameworksDir = Bundle.main.privateFrameworksURL else { return nil }
        let name = arch.frameworkName
        let baseDir = preferTCI ? frameworksDir.appendingPathComponent("TCI") : frameworksDir
        let candidate = baseDir
            .appendingPathComponent("\(name).framework")
            .appendingPathComponent(name)
        if FileManager.default.fileExists(atPath: candidate.path) {
            return candidate
        }
        return nil
    }

    func startQEMU(
        arch: VMArchitecture,
        jitEnabled: Bool,
        arguments: [String],
        onLog: @escaping (String) -> Void,
        onExit: @escaping (Int32) -> Void
    ) {
        // QEMU in-process C globals cannot safely re-initialize after exit without restarting process
        if hasRunOnceInProcess {
            DispatchQueue.main.async {
                onLog("UYARI: QEMU motoru aynı oturumda bir kez çalıştırıldı. Temiz başlatma için uygulamayı yeniden açın.")
                onExit(-4)
            }
            return
        }

        // Choose TCI framework when JIT is disabled so QEMU does not crash with EXC_BAD_ACCESS
        let useTCI = !jitEnabled
        let binaryURL: URL?
        if useTCI {
            binaryURL = resolveFrameworkBinaryURL(for: arch, preferTCI: true)
        } else {
            binaryURL = resolveFrameworkBinaryURL(for: arch, preferTCI: false)
                ?? resolveFrameworkBinaryURL(for: arch, preferTCI: true)
        }

        guard let targetURL = binaryURL else {
            DispatchQueue.main.async {
                if useTCI {
                    onLog("ÇÖKME ÖNLENDİ: JIT kapalı ve TCI (JIT-siz) QEMU paketi bulunamadı.\nAltJIT / StikDebug veya TrollStore ile JIT etkinleştirdikten sonra Başlat'a basın.")
                } else {
                    onLog("HATA: \(arch.frameworkName).framework paket içinde bulunamadı.")
                }
                onExit(-1)
            }
            return
        }

        hasRunOnceInProcess = true

        let thread = Thread {
            let handleKey = targetURL.path
            guard let handle = self.loadedHandles[handleKey] ?? dlopen(targetURL.path, RTLD_NOW | RTLD_LOCAL) else {
                let err = dlerror().map { String(cString: $0) } ?? "Bilinmeyen dlopen hatası"
                self.hasRunOnceInProcess = false
                DispatchQueue.main.async {
                    onLog("dlopen hatası: \(err)")
                    onExit(-2)
                }
                return
            }
            self.loadedHandles[handleKey] = handle

            guard let initSym = dlsym(handle, "qemu_init"),
                  let loopSym = dlsym(handle, "qemu_main_loop"),
                  let cleanupSym = dlsym(handle, "qemu_cleanup") else {
                self.hasRunOnceInProcess = false
                DispatchQueue.main.async {
                    onLog("HATA: qemu_init / qemu_main_loop sembolleri bulunamadı.")
                    onExit(-3)
                }
                return
            }

            let qemuInit = unsafeBitCast(initSym, to: QemuInitFn.self)
            let qemuMainLoop = unsafeBitCast(loopSym, to: QemuMainLoopFn.self)
            let qemuCleanup = unsafeBitCast(cleanupSym, to: QemuCleanupFn.self)

            let fullArgs = ["qemu-system-\(arch.rawValue)"] + arguments
            var cArgs: [UnsafeMutablePointer<CChar>?] = fullArgs.map { strdup($0) }
            cArgs.append(nil)

            DispatchQueue.main.async {
                let modeLabel = useTCI ? "TCI (JIT-siz)" : "TCG JIT"
                onLog("QEMU \(arch.rawValue) [\(modeLabel)] başlatılıyor (\(fullArgs.count - 1) argüman)...")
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
                onLog("QEMU sonlandı (kod: \(exitCode)).")
                onExit(exitCode)
            }
        }
        thread.name = "QemuPocket.\(arch.rawValue)"
        thread.stackSize = 8 * 1024 * 1024
        thread.start()
    }
}
