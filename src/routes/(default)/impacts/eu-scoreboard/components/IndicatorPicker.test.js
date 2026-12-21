import { cleanup, fireEvent, render, screen, within } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import IndicatorPicker from './IndicatorPicker.svelte';
import { getTestScoreboard } from '../../../../../../test/fixtures/scoreboard.js';
import { createScoreboardOptions } from '../selection.js';

beforeEach(() => {
  vi.stubGlobal('IntersectionObserver', class {
    observe() {}
    disconnect() {}
  });
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function propsFor(topic) {
  const scoreboard = getTestScoreboard(topic);
  const { indicators } = createScoreboardOptions(scoreboard);
  return { selected: indicators[0], topics: scoreboard.sectors, topic: scoreboard.sector };
}

test('nests each topic\'s indicators beneath it, opening only the current topic', async () => {
  render(IndicatorPicker, propsFor('testing'));
  await fireEvent.click(screen.getByRole('button', { name: /^Indicator:/ }));

  expect(screen.getByRole('radio', { name: 'Maximum Air Temperature' })).toBeTruthy();
  expect(screen.queryByRole('radio', { name: 'High Heat Risk' })).toBeNull();
  expect(screen.getByRole('button', { name: 'Collapse Testing' }).getAttribute('aria-expanded')).toBe('true');
  expect(screen.getByRole('button', { name: 'Expand Heat stress' }).getAttribute('aria-expanded')).toBe('false');
});

test('expands and collapses a topic without changing the choice', async () => {
  const { component } = render(IndicatorPicker, propsFor('testing'));
  const change = vi.fn();
  component.$on('change', change);
  await fireEvent.click(screen.getByRole('button', { name: /^Indicator:/ }));

  await fireEvent.click(screen.getByRole('button', { name: 'Expand Heat stress' }));
  expect(screen.getByRole('radio', { name: 'High Heat Risk' })).toBeTruthy();
  expect(screen.getByRole('radio', { name: 'Maximum Air Temperature' }).getAttribute('aria-checked')).toBe('true');
  await fireEvent.click(screen.getByRole('button', { name: 'Collapse Testing' }));
  expect(screen.queryByRole('radio', { name: 'Maximum Air Temperature' })).toBeNull();
  expect(screen.queryByRole('button', { name: 'Apply' })).toBeNull();
  expect(change).not.toHaveBeenCalled();
});

test('stages a topic and indicator together until Apply', async () => {
  const { component } = render(IndicatorPicker, propsFor('testing'));
  const change = vi.fn();
  component.$on('change', change);

  await fireEvent.click(screen.getByRole('button', { name: /^Indicator:/ }));
  await fireEvent.click(screen.getByRole('button', { name: 'Expand Heat stress' }));
  await fireEvent.click(screen.getByRole('radio', { name: 'High Heat Risk' }));
  expect(screen.getByRole('heading', { name: 'High Heat Risk' })).toBeTruthy();
  expect(screen.getByRole('radio', { name: 'High Heat Risk' }).getAttribute('aria-checked')).toBe('true');
  expect(screen.getByRole('radio', { name: 'Maximum Air Temperature' }).getAttribute('aria-checked')).toBe('false');
  expect(change).not.toHaveBeenCalled();
  await fireEvent.click(screen.getByRole('button', { name: 'Apply' }));

  expect(change).toHaveBeenCalledOnce();
  expect(change.mock.calls[0][0].detail).toMatchObject({
    topic: { uid: 'heat-stress' },
    indicator: { uid: 'High Heat Risk' },
  });
});

test('applies a different indicator when only one topic is published', async () => {
  const props = propsFor('testing');
  props.topics = props.topics.filter(({ uid }) => uid === props.topic.uid);
  const { component } = render(IndicatorPicker, props);
  const change = vi.fn();
  component.$on('change', change);

  await fireEvent.click(screen.getByRole('button', { name: 'Indicator: Maximum Air Temperature' }));
  await fireEvent.click(screen.getByRole('radio', { name: 'Mean Air Temperature' }));
  expect(change).not.toHaveBeenCalled();
  await fireEvent.click(screen.getByRole('button', { name: 'Apply' }));

  expect(change).toHaveBeenCalledOnce();
  expect(change.mock.calls[0][0].detail).toMatchObject({
    topic: { uid: 'testing' },
    indicator: { uid: 'Mean Air Temperature' },
  });
});

test('searches indicators across every topic, opening the topics that match', async () => {
  const { component } = render(IndicatorPicker, propsFor('testing'));
  const change = vi.fn();
  component.$on('change', change);

  await fireEvent.click(screen.getByRole('button', { name: /^Indicator:/ }));
  await fireEvent.input(screen.getByRole('searchbox'), { target: { value: 'risk' } });

  expect(screen.getByRole('button', { name: 'Collapse Heat stress' })).toBeTruthy();
  expect(screen.getByRole('radio', { name: 'High Heat Risk' })).toBeTruthy();
  expect(screen.queryByRole('button', { name: /Testing$/ })).toBeNull();
  expect(screen.queryByRole('radio', { name: 'Maximum Air Temperature' })).toBeNull();
  expect(change).not.toHaveBeenCalled();
});

test('a search matching a topic name keeps all of its indicators', async () => {
  render(IndicatorPicker, propsFor('heat-stress'));
  await fireEvent.click(screen.getByRole('button', { name: /^Indicator:/ }));
  await fireEvent.input(screen.getByRole('searchbox'), { target: { value: 'Testing' } });

  expect(screen.getByRole('radio', { name: 'Maximum Air Temperature' })).toBeTruthy();
  expect(screen.getByRole('radio', { name: 'Mean Air Temperature' })).toBeTruthy();
  expect(screen.getByRole('radio', { name: 'Mean Temperature' })).toBeTruthy();
  expect(screen.queryByRole('radio', { name: 'High Heat Risk' })).toBeNull();
});

test('previews and applies the indicator chosen with the keyboard', async () => {
  const user = userEvent.setup();
  const props = propsFor('testing');
  const { component } = render(IndicatorPicker, props);
  const change = vi.fn();
  component.$on('change', change);

  await user.click(screen.getByRole('button', { name: /^Indicator:/ }));
  screen.getByRole('radio', { name: 'Maximum Air Temperature' }).focus();
  await user.keyboard('{ArrowDown}');

  const next = screen.getByRole('radio', { name: 'Mean Air Temperature' });
  expect(document.activeElement).toBe(next);
  expect(screen.getByRole('heading', { name: 'Mean Air Temperature' })).toBeTruthy();
  expect(next.getAttribute('aria-checked')).toBe('true');
  expect(change).not.toHaveBeenCalled();

  screen.getByRole('button', { name: 'Apply' }).focus();
  await user.keyboard('{Enter}');
  expect(change).toHaveBeenCalledOnce();
  expect(change.mock.calls[0][0].detail).toEqual({
    topic: { uid: 'testing', label: 'Testing' },
    indicator: { uid: 'Mean Air Temperature', label: 'Mean Air Temperature' },
  });
  expect(screen.queryByRole('dialog')).toBeNull();
});

test('shows the current indicator details after the topic changes', async () => {
  const { rerender } = render(IndicatorPicker, propsFor('testing'));
  await fireEvent.click(screen.getByRole('button', { name: /^Indicator:/ }));
  await fireEvent.mouseOver(within(screen.getByRole('radio', { name: 'Mean Air Temperature' })).getByText('Mean Air Temperature'));
  expect(screen.getByRole('heading', { name: 'Mean Air Temperature' })).toBeTruthy();
  await fireEvent.click(screen.getByRole('button', { name: 'Close' }));

  const props = propsFor('heat-stress');
  await rerender(props);
  await fireEvent.click(screen.getByRole('button', { name: /^Indicator:/ }));

  expect(screen.getByRole('heading', { name: props.selected.label })).toBeTruthy();
  expect(screen.getByText('NUTS-2 regions')).toBeTruthy();
  expect(screen.queryByRole('heading', { name: 'Mean Air Temperature' })).toBeNull();
});

test('discards the topic and indicator when the dialog closes without Apply', async () => {
  const { component } = render(IndicatorPicker, propsFor('testing'));
  const change = vi.fn();
  component.$on('change', change);

  await fireEvent.click(screen.getByRole('button', { name: /^Indicator:/ }));
  await fireEvent.click(screen.getByRole('button', { name: 'Expand Heat stress' }));
  await fireEvent.click(screen.getByRole('radio', { name: 'High Heat Risk' }));
  expect(screen.getByRole('button', { name: 'Apply' })).toBeTruthy();
  await fireEvent.click(screen.getByRole('button', { name: 'Close' }));
  await fireEvent.click(screen.getByRole('button', { name: /^Indicator:/ }));

  expect(screen.getByRole('radio', { name: 'Maximum Air Temperature' }).getAttribute('aria-checked')).toBe('true');
  expect(screen.queryByRole('radio', { name: 'High Heat Risk' })).toBeNull();
  expect(screen.queryByRole('button', { name: 'Apply' })).toBeNull();
  expect(change).not.toHaveBeenCalled();
});

test('applies a topic without a map indicator', async () => {
  const props = propsFor('testing');
  props.topics = [...props.topics, { uid: 'charts-only', label: 'Charts only', indicators: [] }];
  const { component } = render(IndicatorPicker, props);
  const change = vi.fn();
  component.$on('change', change);

  await fireEvent.click(screen.getByRole('button', { name: /^Indicator:/ }));
  await fireEvent.click(screen.getByRole('button', { name: 'Expand Charts only' }));
  await fireEvent.click(screen.getByRole('radio', { name: 'Charts only charts' }));
  expect(screen.getByRole('radio', { name: 'Charts only charts' }).getAttribute('aria-checked')).toBe('true');
  expect(screen.getByText('This topic has charts but no map indicator.')).toBeTruthy();
  expect(change).not.toHaveBeenCalled();
  await fireEvent.click(screen.getByRole('button', { name: 'Apply' }));

  expect(change.mock.calls[0][0].detail).toEqual({ topic: { uid: 'charts-only', label: 'Charts only' }, indicator: undefined });
});

test('toggles a topic heading with Space inside the radio group', async () => {
  const user = userEvent.setup();
  render(IndicatorPicker, propsFor('testing'));
  await user.click(screen.getByRole('button', { name: /^Indicator:/ }));

  const heading = screen.getByRole('button', { name: 'Expand Heat stress' });
  heading.focus();
  await user.keyboard(' ');
  expect(screen.getByRole('button', { name: 'Collapse Heat stress' }).getAttribute('aria-expanded')).toBe('true');
  expect(screen.getByRole('radio', { name: 'High Heat Risk' })).toBeTruthy();
});

test('clears the search term when closing without Apply', async () => {
  render(IndicatorPicker, propsFor('testing'));
  await fireEvent.click(screen.getByRole('button', { name: /^Indicator:/ }));
  await fireEvent.input(screen.getByRole('searchbox'), { target: { value: 'risk' } });
  expect(screen.queryByRole('radio', { name: 'Maximum Air Temperature' })).toBeNull();

  await fireEvent.click(screen.getByRole('button', { name: 'Close' }));
  await fireEvent.click(screen.getByRole('button', { name: /^Indicator:/ }));

  expect(screen.getByRole('searchbox').value).toBe('');
  expect(screen.getByRole('radio', { name: 'Maximum Air Temperature' })).toBeTruthy();
});

test('falls back to staged details when a previewed row blurs, collapses, or is filtered out', async () => {
  render(IndicatorPicker, propsFor('testing'));
  await fireEvent.click(screen.getByRole('button', { name: /^Indicator:/ }));
  await fireEvent.click(screen.getByRole('button', { name: 'Expand Heat stress' }));
  const heatRisk = screen.getByRole('radio', { name: 'High Heat Risk' });
  await fireEvent.focus(heatRisk);
  expect(screen.getByRole('heading', { name: 'High Heat Risk' })).toBeTruthy();

  await fireEvent.blur(heatRisk);
  await fireEvent.click(screen.getByRole('button', { name: 'Collapse Heat stress' }));
  expect(screen.getByRole('heading', { name: 'Maximum Air Temperature' })).toBeTruthy();

  await fireEvent.mouseOver(within(screen.getByRole('radio', { name: 'Mean Air Temperature' })).getByText('Mean Air Temperature'));
  expect(screen.getByRole('heading', { name: 'Mean Air Temperature' })).toBeTruthy();
  await fireEvent.input(screen.getByRole('searchbox'), { target: { value: 'risk' } });
  expect(screen.getByRole('heading', { name: 'Maximum Air Temperature' })).toBeTruthy();
});

test('keeps search tooltip titles plain and escapes HTML in topic and indicator labels', async () => {
  const props = propsFor('testing');
  props.topics = [
    ...props.topics,
    {
      uid: 'unsafe',
      label: 'Unsafe <img src=x onerror=alert(1)>',
      indicators: [{ name: 'Heat <img src=x onerror=alert(2)> risk', variable: 'Heat|Risk', type: 'choropleth', europeLevel: 'NUTS2', level: 'NUTS2' }],
    },
  ];
  const { container } = render(IndicatorPicker, props);
  await fireEvent.click(screen.getByRole('button', { name: /^Indicator:/ }));
  await fireEvent.input(screen.getByRole('searchbox'), { target: { value: 'Heat' } });

  const item = within(screen.getByRole('radio', { name: 'Heat <img src=x onerror=alert(2)> risk' })).getByText((_, el) => el?.hasAttribute?.('title'));
  expect(item.getAttribute('title')).toBe('Heat <img src=x onerror=alert(2)> risk');
  expect(item.getAttribute('title')).not.toContain('<mark>');
  expect(container.querySelector('img')).toBeNull();
});
