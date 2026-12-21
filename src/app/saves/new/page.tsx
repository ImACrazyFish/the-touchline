"use client";
import { useRouter } from "next/navigation";
import { useTouchline } from "@/components/providers/touchline";
import { useToast } from "@/components/providers/toast";
import { EMPTY_SAVE, SaveForm } from "@/components/saves/save-form";
import { FileUp } from "lucide-react";
import { ButtonLink } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/panel";

export default function NewSavePage() {
  const { createSave } = useTouchline();
  const toast = useToast();
  const router = useRouter();
  return (
    <div className="fade-in">
      <PageHeader kicker="New save" title="Start a new career" description="Each save is its own football universe, with independent stories, events and history."
        actions={<ButtonLink href="/saves/import" variant="secondary" icon={<FileUp className="size-4" />}>Import from a .fm save</ButtonLink>}
      />
      <SaveForm
        initial={EMPTY_SAVE}
        submitLabel="Create save"
        onSubmit={async (input) => {
          try {
            const s = await createSave(input);
            toast("success", `${s.clubName} is ready. The press pack is waiting.`);
            router.push("/");
          } catch (err) {
            toast("error", (err as Error).message);
          }
        }}
      />
    </div>
  );
}
