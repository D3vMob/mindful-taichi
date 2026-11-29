import { requireAdmin } from "~/server/auth/adminSession";
import { CreateChannel } from "~/components/admin/createChannelPage";

export default async function AdminPage({
  params,
}: {
  params: Promise<{ idSlug: string }>;
}) {
  await requireAdmin();
  const { idSlug } = await params;
  return (
    <div>
      <CreateChannel params={{ idSlug }} />
    </div>
  );
}
