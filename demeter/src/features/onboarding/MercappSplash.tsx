import { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';
import { colors, fonts, motion, space } from '../../shared/theme';
import { BrandLogo } from '../../shared/assets';
import { useReducedMotion } from '../../shared/modalMotion';
import { uiCopy } from '../../shared/uiCopy';

type Props = { onDone: () => void };

const EASE_OUT = Easing.bezier(...motion.easeOut);

export function MercappSplash({ onDone }: Props) {
  const reduceMotion = useReducedMotion();
  const logo = useRef(new Animated.Value(0)).current;
  const tag = useRef(new Animated.Value(0)).current;
  const exit = useRef(new Animated.Value(1)).current;
  const doneRef = useRef(false);

  useEffect(() => {
    logo.setValue(0);
    tag.setValue(0);
    exit.setValue(1);

    const animate = (value: Animated.Value, toValue: number, duration: number) =>
      Animated.timing(value, { toValue, duration, easing: EASE_OUT, useNativeDriver: true });

    const seq = Animated.sequence([
      Animated.parallel([
        animate(logo, 1, reduceMotion ? 180 : 520),
        Animated.sequence([
          Animated.delay(reduceMotion ? 0 : 180),
          animate(tag, 1, reduceMotion ? 180 : 400),
        ]),
      ]),
      Animated.delay(650),
      animate(exit, 0, 240),
    ]);
    seq.start(({ finished }) => {
      if (finished && !doneRef.current) {
        doneRef.current = true;
        onDone();
      }
    });
    return () => seq.stop();
  }, [reduceMotion, onDone, logo, tag, exit]);

  return (
    <View
      style={styles.root}
      pointerEvents="auto"
      accessibilityViewIsModal
      accessibilityLabel={uiCopy.common.loadingBrand}
    >
      <Animated.View
        style={[
          styles.content,
          {
            opacity: exit,
            transform: reduceMotion ? [] : [
              { translateY: exit.interpolate({ inputRange: [0, 1], outputRange: [-6, 0] }) },
            ],
          },
        ]}
      >
        <Animated.View
          style={{
            opacity: logo,
            transform: reduceMotion ? [] : [
              { translateY: logo.interpolate({ inputRange: [0, 1], outputRange: [12, 0] }) },
              { scale: logo.interpolate({ inputRange: [0, 1], outputRange: [0.94, 1] }) },
            ],
          }}
        >
          <BrandLogo width={248} />
        </Animated.View>
        <Animated.View
          style={{
            opacity: tag,
            transform: reduceMotion ? [] : [
              { translateY: tag.interpolate({ inputRange: [0, 1], outputRange: [8, 0] }) },
            ],
          }}
        >
          <Text style={styles.tag}>{uiCopy.common.tagline}</Text>
        </Animated.View>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    ...StyleSheet.absoluteFill,
    zIndex: 100,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.bg,
  },
  content: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.md,
    paddingHorizontal: space.lg,
  },
  tag: {
    color: colors.secondary,
    fontFamily: fonts.medium,
    fontSize: 15,
    textAlign: 'center',
  },
});
