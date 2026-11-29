import Post from "~/components/editor/NotePicker";
import { ProtectedRoute } from "~/components/ProtectedRoute";
import { db } from "~/server/db";
export default async function EditorPage({
  params,
}: {
  params: Promise<{ postSlug: string }>;
}) {
  const { postSlug } = await params;
  const postText = await db.query.posts.findMany({
    where: (posts, { eq }) => eq(posts.id, parseInt(postSlug)),
  });
  return (
    <ProtectedRoute requiredRole="admin">
      <Post post={postText[0]?.content} postId={parseInt(postSlug)} />
    </ProtectedRoute>
  );
}
