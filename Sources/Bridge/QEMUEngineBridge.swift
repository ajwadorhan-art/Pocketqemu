import Foundation
import Darwin

final class QEMUEngineBridge {
    static let shared = QEMUEngineBridge()

    private typealias QemuInitFn = @convention(c) (Int32, UnsafeMutablePointer<UnsafeMutablePointer<CChar>?>?, UnsafeMutablePointer<UnsafeMutablePointer<CChar>?>?) -> Void
    private typealias QemuMainLoopFn = @convention(c) () -> Int32
    private typealias QemuCleanupFn = @convention(c) () -> Void

    private var loadedHandles: [String: UnsafeMutableRawPointer] = [:]

    func frameworkAvailable(for arch: VMArchitecture) -> Bool {
        resolveFrameworkBinaryURL(for: arch) != nil
    }

    private func resolveFrameworkBinaryURL(for arch: VMArchitecture) -> URL? {
        guard let frameworksDir = Bundle.main.privateFrameworksURL else { return nil }
        let name = arch.frameworkName
        let candidate = frameworksDir
            .appendingPathComponent("\(name).framework")
            .appendingPathComponent(name)
        if FileManager.default.fileExists(atPath: candidate.path) {
            return candidate
        }
        return nil
    }

    func startQEMU(
        arch: VMArchitecture,
        arguments: [String],
        onLog: @escaping (String) -> Void,
        onExit: @escaping (Int32) -> Void
    ) {
        guard let binaryURL = resolveFrameworkBinaryURL(for: arch) else {
            DispatchQueue.main.async {
                onLog("HATA: \(arch.frameworkName).framework paket içinde bulunamadı.")
                onExit(-1)
            }
            return
        }

        let thread = Thread {
            guard let handle = self.loadedHandles[arch.frameworkName] ?? dlopen(binaryURL.path, RTLD_NOW | RTLD_LOCAL) else {
                let err = dlerror().map { String(cString: $0) } ?? "Bilinmeyen dlopen hatası"
                DispatchQueue.main.async {
                    onLog("dlopen hatası: \(err)")
                    onExit(-2)
                }
                return
            }
            self.loadedHandles[arch.frameworkName] = handle

            guard let initSym = dlsym(handle, "qemu_init"),
                  let loopSym = dlsym(handle, "qemu_main_loop"),
                  let cleanupSym = dlsym(handle, "qemu_cleanup") else {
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
                onLog("QEMU \(arch.rawValue) motoru başlatılıyor (\(fullArgs.count - 1) argüman)...")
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
