import { origin } from 'rocket-state';
import { Satellite } from 'rocket-state/react';
import { signOut } from '../state/session';
import { settings$ } from '../state/settings';
import { altitude$, secondsLeft$ } from '../state/telemetry';

/** Each control follows one field. None of them renders for another's change, and the panel never does. */
export function SettingsPanel() {
  return (
    <section>
      <Satellite>
        {() => {
          const theme = settings$.theme.get();
          return (
            <button
              onClick={() =>
                settings$.theme.set(theme === 'dark' ? 'light' : 'dark', origin('Theme switch'))
              }
            >
              Theme: {theme}
            </button>
          );
        }}
      </Satellite>{' '}
      <label>
        <Satellite>
          {() => (
            <input
              type="checkbox"
              checked={settings$.notifications.email.get()}
              onChange={(event) =>
                settings$.notifications.email.set(event.target.checked, origin('Email checkbox'))
              }
            />
          )}
        </Satellite>{' '}
        Email me
      </label>{' '}
      <button onClick={signOut}>Sign out (reset everything but settings)</button>
      <p>
        T minus <Satellite>{secondsLeft$}</Satellite> s, altitude <Satellite>{altitude$}</Satellite>{' '}
        m
      </p>
    </section>
  );
}
