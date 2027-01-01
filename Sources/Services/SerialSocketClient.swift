import Foundation
import Darwin

final class SerialSocketClient {
    private var fd: Int32 = -1
    private var isRunning = false
    private let writeQueue = DispatchQueue(label: "com.qemupocket.serial.write")

    func connect(socketPath: String, onOutput: @escaping (String) -> Void) {
        disconnect()
        isRunning = true

        DispatchQueue.global(qos: .userInitiated).async { [weak self] in
            guard let self else { return }

            var connectedSock: Int32 = -1
            for _ in 0..<30 {
                if !self.isRunning { return }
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
                    return
                }
                withUnsafeMutablePointer(to: &addr.sun_path) { ptr in
                    ptr.withMemoryRebound(to: CChar.self, capacity: bytes.count) { cPtr in
                        for (i, ch) in bytes.enumerated() {
                            cPtr[i] = ch
                        }
                    }
                }

                let res = withUnsafePointer(to: &addr) {
                    $0.withMemoryRebound(to: sockaddr.self, capacity: 1) {
                        Darwin.connect(sock, $0, socklen_t(MemoryLayout<sockaddr_un>.size))
                    }
                }

                if res == 0 {
                    connectedSock = sock
                    break
                }

                Darwin.close(sock)
                Thread.sleep(forTimeInterval: 0.2)
            }

            guard connectedSock >= 0 else { return }
            self.fd = connectedSock

            var buf = [UInt8](repeating: 0, count: 4096)
            while self.isRunning && self.fd >= 0 {
                let n = Darwin.recv(connectedSock, &buf, buf.count, 0)
                if n <= 0 {
                    break
                }
                let rawData = Data(buf[0..<n])
                let cleaned = Self.stripANSI(String(decoding: rawData, as: UTF8.self))
                if !cleaned.isEmpty {
                    DispatchQueue.main.async {
                        onOutput(cleaned)
                    }
                }
            }
        }
    }

    func send(_ text: String) {
        sendData(Data(text.utf8))
    }

    func sendControlByte(_ byte: UInt8) {
        sendData(Data([byte]))
    }

    private func sendData(_ data: Data) {
        writeQueue.async { [weak self] in
            guard let self, self.fd >= 0, !data.isEmpty else { return }
            _ = data.withUnsafeBytes { rawPtr in
                guard let base = rawPtr.baseAddress else { return -1 }
                return Darwin.send(self.fd, base, data.count, 0)
            }
        }
    }

    func disconnect() {
        isRunning = false
        if fd >= 0 {
            Darwin.close(fd)
            fd = -1
        }
    }

    private static func stripANSI(_ input: String) -> String {
        // Strip common VT100/ANSI escape sequences so SwiftUI monospaced log stays clean
        let pattern = "\\x1B\\[[0-9;?]*[A-Za-z]|\\x1B\\][^\u{0007}]*\u{0007}|\\r"
        guard let regex = try? NSRegularExpression(pattern: pattern) else { return input }
        let range = NSRange(location: 0, length: input.utf16.count)
        return regex.stringByReplacingMatches(in: input, range: range, withTemplate: "")
    }
}
