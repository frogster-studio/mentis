import type { PropsWithChildren } from "react";
import { StyleSheet, Text, View } from "react-native";
import { TEXT } from "@/theme/text";
import { COLORS, SPACE } from "@/theme/tokens";

interface ProfileIdentityProps {
  name: string;
}

export const ProfileIdentity = ({ name, children }: PropsWithChildren<ProfileIdentityProps>) => {
  return (
    <View style={styles.identity}>
      <Text style={styles.name} numberOfLines={1}>
        {name}
      </Text>
      <View style={styles.chipRow}>{children}</View>
    </View>
  );
};

const styles = StyleSheet.create({
  identity: {
    flex: 1,
    gap: SPACE.xxs,
    paddingHorizontal: SPACE.md,
  },
  name: {
    ...TEXT.rowTitle,
    color: COLORS.ink,
  },
  chipRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: SPACE.xxs,
    minHeight: SPACE.xl,
  },
});
