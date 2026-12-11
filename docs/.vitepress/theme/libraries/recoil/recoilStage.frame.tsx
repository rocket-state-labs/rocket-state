/**
 * The live stage of Recoil: one atom, a component that writes it, and `<ReportRecoilState />`
 * inside the `<RecoilRoot>`, rendered into the stage's frame (`runFrameStage`), where it reports
 * to a session of its own. Recoil does not run on React 19, so this frame runs on the React 18
 * copy the repository installs: its page imports it with `?frame&react=18`, and `react` and
 * `react-dom`, as this module, Recoil and the adapter import them, are React 18 in its script.
 *
 * It is the start of Recoil's pages' stage: grow it there.
 */
import React from 'react';
import { createRoot } from 'react-dom/client';
import { atom, RecoilRoot, useRecoilState } from 'recoil';
import { ReportRecoilState } from 'rocket-state/adapters/recoil';
import { runFrameStage } from '../../hub/stage/runFrameStage';

const fuelCellsAtom = atom({ key: 'fuelCells', default: 0 });

/** What the page shows beside the app: the atom, as the last render committed it. */
function Counter({ onCommit }: { onCommit: (count: number) => void }) {
  const [fuelCells, setFuelCells] = useRecoilState(fuelCellsAtom);

  React.useEffect(() => {
    onCommit(fuelCells);
  });

  return (
    <>
      <div className="stage-controls">
        <button className="stage-control" type="button" onClick={() => setFuelCells((count) => count + 1)}>
          <b>Add a fuel cell</b>
          <span>setFuelCells</span>
        </button>
      </div>
      <p className="stage-note">
        React <code>{React.version}</code>, the React Recoil runs on.
      </p>
    </>
  );
}

runFrameStage({
  sessionName: 'Orbit Supply',
  createApp(showView, appElement) {
    let fuelCells = 0;
    const root = createRoot(appElement as HTMLElement);
    root.render(
      <RecoilRoot>
        <ReportRecoilState />
        <Counter
          onCommit={(count) => {
            fuelCells = count;
            showView();
          }}
        />
      </RecoilRoot>,
    );
    return {
      // The app's own button is the control: it is React's, in the frame
      controls: [],
      readView: () => [{ name: 'fuelCells', value: String(fuelCells) }],
      act() {
        // Nothing: the action is a button the app renders
      },
      stop() {
        root.unmount();
      },
    };
  },
});
