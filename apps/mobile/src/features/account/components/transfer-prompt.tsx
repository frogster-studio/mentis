import { useMutation } from "@tanstack/react-query";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { NewButton } from "@/components/ui/new-button";
import { Sheet } from "@/components/ui/sheet";
import { useAuthStore } from "@/features/account/auth-store";
import {
  TRANSFER_ACCEPT_LABEL,
  TRANSFER_DECLINE_LABEL,
  TRANSFER_ERROR,
  TRANSFER_MESSAGE,
  TRANSFER_TITLE,
} from "@/features/account/constants";
import { useTransferPreviewStore } from "@/features/account/transfer-preview-store";
import { useStatsStore } from "@/features/quiz/stats-store";
import { shouldOfferTransfer } from "@/features/quiz/stats-transfer";
import { useTransferStore } from "@/features/quiz/transfer-store";
import { transferDeviceStats } from "@/features/quiz/transfer-sync";
import { TEXT } from "@/theme/text";
import { COLORS, CONTROL_HEIGHT, PRESSED, SPACE } from "@/theme/tokens";

export const TransferPrompt = () => {
  const playerId = useAuthStore((state) => state.session?.user.id);
  const deviceStats = useStatsStore((state) => state.stats);
  const dormant = useTransferStore((state) => state.dormant);
  const transferred = useTransferStore((state) => state.transferred);
  const decline = useTransferStore((state) => state.decline);
  const isPreview = useTransferPreviewStore((state) => state.visible);
  const closePreview = useTransferPreviewStore((state) => state.close);
  // Success empties the device world, the predicate flips false, and this sheet closes itself.
  const transfer = useMutation({ mutationFn: transferDeviceStats });

  const visible =
    isPreview || (playerId !== undefined && shouldOfferTransfer(deviceStats, dormant, transferred));
  const onDecline = isPreview ? closePreview : decline;

  const onAccept = () => {
    if (isPreview) {
      closePreview();
      return;
    }
    if (playerId === undefined) {
      return;
    }
    transfer.mutate(playerId);
  };

  return (
    <Sheet
      visible={visible}
      isBare={false}
      title={TRANSFER_TITLE}
      message={TRANSFER_MESSAGE}
      // Dismissing is a reversible decline, never a silent accept — and mid-push nothing dismisses.
      dismissible={!transfer.isPending}
      onDismiss={onDecline}
    >
      {transfer.isError ? <Text style={styles.error}>{TRANSFER_ERROR}</Text> : null}
      <View style={styles.actions}>
        <NewButton
          onPress={onAccept}
          layout="block"
          shape="full"
          tone="gradient-primary"
          disabled={false}
          pending={transfer.isPending}
          icon={null}
          label={TRANSFER_ACCEPT_LABEL}
          accessibilityLabel={null}
        />
        <Pressable
          onPress={onDecline}
          disabled={transfer.isPending}
          accessibilityRole="button"
          style={({ pressed }) => [styles.decline, pressed && styles.pressed]}
        >
          <Text style={styles.declineLabel}>{TRANSFER_DECLINE_LABEL}</Text>
        </Pressable>
      </View>
    </Sheet>
  );
};

const styles = StyleSheet.create({
  error: {
    ...TEXT.body,
    color: COLORS.danger,
    textAlign: "center",
  },
  actions: {
    marginTop: SPACE.lg,
  },
  decline: {
    height: CONTROL_HEIGHT,
    alignItems: "center",
    justifyContent: "center",
  },
  declineLabel: {
    ...TEXT.label,
    color: COLORS.ink,
  },
  pressed: PRESSED,
});
