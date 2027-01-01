import { APPLE_TEAM, APP_ID } from '@/lib/puddle-kings-app'

/** Lets an iPhone open invitations in the app at once, see puddle-kings-app.ts. */
export function GET() {
  if (!APPLE_TEAM) return new Response(null, { status: 404 })

  return Response.json({ applinks: { details: [{ appIDs: [`${APPLE_TEAM}.${APP_ID}`], components: [{ '/': '/play/*' }] }] } })
}
