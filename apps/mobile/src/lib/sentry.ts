import * as Sentry from "@sentry/react-native";
import Constants from "expo-constants";

const config = Constants.expoConfig?.extra as { sentryDsn: string };

Sentry.init({ dsn: config.sentryDsn, enabled: !__DEV__ });
