import { Image } from "expo-image";
import { useRouter } from "expo-router";
import { useState } from "react";
import { StyleSheet } from "react-native";
import { ProfileChip } from "@/components/account/profile-chip";
import { ProfileIdentity } from "@/components/account/profile-identity";
import { ProfilePortraitSlot } from "@/components/account/profile-portrait-slot";
import { MainHeader } from "@/components/main-header";
import { profileInitial } from "@/components/profile-initial";
import { NewButton } from "@/components/ui/new-button";
import { useProfile } from "@/features/account/api";
import { useAuthStore, useIsSignedOut } from "@/features/account/auth-store";
import { PseudoSheet } from "@/features/account/components/pseudo-sheet";
import {
  PROFILE_CLOSE_LABEL,
  PROFILE_TITLE,
  SIGN_IN_CHIP_LABEL,
} from "@/features/account/constants";
import { useSignInStore } from "@/features/account/sign-in-store";
import { avatarUrlOf, fullNameOf } from "@/features/account/user-metadata";
import { COLORS, SPACE } from "@/theme/tokens";
// The pseudo is the Competition name, so the Competition medal sits beside it.
import { MEDAL_IMAGE } from "@/utils/assets";

export const ProfileHeader = () => {
  const router = useRouter();
  const user = useAuthStore((state) => state.session?.user);
  const isSignedOut = useIsSignedOut();
  const playerId = user?.id;
  const profile = useProfile(playerId);
  const openSignIn = useSignInStore((state) => state.open);
  const [pseudoVisible, setPseudoVisible] = useState(false);

  const name = isSignedOut ? PROFILE_TITLE : (fullNameOf(user) ?? profile.data?.pseudo ?? "");

  return (
    <>
      <MainHeader isDark={false} paperColor={COLORS.catchupMist} subHeader={null}>
        <ProfilePortraitSlot
          photoUrl={avatarUrlOf(user) ?? null}
          initial={profileInitial(profile.data?.pseudo)}
          isSignedOut={isSignedOut}
        />

        <ProfileIdentity name={name}>
          {isSignedOut ? (
            <ProfileChip label={SIGN_IN_CHIP_LABEL} onPress={openSignIn} />
          ) : profile.data ? (
            <>
              <ProfileChip label={profile.data.pseudo} onPress={() => setPseudoVisible(true)} />
              <Image source={MEDAL_IMAGE} style={styles.medal} contentFit="contain" />
            </>
          ) : null}
        </ProfileIdentity>

        <NewButton
          layout="hug"
          shape="rounded"
          tone="default"
          disabled={false}
          pending={false}
          icon="close"
          label={null}
          accessibilityLabel={PROFILE_CLOSE_LABEL}
          onPress={() => router.back()}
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
  medal: {
    width: SPACE.md,
    aspectRatio: 237 / 393,
    marginBottom: -SPACE.xxs,
  },
});
