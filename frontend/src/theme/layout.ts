/**
 * Bottom padding for a tab screen's scrolling content.
 *
 * The native tab bar is drawn *over* the screen: expo-router's NativeTabs never
 * insets content for it, and the app's only SafeAreaProvider sits above the tab
 * navigator (app/_layout.tsx), so `useSafeAreaInsets().bottom` reports the home
 * indicator alone. Without this the tail of a long list sits behind the bar with
 * nothing left to scroll.
 *
 * Sized to clear iOS's 49pt bar plus a 34pt home indicator with room over —
 * overshooting only leaves harmless scroll slack, undershooting hides rows.
 */
export const BOTTOM_NAV_CLEARANCE = 'pb-28';
