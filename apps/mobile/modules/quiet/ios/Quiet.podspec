Pod::Spec.new do |s|
  s.name           = 'Quiet'
  s.version        = '1.0.0'
  s.summary        = 'Keeps what a wallet knows on the phone it is on'
  s.author         = 'Stillmine'
  s.homepage       = 'https://stillmine.xyz'
  s.license        = 'MIT'
  s.platforms      = { :ios => '18.4' }
  s.source         = { git: '' }
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.source_files   = '**/*.swift'
  s.pod_target_xcconfig = { 'DEFINES_MODULE' => 'YES' }
end
