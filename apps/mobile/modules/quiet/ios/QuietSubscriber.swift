import ExpoModulesCore
import UIKit

/// What a wallet knows stays on the phone it's on: it isn't in the phone's backup, and the list of open apps shows the
/// opening page instead of somebody's money.
public class QuietSubscriber: ExpoAppDelegateSubscriber {
  private var cover: UIView?

  public func application(
    _ application: UIApplication,
    didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil
  ) -> Bool {
    keepOutOfBackups()
    let center = NotificationCenter.default
    // The phone takes its picture right after this one. A prompt for the face, or a call, doesn't come this far, so
    // whoever approves something still sees it behind the prompt.
    center.addObserver(self, selector: #selector(hide), name: UIApplication.didEnterBackgroundNotification, object: nil)
    center.addObserver(self, selector: #selector(show), name: UIApplication.willEnterForegroundNotification, object: nil)
    return true
  }

  /// Saved people, settings, and for up to a day a link with money in it. Whoever has the backup would have them too.
  private func keepOutOfBackups() {
    let files = FileManager.default
    guard var folder = files.urls(for: .documentDirectory, in: .userDomainMask).first?.appendingPathComponent("SQLite")
    else { return }
    // It counts for everything inside, also for what's written there later.
    try? files.createDirectory(at: folder, withIntermediateDirectories: true)
    var values = URLResourceValues()
    values.isExcludedFromBackup = true
    try? folder.setResourceValues(values)
  }

  @objc private func hide() {
    let windows = UIApplication.shared.connectedScenes.compactMap { ($0 as? UIWindowScene)?.keyWindow }
    guard cover == nil, let window = windows.first else { return }
    let page = UIStoryboard(name: "SplashScreen", bundle: nil).instantiateInitialViewController()?.view ?? UIView()
    if page.backgroundColor == nil { page.backgroundColor = .systemBackground }
    page.frame = window.bounds
    page.autoresizingMask = [.flexibleWidth, .flexibleHeight]
    window.addSubview(page)
    page.layoutIfNeeded()
    cover = page
  }

  @objc private func show() {
    cover?.removeFromSuperview()
    cover = nil
  }
}
