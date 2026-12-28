import CryptoKit
import Foundation
import NearbyInteraction
import Network

/// Metres. Both phones feel it at about this distance, a little before they touch and iOS wants to swap contacts.
private let MEET: Float = 0.15
/// The other phone measures by itself, and never says exactly the same.
private let AGREES: Float = 0.4
/// They've finished, and the phones still lie side by side. This far apart, the next time they come together counts again.
private let APART: Float = 0.45
private let SERVICE = "_stillmine-tap._tcp"
/// In a full room there can be several.
private let MOST = 6
/// The longest thing one phone may say to the other.
private let LONGEST = 8_192

/// The iPhones around that have our app open. Whoever shows their code can be found. Everybody else goes looking, and can
/// be found too, so two phones that only have the app open know that they touch.
final class Near {
  private let gives: String?
  private let ink: Int
  /// Never the phone's own name: everybody around could read it. The first letter says whether it has something to give.
  private let name: String
  /// The one it touched, before anybody said who pays. They move apart to read, so it stays this one.
  private weak var beside: Other?
  /// This phone, to the others, for as long as the app runs. It's made up, and says nothing about whose it is.
  private static let me = UUID().uuidString
  /// Those it has finished with, until they've been apart, and the presses on the button that this answered. One more
  /// press counts at once. The same one doesn't count twice, or "Not now" would last as long as a breath.
  private static var done: [String: (mine: String?, theirs: String?)] = [:]
  /// The press on the button that this page is there for. It stays the same one while the app is away for a moment.
  private static var press: String?
  private let tell: ([String: Any]) -> Void
  private var listener: NWListener?
  private var browser: NWBrowser?
  private var others: [ObjectIdentifier: Other] = [:]
  private var known: Set<NWEndpoint> = []
  private var over = false

  init(gives: String?, ink: Int, asked: Bool, tell: @escaping ([String: Any]) -> Void) {
    self.gives = gives
    self.ink = ink
    Near.press = asked ? Near.press ?? UUID().uuidString : nil
    self.tell = tell
    name = (gives == nil ? "r" : "g") + UUID().uuidString
    listen()
    if gives == nil { look() }
  }

  /// `done`: they've finished or closed it, and it isn't only the app that's away for a moment.
  func stop(done: Bool) {
    over = true
    if done {
      for other in others.values where other === beside || (other.far ?? .infinity) < APART {
        finish(other)
        other.leave()
      }
      Near.press = nil
    }
    listener?.cancel()
    browser?.cancel()
    others.values.forEach { $0.stop() }
    others = [:]
  }

  private func finish(_ other: Other?) {
    if let other, let id = other.id { Near.done[id] = (Near.press, other.press) }
  }

  /// Whether it still lies there from the last time.
  private func rests(_ other: Other) -> Bool {
    guard let id = other.id, let was = Near.done[id] else { return false }
    let again = [(Near.press, was.mine), (other.press, was.theirs)].contains { $0 != nil && $0 != $1 }
    if again || (other.far ?? 0) > APART { Near.done[id] = nil }
    return Near.done[id] != nil
  }

  /// Only to the one it touched.
  func give(_ link: String) { beside?.give(link) }
  func wants() { beside?.want() }

  /// Straight from phone to phone too, when there's no Wi-Fi they share.
  private var ways: NWParameters {
    let ways = NWParameters.tcp
    ways.includePeerToPeer = true
    return ways
  }

  private func listen() {
    guard let listener = try? NWListener(using: ways) else { return tell(["is": "refused"]) }
    listener.service = .init(name: name, type: SERVICE)
    listener.newConnectionHandler = { [weak self] in self?.meet($0) }
    listener.stateUpdateHandler = { [weak self] state in
      switch state {
      case .waiting(let error), .failed(let error): self?.refused(error)
      default: break
      }
    }
    listener.start(queue: .main)
    self.listener = listener
  }

  private func look() {
    let browser = NWBrowser(for: .bonjour(type: SERVICE, domain: nil), using: ways)
    browser.browseResultsChangedHandler = { [weak self] found, _ in
      guard let self, !self.over else { return }
      self.known.formIntersection(found.map(\.endpoint))
      for one in found
      where !self.known.contains(one.endpoint) && self.others.count < MOST && self.calls(one.endpoint) {
        self.known.insert(one.endpoint)
        self.meet(NWConnection(to: one.endpoint, using: self.ways))
      }
    }
    browser.stateUpdateHandler = { [weak self] state in
      switch state {
      case .waiting(let error), .failed(let error): self?.refused(error)
      default: break
      }
    }
    browser.start(queue: .main)
    self.browser = browser
  }

