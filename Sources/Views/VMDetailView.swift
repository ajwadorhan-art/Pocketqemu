import SwiftUI

struct VMDetailView: View {
    @Binding var vm: VirtualMachine
    @EnvironmentObject private var store: VMStore
    @EnvironmentObject private var runner: QEMURunner
    @EnvironmentObject private var jitManager: JITManager
    @EnvironmentObject private var keepAlive: BackgroundKeepAlive

    @State private var showSettingsSheet = false
    @State private var showSerialMode = false
    @State private var showKeyboardBar = true
    @State private var serialInput = ""

    let onPickISO: () -> Void
    let onDetachISO: () -> Void
    let onClone: () -> Void
    let onDelete: () -> Void

    private var isThisVMRunning: Bool {
        runner.isRunning && runner.activeVMID == vm.id
    }

    private var isAnotherVMRunning: Bool {
        runner.isRunning && runner.activeVMID != vm.id
    }

    var body: some View {
        Group {
            if isThisVMRunning {
                runningVMWorkspace
            } else {
                utmDetailsOverview
            }
        }
        .navigationTitle(vm.name)
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            ToolbarItemGroup(placement: .primaryAction) {
                if !isThisVMRunning {
                    Button(role: .destructive, action: onDelete) {
                        Image(systemName: "trash")
                    }
                    Button(action: onClone) {
                        Image(systemName: "doc.on.doc")
                    }
                    Button {
                        showSettingsSheet = true
                    } label: {
                        Image(systemName: "slider.horizontal.3")
                    }
                    Button(action: startVM) {
                        Image(systemName: "play.fill")
                    }
                    .disabled(isAnotherVMRunning)
                }
            }
        }
        .sheet(isPresented: $showSettingsSheet) {
            VMSettingsView(
                vm: $vm,
                onPickISO: onPickISO,
                onDetachISO: onDetachISO
            )
        }
    }

    // MARK: - 1:1 UTM VMDetailsView (Stopped State)
    private var utmDetailsOverview: some View {
        List {
            if let err = runner.lastErrorMessage {
                Section {
                    HStack(alignment: .top, spacing: 10) {
                        Image(systemName: "exclamationmark.triangle.fill")
                            .foregroundStyle(.orange)
                        VStack(alignment: .leading, spacing: 4) {
                            Text("Başlatma Uyarısı")
                                .font(.subheadline.weight(.semibold))
                            Text(err)
                                .font(.caption)
                                .foregroundStyle(.secondary)
                        }
                    }
                    .padding(.vertical, 4)
                }
            }

            // UTM Iconic 16:9 Screenshot Preview Card with Centered Circular Play Button
            Section {
                VStack(spacing: 14) {
                    ZStack {
                        RoundedRectangle(cornerRadius: 14)
                            .fill(
                                LinearGradient(
                                    colors: [
                                        Color(hex: vm.accentHex).opacity(0.28),
                                        Color(red: 0.08, green: 0.09, blue: 0.12)
                                    ],
                                    startPoint: .topLeading,
                                    endPoint: .bottomTrailing
                                )
                            )
                            .overlay(
                                RoundedRectangle(cornerRadius: 14)
                                    .stroke(Color.white.opacity(0.1), lineWidth: 1)
                            )
                            .frame(maxWidth: 460)
                            .aspectRatio(16 / 9, contentMode: .fit)

                        VStack(spacing: 10) {
                            Button(action: startVM) {
                                Image(systemName: "play.circle.fill")
                                    .resizable()
                                    .frame(width: 62, height: 62)
                                    .foregroundStyle(.white.opacity(0.92), Color.accentColor)
                                    .shadow(color: .black.opacity(0.45), radius: 10, y: 4)
                            }
                            .buttonStyle(.plain)
                            .disabled(isAnotherVMRunning)

                            Text(vm.osLabel)
                                .font(.caption.weight(.medium))
                                .foregroundStyle(.white.opacity(0.85))
                        }
                    }
                    .frame(maxWidth: .infinity)
                }
                .listRowBackground(Color.clear)
                .listRowInsets(EdgeInsets(top: 8, leading: 16, bottom: 8, trailing: 16))
            }

            Section("Sistem") {
                detailRow(label: "Mimari", value: vm.arch.rawValue)
                detailRow(label: "Makine", value: vm.machine)
                detailRow(label: "Bellek", value: "\(vm.ramMB) MB")
                detailRow(label: "Çekirdekler", value: "\(vm.cpuCores)")
                detailRow(label: "Ekran", value: "\(vm.gpuDevice) · \(vm.resolution)")
                detailRow(
                    label: "Motor",
                    value: jitManager.isJITEnabled
                        ? "TCG JIT (\(vm.arch.frameworkName))"
                        : (QEMUEngineBridge.shared.tciFrameworkAvailable(for: vm.arch) ? "TCI Güvenli Mod" : "JIT Gerekli")
                )
            }

            Section("Sürücüler") {
                HStack {
                    Label("CD/DVD (ISO)", systemImage: "opticaldisc")
                    Spacer()
                    if let isoName = vm.attachedISOName {
                        Text(isoName)
                            .font(.caption)
                            .foregroundStyle(.secondary)
                            .lineLimit(1)
                    } else {
                        Text("Boş")
                            .font(.caption)
                            .foregroundStyle(.tertiary)
                    }
                    Menu {
                        Button("Gözat...", action: onPickISO)
                        if vm.attachedISOPath != nil {
                            Button("Temizle", role: .destructive, action: onDetachISO)
                        }
                    } label: {
                        Image(systemName: "ellipsis.circle")
                            .font(.title3)
                    }
                }

                HStack {
                    Label("Sabit Disk", systemImage: "internaldrive")
                    Spacer()
                    Text("\(vm.diskGB) GB · qcow2")
                        .font(.caption.monospaced())
                        .foregroundStyle(.secondary)
                }
            }

            if !vm.notes.isEmpty {
                Section("Notlar") {
                    Text(vm.notes)
                        .font(.footnote)
                        .foregroundStyle(.secondary)
                }
            }
        }
        .listStyle(.insetGrouped)
    }

    // MARK: - 1:1 UTM Active Running Canvas
    private var runningVMWorkspace: some View {
        ZStack(alignment: .top) {
            Color.black.ignoresSafeArea()

            VStack(spacing: 0) {
                if showSerialMode {
                    serialConsoleView
                } else {
                    graphicalCanvasView
                }

                if showKeyboardBar {
                    utmKeyboardShortcutStrip
                }
            }

            // UTM Signature Floating Top Capsule Controls
            HStack(spacing: 14) {
                Button {
                    runner.pauseToggle()
                } label: {
                    Image(systemName: runner.isPaused ? "play.fill" : "pause.fill")
                }
                .help(runner.isPaused ? "Devam Et" : "Duraklat")

                Button {
                    runner.reboot()
                } label: {
                    Image(systemName: "arrow.clockwise")
                }
                .help("Yeniden Başlat")

                Button {
                    runner.stop()
                } label: {
                    Image(systemName: "power")
                        .foregroundStyle(.red)
                }
                .help("Kapat")

                Divider().frame(height: 16)

                Button(action: onPickISO) {
                    Image(systemName: "opticaldisc")
                }
                .help("ISO Değiştir")

                Button {
                    showSerialMode.toggle()
                } label: {
                    Image(systemName: showSerialMode ? "display" : "terminal")
                }
                .help(showSerialMode ? "Grafik Ekran" : "Seri Konsol")

                Button {
                    showKeyboardBar.toggle()
                } label: {
                    Image(systemName: showKeyboardBar ? "keyboard.chevron.compact.down" : "keyboard")
                }
                .help("Klavye Çubuğu")
            }
            .font(.system(size: 16, weight: .medium))
            .foregroundStyle(.white)
            .padding(.horizontal, 18)
            .padding(.vertical, 10)
            .background(.ultraThinMaterial, in: Capsule())
            .overlay(Capsule().stroke(Color.white.opacity(0.15), lineWidth: 1))
            .padding(.top, 10)
            .shadow(color: .black.opacity(0.45), radius: 12, y: 4)
        }
    }

    private var graphicalCanvasView: some View {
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
                        ProgressView().tint(.white)
                        Text("QEMU ekranı başlatılıyor...")
                            .font(.headline)
                            .foregroundStyle(.white)
                        Text("\(vm.machine) · \(vm.gpuDevice)")
                            .font(.caption.monospaced())
                            .foregroundStyle(.secondary)
                        Button("Seri Konsolu Göster") {
                            showSerialMode = true
                        }
                        .buttonStyle(.borderedProminent)
                    }
                }
            }
        }
    }

    private var serialConsoleView: some View {
        ScrollViewReader { proxy in
            ScrollView {
                Text(runner.consoleLog.isEmpty ? "Seri konsol bağlantısı bekleniyor..." : runner.consoleLog)
                    .font(.system(size: 12.5, design: .monospaced))
                    .foregroundStyle(Color(red: 0.88, green: 0.91, blue: 0.96))
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .padding(.top, 56)
                    .padding(.horizontal, 14)
                    .padding(.bottom, 14)
                    .textSelection(.enabled)
                    .id("consoleBottom")
            }
            .onChange(of: runner.consoleLog) { _ in
                proxy.scrollTo("consoleBottom", anchor: .bottom)
            }
        }
        .background(Color.black)
    }

    private var utmKeyboardShortcutStrip: some View {
        VStack(spacing: 8) {
            HStack(spacing: 8) {
                TextField("Komut veya tuş gönder...", text: $serialInput)
                    .textFieldStyle(.roundedBorder)
                    .font(.system(.callout, design: .monospaced))
                    .autocapitalization(.none)
                    .disableAutocorrection(true)
                    .onSubmit {
                        sendCurrentInput()
                    }
                Button("Gönder", action: sendCurrentInput)
                    .buttonStyle(.borderedProminent)
            }

            ScrollView(.horizontal, showsIndicators: false) {
                HStack(spacing: 6) {
                    keyBtn("Esc") {
                        runner.sendSerialControlByte(0x1B)
                        runner.sendKey(qcode: "esc")
                    }
                    keyBtn("Tab") {
                        runner.sendSerialText("\t")
                        runner.sendKey(qcode: "tab")
                    }
                    keyBtn("Enter") {
                        runner.sendSerialText("\n")
                        runner.sendKey(qcode: "ret")
                    }
                    keyBtn("Ctrl+C") {
                        runner.sendSerialControlByte(0x03)
                        runner.sendCtrlCombo(qcode: "c")
                    }
                    keyBtn("Ctrl+O") {
                        runner.sendSerialControlByte(0x0F)
                        runner.sendCtrlCombo(qcode: "o")
                    }
                    keyBtn("Ctrl+X") {
                        runner.sendSerialControlByte(0x18)
                        runner.sendCtrlCombo(qcode: "x")
                    }
                    keyBtn("↑") {
                        runner.sendSerialText("\u{1B}[A")
                        runner.sendKey(qcode: "up")
                    }
                    keyBtn("↓") {
                        runner.sendSerialText("\u{1B}[B")
                        runner.sendKey(qcode: "down")
                    }
                }
            }
        }
        .padding(10)
        .background(Color(red: 0.11, green: 0.12, blue: 0.14))
    }

    private func keyBtn(_ label: String, action: @escaping () -> Void) -> some View {
        Button(label, action: action)
            .font(.caption.monospaced())
            .buttonStyle(.bordered)
    }

    private func detailRow(label: String, value: String) -> some View {
        HStack {
            Text(label)
            Spacer()
            Text(value)
                .foregroundStyle(.secondary)
                .font(.subheadline)
        }
    }

    private func startVM() {
        if vm.enableBackgroundAudio {
            keepAlive.start()
        }
        runner.launch(vm: vm, jitAvailable: jitManager.isJITEnabled)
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
