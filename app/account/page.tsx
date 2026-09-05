import type { Metadata } from "next";
import { getAccount } from "@/lib/account";
import { avatarUrl, profileComplete } from "@/lib/profile";
import { ProfileForm } from "@/components/profile-form";

export const metadata: Metadata = { title: "Mon profil — Verlan.ai" };
export default async function AccountPage() {
  const { user, profile } = await getAccount();
  const completing = !profileComplete(profile);
  return (
    <div className="grid gap-8 md:grid-cols-[1fr_1.3fr] md:gap-12">
      <div>
        <p className="font-mono text-[11px] tracking-[0.12em] text-brand">
          {completing ? "02 · TON PROFIL" : "TON ESPACE"}
        </p>
        <h1 className="mt-4 font-display text-5xl uppercase leading-none sm:text-6xl">
          {completing ? "Mets un visage sur tes mots." : "Mon profil."}
        </h1>
        <p className="mt-5 text-[16px] leading-relaxed text-muted">
          {completing
            ? "Ajoute ton nom complet et ta photo pour terminer ton compte. Tu les retrouveras dans la navigation."
            : "Change ta photo et le nom affiché dans ton espace personnel."}
        </p>
        <p className="mt-6 break-all text-sm text-muted">{user.email}</p>
      </div>
      <ProfileForm
        initialName={profile?.full_name ?? ""}
        initialAvatar={profile ? avatarUrl(profile) : null}
        completing={completing}
      />
    </div>
  );
}
