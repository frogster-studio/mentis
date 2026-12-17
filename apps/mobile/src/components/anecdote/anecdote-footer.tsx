import { StyleSheet, Text, View } from "react-native";
import { ANECDOTE_LABEL } from "@/features/anecdote/constants";
import { TEXT } from "@/theme/text";
import { COLORS, SPACE } from "@/theme/tokens";

export interface AnecdoteFooterProps {
  position: number;
  total: number;
}

export const AnecdoteFooter = ({ position, total }: AnecdoteFooterProps) => {
  return (
    <View style={styles.root}>
      <Text style={styles.label}>{ANECDOTE_LABEL}</Text>
      <View style={styles.pagination}>
        <Text style={styles.paginationText}>{`${position + 1}/${total}`}</Text>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  root: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: SPACE.sm,
    paddingTop: SPACE.sm,
    borderTopWidth: 1,
    borderTopColor: COLORS.stroke,
  },
  pagination: {
    ...StyleSheet.absoluteFill,
    top: SPACE.sm,
    alignItems: "center",
    justifyContent: "center",
  },
  label: { ...TEXT.anecdoteLabel, color: COLORS.inkMuted, textTransform: "uppercase" },
  paginationText: { ...TEXT.smallTextStrong, color: COLORS.inkMuted },
});
