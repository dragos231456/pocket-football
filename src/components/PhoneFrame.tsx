import { createContext, useContext, type ReactNode } from 'react';
import { Platform, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { audio } from '../audio/audio';
import { colors } from '../theme';

/** Landscape phone shape used on web (a modern iPhone is about 19.5 : 9). */
const PHONE_RATIO = 19.5 / 9;
/** Design height everything is sized against; `unit` = actual height / this. */
const DESIGN_HEIGHT = 390;
/** Width of the dark phone bezel drawn around the screen on web. */
const WEB_BEZEL = 10;

type FrameSize = { width: number; height: number; unit: number };

const FrameContext = createContext<FrameSize>({ width: 844, height: 390, unit: 1 });

/** Size of the phone screen area, and `unit` for scaling text and spacing. */
export function useFrame(): FrameSize {
  return useContext(FrameContext);
}

/**
 * On iOS the game fills the screen inside the safe area (notch, home bar).
 * On web it is drawn inside a landscape-phone-shaped box, scaled to fit the
 * browser window, so development on web shows the same layout as the phone.
 */
export function PhoneFrame({ children }: { children: ReactNode }) {
  const win = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const isWeb = Platform.OS === 'web';

  let width: number;
  let height: number;
  if (isWeb) {
    const pad = Math.min(32, win.width * 0.03) + WEB_BEZEL;
    const availW = win.width - pad * 2;
    const availH = win.height - pad * 2;
    width = Math.min(availW, availH * PHONE_RATIO);
    height = width / PHONE_RATIO;
  } else {
    width = win.width - insets.left - insets.right;
    height = win.height - insets.top - insets.bottom;
  }
  width = Math.max(1, Math.floor(width));
  height = Math.max(1, Math.floor(height));
  const size: FrameSize = { width, height, unit: height / DESIGN_HEIGHT };

  return (
    <View
      style={[styles.outer, isWeb ? styles.outerWeb : null]}
      onStartShouldSetResponderCapture={() => {
        audio.userGesture();
        return false;
      }}
    >
      <View
        style={[
          styles.screen,
          { width, height },
          isWeb ? { borderRadius: 30 * size.unit + WEB_BEZEL, borderWidth: WEB_BEZEL } : null,
          !isWeb ? { marginLeft: insets.left - insets.right, marginTop: insets.top - insets.bottom } : null,
        ]}
      >
        <FrameContext.Provider value={size}>{children}</FrameContext.Provider>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  outer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.bgDeep,
    // On web, dragging the mouse would otherwise select text; pressing on that
    // selection starts a browser drag that cancels the next aim.
    userSelect: 'none',
  },
  outerWeb: {
    backgroundColor: '#05090b',
  },
  screen: {
    overflow: 'hidden',
    backgroundColor: colors.bg,
    borderColor: '#111',
    boxSizing: 'content-box',
  },
});
