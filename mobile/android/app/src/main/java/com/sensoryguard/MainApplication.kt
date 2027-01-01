package com.sensoryguard

import android.app.Application
import com.facebook.react.PackageList
import com.facebook.react.ReactApplication
import com.facebook.react.ReactHost
import com.facebook.react.ReactNativeApplicationEntryPoint.loadReactNative
import com.facebook.react.defaults.DefaultReactHost.getDefaultReactHost
import com.sensoryguard.protection.ProtectionPackage
import com.sensoryguard.protection.childmode.ChildModeNotification

class MainApplication : Application(), ReactApplication {

  override val reactHost: ReactHost by lazy {
    getDefaultReactHost(
      context = applicationContext,
      packageList =
        PackageList(this).packages.apply {
          // SensoryGuard's own native module (child-mode protection).
          add(ProtectionPackage())
        },
    )
  }

  override fun onCreate() {
    super.onCreate()
    loadReactNative(this)
    // Also when only the protection service starts, after a restart.
    ChildModeNotification.follow(this)
  }
}
