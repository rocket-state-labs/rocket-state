import { useEffect } from 'react';
import { AddMember } from './components/AddMember';
import { CaptainName, Roster } from './components/Roster';
import { SettingsPanel } from './components/SettingsPanel';
import { Summary } from './components/Summary';
import { WeatherPanel } from './components/WeatherPanel';
import './state/session';
import { altitude$, remainingMs$ } from './state/telemetry';

export function App() {
  // Sixty writes a second. The countdown's readers run once a second (a computed pod
  // in between), and the altitude's only when it moves by 5 or more (`shouldUpdate`).
  useEffect(() => {
    const timer = setInterval(() => {
      remainingMs$.set((left) => Math.max(0, left - 16));
      altitude$.set(Math.round(120 + Math.sin(Date.now() / 2000) * 40 + Math.random() * 4));
    }, 16);
    return () => clearInterval(timer);
  }, []);

  return (
    <main>
      <h1>Mission control</h1>
      <Summary />
      <CaptainName />
      <Roster />
      <AddMember />
      <WeatherPanel windLimitKmh={30} />
      <SettingsPanel />
    </main>
  );
}
