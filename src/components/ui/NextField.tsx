import { createContext, useCallback, useContext, useEffect, useMemo, useRef, type ReactNode, type RefObject } from 'react';
import { Keyboard, ScrollView, TextInput, type ScrollViewProps, type TextInputProps } from 'react-native';

/** Enough to clear a dialog's buttons, which sit between its fields and the keyboard. */
const ROOM_ABOVE_KEYBOARD = 150;

interface Position {
  /** Which part of the form it's in — for a workout, which exercise. */
  section: number;
  /** Its turn within that part. */
  place: number;
}

interface Field extends Position {
  input: RefObject<TextInput | null>;
}

function comparePositions(a: Position, b: Position): number {
  return a.section - b.section || a.place - b.place;
}

const RevealContext = createContext<(input: TextInput) => void>(() => {});

/** A ScrollView that keeps up as the keyboard's Next button moves down the fields inside it. */
export function NextFieldScrollView({ children, ...props }: ScrollViewProps) {
  const scroll = useRef<ScrollView>(null);
  const offset = useRef(0);

  // The keyboard is already up by now, so nothing else scrolls for it.
  const reveal = useCallback((input: TextInput) => {
    input.measureInWindow((_x, y, _width, height) => {
      const keyboard = Keyboard.metrics();
      if (!keyboard) return;
      const hidden = y + height + ROOM_ABOVE_KEYBOARD - keyboard.screenY;
      if (hidden > 0) scroll.current?.scrollTo({ y: offset.current + hidden, animated: true });
    });
  }, []);

  return (
    <RevealContext.Provider value={reveal}>
      <ScrollView
        {...props}
        ref={scroll}
        scrollEventThrottle={16}
        onScroll={(event) => {
          offset.current = event.nativeEvent.contentOffset.y;
        }}>
        {children}
      </ScrollView>
    </RevealContext.Provider>
  );
}

interface NextFields {
  /** Returns what takes it out again. */
  add: (field: Field) => () => void;
  focusAfter: (position: Position) => void;
}

const NextFieldContext = createContext<NextFields | null>(null);

/** The fields the Next button steps through. It closes the keyboard after the last of them. */
export function NextFieldGroup({ children }: { children: ReactNode }) {
  const reveal = useContext(RevealContext);
  const fields = useRef(new Set<Field>());

  const value = useMemo<NextFields>(
    () => ({
      add(field) {
        fields.current.add(field);
        return () => fields.current.delete(field);
      },
      focusAfter(position) {
        const [next] = [...fields.current]
          .filter((field) => comparePositions(field, position) > 0)
          .sort(comparePositions);
        const input = next?.input.current;
        if (!input) {
          Keyboard.dismiss();
          return;
        }
        input.focus();
        reveal(input);
      },
    }),
    [reveal],
  );

  return <NextFieldContext.Provider value={value}>{children}</NextFieldContext.Provider>;
}

/**
 * A text input whose keyboard has a Next button. A number pad has no return key
 * to put it on, so iOS shows it on a bar above the keys instead. That bar never
 * changes its wording once it's up, so the last field says Next like the rest.
 */
export function NextFieldInput({ section, place, ...props }: TextInputProps & Position) {
  const group = useContext(NextFieldContext);
  const input = useRef<TextInput>(null);

  useEffect(() => group?.add({ section, place, input }), [group, section, place]);

  return (
    <TextInput
      {...props}
      ref={input}
      returnKeyType="next"
      submitBehavior="submit"
      onSubmitEditing={() => (group ? group.focusAfter({ section, place }) : Keyboard.dismiss())}
    />
  );
}
