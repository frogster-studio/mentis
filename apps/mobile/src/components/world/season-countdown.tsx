import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import {
  SEASON_DAYS_LABEL,
  SEASON_END_LABEL,
  SEASON_HOURS_LABEL,
  SEASON_MINUTES_LABEL,
} from "@/features/world/constants";
import { monthTimeLeft } from "@/features/world/season-calendar";
import { TEXT } from "@/theme/text";
import { COLORS, SPACE } from "@/theme/tokens";

const REFRESH_MS = 60000;

export const SeasonCountdown = () => {
  const [now, setNow] = useState(() => new Date());
  useFocusEffect(
    useCallback(() => {
      setNow(new Date());
      const interval = setInterval(() => setNow(new Date()), REFRESH_MS);
      return () => clearInterval(interval);
    }, []),
  );
  const { days, hours, minutes } = monthTimeLeft(now);

  return (
    <View style={styles.row}>
      <MaterialCommunityIcons name="timer-sand" size={TEXT.caption.fontSize} color={COLORS.face} />
      <Text style={styles.label}>
        {SEASON_END_LABEL}{" "}
        <Text style={styles.strong}>
          {days > 0
            ? `${days} ${SEASON_DAYS_LABEL} ${hours} ${SEASON_HOURS_LABEL}`
            : `${hours} ${SEASON_HOURS_LABEL} ${minutes} ${SEASON_MINUTES_LABEL}`}
        </Text>
      </Text>
    </View>
  );
};

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "flex-end",
    gap: SPACE.xs,
  },
  label: { ...TEXT.caption, color: COLORS.face, marginRight: SPACE.xs, marginBottom: SPACE.xxs },
  strong: TEXT.captionStrong,
});
