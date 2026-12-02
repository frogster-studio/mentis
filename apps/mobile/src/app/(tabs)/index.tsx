import { Redirect } from "expo-router";
import { StyleSheet, Text } from "react-native";
import { ScrollView } from "react-native-gesture-handler";
import { AnecdoteCard } from "@/components/anecdote/anecdote-card";
import { DevResetAnecdotes } from "@/components/anecdote/dev-reset-anecdotes";
import { useBottomTabBarHeight } from "@/components/bottom-tab-bar";
import { useMainHeaderHeight } from "@/components/main-header";
import { useOnboardingStore } from "@/features/onboarding/store";
import { PracticeCard } from "@/features/quiz/components/practice-card";
import { HOME_TITLE } from "@/features/quiz/constants";
import { TEXT } from "@/theme/text";
import { COLORS, SPACE } from "@/theme/tokens";

export default function Page() {
  const hasOnboarded = useOnboardingStore((state) => state.hasOnboarded);
  const headerHeight = useMainHeaderHeight();
  const tabBarHeight = useBottomTabBarHeight();

  if (!hasOnboarded) {
    return <Redirect href="/onboarding" />;
  }

  return (
    <ScrollView
      showsVerticalScrollIndicator={false}
      contentContainerStyle={{ paddingTop: headerHeight + SPACE.lg, paddingBottom: tabBarHeight }}
    >
      <Text style={styles.title}>{HOME_TITLE}</Text>
      <AnecdoteCard />
      <PracticeCard />
      <DevResetAnecdotes />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  title: {
    ...TEXT.mainSubHeaderTitle,
    color: COLORS.ink,
    marginHorizontal: SPACE.lg,
    marginVertical: SPACE.sm,
    textAlign: "center",
  },
});
