import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { Bell, Check } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { ScrollArea } from "@/components/ui/scroll-area";
import { formatDistanceToNow } from "date-fns";
import { sq } from "date-fns/locale";
import { useEffect } from "react";

const NotificationsBell = () => {
  const { user } = useAuth();
  const qc = useQueryClient();
  const navigate = useNavigate();

  const { data: items } = useQuery({
    queryKey: ["notifications", user?.id],
    queryFn: async () => {
      const { data } = await supabase
        .from("notifications")
        .select("*")
        .eq("user_id", user!.id)
        .order("created_at", { ascending: false })
        .limit(30);
      return data ?? [];
    },
    enabled: !!user,
    refetchInterval: 60_000,
  });

  // Realtime
  useEffect(() => {
    if (!user) return;
    const ch = supabase.channel("notif-" + user.id)
      .on("postgres_changes",
        { event: "*", schema: "public", table: "notifications", filter: `user_id=eq.${user.id}` },
        () => qc.invalidateQueries({ queryKey: ["notifications"] }))
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [user, qc]);

  const markRead = useMutation({
    mutationFn: async (id?: string) => {
      let q = supabase.from("notifications").update({ e_lexuar: true }).eq("user_id", user!.id);
      if (id) q = q.eq("id", id);
      else q = q.eq("e_lexuar", false);
      await q;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["notifications"] }),
  });

  const unread = items?.filter((n: any) => !n.e_lexuar).length ?? 0;

  return (
    <Popover>
      <PopoverTrigger asChild>
        <button className="relative p-1.5 rounded-lg hover:bg-muted transition-colors" aria-label="Njoftimet">
          <Bell className="w-5 h-5" />
          {unread > 0 && (
            <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-destructive text-destructive-foreground text-[10px] font-bold flex items-center justify-center">
              {unread > 9 ? "9+" : unread}
            </span>
          )}
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 p-0">
        <div className="flex items-center justify-between px-3 py-2 border-b">
          <p className="font-semibold text-sm">Njoftimet</p>
          {unread > 0 && (
            <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={() => markRead.mutate(undefined)}>
              <Check className="w-3 h-3 mr-1" />Shëno të lexuara
            </Button>
          )}
        </div>
        <ScrollArea className="max-h-96">
          {!items || items.length === 0 ? (
            <p className="px-3 py-6 text-xs text-muted-foreground text-center">Nuk ka njoftime.</p>
          ) : (
            <ul className="divide-y">
              {items.map((n: any) => (
                <li key={n.id}>
                  <button
                    onClick={() => { markRead.mutate(n.id); if (n.url) navigate(n.url); }}
                    className={`w-full text-left px-3 py-2.5 hover:bg-muted transition-colors ${!n.e_lexuar ? "bg-primary/5" : ""}`}
                  >
                    <p className="text-sm font-medium">{n.titulli}</p>
                    <p className="text-xs text-muted-foreground line-clamp-2">{n.mesazhi}</p>
                    <p className="text-[10px] text-muted-foreground mt-1">
                      {formatDistanceToNow(new Date(n.created_at), { addSuffix: true, locale: sq })}
                    </p>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </ScrollArea>
      </PopoverContent>
    </Popover>
  );
};

export default NotificationsBell;
