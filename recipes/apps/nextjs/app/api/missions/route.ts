import { NextResponse } from 'next/server';
import { launchMission, listMissions } from '../../../server/missions';

export function GET() {
  return NextResponse.json(listMissions('GET /api/missions'));
}

export async function POST(request: Request) {
  const { id } = (await request.json()) as { id: number };
  const mission = launchMission(id, 'POST /api/missions');
  return mission === undefined
    ? NextResponse.json({ error: 'no such mission' }, { status: 404 })
    : NextResponse.json(mission);
}
