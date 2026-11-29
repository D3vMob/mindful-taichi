import { CreateChannel } from "~/components/admin/createChannelPage";

export default async function AdminPage({
  params,
}: {
  params: Promise<{ idSlug: string }>;
}) {
  const { idSlug } = await params;
  return (
    <div>
      <CreateChannel params={{ idSlug }} />
    </div>
  );
}
