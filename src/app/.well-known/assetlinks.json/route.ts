import { ANDROID_FINGERPRINTS, APP_ID } from '../../../../public/games/app-links.js'

/** Lets Android open invitations in the app at once, see app-links.js. */
export function GET() {
  if (!ANDROID_FINGERPRINTS.length) return new Response(null, { status: 404 })

  return Response.json([
    {
      relation: ['delegate_permission/common.handle_all_urls'],
      target: { namespace: 'android_app', package_name: APP_ID, sha256_cert_fingerprints: ANDROID_FINGERPRINTS },
    },
  ])
}
