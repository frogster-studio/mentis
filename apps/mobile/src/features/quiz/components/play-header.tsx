import { Image } from "expo-image";
import { StyleSheet, View } from "react-native";
import { NewButton } from "@/components/ui/new-button";
import { PlayCountdown } from "@/features/quiz/components/play-countdown";
import { remainingSeconds } from "@/features/quiz/countdown";
import { SPACE } from "@/theme/tokens";
import { MEDAL_IMAGE } from "@/utils/assets";

const MEDAL_WIDTH = 60;
// The shadow trails right, so the medal itself sits at 84 of the image's 237 px.
const MEDAL_SHADOW_SHIFT = MEDAL_WIDTH * (0.5 - 84 / 237);

export interface PlayHeaderProps {
  showMedal: boolean;
  endsAt: number;
  now: number;
  countdownFrozen: boolean;
  quitLabel: string;
  onQuit: () => void;
}

export const PlayHeader = ({
  showMedal,
  endsAt,
  now,
  countdownFrozen,
  quitLabel,
  onQuit,
}: PlayHeaderProps) => {
  return (
    <View style={styles.row}>
      {showMedal ? (
        <View pointerEvents="none" style={styles.medalSlot}>
          <Image source={MEDAL_IMAGE} contentFit="contain" style={styles.medal} />
        </View>
      ) : null}
      <PlayCountdown seconds={remainingSeconds(endsAt, now)} frozen={countdownFrozen} />
      <View style={styles.spacer} />
      <NewButton
        layout="hug"
        shape="rounded"
        tone="default"
        icon="close"
        label={null}
        accessibilityLabel={quitLabel}
        onPress={onQuit}
        disabled={false}
        pending={false}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: SPACE.lg,
    paddingTop: SPACE.lg,
    gap: SPACE.md,
  },
  spacer: {
    flex: 1,
  },
  medalSlot: {
    position: "absolute",
    top: -SPACE.sm,
    left: 0,
    right: 0,
    alignItems: "center",
  },
  medal: {
    width: MEDAL_WIDTH,
    aspectRatio: 237 / 393,
    transform: [{ translateX: MEDAL_SHADOW_SHIFT }],
  },
});
