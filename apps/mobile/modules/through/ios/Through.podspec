Pod::Spec.new do |s|
  s.name           = 'Through'
  s.version        = '1.0.0'
  s.summary        = 'One page goes into the plus, and comes out of it again'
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
