import Capacitor
import UIKit
import UserNotifications

/// iOS hands over the tap that opened the app as it launches, before there is a page or a plugin to
/// receive it. This keeps it until Capacitor, which then takes over as the receiver, is ready.
final class LaunchTap: NSObject, UNUserNotificationCenterDelegate {
    static let shared = LaunchTap()
    private var response: UNNotificationResponse?

    func start() { UNUserNotificationCenter.current().delegate = self }

    func userNotificationCenter(_ center: UNUserNotificationCenter, didReceive response: UNNotificationResponse, withCompletionHandler done: @escaping () -> Void) {
        self.response = response
        done()
    }

    func pass(to router: NotificationRouter) {
        guard let response else { return }
        self.response = nil
        router.userNotificationCenter(.current(), didReceive: response) {}
    }
}

/// What the site can't know about notifications by itself (src/lib/native/push.ts).
@objc(PushInfoPlugin)
final class PushInfoPlugin: CAPPlugin, CAPBridgedPlugin {
    let identifier = "PushInfoPlugin"
    let jsName = "PushInfo"
    let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "environment", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "openSettings", returnType: CAPPluginReturnPromise),
    ]

    /// Apple has one server for apps installed by Xcode and one for the App Store and TestFlight.
    /// The profile inside an Xcode build says which; the store's builds carry none.
    @objc func environment(_ call: CAPPluginCall) {
        call.resolve(["environment": Self.isDevelopment ? "sandbox" : "production"])
    }

    @objc func openSettings(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            if let url = URL(string: UIApplication.openNotificationSettingsURLString) { UIApplication.shared.open(url) }
            call.resolve()
        }
    }

    private static let isDevelopment: Bool = {
        #if targetEnvironment(simulator)
        return true
        #else
        guard let url = Bundle.main.url(forResource: "embedded", withExtension: "mobileprovision"),
              let profile = try? Data(contentsOf: url),
              let start = profile.range(of: Data("<plist".utf8)), let end = profile.range(of: Data("</plist>".utf8)),
              let plist = try? PropertyListSerialization.propertyList(from: profile[start.lowerBound..<end.upperBound], format: nil) as? [String: Any],
              let entitlements = plist["Entitlements"] as? [String: Any]
        else { return false }
        return entitlements["aps-environment"] as? String == "development"
        #endif
    }()
}
