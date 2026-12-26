import { formatDateDisplay, formatDateOnly, parseDateOnly } from '@/lib/date';
import {
  buildMonths,
  monthsApart,
  quickDates,
  startOfDay,
  WEEKDAY_LABELS,
  type QuickDateKey,
} from '@/lib/quickDates';
import { colors, moduleAccents, type ModuleAccentKey } from '@/theme/colors';
import { moduleClassNames } from '@/theme/moduleClassNames';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useMemo, useRef, useState, type ComponentProps } from 'react';
import {
  Modal as RNModal,
  Pressable,
  ScrollView,
  Text,
  useWindowDimensions,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';

/** How far ahead the calendar scrolls before it stops; a due date further out than
 * this is still reachable — the range always stretches to include the current value. */
const MONTHS_AHEAD = 12;

/** Fixed row heights, so month offsets can be summed up front (for the ‹ › jumps and
 * the sticky header) instead of waiting on onLayout for every block. */
const WEEK_ROW_HEIGHT = 44;
const MONTH_LABEL_HEIGHT = 34;

interface QuickIconSpec {
  name: ComponentProps<typeof Ionicons>['name'];
  color: string;
}

const QUICK_ICONS: Record<QuickDateKey, QuickIconSpec> = {
  today: { name: 'calendar-clear-outline', color: colors.progress.green },
  tomorrow: { name: 'sunny-outline', color: colors.progress.yellow },
  weekend: { name: 'bed-outline', color: colors.water.default },
  'next-week': { name: 'play-forward-outline', color: moduleAccents.goals.default },
};

interface DueDatePickerProps {
  /** Current due date as 'YYYY-MM-DD', or null when the task has none. */
  value: string | null;
  /** Fires with the chosen date, or null for "No date"; the picker closes itself straight after. */
  onSelect: (value: string | null) => void;
  onClose: () => void;
  accent?: ModuleAccentKey;
}

export function DueDatePicker({ value, onSelect, onClose, accent = 'tasks' }: DueDatePickerProps) {
  const accentClasses = moduleClassNames[accent];
  const { height: windowHeight } = useWindowDimensions();

  const scrollRef = useRef<ScrollView>(null);
  const didInitialScroll = useRef(false);

  const today = useMemo(() => startOfDay(new Date()), []);
  const todayIso = formatDateOnly(today);
  const options = useMemo(() => quickDates(today), [today]);

  const months = useMemo(() => {
    const selected = value ? parseDateOnly(value) : null;
    // A due date already set in the past (or beyond the year ahead) has to be on
    // screen for the calendar to be able to show it as selected, so the range grows
    // in whichever direction it needs to rather than being a fixed window.
    const backwards = selected ? Math.min(0, monthsApart(today, selected)) : 0;
    const first = new Date(today.getFullYear(), today.getMonth() + backwards, 1);
    const forwards = selected ? Math.max(MONTHS_AHEAD, monthsApart(first, selected)) : MONTHS_AHEAD;
    return buildMonths(first, monthsApart(first, today) + forwards + 1);
  }, [today, value]);

  const offsets = useMemo(() => {
    let y = 0;
    return months.map((month, index) => {
      const top = y;
      // The first month's name is already in the sticky header above the grid.
      y += (index === 0 ? 0 : MONTH_LABEL_HEIGHT) + month.weeks.length * WEEK_ROW_HEIGHT;
      return top;
    });
  }, [months]);

  const todayIndex = useMemo(
    () => months.findIndex((month) => month.year === today.getFullYear() && month.month === today.getMonth()),
    [months, today],
  );
  const selectedIndex = useMemo(() => {
    if (!value) return -1;
    const date = parseDateOnly(value);
    return months.findIndex((month) => month.year === date.getFullYear() && month.month === date.getMonth());
  }, [months, value]);

  const [visibleIndex, setVisibleIndex] = useState(Math.max(selectedIndex, 0));

  // Whatever's left after the quick options and the surrounding chrome, kept inside
  // bounds that still show four-ish weeks on a short screen without swallowing a tall one.
  const calendarHeight = Math.max(176, Math.min(308, windowHeight - (242 + (options.length + 1) * 44)));

  function handleScroll(event: NativeSyntheticEvent<NativeScrollEvent>) {
    const y = event.nativeEvent.contentOffset.y;
    let next = 0;
    for (let i = 0; i < offsets.length; i += 1) {
      if (offsets[i] <= y + 12) next = i;
    }
    if (next !== visibleIndex) setVisibleIndex(next);
  }

  function scrollToMonth(index: number, animated = true) {
    const clamped = Math.max(0, Math.min(months.length - 1, index));
    scrollRef.current?.scrollTo({ y: offsets[clamped], animated });
    setVisibleIndex(clamped);
  }

  function handleContentSizeChange() {
    if (didInitialScroll.current) return;
    didInitialScroll.current = true;
    if (selectedIndex > 0) scrollToMonth(selectedIndex, false);
  }

  function choose(next: string | null) {
    onSelect(next);
    onClose();
  }

  return (
    <RNModal visible transparent onRequestClose={onClose}>
      <Pressable className="flex-1 items-center justify-center bg-black/60 p-4" onPress={onClose}>
        {/* Swallows taps that land on the card so they don't reach the dismissing backdrop. */}
        <Pressable
          className="max-h-full w-full max-w-md overflow-hidden rounded-lg bg-surface-raised"
          onPress={() => {}}>
          <View className="flex-row items-center justify-between border-b border-border-subtle px-4 py-3">
            <View className={`rounded px-2 py-1 ${value ? accentClasses.bgSubtle : 'bg-surface'}`}>
              <Text className={`text-sm font-medium ${value ? accentClasses.text : 'text-ink-muted'}`}>
                {value ? formatDateDisplay(value) : 'No date'}
              </Text>
            </View>
            <Pressable onPress={onClose} hitSlop={8}>
              <Ionicons name="close" size={20} color={colors.inkMuted} />
            </Pressable>
          </View>

          <View className="px-2 py-2">
            {options.map((option) => (
              <Pressable
                key={option.key}
                onPress={() => choose(option.iso)}
                className="h-11 flex-row items-center gap-3 rounded-md px-2">
                <QuickIcon optionKey={option.key} day={today.getDate()} />
                <Text className="flex-1 text-[15px] font-medium text-ink">{option.label}</Text>
                <Text className="text-sm text-ink-muted">{option.hint}</Text>
              </Pressable>
            ))}
            <Pressable
              onPress={() => choose(null)}
              className="h-11 flex-row items-center gap-3 rounded-md px-2">
              <View className="h-6 w-6 items-center justify-center">
                <Ionicons name="ban-outline" size={20} color={colors.inkFaint} />
              </View>
              <Text className="flex-1 text-[15px] font-medium text-ink">No Date</Text>
            </Pressable>
          </View>

          <View className="border-t border-border-subtle">
            <View className="flex-row items-center justify-between px-4 pb-1 pt-3">
              <Text className="text-sm font-semibold text-ink">{months[visibleIndex]?.label}</Text>
              <View className="flex-row items-center gap-5">
                <Pressable onPress={() => scrollToMonth(visibleIndex - 1)} hitSlop={8}>
                  <Ionicons name="chevron-back" size={18} color={colors.inkMuted} />
                </Pressable>
                <Pressable onPress={() => scrollToMonth(todayIndex)} hitSlop={8}>
                  <Ionicons name="ellipse-outline" size={16} color={colors.inkMuted} />
                </Pressable>
                <Pressable onPress={() => scrollToMonth(visibleIndex + 1)} hitSlop={8}>
                  <Ionicons name="chevron-forward" size={18} color={colors.inkMuted} />
                </Pressable>
              </View>
            </View>

            <View className="flex-row px-2 pb-1">
              {WEEKDAY_LABELS.map((label, index) => (
                <Text key={index} className="flex-1 text-center text-xs text-ink-faint">
                  {label}
                </Text>
              ))}
            </View>

            <ScrollView
              ref={scrollRef}
              style={{ height: calendarHeight }}
              // Horizontal only: any vertical padding here would shift every month
              // block off the offsets computed above.
              contentContainerClassName="px-2"
              scrollEventThrottle={16}
              onScroll={handleScroll}
              onContentSizeChange={handleContentSizeChange}>
              {months.map((month, index) => (
                <View key={`${month.year}-${month.month}`}>
                  {index > 0 && (
                    <View className="justify-end pb-1" style={{ height: MONTH_LABEL_HEIGHT }}>
                      <Text className="px-2 text-sm font-semibold text-ink-muted">{month.shortLabel}</Text>
                    </View>
                  )}
                  {month.weeks.map((week, weekIndex) => (
                    <View key={weekIndex} className="flex-row" style={{ height: WEEK_ROW_HEIGHT }}>
                      {week.map((iso, dayIndex) => {
                        if (!iso) return <View key={dayIndex} className="flex-1" />;
                        const isSelected = iso === value;
                        const isToday = iso === todayIso;
                        return (
                          <Pressable
                            key={dayIndex}
                            onPress={() => choose(iso)}
                            className="flex-1 items-center justify-center">
                            <View
                              className={`h-9 w-9 items-center justify-center rounded-full ${
                                isSelected ? accentClasses.bgStrong : ''
                              }`}>
                              <Text
                                className={`text-sm ${
                                  isSelected
                                    ? 'font-semibold text-on-accent'
                                    : isToday
                                      ? `font-semibold ${accentClasses.text}`
                                      : iso < todayIso
                                        ? 'text-ink-faint'
                                        : 'text-ink'
                                }`}>
                                {Number(iso.slice(8))}
                              </Text>
                            </View>
                          </Pressable>
                        );
                      })}
                    </View>
                  ))}
                </View>
              ))}
              <View style={{ height: WEEK_ROW_HEIGHT }} />
            </ScrollView>
          </View>
        </Pressable>
      </Pressable>
    </RNModal>
  );
}

/** "Today" carries the actual date inside its calendar glyph, the way a desk calendar does. */
function QuickIcon({ optionKey, day }: { optionKey: QuickDateKey; day: number }) {
  const { name, color } = QUICK_ICONS[optionKey];
  return (
    <View className="h-6 w-6 items-center justify-center">
      <Ionicons name={name} size={21} color={color} />
      {optionKey === 'today' && (
        <Text
          style={{ position: 'absolute', top: 9, fontSize: 9, lineHeight: 10, fontWeight: '700', color }}>
          {day}
        </Text>
      )}
    </View>
  );
}
