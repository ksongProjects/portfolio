import { NextResponse } from 'next/server'
import { refreshOrganizationProjects } from '@/server/github/repository'

export const runtime = 'nodejs'

export async function POST() {
  try {
    const projects = await refreshOrganizationProjects()

    return NextResponse.json({
      projects,
      refreshedAt: new Date().toISOString(),
    })
  } catch (error) {
    console.error('Unable to refresh the projects', error)

    return NextResponse.json({ error: 'GitHub did not answer.' }, { status: 502 })
  }
}
