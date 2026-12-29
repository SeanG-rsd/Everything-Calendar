import { fireEvent, render, screen } from '@testing-library/react-native';
import { Keyboard, ScrollView, TextInput } from 'react-native';
import { NextFieldGroup, NextFieldInput, NextFieldScrollView } from '../NextField';

const focus = TextInput.prototype.focus as unknown as jest.Mock;
const lastFocused = () => focus.mock.contexts.at(-1)?.props.accessibilityLabel;
const next = (label: string) => fireEvent(screen.getByLabelText(label), 'submitEditing');

beforeEach(() => focus.mockClear());
afterEach(() => jest.restoreAllMocks());

it('steps through in order however the fields were added, and closes the keyboard at the end', async () => {
  const dismiss = jest.spyOn(Keyboard, 'dismiss');
  const form = (extra: boolean) => (
    <NextFieldGroup>
      <NextFieldInput section={1} place={0} accessibilityLabel="C" />
      <NextFieldInput section={0} place={0} accessibilityLabel="A" />
      {extra && <NextFieldInput section={0} place={1} accessibilityLabel="B" />}
    </NextFieldGroup>
  );
  await render(form(false));
  await next('A');
  expect(lastFocused()).toBe('C');

  await screen.rerender(form(true));
  await next('A');
  expect(lastFocused()).toBe('B');
  await next('B');
  expect(lastFocused()).toBe('C');
  expect(dismiss).not.toHaveBeenCalled();
  await next('C');
  expect(dismiss).toHaveBeenCalledTimes(1);

  await screen.rerender(form(false));
  await next('A');
  expect(lastFocused()).toBe('C');
});

it('scrolls only when the next field would be behind the keyboard', async () => {
  const scrollTo = jest.fn();
  jest.spyOn(Keyboard, 'metrics').mockReturnValue({ screenX: 0, screenY: 500, width: 390, height: 344 });
  let y = 100;
  const measure = jest.spyOn(TextInput.prototype as unknown as TextInput, 'measureInWindow');
  measure.mockImplementation((callback) => callback(0, y, 80, 34));
  (ScrollView.prototype as unknown as { scrollTo: unknown }).scrollTo = scrollTo;

  await render(
    <NextFieldScrollView testID="scroll">
      <NextFieldGroup>
        <NextFieldInput section={0} place={0} accessibilityLabel="A" />
        <NextFieldInput section={0} place={1} accessibilityLabel="B" />
      </NextFieldGroup>
    </NextFieldScrollView>,
  );
  await next('A');
  expect(scrollTo).not.toHaveBeenCalled();

  await fireEvent.scroll(screen.getByTestId('scroll'), { nativeEvent: { contentOffset: { x: 0, y: 40 } } });
  y = 480;
  await next('A');
  // Its bottom edge goes from 514 to 150 above the keyboard's top at 500, on top of the 40 already scrolled.
  expect(scrollTo).toHaveBeenCalledWith({ y: 40 + 164, animated: true });
});
