import { requireAdmin } from "~/server/auth/adminSession";
import { CreateChannel } from "~/components/admin/createChannelPage";

export default async function AdminPage({
  params,
}: {
  params: Promise<{ idSlug: string }>;
}) {
  const { idSlug } = await params;
  await requireAdmin(`/nav/admin/createChannel/${encodeURIComponent(idSlug)}`);
  return (
    <div>
      <CreateChannel params={{ idSlug }} />
    </div>
  );
}
