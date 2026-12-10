import React, { createContext, memo, useContext, useEffect, useRef, useState } from 'react';
import { pod } from 'rocket-state';
import { Satellite, usePodValue } from 'rocket-state/react';

/**
 * The same small profile card three times: React state passed as props, React
 * Context, and Rocket State. Each row of a card flashes when React re-renders it
 * and counts its renders, so the reader sees which rows a keystroke touches.
 */

interface Profile {
  name: string;
  likes: number;
}

const INITIAL_PROFILE: Profile = { name: 'Ada', likes: 3 };

/** Flashes its box and counts how often the component that calls it has rendered. */
function useRenderFlash(): { boxRef: React.RefObject<HTMLDivElement | null>; renderCount: number } {
  const boxRef = useRef<HTMLDivElement | null>(null);
  const renderCountRef = useRef(0);
  renderCountRef.current += 1;
  useEffect(() => {
    const box = boxRef.current;
    if (box === null || renderCountRef.current === 1) {
      return;
    }
    // Restarting the CSS animation: remove the class, force a reflow, add it again
    box.classList.remove('is-flashing');
    void box.offsetWidth;
    box.classList.add('is-flashing');
  });
  return { boxRef, renderCount: renderCountRef.current };
}

function Part({ label, children }: { label: string; children: React.ReactNode }) {
  const { boxRef, renderCount } = useRenderFlash();
  return (
    <div ref={boxRef} className="rf-part">
      <span className="rf-part-label">{label}</span>
      <span className="rf-part-value">{children}</span>
      <span className="rf-part-count" title="times rendered">
        {renderCount}
      </span>
    </div>
  );
}

function Controls({
  name,
  onName,
  onLike,
}: {
  name: string;
  onName: (name: string) => void;
  onLike: () => void;
}) {
  return (
    <div className="rf-controls">
      <input
        aria-label="Name"
        value={name}
        onChange={(event) => onName(event.target.value)}
        spellCheck={false}
      />
      <button type="button" onClick={onLike}>
        +1 like
      </button>
    </div>
  );
}

/** The frame of one card. Its header flashes when the component that owns the card re-renders. */
function Card({
  title,
  isOurs,
  children,
}: {
  title: string;
  isOurs?: boolean;
  children: React.ReactNode;
}) {
  const { boxRef, renderCount } = useRenderFlash();
  return (
    <section className={isOurs ? 'rf-card is-ours' : 'rf-card'}>
      <div ref={boxRef} className="rf-card-head">
        <h4>{title}</h4>
        <span className="rf-part-count" title="times the card rendered">
          {renderCount}
        </span>
      </div>
      {children}
    </section>
  );
}

// Every card memoizes its parts, as a careful React developer would. What differs
// is how a part learns about the state, and that is what decides who re-renders.

const Footer = memo(function Footer() {
  return <Part label="Footer">static text</Part>;
});

// ------------------------------------------------------------ React state

const PropsName = memo(function PropsName({ name }: { name: string }) {
  return <Part label="Name">{name}</Part>;
});

const PropsLikes = memo(function PropsLikes({ likes }: { likes: number }) {
  return <Part label="Likes">{likes}</Part>;
});

function PropsCard() {
  const [profile, setProfile] = useState(INITIAL_PROFILE);
  return (
    <Card title="useState, props, memo">
      <Controls
        name={profile.name}
        onName={(name) => setProfile((current) => ({ ...current, name }))}
        onLike={() => setProfile((current) => ({ ...current, likes: current.likes + 1 }))}
      />
      <PropsName name={profile.name} />
      <PropsLikes likes={profile.likes} />
      <Footer />
    </Card>
  );
}

// --------------------------------------------------------------- Context

const ProfileContext = createContext(INITIAL_PROFILE);

const ContextName = memo(function ContextName() {
  return <Part label="Name">{useContext(ProfileContext).name}</Part>;
});

const ContextLikes = memo(function ContextLikes() {
  return <Part label="Likes">{useContext(ProfileContext).likes}</Part>;
});

function ContextCard() {
  const [profile, setProfile] = useState(INITIAL_PROFILE);
  return (
    <ProfileContext.Provider value={profile}>
      <Card title="Context, memo">
        <Controls
          name={profile.name}
          onName={(name) => setProfile((current) => ({ ...current, name }))}
          onLike={() => setProfile((current) => ({ ...current, likes: current.likes + 1 }))}
        />
        <ContextName />
        <ContextLikes />
        <Footer />
      </Card>
    </ProfileContext.Provider>
  );
}

// ---------------------------------------------------------- Rocket State

// One pod for this demo. Each field is a child pod: `profile$.name`, `profile$.likes`.
const profile$ = pod(INITIAL_PROFILE, { restorable: false });

function RocketName() {
  return <Part label="Name">{usePodValue(profile$.name)}</Part>;
}

function RocketLikes() {
  return <Part label="Likes">{usePodValue(profile$.likes)}</Part>;
}

function RocketControls() {
  return (
    <div className="rf-controls">
      {/* <Satellite> re-renders only the input when the name changes, not the card */}
      <Satellite>
        {() => (
          <input
            aria-label="Name"
            value={profile$.name.get()}
            onChange={(event) => profile$.name.set(event.target.value)}
            spellCheck={false}
          />
        )}
      </Satellite>
      <button type="button" onClick={() => profile$.likes.set((likes) => likes + 1)}>
        +1 like
      </button>
    </div>
  );
}

function RocketCard() {
  return (
    <Card title="Rocket State" isOurs>
      <RocketControls />
      <RocketName />
      <RocketLikes />
      <Footer />
    </Card>
  );
}

export function RenderFlash(): React.ReactElement {
  return (
    <div className="rf">
      <PropsCard />
      <ContextCard />
      <RocketCard />
      <p className="rf-hint">
        Type in a name field or press a button. A row flashes each time React re-renders it, and
        its number counts the renders. All three cards memoize their rows; only how a row learns
        about the state differs.
      </p>
    </div>
  );
}
