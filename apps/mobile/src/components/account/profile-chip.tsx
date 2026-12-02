import { Pressable, StyleSheet, Text } from "react-native";
import { Squircle } from "@/components/ui/squircle";
import { TEXT } from "@/theme/text";
import { COLORS, PRESSED, RADIUS, SPACE } from "@/theme/tokens";

const CHIP_TINT = "14";

interface ProfileChipProps {
  label: string;
  onPress: () => void;
}

export const ProfileChip = ({ label, onPress }: ProfileChipProps) => {
  return (
    <Pressable style={({ pressed }) => pressed && styles.pressed} onPress={onPress}>
      <Squircle
        radius={RADIUS.sm}
        corners="all"
        color={`${COLORS.ink}${CHIP_TINT}`}
        borderColor={null}
        borderWidth={null}
        style={styles.chip}
      >
        <Text style={styles.label}>{label}</Text>
      </Squircle>
    </Pressable>
  );
};

const styles = StyleSheet.create({
  chip: {
    paddingHorizontal: SPACE.xs,
    paddingVertical: SPACE.xxs,
  },
  label: {
    ...TEXT.smallText,
    color: COLORS.ink,
  },
  pressed: PRESSED,
});
