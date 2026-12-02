import { useRouter } from "expo-router";
import { useState } from "react";
import { StyleSheet, Text } from "react-native";
import { ProfileChip } from "@/components/account/profile-chip";
import { ProfileIdentity } from "@/components/account/profile-identity";
import { ProfilePortraitSlot } from "@/components/account/profile-portrait-slot";
import { MainHeader } from "@/components/main-header";
import { MainSubHeader } from "@/components/main-sub-header";
import { PlayerGreeting } from "@/components/player-greeting";
import { ProfileAvatar } from "@/components/profile-avatar";
import { profileInitial } from "@/components/profile-initial";
import { NewButton } from "@/components/ui/new-button";
import { useProfile } from "@/features/account/api";
import { useAuthStore, useIsSignedOut } from "@/features/account/auth-store";
import { PseudoSheet } from "@/features/account/components/pseudo-sheet";
import { PROFILE_TITLE, SIGN_IN_CHIP_LABEL } from "@/features/account/constants";
import { useSignInStore } from "@/features/account/sign-in-store";
import { avatarUrlOf } from "@/features/account/user-metadata";
import { HOME_TAB_LABEL, HOME_TITLE } from "@/features/quiz/constants";
import { WORLD_TAB_LABEL, WORLD_TITLE } from "@/features/world/constants";
import { TEXT } from "@/theme/text";
import { COLORS } from "@/theme/tokens";

export const WORLD_PATH = "/world";

interface PlayerHeaderProps {
  isWorld: boolean;
}

export const PlayerHeader = ({ isWorld }: PlayerHeaderProps) => {
  const router = useRouter();
  const user = useAuthStore((state) => state.session?.user);
  const isSignedOut = useIsSignedOut();
  const playerId = user?.id;
  const profile = useProfile(playerId);
  const openSignIn = useSignInStore((state) => state.open);
  const [pseudoVisible, setPseudoVisible] = useState(false);

  return (
    <>
      <MainHeader
        isDark={isWorld}
        paperColor={isWorld ? COLORS.ink : COLORS.background}
        subHeader={
          <MainSubHeader>
            <Text style={styles.title} numberOfLines={2}>
              {isWorld ? WORLD_TITLE : HOME_TITLE}
            </Text>
          </MainSubHeader>
        }
      >
        {isSignedOut ? (
          <>
            <ProfilePortraitSlot photoUrl={null} initial={null} isSignedOut />
            <ProfileIdentity name={isWorld ? WORLD_TAB_LABEL : HOME_TAB_LABEL}>
              <ProfileChip label={SIGN_IN_CHIP_LABEL} onPress={openSignIn} />
            </ProfileIdentity>
          </>
        ) : (
          <>
            <ProfileAvatar
              photoUrl={avatarUrlOf(user) ?? null}
              initial={profileInitial(profile.data?.pseudo)}
            />
            <PlayerGreeting isWorld={isWorld} onPseudoPress={() => setPseudoVisible(true)} />
          </>
        )}

        <NewButton
          layout="hug"
          shape="rounded"
          tone="default"
          disabled={false}
          pending={false}
          icon="menu"
          label={null}
          accessibilityLabel={PROFILE_TITLE}
          onPress={() => router.push("/profile")}
        />
      </MainHeader>

      {playerId === undefined ? null : (
        <PseudoSheet
          playerId={playerId}
          visible={pseudoVisible}
          onDismiss={() => setPseudoVisible(false)}
        />
      )}
    </>
  );
};

const styles = StyleSheet.create({
  title: { ...TEXT.mainSubHeaderTitle, color: COLORS.ink },
});
