import { StatusBar } from 'expo-status-bar';
import {
  ActivityIndicator,
  Button,
  FlatList,
  Pressable,
  SafeAreaView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { origin, type ReadonlyPod } from 'rocket-state';
import { Satellite, usePod, usePodValue } from 'rocket-state/react';
import {
  addStep,
  checklist$,
  clearDone,
  forecast$,
  progress$,
  shown$,
  toggle,
  type Step,
} from './state';

// #region snippet
/**
 * One row of a FlatList. It is given the POD of its step, so it renders again when
 * its own step changes and for nothing else: ticking one step renders one row, not
 * the list, however long the checklist is.
 */
function StepRow({ step$ }: { step$: ReadonlyPod<Step> }) {
  // The style depends on `done`, so the row reads that one field: a new title for
  // this step rewrites its text (the <Satellite> below) without rendering the row
  const isDone = usePodValue(step$.done);
  return (
    <Pressable onPress={() => toggle(step$.id.peek(), origin('StepRow press'))}>
      <Text style={{ fontSize: 18, padding: 12, opacity: isDone ? 0.4 : 1 }}>
        {isDone ? '[x]' : '[ ]'} <Satellite>{step$.title}</Satellite>
      </Text>
    </Pressable>
  );
}

function Steps() {
  // The list itself renders when steps are added, removed or filtered
  const steps = usePodValue(shown$);
  return (
    <FlatList
      data={steps}
      keyExtractor={(step) => String(step.id)}
      renderItem={({ index }) => <StepRow step$={shown$[index]} />}
    />
  );
}
// #endregion snippet

/** The input follows its own pod inside a <Satellite>: a keystroke renders the TextInput alone. */
function NewStep() {
  const draft$ = usePod('');
  return (
    <View style={{ flexDirection: 'row', padding: 12 }}>
      <Satellite>
        {() => (
          <TextInput
            style={{ flex: 1, borderWidth: 1, padding: 8 }}
            placeholder="Another step"
            value={draft$.get()}
            onChangeText={(text) => draft$.set(text)}
            onSubmitEditing={() => {
              if (draft$.peek().trim() !== '') {
                addStep(draft$.peek(), origin('NewStep input'));
                draft$.set('');
              }
            }}
          />
        )}
      </Satellite>
    </View>
  );
}

export function App() {
  // Stored steps arrive a moment after start: show nothing misleading until then
  const isHydrated = usePodValue(checklist$.isHydrated);
  if (!isHydrated) {
    return <ActivityIndicator style={{ flex: 1 }} />;
  }
  return (
    <SafeAreaView style={{ flex: 1 }}>
      <StatusBar style="auto" />
      {/* Inside <Text>, a <Satellite> updates the text without rendering App again */}
      <Text style={{ fontSize: 24, padding: 12 }}>
        <Satellite>{() => `${progress$.done.get()} of ${progress$.total.get()}`}</Satellite>
        <Satellite>{() => (progress$.isGo.get() ? ': go for launch' : '')}</Satellite>
      </Text>
      <Steps />
      <NewStep />
      <Button title="Clear the done steps" onPress={() => clearDone(origin('Clear button'))} />
      <Button
        title="Open steps only"
        onPress={() => checklist$.filter.set('open', origin('Filter button'))}
      />
      <Button
        title="Forecast"
        onPress={() => void forecast$.fetch('Kourou', origin('Forecast button'))}
      />
      <Text style={{ padding: 12 }}>
        <Satellite>
          {() => {
            const { data, error, isLoading } = forecast$.state.get();
            if (isLoading) return 'Asking for the forecast';
            if (error !== undefined) return 'No forecast (this recipe has no real server)';
            return data === undefined ? '' : `Wind ${data.windKmh} km/h`;
          }}
        </Satellite>
      </Text>
    </SafeAreaView>
  );
}
