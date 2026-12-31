import Foundation

extension News {
    /// For the widget gallery, before Toujours has any news.
    static var example: News {
        let french = Words(nil).french
        return News(
            locale: french ? "fr" : "en",
            partner: "Camille",
            mood: Mood(mood: "loved", at: .now),
            countdown: Countdown(title: french ? "Nos retrouvailles" : "Together again", startAt: .now.addingTimeInterval(24.5 * 86_400), endAt: nil, timezone: TimeZone.current.identifier, icon: "plane"),
            distance: Distance(km: 5_512, unit: "km", mine: "Montréal", theirs: "Lyon"),
            affirmation: Affirmation(text: french ? "Nous sommes l’un pour l’autre un refuge." : "We are each other’s safe place.", until: .distantFuture)
        )
    }
}
