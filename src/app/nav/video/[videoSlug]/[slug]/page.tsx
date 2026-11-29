import { ProtectedRoute } from "~/components/ProtectedRoute";
import { YoutubePlaylist } from "~/components/youtubPlaylist";

export default async function VideoPage({
  params,
}: {
  params: Promise<{ videoSlug: string; slug: string }>;
}) {
  const { slug } = await params;
  return (
    <ProtectedRoute>
      <YoutubePlaylist playlistIdInput={slug} />
    </ProtectedRoute>
  );
}
