// What phones have to know about the Puddle Kings app, for the two routes in src/app/.well-known. Installed versions
// open invitations at ksongprojects.com/play, and phones do not follow redirects when they check that this is allowed.
// The website of the game, puddlekings-web, has the same values in public/games/app-links.js. Change both together.

export const APP_ID = 'com.ksongprojects.puddlekings' // the same on both, see app.json of the app

/**
 * With these the phones open invitations in the app at once, without the page in between. They prove that the app
 * is ours, so only add keys that nobody else has: never the debug key, which is the same in every React Native project.
 * Android: SHA-256 fingerprints, "AA:BB:…", from `eas credentials` and from Google Play under "App signing".
 * iPhone: the team id of the Apple Developer account, ten letters and digits.
 */
export const ANDROID_FINGERPRINTS: string[] = []
export const APPLE_TEAM: string = ''
