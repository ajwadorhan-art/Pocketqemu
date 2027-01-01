import Foundation
import UIKit
import Darwin

final class QMPClient {
    private var fd: Int32 = -1
    private let queue = DispatchQueue(label: "com.qemupocket.qmp", qos: .userInitiated)
    private var isConnected = false

    func connect(socketPath: String, completion: @escaping (Bool) -> Void) {
        queue.async { [weak self] in
            guard let self else { return }
            self.disconnectSync()

            for _ in 0..<25 {
                let sock = Darwin.socket(AF_UNIX, SOCK_STREAM, 0)
                if sock < 0 {
                    Thread.sleep(forTimeInterval: 0.15)
                    continue
                }

                var addr = sockaddr_un()
                addr.sun_family = sa_family_t(AF_UNIX)
                let bytes = socketPath.utf8CString
                if bytes.count > MemoryLayout.size(ofValue: addr.sun_path) {
                    Darwin.close(sock)
                    DispatchQueue.main.async { completion(false) }
                    return
                }
                withUnsafeMutablePointer(to: &addr.sun_path) { ptr in
                    ptr.withMemoryRebound(to: CChar.self, capacity: bytes.count) { cPtr in
                        for (i, ch) in bytes.enumerated() {
                            cPtr[i] = ch
                        }
                    }
                }

                var timeout = timeval(tv_sec: 1, tv_usec: 500_000)
                setsockopt(sock, SOL_SOCKET, SO_RCVTIMEO, &timeout, socklen_t(MemoryLayout<timeval>.size))
                setsockopt(sock, SOL_SOCKET, SO_SNDTIMEO, &timeout, socklen_t(MemoryLayout<timeval>.size))

                let res = withUnsafePointer(to: &addr) {
                    $0.withMemoryRebound(to: sockaddr.self, capacity: 1) {
                        Darwin.connect(sock, $0, socklen_t(MemoryLayout<sockaddr_un>.size))
                    }
                }

                if res == 0 {
                    self.fd = sock
                    self.isConnected = true
                    _ = self.readLineSync() // QMP greeting
                    _ = self.sendJSONSync(["execute": "qmp_capabilities"])
                    DispatchQueue.main.async { completion(true) }
                    return
                }

                Darwin.close(sock)
                Thread.sleep(forTimeInterval: 0.2)
            }

            DispatchQueue.main.async { completion(false) }
        }
    }

    func disconnect() {
        queue.async { [weak self] in
            self?.disconnectSync()
        }
    }

    private func disconnectSync() {
        isConnected = false
        if fd >= 0 {
            Darwin.close(fd)
            fd = -1
        }
    }

    func captureFramebuffer(ppmPath: String, completion: @escaping (UIImage?) -> Void) {
        queue.async { [weak self] in
            guard let self, self.isConnected, self.fd >= 0 else {
                DispatchQueue.main.async { completion(nil) }
                return
            }

            let ok = self.sendJSONSync([
                "execute": "screendump",
                "arguments": ["filename": ppmPath]
            ])
            guard ok else {
                DispatchQueue.main.async { completion(nil) }
                return
            }

            let image = Self.decodePPM(atPath: ppmPath)
            DispatchQueue.main.async { completion(image) }
        }
    }

    func sendCommand(_ execute: String, arguments: [String: Any]? = nil) {
        queue.async { [weak self] in
            guard let self, self.isConnected, self.fd >= 0 else { return }
            var payload: [String: Any] = ["execute": execute]
            if let arguments {
                payload["arguments"] = arguments
            }
            _ = self.sendJSONSync(payload)
        }
    }

    func sendKey(qcode: String) {
        sendCommand("send-key", arguments: [
            "keys": [["type": "qcode", "data": qcode]]
        ])
    }

    func sendCtrlCombo(qcode: String) {
        sendCommand("send-key", arguments: [
            "keys": [
                ["type": "qcode", "data": "ctrl"],
                ["type": "qcode", "data": qcode]
            ]
        ])
    }

    func sendAbsoluteTap(normalizedX: Double, normalizedY: Double) {
        let clampedX = Int(max(0, min(32767, normalizedX * 32767.0)))
        let clampedY = Int(max(0, min(32767, normalizedY * 32767.0)))

        sendCommand("input-send-event", arguments: [
            "events": [
                ["type": "abs", "data": ["axis": "x", "value": clampedX]],
                ["type": "abs", "data": ["axis": "y", "value": clampedY]],
                ["type": "btn", "data": ["down": true, "button": "left"]]
            ]
        ])

        queue.asyncAfter(deadline: .now() + 0.05) { [weak self] in
            guard let self, self.isConnected, self.fd >= 0 else { return }
            _ = self.sendJSONSync([
                "execute": "input-send-event",
                "arguments": [
                    "events": [
                        ["type": "btn", "data": ["down": false, "button": "left"]]
                    ]
                ]
            ])
        }
    }

