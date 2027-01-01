import SwiftUI

struct VMDetailView: View {
    @Binding var vm: VirtualMachine
    @EnvironmentObject private var store: VMStore
    @EnvironmentObject private var runner: QEMURunner
    @EnvironmentObject private var jitManager: JITManager
    @EnvironmentObject private var keepAlive: BackgroundKeepAlive

    enum WorkspaceTab: String, CaseIterable, Identifiable {
        case display = "Ekran"
        case console = "Konsol"
        case settings = "Ayarlar"
        var id: String { rawValue }
    }

    @State private var activeTab: WorkspaceTab = .display
    @State private var serialInput: String = ""
    let onPickISO: () -> Void
    let onDetachISO: () -> Void

    private var isThisVMRunning: Bool {
        runner.isRunning && runner.activeVMID == vm.id
    }

    private var isAnotherVMRunning: Bool {
        runner.isRunning && runner.activeVMID != vm.id
    }

    var body: some View {
        VStack(spacing: 0) {
            toolbarStrip
            Divider().background(Color.white.opacity(0.08))

            Group {
                switch activeTab {
                case .display:
                    displayViewport
                case .console:
                    serialConsoleViewport
                case .settings:
                    VMSettingsView(
                        vm: $vm,
                        onPickISO: onPickISO,
                        onDetachISO: onDetachISO
                    )
                }
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity)
        }
        .background(Color(red: 0.04, green: 0.047, blue: 0.063))
        .onChange(of: activeTab) { nextTab in
            vm.displayMode = (nextTab == .console) ? .console : .graphical
        }
    }

    private var toolbarStrip: some View {
        ScrollView(.horizontal, showsIndicators: false) {
            HStack(spacing: 10) {
                if isThisVMRunning {
                    Button {
                        runner.pauseToggle()
                    } label: {
                        Label(runner.isPaused ? "Devam Et" : "Duraklat", systemImage: runner.isPaused ? "play.fill" : "pause.fill")
                    }
                    .buttonStyle(.bordered)

                    Button {
                        runner.reboot()
                    } label: {
                        Label("Yeniden Başlat", systemImage: "arrow.clockwise")
                    }
                    .buttonStyle(.bordered)

                    Button(role: .destructive) {
                        runner.stop()
                    } label: {
                        Label("Kapat", systemImage: "stop.fill")
                    }
                    .buttonStyle(.bordered)
                } else {
                    Button {
                        if vm.enableBackgroundAudio {
                            keepAlive.start()
                        }
                        runner.launch(vm: vm, jitAvailable: jitManager.isJITEnabled)
                    } label: {
                        Label("Başlat", systemImage: "play.fill")
                    }
                    .buttonStyle(.borderedProminent)
                    .disabled(isAnotherVMRunning)
                }

                Button(action: onPickISO) {
                    Label(vm.attachedISOName == nil ? "ISO Seç" : "ISO Değiştir", systemImage: "opticaldisc")
                }
                .buttonStyle(.bordered)

                Picker("Görünüm", selection: $activeTab) {
                    ForEach(WorkspaceTab.allCases) { tab in
                        Text(tab.rawValue).tag(tab)
                    }
                }
                .pickerStyle(.segmented)
                .frame(width: 240)

                Button {
                    if keepAlive.isActive {
                        keepAlive.stop()
                    } else {
                        keepAlive.start()
                    }
                } label: {
                    Label(
                        keepAlive.isActive ? "Arka Plan Açık" : "Arka Plan",
                        systemImage: keepAlive.isActive ? "speaker.wave.2.fill" : "speaker.slash"
                    )
                }
                .buttonStyle(.bordered)
                .tint(keepAlive.isActive ? .green : .secondary)
            }
            .padding(.horizontal, 16)
            .padding(.vertical, 10)
        }
        .background(Color(red: 0.075, green: 0.086, blue: 0.11))
    }

