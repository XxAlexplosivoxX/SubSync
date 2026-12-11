import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { sessionFromRow, trackFromRow, type SessionRow, type TrackRow } from "@/lib/contracts";
import { DjConsole } from "@/components/mixer/DjConsole";

export default async function DeckPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(`/session/${id}/deck`)}`);

  const { data } = await supabase
    .from("sessions")
    .select("*, host:profiles!sessions_host_id_fkey(display_name)")
    .eq("id", id)
    .maybeSingle();
  if (!data) redirect("/");
  const session = sessionFromRow(data as SessionRow);
  if (session.hostId !== user.id) redirect(`/session/${id}`);

  const { data: rows } = await supabase
    .from("tracks")
    .select("*")
    .eq("owner_id", user.id)
    .order("created_at", { ascending: false });

  return <DjConsole session={session} tracks={(rows ?? []).map((row) => trackFromRow(row as TrackRow))} />;
}
