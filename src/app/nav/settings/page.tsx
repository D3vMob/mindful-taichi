import { ProtectedRoute } from "~/components/ProtectedRoute";
import { DisplayName } from "~/components/settings/displayName";
import { PersonalImage } from "~/components/settings/personalImage";

import { DeleteCurrentUser } from "~/components/settings/deleteCurrentUser";

export default function SettingsPage() {
  return (
    <ProtectedRoute>
      <div className="flex flex-col items-center gap-4 pt-2">
        <h1>設定ページ</h1>
        <PersonalImage />
        <DisplayName />
        <DeleteCurrentUser />
      </div>
    </ProtectedRoute>
  );
}
