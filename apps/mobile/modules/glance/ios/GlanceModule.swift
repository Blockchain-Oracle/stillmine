import ExpoModulesCore
import WidgetKit

/// The widget is a program of its own and can't look into the app. What it may know is left for it here: which coins, in
/// which language and money. Never an address or a balance.
public class GlanceModule: Module {
  public func definition() -> ModuleDefinition {
    Name("StillmineGlance")

    Function("share") { (says: String) in
      let shared = UserDefaults(suiteName: "group.xyz.stillmine.app")
      guard shared?.string(forKey: "says") != says else { return }
      shared?.set(says, forKey: "says")
      WidgetCenter.shared.reloadAllTimelines()
    }

    // The home screen is what they see next, and asking from here doesn't count towards what a widget may ask in a day.
    OnAppEntersBackground {
      WidgetCenter.shared.reloadAllTimelines()
    }
  }
}
