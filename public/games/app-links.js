// Everything about the phone app that the website has to know. The game page and the invitations at /play use it.
// It is data only, because the server of the website reads it too.

/** Put the address of the app's page here once a store has it, and all buttons lead there. */
export const STORES = {
  ios: { name: 'App Store', phone: 'iPhone', url: '' },
  android: { name: 'Google Play', phone: 'Android', url: '' },
};
export const SOON = 'Coming in 2027';

export const APP_ID = 'com.ksongprojects.puddlekings'; // the same on both, see app.json of the app
export const SCHEME = 'puddlekings';

/**
 * With these the phones open invitations in the app at once, without the page in between. They prove that the app
 * is ours, so only add keys that nobody else has: never the debug key, which is the same in every React Native project.
 * Android: SHA-256 fingerprints, "AA:BB:…", from `eas credentials` and from Google Play under "App signing".
 * iPhone: the team id of the Apple Developer account, ten letters and digits.
 */
export const ANDROID_FINGERPRINTS = /** @type {string[]} */ ([]);
export const APPLE_TEAM = '';

const CODE = /^[A-HJKMNP-Z2-9]{5}$/; // as the game server makes them
/** The code of a room as it should be written, or '' if it is none. */
export const roomCode = (/** @type {string} */ text) => (CODE.test(text.toUpperCase()) ? text.toUpperCase() : '');
export const invitePath = (/** @type {string} */ code) => `/play/${code}`;
