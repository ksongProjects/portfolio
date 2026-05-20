import { NextResponse } from 'next/server'
import { refreshOrganizationProjects } from '@/server/github/repository'

export const runtime = 'nodejs'

export async function POST() {
  const projects = await refreshOrganizationProjects()

  return NextResponse.json({
    projects,
    refreshedAt: new Date().toISOString(),
  })
}