  /// Of two that both look, only one calls. Somebody with something to give waits to be called.
  private func calls(_ there: NWEndpoint) -> Bool {
    guard case .service(let its, _, _, _) = there, its != name else { return false }
    return its.hasPrefix("g") || name < its
  }

  /// iOS asks once whether an app may see the phones around it.
  private func refused(_ error: NWError) {
    if case .dns(let code) = error, code == kDNSServiceErr_PolicyDenied { tell(["is": "refused"]) }
  }

  private func meet(_ connection: NWConnection) {
    guard !over, others.count < MOST else { return connection.cancel() }
    let other = Other(connection, me: .init(id: Near.me, ink: ink, gives: gives != nil, press: Near.press))
    let id = ObjectIdentifier(other)
    others[id] = other
    other.moved = { [weak self, weak other] in
      guard let self, let other else { return }
      self.say()
      guard self.gives == nil, self.nearest === other, let far = other.far, far <= MEET, !self.rests(other)
      else { return }
      // Only the nearest one, and only the phone that pays asks.
      if other.gives { return other.ask() }
      guard self.beside == nil else { return }
      self.beside = other
      self.tell(["is": "beside"])
    }
    other.asked = { [weak self, weak other] in
      guard let self, let gives = self.gives, let far = other?.far, far <= AGREES else { return }
      other?.give(gives)
    }
    other.got = { [weak self, weak other] link in
      self?.finish(other)
      self?.tell(["is": "got", "text": link])
    }
    other.given = { [weak self, weak other] in
      self?.finish(other)
      self?.tell(["is": "given"])
    }
    other.wanted = { [weak self, weak other] in
      guard let self, let other, let far = other.far ?? other.was, far <= AGREES || self.beside === other,
        !self.rests(other)
      else { return }
      self.beside = other
      self.tell(["is": "wanted"])
    }
    other.refused = { [weak self] in self?.tell(["is": "refused"]) }
    other.left = { [weak self, weak other] in
      self?.finish(other)
      self?.lose(other)
    }
    other.gone = { [weak self] in
      // Their app is away for a moment, or they are. Nobody said "Not now", so it counts again when they're back.
      guard let self, let other = self.others.removeValue(forKey: id) else { return }
      self.lose(other)
      self.known.remove(connection.endpoint)
      self.say()
    }
    other.start()
  }

  /// Nobody is beside it any more: they went, or said "Not now".
  private func lose(_ other: Other?) {
    guard let other, beside === other else { return }
    beside = nil
    tell(["is": "gone"])
  }

  private var nearest: Other? {
    others.values.filter { $0.far != nil && !rests($0) }.min { $0.far! < $1.far! }
  }

  private func say() {
    guard !over else { return }
    guard let nearest, let far = nearest.far else { return tell(["is": "alone"]) }
    tell(["is": "near", "far": far, "ink": nearest.ink ?? -1])
  }
}

/// One other phone: what it says, and how far away it really is.
private final class Other: NSObject, NISessionDelegate {
  private let connection: NWConnection
  private let session = NISession()
  private let key = Curve25519.KeyAgreement.PrivateKey()
  /// What it says about itself when they meet.
  struct Me {
    let id: String
    let ink: Int
    let gives: Bool
    let press: String?
  }
  private let me: Me
  private(set) var id: String?
  /// The press on the button there, if its page is open because of one.
  private(set) var press: String?
  private var shared: SymmetricKey?
  private var heard = Data()
  private var last = Date.distantPast
  private(set) var far: Float?
  /// The last it was known to be, once it's out of reach.
  private(set) var was: Float?
  /// It shows its code, so it's the one that's paid.
  private(set) var gives = false
  /// The colour of the wallet on it.
  private(set) var ink: Int?
  var moved: () -> Void = {}
  var asked: () -> Void = {}
  var got: (String) -> Void = { _ in }
  var given: () -> Void = {}
  var wanted: () -> Void = {}
  var refused: () -> Void = {}
  var gone: () -> Void = {}
  /// They closed it, so it doesn't come up here again either while the phones still lie together.
  var left: () -> Void = {}

  /// What goes across. The link is sealed for the other phone, so nobody else on the same Wi-Fi reads it.
  private struct Says: Codable {
    var id: String?
    var token: Data?
    var key: Data?
    var ink: Int?
    var gives: Bool?
    var press: String?
    var wants: Bool?
    var asks: Bool?
    var link: Data?
    var took: Bool?
    var left: Bool?
  }

