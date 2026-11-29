import ScheduleEditor from "~/components/home/scheduleEditor";
import { ProtectedRoute } from "~/components/ProtectedRoute";
import { db } from "~/server/db";
export default async function ScheduleEditorPage({
  params,
}: {
  params: Promise<{ scheduleSlug: string }>;
}) {
  const { scheduleSlug } = await params;
  const schedule = await db.query.schedule.findMany({
    where: (schedule, { eq }) => eq(schedule.id, parseInt(scheduleSlug)),
  });
  return (
    <ProtectedRoute requiredRole="admin">
      <ScheduleEditor
        schedule={schedule[0]?.content}
        scheduleId={parseInt(scheduleSlug)}
      />
    </ProtectedRoute>
  );
}
