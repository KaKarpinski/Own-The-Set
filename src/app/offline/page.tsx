import { OfflineFallback } from "./offline-fallback";

export const metadata = { title: "Brak połączenia · Own The Set" };

/**
 * Step 7.6: the service worker serves this page for any page it has no copy of while offline.
 * It renders on the phone only, from the address the athlete opened.
 */
export default function OfflinePage() {
  return <OfflineFallback />;
}
