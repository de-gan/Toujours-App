import Foundation

/// The widgets' own words, in the language the person chose in Toujours (not the iPhone's).
struct Words {
    let french: Bool
    init(_ news: News?) { french = news.map { $0.locale == "fr" } ?? (Locale.preferredLanguages.first?.hasPrefix("fr") ?? false) }

    var locale: Locale { Locale(identifier: french ? "fr_FR" : "en_GB") }
    private func say(_ en: String, _ fr: String) -> String { french ? fr : en }

    var signedOut: String { say("Open Toujours to sign in.", "Ouvrez Toujours pour vous connecter.") }
    var unknown: String { say("News will appear here soon.", "Les nouvelles arrivent bientôt ici.") }
    var partner: String { say("Your partner", "Votre partenaire") }
    func noMood(_ name: String) -> String { say("\(name) hasn’t shared a mood yet.", "\(name) n’a pas encore partagé son humeur.") }
    var noCountdown: String { say("Add a countdown in Toujours.", "Ajoutez un compte à rebours dans Toujours.") }
    var noDistance: String { say("Share both your cities to see the distance.", "Partagez vos deux villes pour voir la distance.") }
    var noAffirmation: String { say("Today’s words will appear here.", "Les mots du jour apparaîtront ici.") }
    var affirmation: String { say("Today’s words", "Les mots du jour") }
    var distance: String { say("Between you", "Entre vous") }
    func days(_ count: Int) -> String { french ? (count == 1 ? "jour" : "jours") : (count == 1 ? "day" : "days") }
    func hours(_ count: Int) -> String { french ? (count == 1 ? "heure" : "heures") : (count == 1 ? "hour" : "hours") }
    var today: String { say("Today", "Aujourd’hui") }
    var now: String { say("Now", "En ce moment") }

    private static let moods: [String: (String, String)] = [
        "happy": ("Happy", "Heureux·se"), "loved": ("Loved", "Aimé·e"), "excited": ("Excited", "Enthousiaste"),
        "calm": ("Calm", "Serein·e"), "tired": ("Tired", "Fatigué·e"), "stressed": ("Stressed", "Stressé·e"),
        "sad": ("Sad", "Triste"), "overwhelmed": ("Overwhelmed", "Débordé·e"), "lonely": ("Lonely", "Seul·e"),
        "frustrated": ("Frustrated", "Frustré·e"), "other": ("Something else", "Autre chose"),
    ]
    /// A mood newer than this app is "something else".
    func mood(_ id: String) -> (name: String, icon: String) {
        let known = Self.moods[id] == nil ? "other" : id
        let (en, fr) = Self.moods[known]!
        return (say(en, fr), "mood-\(known)")
    }

    /// "Today, 14:05", "Yesterday, 09:30", "28 December".
    func when(_ date: Date, now: Date) -> String {
        let calendar = Calendar.current
        let time = date.formatted(.dateTime.hour(.twoDigits(amPM: .omitted)).minute(.twoDigits).locale(locale))
        if calendar.isDate(date, inSameDayAs: now) { return "\(today), \(time)" }
        if let before = calendar.date(byAdding: .day, value: -1, to: now), calendar.isDate(date, inSameDayAs: before) {
            return "\(say("Yesterday", "Hier")), \(time)"
        }
        return date.formatted(.dateTime.day().month(.wide).locale(locale))
    }

    func day(_ date: Date, zone: String) -> String {
        var style = Date.FormatStyle.dateTime.day().month(.wide).year().locale(locale)
        style.timeZone = TimeZone(identifier: zone) ?? .current
        return date.formatted(style)
    }

    /// "Lyon, France" is "Lyon" here.
    func city(_ label: String) -> String { label.split(separator: ",").first.map(String.init) ?? label }

    func length(_ distance: News.Distance) -> (value: String, unit: String) {
        let miles = distance.unit == "mi"
        let value = miles ? Int((Double(distance.km) * 0.621371).rounded()) : distance.km
        // Newsreader has no narrow no-break space, which French puts between thousands.
        let digits = value.formatted(.number.locale(locale)).replacingOccurrences(of: "\u{202F}", with: "\u{A0}")
        return (digits, miles ? "miles" : "km")
    }
}
