import SwiftUI

/// What the app left for us. Until it was opened once, this is what a wallet starts with.
struct Says: Decodable {
  struct Star: Decodable {
    var id: String
    var name: String?
  }
  var server = "https://api.stillmine.xyz"
  var money = "USD"
  var locale = "en-US"
  var right = false
  var stars = [Star(id: "BTC", name: "Bitcoin"), Star(id: "native", name: "Lumens"), Star(id: "ETH", name: "Ether")]
  var none = "No prices yet"
  var later = "They come when you’re back online."

  static let shared = UserDefaults(suiteName: "group.xyz.stillmine.app") ?? .standard
  static var now: Says {
    guard let said = shared.string(forKey: "says")?.data(using: .utf8) else { return Says() }
    return (try? JSONDecoder().decode(Says.self, from: said)) ?? Says()
  }

  /// What each watched coin is called in a list. Two with the same name also say the end of whose they are.
  var names: [(name: String, id: String)] {
    let called = stars.map { ($0.name ?? $0.id, $0.id) }
    return called.map { name, id in
      called.filter { $0.0 == name }.count > 1 ? ("\(name) (\(id.suffix(4)))", id) : (name, id)
    }
  }
  /// Also one whose star is gone by now: the widget they made stays what it was.
  func id(of name: String?) -> String? {
    guard let name else { return nil }
    var known = Says.shared.dictionary(forKey: "named") as? [String: String] ?? [:]
    if let id = names.first(where: { $0.name == name })?.id, known[name] != id {
      known[name] = id
      Says.shared.set(known, forKey: "named")
    }
    return known[name]
  }
}

/// Our server's answer to `/market/glance`.
struct Prices: Decodable {
  struct Thread: Decodable, Hashable {
    var d: String
    var pale: Double
  }
  struct Coin: Decodable, Identifiable {
    var id: String
    var name: String
    var code: String
    var tint: String
    var price: String
    var change: String?
    var up: Bool?
    var row: String?
    var line: String?
    var under: [Thread]?
    /// Not from there: put in here, once it's on the phone.
    var logo: UIImage?

    enum CodingKeys: CodingKey { case id, name, code, tint, price, change, up, row, line, under }
    var link: URL {
      let id = id.addingPercentEncoding(withAllowedCharacters: .alphanumerics) ?? id
      return URL(string: "stillmine://coin/\(id)") ?? URL(string: "stillmine://")!
    }
  }
  /// In milliseconds.
  var at: Double
  var coins: [Coin]
  var when: Date { Date(timeIntervalSince1970: at / 1000) }
}

extension Says {
  /// The newest prices, or the last ones we had. Nothing: we never had any.
  /// `rows`: so many of them. Where they watch fewer, our server adds the best known ones.
  func prices(_ ids: [String], rows: Int) async -> Prices? {
    guard var url = URLComponents(string: "\(server)/market/glance") else { return nil }
    url.queryItems = [("coins", ids.joined(separator: ",")), ("rows", "\(rows)"), ("money", money), ("locale", locale)]
      .map { URLQueryItem(name: $0, value: $1) }
    guard let asked = url.url else { return nil }
    let kept = "kept \(url.query ?? "")"
    var said = try? await read(asked)
    if let had = said, (try? JSONDecoder().decode(Prices.self, from: had)) != nil {
      // Asked for in many ways by now, so only the newest stay.
      let all = Says.shared.dictionaryRepresentation().keys.filter { $0.hasPrefix("kept ") }
      if all.count > 12 { for key in all { Says.shared.removeObject(forKey: key) } }
      Says.shared.set(had, forKey: kept)
    } else {
      said = Says.shared.data(forKey: kept)
    }
    guard let said, var prices = try? JSONDecoder().decode(Prices.self, from: said) else { return nil }
    for i in prices.coins.indices {
      let coin = prices.coins[i]
      prices.coins[i].logo = await logo(coin.id)
      // Their language's word for it, where the app has one.
      prices.coins[i].name = stars.first { $0.id == coin.id }?.name ?? coin.name
    }
    return prices
  }

  private func read(_ url: URL) async throws -> Data {
    let (body, answer) = try await URLSession.shared.data(for: URLRequest(url: url, timeoutInterval: 10))
    guard (answer as? HTTPURLResponse)?.statusCode == 200 else { throw URLError(.badServerResponse) }
    return body
  }

  /// Fetched once and kept: it never changes.
  private func logo(_ id: String) async -> UIImage? {
    let name = id.addingPercentEncoding(withAllowedCharacters: .alphanumerics) ?? id
    let files = FileManager.default
    let folder = (files.containerURL(forSecurityApplicationGroupIdentifier: "group.xyz.stillmine.app")
      ?? files.temporaryDirectory).appendingPathComponent("Library/Caches/logos")
    let file = folder.appendingPathComponent("\(name).png")
    if let had = UIImage(contentsOfFile: file.path) { return had }
    guard let url = URL(string: "\(server)/market/logo/\(name)"), let body = try? await read(url),
      let image = UIImage(data: body)
    else { return nil }
    try? files.createDirectory(at: folder, withIntermediateDirectories: true)
    try? body.write(to: file, options: .atomic)
    return image
  }
}