    private func sendJSONSync(_ dict: [String: Any]) -> Bool {
        guard fd >= 0,
              let json = try? JSONSerialization.data(withJSONObject: dict),
              var text = String(data: json, encoding: .utf8) else {
            return false
        }
        text.append("\n")
        let bytes = Array(text.utf8)
        let written = bytes.withUnsafeBytes { rawPtr -> Int in
            guard let base = rawPtr.baseAddress else { return -1 }
            return Darwin.send(fd, base, bytes.count, 0)
        }
        guard written == bytes.count else {
            disconnectSync()
            return false
        }
        // Drain response line(s) until a JSON object arrives (skip async QMP events)
        for _ in 0..<6 {
            guard let line = readLineSync() else { return false }
            if line.contains("\"return\"") || line.contains("\"error\"") {
                return line.contains("\"return\"")
            }
        }
        return true
    }

    private func readLineSync() -> String? {
        guard fd >= 0 else { return nil }
        var buffer = [UInt8]()
        var byte: UInt8 = 0
        while buffer.count < 16384 {
            let n = Darwin.recv(fd, &byte, 1, 0)
            if n <= 0 {
                return buffer.isEmpty ? nil : String(bytes: buffer, encoding: .utf8)
            }
            if byte == 0x0A {
                break
            }
            buffer.append(byte)
        }
        return String(bytes: buffer, encoding: .utf8)
    }

    private static func decodePPM(atPath path: String) -> UIImage? {
        guard let data = try? Data(contentsOf: URL(fileURLWithPath: path)),
              data.count > 12 else { return nil }

        // Parse P6 header: "P6\n<width> <height>\n<maxval>\n"
        var index = 0
        func nextToken() -> String? {
            while index < data.count {
                let b = data[index]
                if b == 0x23 { // '#' comment
                    while index < data.count && data[index] != 0x0A { index += 1 }
                } else if b == 0x20 || b == 0x0A || b == 0x0D || b == 0x09 {
                    index += 1
                } else {
                    break
                }
            }
            let start = index
            while index < data.count {
                let b = data[index]
                if b == 0x20 || b == 0x0A || b == 0x0D || b == 0x09 {
                    break
                }
                index += 1
            }
            guard index > start else { return nil }
            return String(data: data.subdata(in: start..<index), encoding: .ascii)
        }

        guard nextToken() == "P6",
              let wStr = nextToken(), let width = Int(wStr),
              let hStr = nextToken(), let height = Int(hStr),
              let maxStr = nextToken(), let _ = Int(maxStr),
              width > 0, height > 0, index < data.count else {
            return nil
        }

        index += 1 // single whitespace separator after maxval
        let expectedBytes = width * height * 3
        guard data.count - index >= expectedBytes else { return nil }

        let rgb = data.subdata(in: index..<(index + expectedBytes))
        var rgba = Data(count: width * height * 4)
        rgb.withUnsafeBytes { srcRaw in
            rgba.withUnsafeMutableBytes { dstRaw in
                guard let src = srcRaw.bindMemory(to: UInt8.self).baseAddress,
                      let dst = dstRaw.bindMemory(to: UInt8.self).baseAddress else { return }
                let pixels = width * height
                for i in 0..<pixels {
                    let s = i * 3
                    let d = i * 4
                    dst[d] = src[s]
                    dst[d + 1] = src[s + 1]
                    dst[d + 2] = src[s + 2]
                    dst[d + 3] = 255
                }
            }
        }

        let colorSpace = CGColorSpaceCreateDeviceRGB()
        guard let provider = CGDataProvider(data: rgba as CFData),
              let cgImage = CGImage(
                width: width,
                height: height,
                bitsPerComponent: 8,
                bitsPerPixel: 32,
                bytesPerRow: width * 4,
                space: colorSpace,
                bitmapInfo: CGBitmapInfo(rawValue: CGImageAlphaInfo.premultipliedLast.rawValue),
                provider: provider,
                decode: nil,
                shouldInterpolate: false,
                intent: .defaultIntent
              ) else {
            return nil
        }
        return UIImage(cgImage: cgImage)
    }
}
