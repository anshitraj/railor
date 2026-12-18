"use client";

import { useRef, useState, useSyncExternalStore, useTransition, type ReactNode } from "react";
import { Bell, Camera, ChevronDown, ChevronRight, Code2, CreditCard, LayoutDashboard, Trash2, UserRound, Users } from "lucide-react";
import { updateProfileName, updateProfilePhoto, updateWorkspaceName } from "../../../app/app/settings/actions";
import { UserAvatar } from "../user-avatar";
import { toast } from "../../toast";
import styles from "./settings.module.css";

const groups = [
  { label: "Personal", items: [
    { id: "profile", label: "Profile", icon: UserRound },
    { id: "notifications", label: "Notifications", icon: Bell },
  ] },
  { label: "Workspace", items: [
    { id: "dashboard", label: "Workspace details", icon: LayoutDashboard },
    { id: "team", label: "Team members", icon: Users },
    { id: "plan", label: "Plan & billing", icon: CreditCard },
    { id: "developers", label: "Developers", icon: Code2 },
  ] },
] as const;

type Section = (typeof groups)[number]["items"][number];
const sections: readonly Section[] = groups.flatMap<Section>(group => group.items);

export function settingsSection(hash: string) {
  const id = hash === "#connections" ? "developers" : hash === "#account" ? "profile" : hash.slice(1);
  return sections.find(item => item.id === id) ?? sections[0]!;
}

function subscribe(onChange: () => void) {
  window.addEventListener("hashchange", onChange);
  return () => window.removeEventListener("hashchange", onChange);
}

export function SettingsView({ panels }: { panels: Record<Section["id"], ReactNode> }) {
  const active = useSyncExternalStore(subscribe, () => settingsSection(window.location.hash), () => sections[0]!);
  return (
    <div className={styles.page}>
      <h1>Settings</h1>
      <div className={styles.layout}>
        <nav className={styles.nav} aria-label="Settings sections">
          {groups.map(group => (
            <div key={group.label} className={styles.group}>
              <h2>{group.label}</h2>
              {group.items.map(({ id, icon: Icon, label }) => (
                <a key={id} href={`#${id}`} aria-current={id === active.id ? "page" : undefined}>
                  <Icon size={18} aria-hidden />{label}
                  {id === active.id && <ChevronRight size={15} aria-hidden />}
                </a>
              ))}
            </div>
          ))}
          <label className={styles.picker}>
            <active.icon size={18} aria-hidden />
            <select aria-label="Settings section" value={active.id} onChange={e => { window.location.hash = e.target.value; }}>
              {groups.map(group => (
                <optgroup key={group.label} label={group.label}>
                  {group.items.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}
                </optgroup>
              ))}
            </select>
            <ChevronDown size={17} aria-hidden />
          </label>
        </nav>
        <div className={styles.content}>
          {/* Retain drafts across navigation without mounting inactive integrations. */}
          {sections.map(({ id }) => active.id === id || id === "profile" || id === "dashboard" ? (
            <section key={id} className={styles.panel} hidden={active.id !== id} aria-labelledby={id + "-title"}>
              {panels[id]}
            </section>
          ) : null)}
        </div>
      </div>
    </div>
  );
}

export function NameForm({ initialName, workspace = false }: { initialName: string; workspace?: boolean }) {
  const [name, setName] = useState(initialName);
  const [saved, setSaved] = useState(initialName);
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  const value = name.trim();
  const dirty = value !== saved;
  const id = workspace ? "workspace-name" : "display-name";
  return (
    <form className={styles.nameForm} onSubmit={event => {
      event.preventDefault();
      if (!dirty || !value || pending) return;
      start(async () => {
        try {
          const result = await (workspace ? updateWorkspaceName(value) : updateProfileName(value));
          if (result.ok) {
            setSaved(value);
            setName(value);
            toast.success(workspace ? "Workspace name saved" : "Display name saved");
          } else {
            setError("error" in result && typeof result.error === "string" ? result.error : "Couldn’t rename this workspace. Check your permissions.");
          }
        } catch {
          setError("Couldn’t save changes. Try again.");
        }
      });
    }}>
      <label htmlFor={id}>{workspace ? "Workspace name" : "Display name"}</label>
      <div>
        <input id={id} value={name} onChange={event => { setName(event.target.value); setError(""); }}
          maxLength={workspace ? 120 : 80} required disabled={pending} autoComplete={workspace ? "organization" : "name"}
          placeholder={workspace ? "Workspace name" : "Your name"} />
        <button type="submit" className={styles.button} disabled={pending || !dirty || !value}>
          {pending ? "Saving…" : "Save changes"}
        </button>
      </div>
      {error && <p role="alert">{error}</p>}
    </form>
  );
}

const PHOTO_SIZE = 160;

/** Crops the picked image to a centred square and shrinks it to 160px, in the browser. */
async function squarePhoto(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const side = Math.min(bitmap.width, bitmap.height);
  const canvas = document.createElement("canvas");
  canvas.width = PHOTO_SIZE; canvas.height = PHOTO_SIZE;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("no canvas");
  context.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, PHOTO_SIZE, PHOTO_SIZE);
  bitmap.close();
  const webp = canvas.toDataURL("image/webp", 0.85);
  return webp.startsWith("data:image/webp") ? webp : canvas.toDataURL("image/jpeg", 0.85);
}

/** Your photo, with Change and (for an uploaded one) Remove. */
export function ProfilePhoto({ initial, name, email }: { initial: string | null; name: string | null; email: string }) {
  const [photo, setPhoto] = useState(initial);
  const [pending, start] = useTransition();
  const input = useRef<HTMLInputElement>(null);
  const uploaded = Boolean(photo?.startsWith("data:"));
  const save = (next: string | null, done: string) => start(async () => {
    const result = await updateProfilePhoto(next);
    if (result.ok) { setPhoto(next); toast.success(done); }
    else toast.error("Couldn’t save your photo", result.error);
  });
  return (
    <div className={styles.photo}>
      <button type="button" className={styles.photoButton} onClick={() => input.current?.click()} disabled={pending} aria-label="Change profile photo">
        <UserAvatar src={photo} name={name} email={email} size={76} key={photo ? "photo" : "initials"} />
        <span className={styles.photoCamera} aria-hidden><Camera size={14} /></span>
      </button>
      <input ref={input} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={async (event) => {
        const file = event.target.files?.[0];
        event.target.value = "";
        if (!file) return;
        if (file.size > 10_000_000) { toast.error("That image is too large", "Pick one under 10 MB."); return; }
        try { save(await squarePhoto(file), "Photo updated"); }
        catch { toast.error("Couldn’t read that image", "Try a JPG, PNG or WebP."); }
      }} />
      <div className={styles.photoCopy}>
        <strong>Profile photo</strong>
        <span>JPG, PNG or WebP · Up to 10 MB</span>
      </div>
      <div className={styles.photoActions}>
        <button type="button" className={styles.buttonGhost} onClick={() => input.current?.click()} disabled={pending}>{pending ? "Saving…" : photo ? "Change photo" : "Upload photo"}</button>
        {uploaded ? <button type="button" className={styles.textButton} onClick={() => save(null, "Photo removed")} disabled={pending}><Trash2 size={13} aria-hidden />Remove</button> : null}
      </div>
    </div>
  );
}
