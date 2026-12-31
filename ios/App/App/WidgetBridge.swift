import Capacitor
import UIKit
import WidgetKit

/// Gives the Home Screen widgets their key, and takes it back (src/lib/native/widgets.ts).
@objc(WidgetBridgePlugin)
final class WidgetBridgePlugin: CAPPlugin, CAPBridgedPlugin {
    let identifier = "WidgetBridgePlugin"
    let jsName = "WidgetBridge"
    let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "status", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "connect", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "clear", returnType: CAPPluginReturnPromise),
    ]

    override func load() {
        // Whatever was just done in Toujours should show once it is closed.
        NotificationCenter.default.addObserver(self, selector: #selector(left), name: UIApplication.didEnterBackgroundNotification, object: nil)
    }

    @objc private func left() {
        WidgetStore.outdate()
        WidgetCenter.shared.reloadAllTimelines()
    }

    /// Whose key the widgets have; never the key itself.
    @objc func status(_ call: CAPPluginCall) {
        call.resolve(["user": WidgetStore.access?.user ?? NSNull()])
    }

    @objc func connect(_ call: CAPPluginCall) {
        guard let url = call.getString("url").flatMap(URL.init(string:)), url.scheme == "https",
              let publishableKey = call.getString("publishableKey"), let key = call.getString("key"), let user = call.getString("user")
        else { return call.reject("invalid", "invalid") }
        guard WidgetStore.save(WidgetAccess(url: url, publishableKey: publishableKey, key: key, user: user)) else { return call.reject("failed", "failed") }
        WidgetCenter.shared.reloadAllTimelines()
        call.resolve()
    }

    @objc func clear(_ call: CAPPluginCall) {
        if WidgetStore.access != nil || WidgetStore.lastAnswer != nil {
            WidgetStore.clear()
            WidgetCenter.shared.reloadAllTimelines()
        }
        call.resolve()
    }
}
