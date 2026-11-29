import { CreateUpdateUser } from "~/components/admin/createUpdateUser";
import { getAllPlaylists } from "~/server/channelsQueries";

export default async function AdminPage({
  params,
}: {
  params: Promise<{ idSlug: string }>;
}) {
  const { idSlug } = await params;
  const channelList = await getAllPlaylists();
  return (
    <>
      <CreateUpdateUser selections={channelList} params={{ idSlug }} />
    </>
  );
}
