Pod::Spec.new do |s|
  s.name           = 'Tap'
  s.version        = '1.0.0'
  s.summary        = 'Hands a payment link to a phone held against this one'
  s.author         = 'Stillmine'
  s.homepage       = 'https://stillmine.xyz'
  s.license        = 'MIT'
  s.platforms      = { :ios => '18.4' }
  s.source         = { git: '' }
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.frameworks     = 'NearbyInteraction', 'Network', 'CoreNFC', 'CryptoKit'
  s.source_files   = '**/*.swift'
  s.pod_target_xcconfig = { 'DEFINES_MODULE' => 'YES' }
end