    @ViewBuilder
    private var displayViewport: some View {
        if !isThisVMRunning {
            stoppedHeroCard
        } else {
            VStack(spacing: 0) {
                GeometryReader { geo in
                    ZStack {
                        Color.black

                        if let image = runner.framebufferImage {
                            Image(uiImage: image)
                                .resizable()
                                .aspectRatio(contentMode: .fit)
                                .frame(maxWidth: geo.size.width, maxHeight: geo.size.height)
                                .contentShape(Rectangle())
                                .gesture(
                                    DragGesture(minimumDistance: 0)
                                        .onEnded { value in
                                            let nx = value.location.x / max(geo.size.width, 1)
                                            let ny = value.location.y / max(geo.size.height, 1)
                                            runner.sendMouseTap(normalizedX: nx, normalizedY: ny)
                                        }
                                )
                        } else {
                            VStack(spacing: 12) {
                                ProgressView()
                                    .tint(.white)
                                Text("QEMU ekran tamponu başlatılıyor...")
                                    .font(.headline)
                                    .foregroundStyle(.white)
                                Text(runner.serialConnected ? "Seri konsol bağlı — aşağıdaki Konsol sekmesinden canlı önyükleme çıktısını izleyebilirsiniz." : "Firmware (\(vm.arch.rawValue)) ve görüntü aygıtı (\(vm.gpuDevice)) yükleniyor...")
                                    .font(.caption)
                                    .foregroundStyle(.secondary)
                                    .multilineTextAlignment(.center)
                                    .padding(.horizontal, 28)

                                Button("Seri Konsolu Aç") {
                                    activeTab = .console
                                }
                                .buttonStyle(.borderedProminent)
                            }
                        }
                    }
                }

                inputShortcutBar
            }
        }
    }

    private var stoppedHeroCard: some View {
        ScrollView {
            VStack(spacing: 18) {
                ZStack {
                    RoundedRectangle(cornerRadius: 20)
                        .fill(Color(hex: vm.accentHex))
                        .frame(width: 72, height: 72)
                    Text(String(vm.name.prefix(1)).uppercased())
                        .font(.system(size: 32, weight: .bold))
                        .foregroundStyle(.white)
                }

                VStack(spacing: 6) {
                    Text(vm.name)
                        .font(.title.bold())
                        .foregroundStyle(.white)
                    Text(vm.osLabel)
                        .font(.subheadline)
                        .foregroundStyle(.secondary)
                        .multilineTextAlignment(.center)
                }

                HStack(spacing: 10) {
                    specBadge(title: "Mimari", value: vm.arch.rawValue)
                    specBadge(title: "CPU", value: "\(vm.cpuCores) vCPU")
                    specBadge(title: "RAM", value: "\(vm.ramMB / 1024) GB")
                    specBadge(title: "GPU", value: vm.gpuDevice)
                }

                VStack(alignment: .leading, spacing: 8) {
                    HStack {
                        Image(systemName: QEMUEngineBridge.shared.frameworkAvailable(for: vm.arch) ? "checkmark.seal.fill" : "exclamationmark.triangle.fill")
                            .foregroundStyle(QEMUEngineBridge.shared.frameworkAvailable(for: vm.arch) ? .green : .orange)
                        Text(
                            QEMUEngineBridge.shared.frameworkAvailable(for: vm.arch)
                                ? "QEMU Motoru: \(vm.arch.frameworkName).framework hazır"
                                : "QEMU Motoru: \(vm.arch.frameworkName).framework eksik"
                        )
                        .font(.caption.weight(.medium))
                    }

                    if let isoName = vm.attachedISOName {
                        HStack {
                            Image(systemName: "opticaldisc")
                                .foregroundStyle(.blue)
                            Text("Takılı Kalıp: \(isoName)")
                                .font(.caption)
                                .foregroundStyle(.secondary)
                        }
                    } else {
                        HStack {
                            Image(systemName: "opticaldisc")
                                .foregroundStyle(.secondary)
                            Text("Henüz ISO / DMG / IMG kalıbı bağlı değil.")
                                .font(.caption)
                                .foregroundStyle(.secondary)
                        }
                    }

                    HStack {
                        Image(systemName: jitManager.isJITEnabled ? "bolt.fill" : "tortoise.fill")
                            .foregroundStyle(jitManager.isJITEnabled ? .green : .yellow)
                        Text(jitManager.statusDescription)
                            .font(.caption)
                            .foregroundStyle(.secondary)
                    }
                }
                .padding(14)
                .frame(maxWidth: 520, alignment: .leading)
                .background(Color(red: 0.085, green: 0.098, blue: 0.125))
                .cornerRadius(12)

                HStack(spacing: 12) {
                    Button {
                        if vm.enableBackgroundAudio {
                            keepAlive.start()
                        }
                        runner.launch(vm: vm, jitAvailable: jitManager.isJITEnabled)
                    } label: {
                        Label("Sanal Makineyi Başlat", systemImage: "play.fill")
                            .padding(.horizontal, 6)
                            .padding(.vertical, 4)
                    }
                    .buttonStyle(.borderedProminent)
                    .disabled(isAnotherVMRunning)

                    Button(action: onPickISO) {
                        Label("ISO / Kalıp Seç", systemImage: "opticaldisc")
                            .padding(.horizontal, 6)
                            .padding(.vertical, 4)
                    }
                    .buttonStyle(.bordered)

                    Button {
                        activeTab = .settings
                    } label: {
                        Label("Ayarlar", systemImage: "slider.horizontal.3")
                            .padding(.horizontal, 6)
                            .padding(.vertical, 4)
                    }
                    .buttonStyle(.bordered)
                }

                if !vm.notes.isEmpty {
                    Text(vm.notes)
                        .font(.caption)
                        .foregroundStyle(.secondary)
                        .multilineTextAlignment(.center)
                        .frame(maxWidth: 520)
                }
            }
            .padding(24)
            .frame(maxWidth: .infinity)
        }
    }

