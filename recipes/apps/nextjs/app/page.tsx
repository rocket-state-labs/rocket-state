import { listMissions } from '../server/missions';
import { MissionList } from './components/MissionList';
import { ThemeToggle } from './components/ThemeToggle';
import { MissionsHydrator } from './state/MissionsHydrator';
import { ProfileProvider } from './state/ProfileProvider';

/** Stands in for reading the signed-in user from the request (a cookie, a session). */
async function loadProfileForRequest() {
  return { name: 'Ada', plan: 'pro' as const };
}

// Rendered for every request, so each one reads the server's state as it is then
export const dynamic = 'force-dynamic';

// A Server Component: it loads on the server and hands plain data to client
// components. It imports nothing from `rocket-state/react`, which is client-only.
export default async function Page() {
  const [missions, profile] = [listMissions('page /'), await loadProfileForRequest()];
  return (
    <ProfileProvider initialProfile={profile}>
      <MissionsHydrator missions={missions}>
        <main>
          <h1>Missions</h1>
          <ThemeToggle />
          <MissionList />
        </main>
      </MissionsHydrator>
    </ProfileProvider>
  );
}
