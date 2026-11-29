import { requireAdmin } from "~/server/auth/adminSession";
import { CreateUpdateUser } from "~/components/admin/createUpdateUser";
import { getAllPlaylists } from "~/server/channelsQueries";

export default async function AdminPage({
  params,
}: {
  params: Promise<{ idSlug: string }>;
}) {
  await requireAdmin();
  const { idSlug } = await params;
  const channelList = await getAllPlaylists();
  return (
    <>
      <CreateUpdateUser selections={channelList} params={{ idSlug }} />
    </>
  );
}
