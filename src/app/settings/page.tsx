"use client";
import { FileUp, Plus, RotateCcw, Trash2 } from "lucide-react";
import { useState } from "react";
import { useTouchline } from "@/components/providers/touchline";
import { useToast } from "@/components/providers/toast";
import { SaveForm } from "@/components/saves/save-form";
import { AiPanel } from "@/components/settings/ai-panel";
import { DevicePanel } from "@/components/settings/device-panel";
import { GraphicsPanel } from "@/components/settings/graphics-panel";
import { Button, ButtonLink } from "@/components/ui/button";
import { ClubCrest } from "@/components/ui/club-crest";
import { Badge, Panel, PanelHeader, PageHeader } from "@/components/ui/panel";
import type { SaveInput } from "@/lib/types";

export default function SettingsPage() {
  const { save, saves, updateSave, deleteSave, selectSave, mode, resetDemo, canEdit } = useTouchline();
  const toast = useToast();
  const [confirm, setConfirm] = useState<string | null>(null);

  return (
    <div className="fade-in space-y-10">
      <PageHeader
        kicker="My save settings"
        title={save ? save.name : "Your saves"}
        description="Edit the details journalists use when they write about your club, and manage your saves."
        actions={
          <div className="flex gap-2">
            <ButtonLink href="/saves/import" variant="secondary" icon={<FileUp className="size-4" />}>{save?.importedFrom && canEdit ? "Update from .fm" : "Import .fm save"}</ButtonLink>
            <ButtonLink href="/saves/new" variant="secondary" icon={<Plus className="size-4" />}>New save</ButtonLink>
          </div>
        }
      />

      {save && !canEdit && <Panel className="px-5 py-4 text-sm text-fog">{save.clubName} is shared with you to read. Only the person who imported it can change its settings.</Panel>}
      {save && canEdit && (
        <SaveForm
          key={save.id + save.updatedAt}
          initial={stripMeta(save)}
          submitLabel="Save changes"
          onSubmit={async (input) => {
            try { await updateSave(input); toast("success", "Save settings updated."); }
            catch (err) { toast("error", (err as Error).message); }
          }}
        />
      )}

      <Panel>
        <PanelHeader kicker="Library" title="All saves" />
        <ul className="divide-y divide-line">
          {saves.map((s) => (
            <li key={s.id} className="flex flex-wrap items-center gap-4 px-5 py-4">
              <ClubCrest name={s.clubName} uid={s.importedFrom?.clubUid} short={s.clubShort} colors={s.clubColors} size={30} />
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-2 text-sm font-medium text-chalk">{s.name} {s.id === save?.id && <Badge tone="green">Active</Badge>} {s.isDemo && <Badge>Sample</Badge>} {s.shared && <Badge>Shared with you</Badge>}</p>
                <p className="text-xs text-fog">{s.clubName} · {s.league} · {s.season}</p>
              </div>
              {s.id !== save?.id && <Button variant="secondary" onClick={() => selectSave(s.id)}>Switch to</Button>}
              {s.shared ? null : confirm === s.id ? (
                <div className="flex gap-2">
                  <Button variant="danger" onClick={async () => {
                    try { await deleteSave(s.id); toast("success", `${s.name} deleted.`); } catch (err) { toast("error", (err as Error).message); }
                    setConfirm(null);
                  }}>Delete for good</Button>
                  <Button variant="ghost" onClick={() => setConfirm(null)}>Cancel</Button>
                </div>
              ) : (
                <Button variant="ghost" icon={<Trash2 className="size-4" />} onClick={() => setConfirm(s.id)} aria-label={`Delete ${s.name}`}>Delete</Button>
              )}
            </li>
          ))}
          {saves.length === 0 && <li className="px-5 py-6 text-sm text-fog">No saves yet.</li>}
        </ul>
      </Panel>

      <DevicePanel />

      <GraphicsPanel />

      <AiPanel />

      {mode === "demo" && (
        <Panel>
          <PanelHeader kicker="Demo mode" title="Sample data" />
          <div className="flex flex-wrap items-center justify-between gap-4 px-5 py-4">
            <p className="max-w-xl text-sm text-fog">Restore the Kingsbridge Athletic sample save to how it started. This removes saves and stories created in this browser.</p>
            <Button variant="secondary" icon={<RotateCcw className="size-4" />} onClick={async () => { await resetDemo(); toast("success", "Demo data restored."); }}>Reset demo data</Button>
          </div>
        </Panel>
      )}
    </div>
  );
}

function stripMeta(s: SaveInput & { id?: string; createdAt?: string; updatedAt?: string }): SaveInput {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { id, createdAt, updatedAt, ...rest } = s;
  return rest;
}
