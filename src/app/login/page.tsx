import { LoginGate } from "~/components/login/LoginGate";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string | string[] }>;
}) {
  const { next } = await searchParams;
  return <LoginGate next={(Array.isArray(next) ? next[0] : next) ?? null} />;
}
