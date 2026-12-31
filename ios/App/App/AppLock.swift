import Capacitor
import LocalAuthentication
import SwiftUI
import UIKit

/// The Face ID lock: off until someone turns it on in Settings, and kept on this iPhone only.
///
/// It hides the app; it is not a sign-in. The session and the database's own rules are untouched.
/// The cover is a window of its own, so it also hides sheets, the photo picker and the camera.
/// - Locked when the app starts, and on returning after `grace` away.
/// - Covered, not locked, whenever the app isn't in front, so the app switcher shows nothing.
@MainActor
final class AppLock: ObservableObject {
    static let shared = AppLock()

    private static let key = "appLock"
    private static let grace: Duration = .seconds(60)

    @Published private(set) var locked = false
    /// Face ID was cancelled or failed: the button is what asks again, never a loop.
    @Published private(set) var refused = false

    private var asking = false
    private var leftAt: ContinuousClock.Instant?
    private var cover: UIWindow?
    private weak var scene: UIWindowScene?
    private weak var covered: UIWindow?

    var isOn: Bool { UserDefaults.standard.bool(forKey: Self.key) }

    /// Before the first scene connects, so that nothing is ever on screen first.
    func start() {
        locked = isOn
        let center = NotificationCenter.default
        center.addObserver(self, selector: #selector(connected), name: UIScene.willConnectNotification, object: nil)
        center.addObserver(self, selector: #selector(resigned), name: UIScene.willDeactivateNotification, object: nil)
        center.addObserver(self, selector: #selector(left), name: UIScene.didEnterBackgroundNotification, object: nil)
        center.addObserver(self, selector: #selector(returning), name: UIScene.willEnterForegroundNotification, object: nil)
        center.addObserver(self, selector: #selector(active), name: UIScene.didActivateNotification, object: nil)
    }

    @objc private func connected(_ note: Notification) {
        guard let scene = note.object as? UIWindowScene else { return }
        self.scene = scene
        if locked { show() }
    }

    @objc private func resigned() {
        // Face ID's own prompt also puts the app behind: nothing to hide then.
        if isOn && !asking { show() }
    }

    @objc private func left() {
        guard isOn else { return }
        leftAt = .now
        refused = false
        show()
    }

    @objc private func returning() {
        if isOn, let leftAt, ContinuousClock.now - leftAt >= Self.grace { locked = true }
        leftAt = nil
        if locked { show() }
    }

    @objc private func active() {
        if !locked { hide() } else if !refused { unlock() }
    }

    func unlock() {
        guard locked, !asking else { return }
        Task {
            if await confirm() {
                locked = false
                refused = false
                hide()
            } else if scene?.activationState != .background {
                refused = true
            }
        }
    }

    /// Turning it on or off asks for Face ID first. False if that didn't succeed.
    func set(_ on: Bool) async -> Bool {
        if on == isOn { return true }
        guard Self.method != nil, await confirm() else { return false }
        UserDefaults.standard.set(on, forKey: Self.key)
        return true
    }

    /// How this iPhone knows its owner; nil without a passcode, when there is nothing to lock with.
    static var method: String? {
        let context = LAContext()
        guard context.canEvaluatePolicy(.deviceOwnerAuthentication, error: nil) else { return nil }
        guard context.canEvaluatePolicy(.deviceOwnerAuthenticationWithBiometrics, error: nil) else { return "passcode" }
        switch context.biometryType {
        case .faceID: return "face"
        case .touchID: return "touch"
        default: return "passcode"
        }
    }

    /// Face ID or Touch ID, then the iPhone's passcode.
    private func confirm() async -> Bool {
        guard !asking else { return false }
        asking = true
        defer { asking = false }
        do {
            return try await LAContext().evaluatePolicy(.deviceOwnerAuthentication, localizedReason: Words.reason)
        } catch let error as LAError where error.code == .passcodeNotSet {
            // The passcode was removed, which takes knowing it. Staying locked would shut its owner out for good.
            return true
        } catch {
            return false
        }
    }

    private func show() {
        if locked { scene?.windows.filter { $0 !== cover }.forEach { $0.endEditing(true) } }
        if cover == nil, let scene {
            let window = UIWindow(windowScene: scene)
            window.windowLevel = .alert + 1
            window.rootViewController = UIHostingController(rootView: LockCover(lock: self))
            window.accessibilityViewIsModal = true
            covered = scene.windows.first { $0.isKeyWindow }
            cover = window
        }
        if locked { cover?.makeKeyAndVisible() } else { cover?.isHidden = false }
    }

    private func hide() {
        guard let cover else { return }
        let wasKey = cover.isKeyWindow
        cover.isHidden = true
        self.cover = nil
        if wasKey { (covered ?? scene?.windows.first)?.makeKey() }
    }
}

/// The launch screen's page, with a way in once Face ID has been refused.
private struct LockCover: View {
    @ObservedObject var lock: AppLock

    var body: some View {
        ZStack {
            Color("Paper")
            Image("Splash").accessibilityLabel("Toujours")
            if lock.locked && lock.refused {
                VStack {
                    Spacer()
                    Button(action: lock.unlock) {
                        Text(Words.unlock)
                            .font(.body.weight(.medium))
                            .foregroundColor(.primary)
                            .padding(.horizontal, 28)
                            .frame(minHeight: 48)
                            .overlay(RoundedRectangle(cornerRadius: 2).stroke(Color.primary.opacity(0.35)))
                            .contentShape(Rectangle())
                    }
                    .padding(.bottom, 72)
                }
            }
        }
        .ignoresSafeArea()
    }
}

/// In the iPhone's language, like the permission questions: the page isn't there to ask yet.
private enum Words {
    private static let french = Bundle.main.preferredLocalizations.first == "fr"
    static let unlock = french ? "Déverrouiller" : "Unlock"
    static let reason = french ? "Pour ouvrir Toujours." : "To open Toujours."
}

/// What Settings calls (src/lib/native/app-lock.ts).
@objc(AppLockPlugin)
final class AppLockPlugin: CAPPlugin, CAPBridgedPlugin {
    let identifier = "AppLockPlugin"
    let jsName = "AppLock"
    let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "status", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "set", returnType: CAPPluginReturnPromise),
    ]

    @objc func status(_ call: CAPPluginCall) {
        Task { @MainActor in call.resolve(["on": AppLock.shared.isOn, "method": AppLock.method ?? "none"]) }
    }

    @objc func set(_ call: CAPPluginCall) {
        guard let on = call.getBool("on") else { return call.reject("on is missing") }
        Task { @MainActor in
            let done = await AppLock.shared.set(on)
            call.resolve(["done": done, "on": AppLock.shared.isOn])
        }
    }
}