    private func specBadge(title: String, value: String) -> some View {
        VStack(spacing: 2) {
            Text(title)
                .font(.caption2)
                .foregroundStyle(.secondary)
            Text(value)
                .font(.caption.monospaced().weight(.semibold))
                .foregroundStyle(.white)
        }
        .padding(.horizontal, 10)
        .padding(.vertical, 6)
        .background(Color.white.opacity(0.06))
        .cornerRadius(8)
    }

    private var serialConsoleViewport: some View {
        VStack(spacing: 0) {
            ScrollViewReader { proxy in
                ScrollView {
                    Text(runner.consoleLog.isEmpty ? "Seri konsol çıktısı bekleniyor. Başlat'a bastığınızda UEFI, Linux ve TTY çıktısı burada görünür." : runner.consoleLog)
                        .font(.system(size: 12.5, design: .monospaced))
                        .foregroundStyle(Color(red: 0.86, green: 0.90, blue: 0.96))
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .padding(14)
                        .textSelection(.enabled)
                        .id("consoleBottom")
                }
                .onChange(of: runner.consoleLog) { _ in
                    proxy.scrollTo("consoleBottom", anchor: .bottom)
                }
            }
            .background(Color.black)

            inputShortcutBar
        }
    }

    private var inputShortcutBar: some View {
        VStack(spacing: 8) {
            if isThisVMRunning {
                HStack(spacing: 8) {
                    TextField("Komut veya metin gönder (Enter)...", text: $serialInput)
                        .textFieldStyle(.roundedBorder)
                        .font(.system(.callout, design: .monospaced))
                        .autocapitalization(.none)
                        .disableAutocorrection(true)
                        .onSubmit {
                            sendCurrentInput()
                        }

                    Button("Gönder") {
                        sendCurrentInput()
                    }
                    .buttonStyle(.borderedProminent)
                }

                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: 6) {
                        shortcutButton("Enter") {
                            runner.sendSerialText("\n")
                            runner.sendKey(qcode: "ret")
                        }
                        shortcutButton("Tab") {
                            runner.sendSerialText("\t")
                            runner.sendKey(qcode: "tab")
                        }
                        shortcutButton("Esc") {
                            runner.sendSerialControlByte(0x1B)
                            runner.sendKey(qcode: "esc")
                        }
                        shortcutButton("Ctrl+C") {
                            runner.sendSerialControlByte(0x03)
                            runner.sendCtrlCombo(qcode: "c")
                        }
                        shortcutButton("Ctrl+O") {
                            runner.sendSerialControlByte(0x0F)
                            runner.sendCtrlCombo(qcode: "o")
                        }
                        shortcutButton("Ctrl+X") {
                            runner.sendSerialControlByte(0x18)
                            runner.sendCtrlCombo(qcode: "x")
                        }
                        shortcutButton("Yukarı") {
                            runner.sendSerialText("\u{1B}[A")
                            runner.sendKey(qcode: "up")
                        }
                        shortcutButton("Aşağı") {
                            runner.sendSerialText("\u{1B}[B")
                            runner.sendKey(qcode: "down")
                        }
                    }
                }
            }
        }
        .padding(10)
        .background(Color(red: 0.075, green: 0.086, blue: 0.11))
    }

    private func shortcutButton(_ title: String, action: @escaping () -> Void) -> some View {
        Button(title, action: action)
            .font(.caption.monospaced())
            .buttonStyle(.bordered)
    }

    private func sendCurrentInput() {
        let cmd = serialInput
        serialInput = ""
        runner.sendSerialText(cmd + "\n")
    }
}

extension Color {
    init(hex: String) {
        let clean = hex.trimmingCharacters(in: CharacterSet.alphanumerics.inverted)
        var int: UInt64 = 0
        Scanner(string: clean).scanHexInt64(&int)
        let r = Double((int >> 16) & 0xFF) / 255.0
        let g = Double((int >> 8) & 0xFF) / 255.0
        let b = Double(int & 0xFF) / 255.0
        self.init(red: r, green: g, blue: b)
    }
}
