'use client';

import { origin } from 'rocket-state';
import { Satellite } from 'rocket-state/react';
import { launch$, launched$, missions$ } from '../state/missions';
import { useProfilePod } from '../state/ProfileProvider';

/**
 * Renders once. A row is rendered when its mission arrives; what can change in it (the
 * status, and the button that goes with it) sits in a <Satellite>, so the server's
 * answer to one launch rewrites one cell.
 */
export function MissionList() {
  const profile$ = useProfilePod();
  return (
    <section>
      <h2>
        Missions for <Satellite>{profile$.name}</Satellite> (
        <Satellite>{() => launched$.get().length}</Satellite> launched)
      </h2>
      <ul>
        <Satellite.Each pod={missions$} keyExtractor={(mission) => mission.id}>
          {(mission$) => (
            <li>
              <Satellite>{mission$.name}</Satellite>, crew of <Satellite>{mission$.crew}</Satellite>
              : <Satellite>{mission$.status}</Satellite>{' '}
              <Satellite>
                {() =>
                  mission$.status.get() === 'planned' ? (
                    <button
                      disabled={launch$.isLoading.get()}
                      onClick={() =>
                        void launch$.fetch(mission$.id.peek(), origin('Launch button'))
                      }
                    >
                      Launch
                    </button>
                  ) : null
                }
              </Satellite>
            </li>
          )}
        </Satellite.Each>
      </ul>
      <button
        onClick={() =>
          profile$.name.set('Commander ' + profile$.name.peek(), origin('Promote button'))
        }
      >
        Promote me
      </button>
    </section>
  );
}
