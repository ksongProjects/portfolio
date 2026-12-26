import { NextResponse } from 'next/server'
import { getFeatureServiceStatus } from '@/server/services/registry'

export const dynamic = 'force-dynamic'

export function GET() {
  return NextResponse.json({ url: getFeatureServiceStatus('mini-games').baseUrl })
}
