import Capacitor
import CoreLocation
import UIKit

/// Finds the city this iPhone is in, for the distance between two people (src/lib/native/city.ts).
///
/// The position is approximate, read once per call while the app is open, and never leaves this file
/// except to Apple's geocoder, which names the city. The site only gets the city's name, centre and
/// time zone. If the centre can't be found, nothing is returned rather than the position.
@objc(CityFinderPlugin)
final class CityFinderPlugin: CAPPlugin, CAPBridgedPlugin, CLLocationManagerDelegate {
    let identifier = "CityFinderPlugin"
    let jsName = "CityFinder"
    let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "status", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "find", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "openSettings", returnType: CAPPluginReturnPromise),
    ]

    /// A centre further than this from the iPhone is another place with the same name.
    private static let farthest: CLLocationDistance = 100_000

    private var manager: CLLocationManager?
    private let geocoder = CLGeocoder()
    private var call: CAPPluginCall?

    @objc func status(_ call: CAPPluginCall) {
        DispatchQueue.main.async { call.resolve(["permission": Self.name(self.ready().authorizationStatus)]) }
    }

    /// Asks for permission the first time. `locale` is the language to name the city in.
    @objc func find(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            guard self.call == nil else { return call.reject("busy", "busy") }
            self.call = call
            let manager = self.ready()
            if manager.authorizationStatus == .notDetermined { manager.requestWhenInUseAuthorization() } else { self.proceed(manager) }
        }
    }

    @objc func openSettings(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            if let url = URL(string: UIApplication.openSettingsURLString) { UIApplication.shared.open(url) }
            call.resolve()
        }
    }

    // MARK: - Finding (all on the main thread, where the manager was made)

    private func ready() -> CLLocationManager {
        if let manager { return manager }
        let manager = CLLocationManager()
        manager.desiredAccuracy = kCLLocationAccuracyReduced
        manager.delegate = self
        self.manager = manager
        return manager
    }

    private func proceed(_ manager: CLLocationManager) {
        switch Self.name(manager.authorizationStatus) {
        case "granted": manager.requestLocation()
        case "denied": fail("denied")
        default: break // Still being asked.
        }
    }

    func locationManagerDidChangeAuthorization(_ manager: CLLocationManager) {
        if call != nil { proceed(manager) }
    }

    func locationManager(_ manager: CLLocationManager, didFailWithError error: Error) { fail("unknown") }

    func locationManager(_ manager: CLLocationManager, didUpdateLocations locations: [CLLocation]) {
        guard let here = locations.last, let call, !geocoder.isGeocoding else { return }
        let locale = Locale(identifier: call.getString("locale") ?? "en")
        geocoder.reverseGeocodeLocation(here, preferredLocale: locale) { [weak self] places, _ in
            guard let self else { return }
            guard let place = places?.first, let zone = place.timeZone,
                  let city = place.locality ?? place.subAdministrativeArea ?? place.administrativeArea
            else { return self.fail("unknown") }
            let country = place.country
            let query = [city, place.administrativeArea, country].compactMap { $0 }.joined(separator: ", ")
            self.geocoder.geocodeAddressString(query, in: nil, preferredLocale: locale) { [weak self] found, _ in
                guard let self else { return }
                guard let centre = found?.compactMap(\.location).first(where: { $0.distance(from: here) < Self.farthest })
                else { return self.fail("unknown") }
                self.call?.resolve([
                    "name": city,
                    "country": country ?? "",
                    "latitude": centre.coordinate.latitude,
                    "longitude": centre.coordinate.longitude,
                    "timezone": zone.identifier,
                ])
                self.call = nil
            }
        }
    }

    private func fail(_ code: String) {
        call?.reject(code, code)
        call = nil
    }

    private static func name(_ status: CLAuthorizationStatus) -> String {
        switch status {
        case .authorizedAlways, .authorizedWhenInUse: return "granted"
        case .notDetermined: return "prompt"
        default: return "denied"
        }
    }
}
