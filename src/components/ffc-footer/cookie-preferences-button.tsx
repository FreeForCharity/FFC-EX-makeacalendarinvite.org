'use client'

/** Reopens the consent dialog; the policy pages send visitors here to change their choice. */
export default function CookiePreferencesButton() {
  return (
    <button type="button" onClick={() => window.openCookiePreferences?.()}>
      Cookie Preferences
    </button>
  )
}
