import CoreNFC
import ExpoModulesCore
import NearbyInteraction

/// Two phones held together. Between two iPhones it's the distance chip that knows they meet. An Android phone that gets
/// paid is read as a tag. It runs only between `start` and `stop`.
public class TapModule: Module {
  private var near: Near?
  private var tag: Tag?

  public func definition() -> ModuleDefinition {
    Name("StillmineTap")

    Events("onTap")

    Function("can") { () -> [String: Bool] in
      [
        "gives": NISession.deviceCapabilities.supportsPreciseDistanceMeasurement,
        "takes": NISession.deviceCapabilities.supportsPreciseDistanceMeasurement,
        "tags": NFCTagReaderSession.readingAvailable,
        "on": true,
      ]
    }

    /// `gives`: the link that whoever pays is after. Without one, nobody has said yet who pays.
    /// `asked`: they pressed the button for it.
    Function("start") { (gives: String?, ink: Int, asked: Bool) in
      DispatchQueue.main.async {
        self.near?.stop(done: false)
        self.near = Near(gives: gives, ink: ink, asked: asked) { [weak self] said in self?.sendEvent("onTap", said) }
      }
    }

    /// They touched, and this is the one that's paid after all.
    Function("give") { (link: String) in
      DispatchQueue.main.async { self.near?.give(link) }
    }

    /// Or the one that pays.
    Function("wants") {
      DispatchQueue.main.async { self.near?.wants() }
    }

    /// `done`: they've finished with the phone that's beside this one, or closed it.
    Function("stop") { (done: Bool) in
      DispatchQueue.main.async { self.stop(done: done) }
    }

    /// Apple shows its own sheet while a tag is looked for. `says` is what stands on it.
    Function("read") { (says: String) in
      DispatchQueue.main.async {
        self.tag = Tag(says: says) { [weak self] said in self?.sendEvent("onTap", said) }
      }
    }

    OnAppEntersBackground { self.stop(done: false) }
    OnDestroy { DispatchQueue.main.async { self.stop(done: false) } }
  }

  private func stop(done: Bool) {
    near?.stop(done: done)
    near = nil
    tag?.stop()
    tag = nil
  }
}

/// The address our own app answers to on an Android phone, and only while its page is open. It's in the app's Info.plist
/// too, or iOS doesn't ask for it.
private let ANSWERS = "F05354494C4C4D494E4501"
/// As much as fits in one answer.
private let PIECE = 250
private let LARGEST = 4_096

/// Reads the link off an Android phone that's on Get paid.
private final class Tag: NSObject, NFCTagReaderSessionDelegate {
  private var session: NFCTagReaderSession?
  private let tell: ([String: Any]) -> Void

  init(says: String, tell: @escaping ([String: Any]) -> Void) {
    self.tell = tell
    super.init()
    session = NFCTagReaderSession(pollingOption: .iso14443, delegate: self, queue: .main)
    session?.alertMessage = says
    session?.begin()
  }

  func stop() {
    session?.invalidate()
    session = nil
  }

  func tagReaderSession(_ session: NFCTagReaderSession, didDetect tags: [NFCTag]) {
    guard let first = tags.first, case .iso7816(let tag) = first, tag.initialSelectedAID.uppercased() == ANSWERS
    else { return end(["is": "wrong"]) }
    session.connect(to: first) { [weak self] error in
      // Pulled away too soon. Apple's sheet is still there, so they hold it there again.
      if error != nil { return session.restartPolling() }
      self?.read(tag, Data())
    }
  }

  /// The first two bytes are how long the link is.
  private func read(_ tag: NFCISO7816Tag, _ had: Data) {
    let asks = NFCISO7816APDU(
      instructionClass: 0, instructionCode: 0xB0, p1Parameter: UInt8(had.count >> 8),
      p2Parameter: UInt8(had.count & 0xFF), data: Data(), expectedResponseLength: PIECE)
    tag.sendCommand(apdu: asks) { [weak self] piece, first, second, error in
      guard let self else { return }
      if error != nil { return self.session?.restartPolling() ?? () }
      let has = had + piece
      guard first == 0x90, second == 0, !piece.isEmpty, has.count >= 2 else { return self.end(["is": "wrong"]) }
      let long = Int(has[0]) << 8 | Int(has[1])
      guard long <= LARGEST else { return self.end(["is": "wrong"]) }
      if has.count < long + 2 { return self.read(tag, has) }
      let link = String(data: has.dropFirst(2).prefix(long), encoding: .utf8)
      self.end(link.map { ["is": "got", "text": $0] } ?? ["is": "wrong"])
    }
  }

  private func end(_ said: [String: Any]) {
    stop()
    tell(said)
  }

  /// Also when they close the sheet, and that isn't a mistake. They're back on our page, which still waits.
  func tagReaderSession(_ session: NFCTagReaderSession, didInvalidateWithError error: Error) {}
  func tagReaderSessionDidBecomeActive(_ session: NFCTagReaderSession) {}
}
