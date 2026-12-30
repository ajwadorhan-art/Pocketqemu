import AVFoundation
import UIKit

final class BackgroundKeepAlive: ObservableObject {
    @Published private(set) var isActive = false
    private let audioEngine = AVAudioEngine()
    private let playerNode = AVAudioPlayerNode()
    private var backgroundTask: UIBackgroundTaskIdentifier = .invalid

    func start() {
        guard !isActive else { return }
        do {
            let session = AVAudioSession.sharedInstance()
            try session.setCategory(.playback, options: [.mixWithOthers])
            try session.setActive(true)

            let format = AVAudioFormat(standardFormatWithSampleRate: 44100, channels: 1)!
            guard let buffer = AVAudioPCMBuffer(pcmFormat: format, frameCapacity: 44100) else { return }
            buffer.frameLength = 44100

            audioEngine.attach(playerNode)
            audioEngine.connect(playerNode, to: audioEngine.mainMixerNode, format: format)
            try audioEngine.start()

            playerNode.scheduleBuffer(buffer, at: nil, options: [.loops])
            playerNode.play()

            backgroundTask = UIApplication.shared.beginBackgroundTask(withName: "QemuVMKeepAlive") { [weak self] in
                self?.stop()
            }
            isActive = true
        } catch {
            print("[KeepAlive] Başlatılamadı: \(error.localizedDescription)")
        }
    }

    func stop() {
        guard isActive else { return }
        playerNode.stop()
        audioEngine.stop()
        if backgroundTask != .invalid {
            UIApplication.shared.endBackgroundTask(backgroundTask)
            backgroundTask = .invalid
        }
        isActive = false
    }
}
