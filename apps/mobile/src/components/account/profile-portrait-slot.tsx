import { StyleSheet, View } from "react-native";
import FastSquircleView from "react-native-fast-squircle";
import { Squircle } from "@/components/ui/squircle";
import { PRESS_DEPTH } from "@/components/ui/use-press-sink";
import {
  ProfilePortrait,
  type ProfilePortraitProps,
} from "@/features/account/components/profile-portrait";
import { COLORS, CONTROL_SQUARE_SIZE, RADIUS } from "@/theme/tokens";

export const ProfilePortraitSlot = ({ photoUrl, initial, isSignedOut }: ProfilePortraitProps) => {
  return (
    <View style={styles.slot}>
      <Squircle
        radius={RADIUS.base}
        corners="all"
        color={COLORS.ink}
        borderColor={null}
        borderWidth={null}
        style={styles.edge}
      />
      <FastSquircleView style={styles.portrait}>
        <ProfilePortrait photoUrl={photoUrl} initial={initial} isSignedOut={isSignedOut} />
      </FastSquircleView>
    </View>
  );
};

const styles = StyleSheet.create({
  slot: {
    width: CONTROL_SQUARE_SIZE,
    height: CONTROL_SQUARE_SIZE + PRESS_DEPTH,
  },
  edge: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    height: CONTROL_SQUARE_SIZE,
  },
  portrait: {
    width: CONTROL_SQUARE_SIZE,
    height: CONTROL_SQUARE_SIZE,
    borderRadius: RADIUS.base,
    borderWidth: 1,
    borderColor: COLORS.ink,
    overflow: "hidden",
  },
});
