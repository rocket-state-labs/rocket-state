import { liftoff } from 'rocket-state';
import { asyncPod } from 'rocket-state/async';
import { rocketStateReduxDevTools } from 'rocket-state/devtools';
import { FlightPanel } from './FlightPanel';
import { CatalogHydrator, RocketCount } from './state/CatalogHydrator';
import { checkCount$, flight$, guidance$, launches$ } from './state/flight';
import { ProfileName, ProfileProvider } from './state/ProfileProvider';

/**
 * A Server Component. It imports every entry point except `rocket-state/react`, reads
 * pods with `.peek()`, and hands request data to a client component as props.
 */
export default async function Page({ searchParams }: { searchParams: Promise<{ user?: string }> }) {
  const { user = 'guest' } = await searchParams;

  // An async pod created for this request only
  const greeting$ = asyncPod(async (name: string) => `Welcome aboard, ${name}`);
  await greeting$.fetch(user);

  // The module-level async pod fetched by itself; nothing here calls .fetch()
  await liftoff(guidance$.isReady);

  // On a server there is no DevTools extension, so this does nothing
  rocketStateReduxDevTools.enable();

  return (
    <main>
      <p id="server-read">
        {flight$.commander.peek()} / {checkCount$.peek()} checks / {launches$.peek()} launches
      </p>
      <p id="server-greeting">{greeting$.data.peek()}</p>
      <p id="server-guidance">{guidance$.data.peek()}</p>
      <p id="server-devtools">{String(rocketStateReduxDevTools.isEnabled())}</p>
      <ProfileProvider initialProfile={{ name: user, plan: 'free' }}>
        <ProfileName />
      </ProfileProvider>
      <CatalogHydrator catalog={{ rockets: ['Ariane', 'Vega'] }}>
        <RocketCount />
      </CatalogHydrator>
      <FlightPanel />
    </main>
  );
}
