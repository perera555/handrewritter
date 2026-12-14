import { Suspense } from "react";
import { SharePage } from "@/components/pages/share";

export default function Page() {
  return (
    <Suspense>
      <SharePage />
    </Suspense>
  );
}