  init(_ connection: NWConnection, me: Me) {
    self.connection = connection
    self.me = me
    super.init()
    session.delegate = self
  }

  func start() {
    connection.stateUpdateHandler = { [weak self] state in
      guard let self else { return }
      switch state {
      case .ready: self.greet()
      case .failed, .cancelled: self.end()
      default: break
      }
    }
    connection.start(queue: .main)
    listen()
  }

  func stop() {
    gone = {}
    session.invalidate()
    connection.cancel()
  }

  private func end() {
    session.invalidate()
    gone()
  }

  private func greet() {
    guard let token = session.discoveryToken,
      let sent = try? NSKeyedArchiver.archivedData(withRootObject: token, requiringSecureCoding: true)
    else { return connection.cancel() }
    say(
      .init(
        id: me.id, token: sent, key: key.publicKey.rawRepresentation, ink: me.ink, gives: me.gives, press: me.press))
  }

  /// Again each time while they're close, and not more often than twice a second.
  func ask() {
    guard shared != nil, Date().timeIntervalSince(last) > 0.5 else { return }
    last = Date()
    say(.init(asks: true))
  }

  func want() { say(.init(wants: true)) }
  func leave() { say(.init(left: true)) }

  func give(_ link: String) {
    guard let shared, let sealed = try? ChaChaPoly.seal(Data(link.utf8), using: shared) else { return }
    say(.init(link: sealed.combined))
  }

  private func say(_ says: Says) {
    guard var line = try? JSONEncoder().encode(says) else { return }
    line.append(10)
    connection.send(content: line, completion: .contentProcessed { _ in })
  }

  private func listen() {
    connection.receive(minimumIncompleteLength: 1, maximumLength: LONGEST) { [weak self] data, _, isOver, error in
      guard let self else { return }
      if let data { self.heard.append(data) }
      while let end = self.heard.firstIndex(of: 10) {
        let line = self.heard[self.heard.startIndex..<end]
        self.heard.removeSubrange(self.heard.startIndex...end)
        if let says = try? JSONDecoder().decode(Says.self, from: Data(line)) { self.hear(says) }
      }
      if isOver || error != nil || self.heard.count > LONGEST { return self.connection.cancel() }
      self.listen()
    }
  }

  private func hear(_ says: Says) {
    if let sent = says.token, let their = says.key, shared == nil {
      guard let token = try? NSKeyedUnarchiver.unarchivedObject(ofClass: NIDiscoveryToken.self, from: sent),
        let public_ = try? Curve25519.KeyAgreement.PublicKey(rawRepresentation: their),
        let secret = try? key.sharedSecretFromKeyAgreement(with: public_)
      else { return connection.cancel() }
      id = says.id
      press = says.press
      ink = says.ink
      gives = says.gives == true
      shared = secret.hkdfDerivedSymmetricKey(
        using: SHA256.self, salt: Data(), sharedInfo: Data("stillmine tap".utf8), outputByteCount: 32)
      session.run(NINearbyPeerConfiguration(peerToken: token))
    }
    if says.asks == true { asked() }
    if says.wants == true { wanted() }
    if let sealed = says.link, let shared,
      let box = try? ChaChaPoly.SealedBox(combined: sealed),
      let open = try? ChaChaPoly.open(box, using: shared),
      let link = String(data: open, encoding: .utf8)
    {
      say(.init(took: true))
      got(link)
    }
    if says.took == true { given() }
    if says.left == true { left() }
  }

  func session(_ session: NISession, didUpdate nearbyObjects: [NINearbyObject]) {
    guard let now = nearbyObjects.first?.distance else { return }
    far = now
    was = now
    moved()
  }

  /// It went out of reach, or its page was closed. The same session can start again as long as the other phone answers.
  func session(_ session: NISession, didRemove nearbyObjects: [NINearbyObject], reason: NINearbyObject.RemovalReason) {
    far = nil
    moved()
    if reason == .timeout, let configuration = session.configuration { session.run(configuration) }
  }

  func sessionSuspensionEnded(_ session: NISession) {
    if let configuration = session.configuration { session.run(configuration) }
  }

  func session(_ session: NISession, didInvalidateWith error: Error) {
    if (error as? NIError)?.code == .userDidNotAllow { refused() }
    connection.cancel()
  }
}
