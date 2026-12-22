package expo.modules.openmail

import android.content.Intent
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * Opens the phone's email app on its inbox. Android has no link for that
 * (mailto: starts a new email); this is the system's own "email app" intent.
 * With more than one email app, Android asks which. False = there is none.
 */
class OpenMailModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("OpenMail")

    Function("open") {
      openInbox()
    }
  }

  private fun openInbox(): Boolean {
    val intent = Intent.makeMainSelectorActivity(Intent.ACTION_MAIN, Intent.CATEGORY_APP_EMAIL)
    // Its own task: Back from the email app comes back to CapBuddy.
    intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    return try {
      val activity = appContext.currentActivity
      if (activity != null) {
        activity.startActivity(intent)
        true
      } else {
        val context = appContext.reactContext
        context?.startActivity(intent)
        context != null
      }
    } catch (e: Exception) {
      false
    }
  }
}
