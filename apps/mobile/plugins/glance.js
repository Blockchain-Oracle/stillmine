const { join, relative } = require('node:path')
const { readdirSync } = require('node:fs')
const { withEntitlementsPlist, withXcodeProject } = require('expo/config-plugins')

/** Where the app leaves for the widget what it may know. The Swift files on both sides have the same name in them. */
const GROUP = 'group.xyz.stillmine.app'
/** Not the name of the part of the app that talks to it: Xcode would take one for the other. */
const NAME = 'HomeScreen'
const FROM = 'modules/glance/widget'
const FONTS = ['500Medium', '600SemiBold'].map(
  (w) => `node_modules/@expo-google-fonts/geist/${w}/Geist_${w}.ttf`,
)

/** The widget on an iPhone's home screen is a program of its own inside the app. This adds it to the project Expo makes. */
const withProgram = (config) =>
  withXcodeProject(config, (c) => {
    const project = c.modResults
    const { projectRoot, platformProjectRoot } = c.modRequest
    if (project.pbxTargetByName(NAME)) return c
    // Without these two lists the tool leaves out that the app is built after the widget, and says nothing.
    project.hash.project.objects.PBXTargetDependency ??= {}
    project.hash.project.objects.PBXContainerItemProxy ??= {}

    const path = (file) => relative(platformProjectRoot, join(projectRoot, file))
    const files = readdirSync(join(projectRoot, FROM))
    const swift = files.filter((f) => f.endsWith('.swift'))
    const words = files.filter((f) => f.endsWith('.xcstrings'))
    const target = project.addTarget(NAME, 'app_extension', NAME, `${c.ios.bundleIdentifier}.glance`)
    const inside = (names) => names.map((f) => path(join(FROM, f)))
    project.addBuildPhase(inside(swift), 'PBXSourcesBuildPhase', 'Sources', target.uuid)
    project.addBuildPhase([], 'PBXFrameworksBuildPhase', 'Frameworks', target.uuid)
    const things = [...inside(words), ...FONTS.map(path)]
    project.addBuildPhase(things, 'PBXResourcesBuildPhase', 'Resources', target.uuid)

    const configs = project.pbxXCBuildConfigurationSection()
    for (const { buildSettings: its } of Object.values(configs)) {
      if (its?.PRODUCT_NAME !== `"${NAME}"`) continue
      Object.assign(its, {
        INFOPLIST_FILE: `"${path(join(FROM, 'Info.plist'))}"`,
        CODE_SIGN_ENTITLEMENTS: `"${path(join(FROM, 'Glance.entitlements'))}"`,
        CODE_SIGN_STYLE: 'Automatic',
        ...(c.ios.appleTeamId && { DEVELOPMENT_TEAM: c.ios.appleTeamId }),
        // An app and what's inside it always have the same version.
        MARKETING_VERSION: c.version,
        CURRENT_PROJECT_VERSION: c.ios.buildNumber ?? '1',
        // The same as the app's.
        IPHONEOS_DEPLOYMENT_TARGET: '18.4',
        ...{ SWIFT_VERSION: '5.0', TARGETED_DEVICE_FAMILY: '"1"', SDKROOT: 'iphoneos' },
        ...{ GENERATE_INFOPLIST_FILE: 'NO', SWIFT_EMIT_LOC_STRINGS: 'YES' },
      })
    }
    return c
  })

module.exports = (config) =>
  withProgram(
    withEntitlementsPlist(config, (c) => {
      c.modResults['com.apple.security.application-groups'] = [GROUP]
      return c
    }),
  )
